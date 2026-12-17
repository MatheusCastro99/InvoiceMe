/**
 * HTTP tests: /api/v2/business (read, save, skip) and the user's first-sign-in date.
 */

const mongoose = require("mongoose");
const request = require("./setup/authedRequest");
const plainRequest = require("supertest");
const app = require("../app");
const BusinessModel = require("../models/businessModel");
const UserModel = require("../models/userModel");
const { RESPONSE_MESSAGES, PAYMENT_METHODS, INVOICE_LAYOUTS } = require("../utils/constants");
const { validateBusinessData } = require("../utils/validators");
const { testUserId } = require("./setup/testUser");
const { signTestToken } = require("./setup/tokenHelper");

const SECOND_OID = "00000000-0000-4000-8000-000000000002";

const validBusiness = (overrides = {}) => ({
  businessName: "Ace Plumbing & Heating",
  phoneNumber: "(555) 123-4567",
  email: "office@ace.example",
  streetAddress: "12 Main St",
  cityAddress: "Austin",
  stateAddress: "TX",
  zipAddress: "78702",
  paymentMethods: ["Cash", "Zelle"],
  ...overrides,
});

// A request as the second user (the body is optional)
const asSecondUser = async (method, path, body) => {
  const token = await signTestToken({ oid: SECOND_OID });
  const req = plainRequest(app)[method](path).set("Authorization", `Bearer ${token}`);
  return body ? req.send(body) : req;
};

// The unique ownerId index is built by server.js in production; build it once for this file
beforeAll(() => BusinessModel.init());

describe("GET /api/v2/business", () => {
  it("answers a null profile and showWelcome true for a user with none", async () => {
    const res = await request(app).get("/api/v2/business");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { profile: null, showWelcome: true } });
  });

  it("answers the saved profile", async () => {
    await request(app).put("/api/v2/business").send(validBusiness());
    const res = await request(app).get("/api/v2/business");

    expect(res.status).toBe(200);
    expect(res.body.data.profile).toMatchObject({ businessName: "Ace Plumbing & Heating", stateAddress: "TX" });
    expect(res.body.data.showWelcome).toBe(false);
  });

  it("answers 401 without a token", async () => {
    const res = await plainRequest(app).get("/api/v2/business");

    expect(res.status).toBe(401);
  });
});

describe("PUT /api/v2/business", () => {
  it("creates the profile with the phone as digits, and answers the message", async () => {
    const res = await request(app).put("/api/v2/business").send(validBusiness());

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.BUSINESS_SAVED);
    expect(res.body.data.showWelcome).toBe(false);
    expect(res.body.data.profile).toMatchObject({
      businessName: "Ace Plumbing & Heating",
      phoneNumber: "5551234567",
      email: "office@ace.example",
      streetAddress: "12 Main St",
      cityAddress: "Austin",
      stateAddress: "TX",
      zipAddress: "78702",
      paymentMethods: ["Cash", "Zelle"],
    });
    expect(await BusinessModel.countDocuments({})).toBe(1);
  });

  it("accepts a profile with only the required fields, the rest stored empty", async () => {
    const res = await request(app)
      .put("/api/v2/business")
      .send({ businessName: "Ace", phoneNumber: "5551234567" });

    expect(res.status).toBe(200);
    expect(res.body.data.profile).toMatchObject({
      email: "",
      streetAddress: "",
      cityAddress: "",
      stateAddress: "",
      zipAddress: "",
      paymentMethods: [],
    });
  });

  it("replaces the profile: a field left out or cleared comes back empty, and there is still one", async () => {
    await request(app).put("/api/v2/business").send(validBusiness());
    const res = await request(app)
      .put("/api/v2/business")
      .send({ businessName: "Ace Two", phoneNumber: "5559876543", email: "", paymentMethods: ["Check"] });

    expect(res.status).toBe(200);
    expect(res.body.data.profile).toMatchObject({
      businessName: "Ace Two",
      phoneNumber: "5559876543",
      email: "",
      streetAddress: "",
      zipAddress: "",
      paymentMethods: ["Check"],
    });
    expect(await BusinessModel.countDocuments({})).toBe(1);
  });

  it("accepts every payment method in the list", async () => {
    const res = await request(app)
      .put("/api/v2/business")
      .send(validBusiness({ paymentMethods: PAYMENT_METHODS }));

    expect(res.status).toBe(200);
    expect(res.body.data.profile.paymentMethods).toEqual(PAYMENT_METHODS);
  });

  describe("the invoice layout (v2.6)", () => {
    it.each(INVOICE_LAYOUTS)("saves %s and reads it back", async (layout) => {
      const put = await request(app).put("/api/v2/business").send(validBusiness({ invoiceLayout: layout }));
      const get = await request(app).get("/api/v2/business");

      expect(put.status).toBe(200);
      expect(put.body.data.profile.invoiceLayout).toBe(layout);
      expect(get.body.data.profile.invoiceLayout).toBe(layout);
    });

    it("is letterhead when left out", async () => {
      const res = await request(app).put("/api/v2/business").send(validBusiness());

      expect(res.status).toBe(200);
      expect(res.body.data.profile.invoiceLayout).toBe("letterhead");
    });

    it("goes back to letterhead when a replacing save leaves it out", async () => {
      await request(app).put("/api/v2/business").send(validBusiness({ invoiceLayout: "emerald-band" }));
      const res = await request(app).put("/api/v2/business").send(validBusiness());

      expect(res.status).toBe(200);
      expect(res.body.data.profile.invoiceLayout).toBe("letterhead");
    });

    it("reads as letterhead for a profile stored without the field", async () => {
      const ownerId = await testUserId();
      await BusinessModel.collection.insertOne({
        ownerId,
        businessName: "Old Profile",
        phoneNumber: "5551234567",
        paymentMethods: [],
      });
      const res = await request(app).get("/api/v2/business");

      expect(res.status).toBe(200);
      expect(res.body.data.profile.businessName).toBe("Old Profile");
      expect(res.body.data.profile.invoiceLayout).toBe("letterhead");
    });
  });

  it("ignores an ownerId in the body", async () => {
    const ownerId = await testUserId();
    const otherId = new mongoose.Types.ObjectId().toString();
    const res = await request(app).put("/api/v2/business").send(validBusiness({ ownerId: otherId }));

    expect(res.status).toBe(200);
    expect(res.body.data.profile.ownerId).toBe(ownerId.toString());
    expect(await BusinessModel.countDocuments({ ownerId: otherId })).toBe(0);
  });

  it("ignores an update operator in the body", async () => {
    const res = await request(app)
      .put("/api/v2/business")
      .send(validBusiness({ $rename: { businessName: "ownerId" } }));

    expect(res.status).toBe(200);
    expect(res.body.data.profile.businessName).toBe("Ace Plumbing & Heating");
  });

  describe("answers 400 for", () => {
    const cases = [
      ["no business name", { businessName: "" }],
      ["a business name with a character the pattern refuses", { businessName: "Ace <script>" }],
      ["a business name over 100 characters", { businessName: "a".repeat(101) }],
      ["no phone number", { phoneNumber: "" }],
      ["a bad phone number", { phoneNumber: "12345" }],
      ["a bad email", { email: "not-an-email" }],
      ["a bad ZIP", { zipAddress: "1234" }],
      ["a lowercase state", { stateAddress: "tx" }],
      ["a three-letter state", { stateAddress: "TEX" }],
      ["an unknown payment method", { paymentMethods: ["Cash", "Bitcoin"] }],
      ["a repeated payment method", { paymentMethods: ["Cash", "Cash"] }],
      ["payment methods that are not a list", { paymentMethods: "Cash" }],
      ["payment methods that are null", { paymentMethods: null }],
      ["an address field that is not text", { streetAddress: { a: 1 } }],
      ["an unknown invoice layout", { invoiceLayout: "classic" }],
      ["an empty invoice layout", { invoiceLayout: "" }],
      ["an invoice layout that is null", { invoiceLayout: null }],
      ["an invoice layout that is not text", { invoiceLayout: ["letterhead"] }],
    ];

    it.each(cases)("%s", async (_name, overrides) => {
      const res = await request(app).put("/api/v2/business").send(validBusiness(overrides));

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(await BusinessModel.countDocuments({})).toBe(0);
    });

    it("answers the invoice layout message for an unknown layout", async () => {
      const res = await request(app).put("/api/v2/business").send(validBusiness({ invoiceLayout: "classic" }));

      expect(res.body.errors).toEqual([RESPONSE_MESSAGES.INVOICE_LAYOUT_INVALID]);
    });
  });

  it("answers 401 without a token", async () => {
    const res = await plainRequest(app).put("/api/v2/business").send(validBusiness());

    expect(res.status).toBe(401);
  });
});

describe("the first-sign-in date", () => {
  it("is unset until the user saves or skips", async () => {
    await request(app).get("/api/v2/business");

    const user = await UserModel.findById(await testUserId());
    expect(user.businessPromptDoneAt).toBeUndefined();
  });

  it("is set by a save, which turns showWelcome off", async () => {
    await request(app).put("/api/v2/business").send(validBusiness());
    const res = await request(app).get("/api/v2/business");

    expect(res.body.data.showWelcome).toBe(false);
    const user = await UserModel.findById(await testUserId());
    expect(user.businessPromptDoneAt).toBeInstanceOf(Date);
  });

  it("is set by a skip, which answers no profile and showWelcome false", async () => {
    const res = await request(app).post("/api/v2/business/skip");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { profile: null, showWelcome: false } });

    const after = await request(app).get("/api/v2/business");
    expect(after.body.data).toEqual({ profile: null, showWelcome: false });
  });

  it("is set once: a second skip answers 200 and keeps the first date", async () => {
    await request(app).post("/api/v2/business/skip");
    const first = (await UserModel.findById(await testUserId())).businessPromptDoneAt;

    const res = await request(app).post("/api/v2/business/skip");
    const second = (await UserModel.findById(await testUserId())).businessPromptDoneAt;

    expect(res.status).toBe(200);
    expect(second.getTime()).toBe(first.getTime());
  });

  it("is not moved by a later save", async () => {
    await request(app).post("/api/v2/business/skip");
    const first = (await UserModel.findById(await testUserId())).businessPromptDoneAt;

    await request(app).put("/api/v2/business").send(validBusiness());
    const after = (await UserModel.findById(await testUserId())).businessPromptDoneAt;

    expect(after.getTime()).toBe(first.getTime());
  });

  it("answers the saved profile on a skip after a save", async () => {
    await request(app).put("/api/v2/business").send(validBusiness());
    const res = await request(app).post("/api/v2/business/skip");

    expect(res.body.data.profile.businessName).toBe("Ace Plumbing & Heating");
    expect(res.body.data.showWelcome).toBe(false);
  });

  it("answers 401 without a token", async () => {
    const res = await plainRequest(app).post("/api/v2/business/skip");

    expect(res.status).toBe(401);
  });
});

describe("two users (ADR-015)", () => {
  beforeEach(async () => {
    await request(app).put("/api/v2/business").send(validBusiness());
  });

  it("a second user's read is a null profile, and the welcome is still due", async () => {
    const res = await asSecondUser("get", "/api/v2/business");

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ profile: null, showWelcome: true });
  });

  it("a second user's save creates their own profile and leaves the first one unchanged", async () => {
    const res = await asSecondUser("put", "/api/v2/business", validBusiness({ businessName: "Their Co" }));

    expect(res.status).toBe(200);
    expect(res.body.data.profile.businessName).toBe("Their Co");
    expect(await BusinessModel.countDocuments({})).toBe(2);

    const mine = await request(app).get("/api/v2/business");
    expect(mine.body.data.profile.businessName).toBe("Ace Plumbing & Heating");
    const theirs = await asSecondUser("get", "/api/v2/business");
    expect(theirs.body.data.profile.businessName).toBe("Their Co");
  });

  it("a second user's skip does not touch the first user's profile or date", async () => {
    const before = (await UserModel.findById(await testUserId())).businessPromptDoneAt;
    const res = await asSecondUser("post", "/api/v2/business/skip");

    expect(res.body.data).toEqual({ profile: null, showWelcome: false });
    const mine = await request(app).get("/api/v2/business");
    expect(mine.body.data.profile.businessName).toBe("Ace Plumbing & Heating");
    const after = (await UserModel.findById(await testUserId())).businessPromptDoneAt;
    expect(after.getTime()).toBe(before.getTime());
  });

  it("a second user's ownerId in the body cannot reach the first user's profile", async () => {
    const firstId = (await testUserId()).toString();
    const res = await asSecondUser("put", "/api/v2/business", validBusiness({ businessName: "Hijack", ownerId: firstId }));

    expect(res.status).toBe(200);
    const mine = await BusinessModel.findOne({ ownerId: firstId });
    expect(mine.businessName).toBe("Ace Plumbing & Heating");
  });

  it("a second user's layout choice does not change the first user's", async () => {
    await request(app).put("/api/v2/business").send(validBusiness({ invoiceLayout: "side-column" }));
    await asSecondUser("put", "/api/v2/business", validBusiness({ invoiceLayout: "emerald-band" }));

    const mine = await request(app).get("/api/v2/business");
    const theirs = await asSecondUser("get", "/api/v2/business");

    expect(mine.body.data.profile.invoiceLayout).toBe("side-column");
    expect(theirs.body.data.profile.invoiceLayout).toBe("emerald-band");
  });

  it("the database refuses a second profile for one user", async () => {
    const ownerId = await testUserId();

    await expect(
      BusinessModel.create({ ownerId, businessName: "Again", phoneNumber: "5551234567" })
    ).rejects.toMatchObject({ code: 11000 });
  });
});

describe("validateBusinessData", () => {
  it("accepts a full profile and one with only the required fields", () => {
    expect(validateBusinessData(validBusiness()).isValid).toBe(true);
    expect(validateBusinessData({ businessName: "Ace", phoneNumber: "5551234567" }).isValid).toBe(true);
  });

  it("accepts empty optional fields", () => {
    const data = validBusiness({ email: "", streetAddress: "", cityAddress: "", stateAddress: "", zipAddress: "", paymentMethods: [] });

    expect(validateBusinessData(data).isValid).toBe(true);
  });

  it("accepts each invoice layout, and none", () => {
    for (const invoiceLayout of INVOICE_LAYOUTS) {
      expect(validateBusinessData(validBusiness({ invoiceLayout })).isValid).toBe(true);
    }
    expect(validateBusinessData(validBusiness({ invoiceLayout: undefined })).isValid).toBe(true);
  });

  it("refuses a layout outside the list", () => {
    const { isValid, errors } = validateBusinessData(validBusiness({ invoiceLayout: "classic" }));

    expect(isValid).toBe(false);
    expect(errors).toEqual([RESPONSE_MESSAGES.INVOICE_LAYOUT_INVALID]);
  });

  it("reports each error", () => {
    const { isValid, errors } = validateBusinessData({ businessName: "", phoneNumber: "" });

    expect(isValid).toBe(false);
    expect(errors).toEqual(["Business name is required", "Phone number is required"]);
  });
});
