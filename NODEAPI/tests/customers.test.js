/**
 * Characterization tests: /api/v2/customers (list, get, create, update, delete).
 */

const mongoose = require("mongoose");
const request = require("./setup/authedRequest");
const plainRequest = require("supertest");
const app = require("../app");
const CustomerModel = require("../models/customerModel");
const { RESPONSE_MESSAGES } = require("../utils/constants");
const { testUserId } = require("./setup/testUser");
const { signTestToken } = require("./setup/tokenHelper");

const validCustomer = (overrides = {}) => ({
  companyName: "Acme Plumbing",
  phoneNumber: "5551234567",
  companyEmail: "office@acme.example",
  contactName: "Dana Smith",
  streetAddress: "12 Main St",
  cityAddress: "Springfield",
  stateAddress: "CA",
  zipAddress: "90210",
  ...overrides,
});

const unusedId = () => new mongoose.Types.ObjectId().toString();

// The unique ownerId + phoneNumber index is built by server.js in production; build it once for this file
beforeAll(() => CustomerModel.init());

// Every customer belongs to the user in the test token (ADR-015); the setup file empties the users after each test
let ownerId;
beforeEach(async () => {
  ownerId = await testUserId();
});

describe("GET /api/v2/customers", () => {
  describe("with 25 customers", () => {
    beforeEach(async () => {
      const base = Date.parse("2026-01-01T00:00:00Z");
      await CustomerModel.insertMany(
        Array.from({ length: 25 }, (_, i) => ({
          companyName: `Customer ${i + 1}`,
          phoneNumber: `555000${String(i).padStart(4, "0")}`,
          createdAt: new Date(base + i * 1000),
          ownerId,
        }))
      );
    });

    it("answers page 1 with 20 items by default", async () => {
      const res = await request(app).get("/api/v2/customers");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(20);
      expect(res.body.pagination).toEqual({ page: 1, limit: 20, total: 25, pages: 2 });
    });

    it("honours the page and limit parameters", async () => {
      const res = await request(app).get("/api/v2/customers?page=2&limit=10");

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(10);
      expect(res.body.pagination).toEqual({ page: 2, limit: 10, total: 25, pages: 3 });
    });

    it("answers the remaining items on the last page", async () => {
      const res = await request(app).get("/api/v2/customers?page=2");

      expect(res.body.data).toHaveLength(5);
    });

    it("caps limit=1000 at 100", async () => {
      const res = await request(app).get("/api/v2/customers?limit=1000");

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(25);
      expect(res.body.pagination).toEqual({ page: 1, limit: 100, total: 25, pages: 1 });
    });

    it("accepts limit=100 as it is", async () => {
      const res = await request(app).get("/api/v2/customers?limit=100");

      expect(res.body.pagination.limit).toBe(100);
    });

    it.each(["0", "-5", "abc", "2.5", "12abc", ""])(
      "falls back to the default limit of 20 for limit=%s",
      async (limit) => {
        const res = await request(app).get(`/api/v2/customers?limit=${limit}`);

        expect(res.status).toBe(200);
        expect(res.body.data).toHaveLength(20);
        expect(res.body.pagination).toEqual({ page: 1, limit: 20, total: 25, pages: 2 });
      }
    );

    it.each(["0", "-1", "abc", "1.5", "2abc", "", "9007199254740993"])(
      "falls back to page 1 for page=%s",
      async (page) => {
        const res = await request(app).get(`/api/v2/customers?page=${page}`);

        expect(res.status).toBe(200);
        expect(res.body.data).toHaveLength(20);
        expect(res.body.pagination).toEqual({ page: 1, limit: 20, total: 25, pages: 2 });
      }
    );

    it("falls back to the defaults for a repeated parameter", async () => {
      const res = await request(app).get("/api/v2/customers?page=1&page=2&limit=5&limit=6");

      expect(res.status).toBe(200);
      expect(res.body.pagination).toEqual({ page: 1, limit: 20, total: 25, pages: 2 });
    });
  });

  describe("ordering", () => {
    beforeEach(async () => {
      await CustomerModel.insertMany([
        { companyName: "Middle", phoneNumber: "5550000002", ownerId, createdAt: new Date("2026-01-02T00:00:00Z") },
        { companyName: "Oldest", phoneNumber: "5550000001", ownerId, createdAt: new Date("2026-01-01T00:00:00Z") },
        { companyName: "Newest", phoneNumber: "5550000003", ownerId, createdAt: new Date("2026-01-03T00:00:00Z") },
      ]);
    });

    it("lists the newest customer first", async () => {
      const res = await request(app).get("/api/v2/customers");

      expect(res.body.data.map((c) => c.companyName)).toEqual(["Newest", "Middle", "Oldest"]);
    });
  });

  it("answers an empty list when there are no customers", async () => {
    const res = await request(app).get("/api/v2/customers");

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.pagination).toEqual({ page: 1, limit: 20, total: 0, pages: 0 });
  });
});

describe("GET /api/v2/customers/:id", () => {
  let customer;

  beforeEach(async () => {
    customer = await CustomerModel.create({ ...validCustomer(), ownerId });
  });

  it("answers the customer", async () => {
    const res = await request(app).get(`/api/v2/customers/${customer._id}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      _id: customer._id.toString(),
      companyName: "Acme Plumbing",
      phoneNumber: "5551234567",
    });
  });

  it("answers 404 for an id that is not stored", async () => {
    const res = await request(app).get(`/api/v2/customers/${unusedId()}`);

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      success: false,
      message: RESPONSE_MESSAGES.CUSTOMER_NOT_FOUND,
      statusCode: 404,
    });
  });

  it("a malformed id answers 400", async () => {
    const res = await request(app).get("/api/v2/customers/not-an-id");

    expect(res.status).toBe(400);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.INVALID_ID);
  });
});

describe("POST /api/v2/customers", () => {
  it("creates a customer", async () => {
    const res = await request(app).post("/api/v2/customers").send(validCustomer());

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.CUSTOMER_CREATED);
    expect(res.body.data).toMatchObject(validCustomer());
    expect(res.body.data._id).toBeDefined();
    expect(await CustomerModel.countDocuments()).toBe(1);
  });

  it("creates a customer with only the required fields", async () => {
    const res = await request(app)
      .post("/api/v2/customers")
      .send({ companyName: "Bare Minimum", phoneNumber: "(555) 123-4567" });

    expect(res.status).toBe(201);
  });

  describe("validation", () => {
    it.each([
      ["a missing companyName", { companyName: undefined }, "Company name is required"],
      ["a companyName with invalid characters", { companyName: "Acme @ Plumbing!" }, "Invalid company name format"],
      ["a companyName over 100 characters", { companyName: "a".repeat(101) }, "Invalid company name format"],
      ["a missing phoneNumber", { phoneNumber: undefined }, "Phone number is required"],
      ["a badly formatted phoneNumber", { phoneNumber: "12345" }, "Invalid phone number format"],
      ["a badly formatted companyEmail", { companyEmail: "not-an-email" }, "Invalid email format"],
      ["a badly formatted zipAddress", { zipAddress: "9021" }, "Invalid zip code format"],
      ["a lowercase stateAddress", { stateAddress: "ca" }, "Invalid state abbreviation (use 2-letter code)"],
      ["a 3-letter stateAddress", { stateAddress: "CAL" }, "Invalid state abbreviation (use 2-letter code)"],
    ])("answers 400 for %s", async (_name, overrides, message) => {
      const res = await request(app)
        .post("/api/v2/customers")
        .send(validCustomer(overrides));

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.errors).toContain(message);
      expect(res.body.message).toContain(message);
      expect(await CustomerModel.countDocuments()).toBe(0);
    });

    it("lists every failing rule", async () => {
      const res = await request(app).post("/api/v2/customers").send({});

      expect(res.status).toBe(400);
      expect(res.body.errors).toEqual(["Company name is required", "Phone number is required"]);
      expect(res.body.message).toBe("Company name is required; Phone number is required");
    });
  });

  describe("with a customer already stored", () => {
    beforeEach(async () => {
      await CustomerModel.create({ ...validCustomer(), ownerId });
    });

    it("answers 409 for a duplicate phone number", async () => {
      const res = await request(app)
        .post("/api/v2/customers")
        .send(validCustomer({ companyName: "Another Co" }));

      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({
        success: false,
        message: RESPONSE_MESSAGES.DUPLICATE_CUSTOMER,
        statusCode: 409,
      });
    });

    it.each(["(555) 123-4567", "555-123-4567", "555.123.4567", "(555)1234567"])(
      "answers 409 for a duplicate phone number written as %s",
      async (phoneNumber) => {
        const res = await request(app)
          .post("/api/v2/customers")
          .send(validCustomer({ companyName: "Another Co", phoneNumber }));

        expect(res.status).toBe(409);
        expect(res.body.message).toBe(RESPONSE_MESSAGES.DUPLICATE_CUSTOMER);
        expect(await CustomerModel.countDocuments()).toBe(1);
      }
    );

    it("the database refuses a duplicate phone number even without the controller's check", async () => {
      await expect(
        CustomerModel.create({ ...validCustomer({ companyName: "Another Co" }), ownerId })
      ).rejects.toMatchObject({ code: 11000 });
    });

    it("answers 409 DUPLICATE_RECORD when the duplicate gets past the controller's check", async () => {
      const findOne = jest.spyOn(CustomerModel, "findOne").mockResolvedValueOnce(null);

      const res = await request(app)
        .post("/api/v2/customers")
        .send(validCustomer({ companyName: "Another Co" }));

      findOne.mockRestore();
      expect(res.status).toBe(409);
      expect(res.body.message).toBe(RESPONSE_MESSAGES.DUPLICATE_RECORD);
      expect(await CustomerModel.countDocuments()).toBe(1);
    });
  });

  it.each([
    ["(555) 123-4567", "with parentheses and a space"],
    ["555-123-4567", "with dashes"],
    ["555.123.4567", "with dots"],
    ["(555)1234567", "with a parenthesis and no separator"],
    ["555 123 4567", "with spaces"],
  ])("stores and answers %s as its 10 digits (%s)", async (phoneNumber) => {
    const res = await request(app)
      .post("/api/v2/customers")
      .send(validCustomer({ phoneNumber }));

    expect(res.status).toBe(201);
    expect(res.body.data.phoneNumber).toBe("5551234567");

    const stored = await CustomerModel.findById(res.body.data._id);
    expect(stored.phoneNumber).toBe("5551234567");
  });

  it("a companyEmail over 150 characters answers 400", async () => {
    const res = await request(app)
      .post("/api/v2/customers")
      .send(validCustomer({ companyEmail: `${"a".repeat(145)}@x.com` }));

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Invalid email format");
  });

  it("a numeric companyName answers 400", async () => {
    const res = await request(app)
      .post("/api/v2/customers")
      .send(validCustomer({ companyName: 123 }));

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Invalid company name format");
  });

  it("a numeric phoneNumber answers 400", async () => {
    const res = await request(app)
      .post("/api/v2/customers")
      .send(validCustomer({ phoneNumber: 5551234567 }));

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Invalid phone number format");
  });
});

describe("PUT /api/v2/customers/:id", () => {
  let customer;
  let other;

  beforeEach(async () => {
    customer = await CustomerModel.create({ ...validCustomer(), ownerId });
    other = await CustomerModel.create({
      ...validCustomer({ companyName: "Other Co", phoneNumber: "5559876543" }),
      ownerId,
    });
  });

  it("answers 404 when the customer is deleted between the read and the update", async () => {
    const original = CustomerModel.findOneAndUpdate.bind(CustomerModel);
    const spy = jest.spyOn(CustomerModel, "findOneAndUpdate").mockImplementationOnce(async (...args) => {
      await CustomerModel.deleteOne({ _id: customer._id });
      return original(...args);
    });

    const res = await request(app)
      .put(`/api/v2/customers/${customer._id}`)
      .send(validCustomer({ companyName: "Acme Renamed" }));
    spy.mockRestore();

    expect(res.status).toBe(404);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.CUSTOMER_NOT_FOUND);
  });

  it("updates the customer and answers the new document", async () => {
    const res = await request(app)
      .put(`/api/v2/customers/${customer._id}`)
      .send(validCustomer({ companyName: "Acme Renamed", phoneNumber: "5550001111" }));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.CUSTOMER_UPDATED);
    expect(res.body.data).toMatchObject({
      _id: customer._id.toString(),
      companyName: "Acme Renamed",
      phoneNumber: "5550001111",
    });

    const stored = await CustomerModel.findById(customer._id);
    expect(stored.companyName).toBe("Acme Renamed");
  });

  it("accepts the customer's own phone number unchanged", async () => {
    const res = await request(app)
      .put(`/api/v2/customers/${customer._id}`)
      .send(validCustomer({ companyName: "Acme Renamed" }));

    expect(res.status).toBe(200);
    expect(res.body.data.phoneNumber).toBe("5551234567");
  });

  it("answers 404 for an id that is not stored", async () => {
    const res = await request(app)
      .put(`/api/v2/customers/${unusedId()}`)
      .send(validCustomer());

    expect(res.status).toBe(404);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.CUSTOMER_NOT_FOUND);
  });

  it("answers 400 when the body fails validation", async () => {
    const res = await request(app)
      .put(`/api/v2/customers/${customer._id}`)
      .send({ companyName: "Acme Renamed" });

    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual(["Phone number is required"]);
  });

  it("answers 409 when the phone number belongs to another customer", async () => {
    const res = await request(app)
      .put(`/api/v2/customers/${customer._id}`)
      .send(validCustomer({ phoneNumber: other.phoneNumber }));

    expect(res.status).toBe(409);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.DUPLICATE_CUSTOMER);
  });

  it("answers 409 when the phone number of another customer is written in another format", async () => {
    const res = await request(app)
      .put(`/api/v2/customers/${other._id}`)
      .send(validCustomer({ companyName: "Other Co", phoneNumber: "(555) 123-4567" }));

    expect(res.status).toBe(409);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.DUPLICATE_CUSTOMER);

    const stored = await CustomerModel.findById(other._id);
    expect(stored.phoneNumber).toBe("5559876543");
  });

  it("stores a phone number sent in another format as its 10 digits", async () => {
    const res = await request(app)
      .put(`/api/v2/customers/${customer._id}`)
      .send(validCustomer({ phoneNumber: "(555) 000-1111" }));

    expect(res.status).toBe(200);
    expect(res.body.data.phoneNumber).toBe("5550001111");

    const stored = await CustomerModel.findById(customer._id);
    expect(stored.phoneNumber).toBe("5550001111");
  });

  it("accepts the customer's own phone number written in another format", async () => {
    const res = await request(app)
      .put(`/api/v2/customers/${customer._id}`)
      .send(validCustomer({ companyName: "Acme Renamed", phoneNumber: "(555) 123-4567" }));

    expect(res.status).toBe(200);
    expect(res.body.data.phoneNumber).toBe("5551234567");
  });

  it("a malformed id answers 400", async () => {
    const res = await request(app)
      .put("/api/v2/customers/not-an-id")
      .send(validCustomer());

    expect(res.status).toBe(400);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.INVALID_ID);
  });
});

describe("DELETE /api/v2/customers/:id", () => {
  let customer;

  beforeEach(async () => {
    customer = await CustomerModel.create({ ...validCustomer(), ownerId });
  });

  it("deletes the customer and answers it", async () => {
    const res = await request(app).delete(`/api/v2/customers/${customer._id}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.CUSTOMER_DELETED);
    expect(res.body.data._id).toBe(customer._id.toString());
    expect(await CustomerModel.countDocuments()).toBe(0);
  });

  it("answers 404 for an id that is not stored", async () => {
    const res = await request(app).delete(`/api/v2/customers/${unusedId()}`);

    expect(res.status).toBe(404);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.CUSTOMER_NOT_FOUND);
  });

  it("a malformed id answers 400", async () => {
    const res = await request(app).delete("/api/v2/customers/not-an-id");

    expect(res.status).toBe(400);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.INVALID_ID);
  });
});

// Each customer belongs to one user (ADR-015): a second user signs in with a token of their own
describe("customer ownership (ADR-015)", () => {
  const SECOND_OID = "00000000-0000-4000-8000-000000000002";
  let otherOwnerId;
  let mine;
  let theirs;

  // A request as the second user (the body is optional)
  const asSecondUser = async (method, path, body) => {
    const token = await signTestToken({ oid: SECOND_OID });
    const req = plainRequest(app)[method](path).set("Authorization", `Bearer ${token}`);
    return body ? req.send(body) : req;
  };

  beforeEach(async () => {
    otherOwnerId = await testUserId(SECOND_OID);
    mine = await CustomerModel.create({ ...validCustomer(), ownerId });
    theirs = await CustomerModel.create({
      ...validCustomer({ companyName: "Their Co", phoneNumber: "5559998888" }),
      ownerId: otherOwnerId,
    });
  });

  const expectTheirsUntouched = async () => {
    const stored = await CustomerModel.findById(theirs._id);
    expect(stored).not.toBeNull();
    expect(stored.companyName).toBe("Their Co");
    expect(stored.ownerId.toString()).toBe(otherOwnerId.toString());
  };

  it("lists only the caller's customers and counts only theirs", async () => {
    const res = await request(app).get("/api/v2/customers");

    expect(res.status).toBe(200);
    expect(res.body.data.map((c) => c.companyName)).toEqual(["Acme Plumbing"]);
    expect(res.body.pagination).toEqual({ page: 1, limit: 20, total: 1, pages: 1 });

    const theirRes = await asSecondUser("get", "/api/v2/customers");
    expect(theirRes.body.data.map((c) => c.companyName)).toEqual(["Their Co"]);
    expect(theirRes.body.pagination.total).toBe(1);
  });

  it("answers the owner's id in the stored field", async () => {
    const res = await request(app).get(`/api/v2/customers/${mine._id}`);

    expect(res.status).toBe(200);
    expect(res.body.data.ownerId).toBe(ownerId.toString());
  });

  it("answers 404 when another user's customer is read", async () => {
    const res = await request(app).get(`/api/v2/customers/${theirs._id}`);

    expect(res.status).toBe(404);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.CUSTOMER_NOT_FOUND);
    expect(res.body.data).toBeUndefined();
  });

  it("answers 404 when another user's customer is updated, and changes nothing", async () => {
    const res = await request(app)
      .put(`/api/v2/customers/${theirs._id}`)
      .send(validCustomer({ companyName: "Taken Over", phoneNumber: "5550001111" }));

    expect(res.status).toBe(404);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.CUSTOMER_NOT_FOUND);
    await expectTheirsUntouched();
  });

  it("answers 404 when another user's customer is deleted, and keeps it", async () => {
    const res = await request(app).delete(`/api/v2/customers/${theirs._id}`);

    expect(res.status).toBe(404);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.CUSTOMER_NOT_FOUND);
    await expectTheirsUntouched();
  });

  it("answers the same 404 for another user's customer as for a missing one", async () => {
    const missing = await request(app).get(`/api/v2/customers/${unusedId()}`);
    const foreign = await request(app).get(`/api/v2/customers/${theirs._id}`);

    expect(foreign.status).toBe(missing.status);
    expect(foreign.body).toEqual(missing.body);
  });

  it("answers 400 for a malformed id, as before", async () => {
    const res = await request(app).get("/api/v2/customers/not-an-id");

    expect(res.status).toBe(400);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.INVALID_ID);
  });

  it("accepts a phone number another user already uses", async () => {
    const res = await request(app)
      .post("/api/v2/customers")
      .send(validCustomer({ companyName: "Same Number", phoneNumber: "5559998888" }));

    expect(res.status).toBe(201);
    expect(res.body.data.ownerId).toBe(ownerId.toString());
    expect(await CustomerModel.countDocuments({ phoneNumber: "5559998888" })).toBe(2);
  });

  it("answers 409 when the second user repeats a number of their own", async () => {
    const res = await asSecondUser("post", "/api/v2/customers", validCustomer({ phoneNumber: "5559998888" }));

    expect(res.status).toBe(409);
    expect(res.body.message).toBe(RESPONSE_MESSAGES.DUPLICATE_CUSTOMER);
  });

  it("lets the same user change a customer to a number only another user has", async () => {
    const res = await request(app)
      .put(`/api/v2/customers/${mine._id}`)
      .send(validCustomer({ phoneNumber: "5559998888" }));

    expect(res.status).toBe(200);
    expect(res.body.data.phoneNumber).toBe("5559998888");
  });

  it("the database refuses a duplicate phone number within one user, and accepts it across users", async () => {
    await expect(
      CustomerModel.create({ ...validCustomer({ companyName: "Dup" }), ownerId })
    ).rejects.toMatchObject({ code: 11000 });
    await expect(
      CustomerModel.create({ ...validCustomer({ companyName: "Cross" }), ownerId: otherOwnerId })
    ).resolves.toBeDefined();
  });

  it("ignores an ownerId in the body of a create: the stored owner is the caller", async () => {
    const res = await request(app)
      .post("/api/v2/customers")
      .send(validCustomer({ phoneNumber: "5550002222", ownerId: otherOwnerId.toString() }));

    expect(res.status).toBe(201);
    expect(res.body.data.ownerId).toBe(ownerId.toString());
    const stored = await CustomerModel.findById(res.body.data._id);
    expect(stored.ownerId.toString()).toBe(ownerId.toString());
  });

  it("leaves the owner unchanged when an update body carries an ownerId", async () => {
    const res = await request(app)
      .put(`/api/v2/customers/${mine._id}`)
      .send(validCustomer({ companyName: "Renamed", ownerId: otherOwnerId.toString() }));

    expect(res.status).toBe(200);
    expect(res.body.data.companyName).toBe("Renamed");
    expect(res.body.data.ownerId).toBe(ownerId.toString());
    const stored = await CustomerModel.findById(mine._id);
    expect(stored.ownerId.toString()).toBe(ownerId.toString());
  });

  it("ignores update operators in the body: a $rename can't move a value into ownerId", async () => {
    // No companyEmail in the body, so the stored one is what $rename would move
    const { companyEmail, ...body } = validCustomer({ companyName: "Renamed" });
    const res = await request(app)
      .put(`/api/v2/customers/${mine._id}`)
      .send({ ...body, $rename: { companyEmail: "ownerId" } });

    expect(res.status).toBe(200);
    expect(res.body.data.ownerId).toBe(ownerId.toString());
    const raw = await CustomerModel.collection.findOne({ _id: mine._id });
    expect(raw.ownerId.toString()).toBe(ownerId.toString());
    expect(await CustomerModel.countDocuments({ ownerId })).toBeGreaterThan(0);
  });
});
