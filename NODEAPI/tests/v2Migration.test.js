/**
 * Tests: scripts/v2Migration.js (#141, #186).
 * Raw old-shape rows go in through Model.collection (Mongoose would cast them). The unique indexes are
 * dropped before each test so duplicates can be inserted, and so "built" can be told from "not built".
 * The first user (TEST_OID) exists in every test unless it says otherwise; the fixtures belong to that user
 * and an invoice is already linked to a customer, so a test of one concern is not moved by the others.
 * A test of ownership or linking passes ownerId / customerId as undefined (stored as null).
 */

const mongoose = require("mongoose");
const request = require("./setup/authedRequest");
const plainRequest = require("supertest");
const { authHeader, TEST_OID } = require("./setup/tokenHelper");
const { testUserId } = require("./setup/testUser");
const app = require("../app");
const CustomerModel = require("../models/customerModel");
const InvoiceModel = require("../models/invoiceModel");
const UserModel = require("../models/userModel");
const { migrate: migrateWith, exitCodeFor, describeTarget } = require("../scripts/v2Migration");

const OTHER_OID = "00000000-0000-4000-8000-000000000002";

const newId = () => new mongoose.Types.ObjectId();

let firstUser;

beforeEach(async () => {
  // Let the automatic index build finish, then remove its indexes
  await Promise.all([CustomerModel.init(), InvoiceModel.init(), UserModel.init()]);
  for (const Model of [CustomerModel, InvoiceModel]) {
    await Model.collection.dropIndexes().catch(() => {});
  }
  firstUser = await testUserId();
});

const migrate = (options = {}) => migrateWith({ ownerOid: TEST_OID, ...options });

// A customer as the old API stored it (the phone number as typed)
const oldCustomer = (overrides = {}) => ({
  _id: newId(),
  ownerId: firstUser,
  companyName: "Acme Plumbing",
  phoneNumber: "(555) 123-4567",
  stateAddress: "CA",
  ...overrides,
});

// An invoice as the old API stored it: 2 x $400.00 in CA (7.25%), dollars as floats, rows with string amounts
const oldInvoice = (overrides = {}) => ({
  _id: newId(),
  ownerId: firstUser,
  customerId: newId(),
  companyName: "Acme Plumbing",
  phoneNumber: "(555) 123-4567",
  stateAddress: "CA",
  dateOfService: "03/15/2026",
  invoiceNumber: "INV-1",
  jobDescription: "Replace water heater",
  tableData: [{ id: 1, description: "Water heater", quantity: "2", price: "400.00", itemTotal: 800 }],
  taxRate: 7.25,
  subtotal: 800,
  finalPrice: 858,
  ...overrides,
});

// An invoice already in the v2 shape: only its owner and customer link can change
const currentInvoice = (overrides = {}) => ({
  _id: newId(),
  ownerId: firstUser,
  customerId: newId(),
  companyName: "Acme Plumbing",
  phoneNumber: "(555) 123-4567",
  stateAddress: "CA",
  dateOfService: new Date("2026-03-15T00:00:00.000Z"),
  invoiceNumber: "INV-9",
  lineItems: [],
  taxRate: 7.25,
  subtotalCents: 100,
  taxCents: 7,
  finalPriceCents: 107,
  ...overrides,
});

const insert = async (customers, invoices) => {
  if (customers.length > 0) await CustomerModel.collection.insertMany(customers);
  if (invoices.length > 0) await InvoiceModel.collection.insertMany(invoices);
};

const invoiceOf = (doc) => InvoiceModel.collection.findOne({ _id: doc._id });
const customerOf = (doc) => CustomerModel.collection.findOne({ _id: doc._id });
const reasonsFor = (result, doc) => result.problems.filter((p) => p._id === String(doc._id)).map((p) => p.reason);
const noticesFor = (result, doc) => result.notices.filter((n) => n._id === String(doc._id)).map((n) => n.reason);
const indexOf = (result, collection) => result.indexes.find((i) => i.collection === collection);

const snapshot = async () => ({
  users: await UserModel.collection.find({}).toArray(),
  customers: await CustomerModel.collection.find({}).toArray(),
  invoices: await InvoiceModel.collection.find({}).toArray(),
  customerIndexes: await CustomerModel.collection.indexes().catch(() => []),
  invoiceIndexes: await InvoiceModel.collection.indexes().catch(() => []),
});

describe("customers", () => {
  it("normalizes a phone number to its 10 digits and builds the index", async () => {
    const customer = oldCustomer();
    await insert([customer], []);

    const result = await migrate();

    expect((await customerOf(customer)).phoneNumber).toBe("5551234567");
    expect(result.changes).toEqual([{ collection: "customers", _id: String(customer._id), fields: ["phoneNumber"] }]);
    expect(result.problems).toEqual([]);
    expect(indexOf(result, "customers").status).toBe("built");
    expect(exitCodeFor(result)).toBe(0);
  });

  it("leaves a current customer untouched", async () => {
    const customer = oldCustomer({ phoneNumber: "5551234567" });
    await insert([customer], []);

    const result = await migrate();

    expect(result.changes).toEqual([]);
    expect(await customerOf(customer)).toEqual(customer);
  });

  it("reports a phone number that is not 10 digits and leaves the customer as it is", async () => {
    const short = oldCustomer({ phoneNumber: "555-1234" });
    const missing = oldCustomer({ phoneNumber: undefined });
    await insert([short, missing], []);

    const result = await migrate();

    expect(reasonsFor(result, short)).toEqual(["phoneNumber is not 10 digits once normalized"]);
    expect(reasonsFor(result, missing)).toEqual(["phoneNumber is missing or not text"]);
    expect((await customerOf(short)).phoneNumber).toBe("555-1234");
    expect(exitCodeFor(result)).toBe(1);
  });

  it("reports phone numbers that collide once normalized, changes none, and does not build the index", async () => {
    const a = oldCustomer({ phoneNumber: "(555) 123-4567" });
    const b = oldCustomer({ phoneNumber: "555.123.4567" });
    const c = oldCustomer({ phoneNumber: "5551234567" });
    const other = oldCustomer({ phoneNumber: "(555) 999-0000" });
    await insert([a, b, c, other], []);

    const result = await migrate();

    for (const doc of [a, b, c]) expect(reasonsFor(result, doc)).toHaveLength(1);
    expect(reasonsFor(result, a)[0]).toContain(String(b._id));
    expect((await customerOf(a)).phoneNumber).toBe("(555) 123-4567");
    expect((await customerOf(b)).phoneNumber).toBe("555.123.4567");
    expect((await customerOf(other)).phoneNumber).toBe("5559990000");
    expect(indexOf(result, "customers").status).toBe("blocked");
    expect(await CustomerModel.collection.indexExists("ownerId_1_phoneNumber_1")).toBe(false);
    expect(exitCodeFor(result)).toBe(1);
  });
});

describe("invoices: dateOfService", () => {
  it("stores MM/DD/YYYY, MMDDYYYY and mixed forms as UTC midnight", async () => {
    const slashes = oldInvoice({ invoiceNumber: "A", dateOfService: "03/15/2026" });
    const digits = oldInvoice({ invoiceNumber: "B", dateOfService: "03152026" });
    const mixed = oldInvoice({ invoiceNumber: "C", dateOfService: "0315/2026" });
    await insert([], [slashes, digits, mixed]);

    await migrate();

    for (const doc of [slashes, digits, mixed]) {
      expect((await invoiceOf(doc)).dateOfService).toEqual(new Date("2026-03-15T00:00:00.000Z"));
    }
  });

  it("reports an impossible or unreadable date and leaves the date as it is", async () => {
    const impossible = oldInvoice({ invoiceNumber: "A", dateOfService: "02/30/2024" });
    const unreadable = oldInvoice({ invoiceNumber: "B", dateOfService: "banana" });
    const missing = oldInvoice({ invoiceNumber: "C", dateOfService: undefined });
    await insert([], [impossible, unreadable, missing]);

    const result = await migrate();

    for (const doc of [impossible, unreadable, missing]) {
      expect(reasonsFor(result, doc)).toEqual(["dateOfService is missing or not a real date (MM/DD/YYYY)"]);
    }
    expect((await invoiceOf(impossible)).dateOfService).toBe("02/30/2024");
    expect(exitCodeFor(result)).toBe(1);
  });

  it("skips a date that is already a Date, and still converts the rest of the invoice", async () => {
    const doc = oldInvoice({ dateOfService: new Date("2026-03-15T00:00:00.000Z") });
    await insert([], [doc]);

    const result = await migrate();

    expect(result.changes[0].fields).toEqual(["money"]);
    expect((await invoiceOf(doc)).dateOfService).toEqual(new Date("2026-03-15T00:00:00.000Z"));
  });
});

describe("invoices: invoiceNumber", () => {
  it("trims an untrimmed number", async () => {
    const doc = oldInvoice({ invoiceNumber: "  INV-7 " });
    await insert([], [doc]);

    await migrate();

    expect((await invoiceOf(doc)).invoiceNumber).toBe("INV-7");
  });

  it("reports a missing, non-text or empty number", async () => {
    const missing = oldInvoice({ invoiceNumber: undefined });
    const numeric = oldInvoice({ invoiceNumber: 42 });
    const empty = oldInvoice({ invoiceNumber: "   " });
    await insert([], [missing, numeric, empty]);

    const result = await migrate();

    expect(reasonsFor(result, missing)).toEqual(["invoiceNumber is missing or not text"]);
    expect(reasonsFor(result, numeric)).toEqual(["invoiceNumber is missing or not text"]);
    expect(reasonsFor(result, empty)).toEqual(["invoiceNumber is empty"]);
    expect((await invoiceOf(empty)).invoiceNumber).toBe("   ");
  });

  it("reports equal numbers, and a trim that would clash, and changes none of them", async () => {
    const first = oldInvoice({ invoiceNumber: "INV-1" });
    const second = oldInvoice({ invoiceNumber: "INV-1" });
    const clash = oldInvoice({ invoiceNumber: "INV-2 " });
    const clashWith = oldInvoice({ invoiceNumber: "INV-2" });
    await insert([], [first, second, clash, clashWith]);

    const result = await migrate();

    expect(reasonsFor(result, first)).toEqual([`invoiceNumber is the same as invoice ${second._id}`]);
    expect(reasonsFor(result, clash)).toEqual([`invoiceNumber is the same as invoice ${clashWith._id} once trimmed`]);
    expect((await invoiceOf(clash)).invoiceNumber).toBe("INV-2 ");
    expect(indexOf(result, "invoices").status).toBe("blocked");
    expect(await InvoiceModel.collection.indexExists("ownerId_1_invoiceNumber_1")).toBe(false);
    expect(exitCodeFor(result)).toBe(1);
  });
});

describe("invoices: money", () => {
  it("recomputes the figures in cents, writes the lines, and removes the old fields", async () => {
    const doc = oldInvoice();
    await insert([], [doc]);

    const result = await migrate();

    const stored = await invoiceOf(doc);
    expect(stored.lineItems).toEqual([
      { description: "Water heater", quantity: 2, unitPriceCents: 40000, lineTotalCents: 80000 },
    ]);
    expect(stored).toMatchObject({ subtotalCents: 80000, taxCents: 5800, finalPriceCents: 85800, taxRate: 7.25 });
    expect(stored).not.toHaveProperty("finalPrice");
    expect(stored).not.toHaveProperty("subtotal");
    expect(stored).not.toHaveProperty("tableData");
    expect(result.notices).toEqual([]);
  });

  it("rounds half-up to the cent, from the price text and not from a float", async () => {
    // 1.5 x $19.99 = 2998.5 cents -> 2999; $19.99 would be 1998.9999... as a float times 100
    // subtotal 2999 at 6.25% = 187.4375 -> 187
    const doc = oldInvoice({
      tableData: [{ description: "Part", quantity: "1.5", price: "19.99" }],
      taxRate: 6.25,
      finalPrice: 31.86,
    });
    await insert([], [doc]);

    await migrate();

    expect(await invoiceOf(doc)).toMatchObject({
      subtotalCents: 2999,
      taxCents: 187,
      finalPriceCents: 3186,
      lineItems: [{ unitPriceCents: 1999, lineTotalCents: 2999 }],
    });
  });

  it("rounds the tax half-up: 10.00 at 6.25% is 0.63", async () => {
    const doc = oldInvoice({
      tableData: [{ description: "Part", quantity: "1", price: "10" }],
      taxRate: 6.25,
      subtotal: 10,
      finalPrice: 10.62,
    });
    await insert([], [doc]);

    const result = await migrate();

    expect(await invoiceOf(doc)).toMatchObject({ taxCents: 63, finalPriceCents: 1063 });
    expect(noticesFor(result, doc)).toEqual(["final price changes from $10.62 to $10.63"]);
  });

  it("lists each invoice whose final price changes, and only those; notices leave the exit code alone", async () => {
    const same = oldInvoice({ invoiceNumber: "A" });
    const changed = oldInvoice({ invoiceNumber: "B", finalPrice: 999 });
    const noFinal = oldInvoice({ invoiceNumber: "C", finalPrice: undefined });
    await insert([], [same, changed, noFinal]);

    const result = await migrate();

    expect(noticesFor(result, same)).toEqual([]);
    expect(noticesFor(result, changed)).toEqual(["final price changes from $999.00 to $858.00"]);
    expect(noticesFor(result, noFinal)).toEqual(["no stored final price; it is now $858.00"]);
    expect(result.problems).toEqual([]);
    expect(exitCodeFor(result)).toBe(0);
  });

  it("drops fully blank rows", async () => {
    const doc = oldInvoice({
      tableData: [
        { id: 1, description: "Water heater", quantity: "2", price: "400.00" },
        { id: 2, description: "", quantity: "", price: "" },
        { id: 3, description: "  ", quantity: "1" },
      ],
    });
    await insert([], [doc]);

    await migrate();

    expect((await invoiceOf(doc)).lineItems).toHaveLength(1);
  });

  it("reports an invoice with a bad row, and leaves it untouched", async () => {
    const noDescription = oldInvoice({ invoiceNumber: "A", tableData: [{ description: "", quantity: "1", price: "5" }] });
    const badQuantity = oldInvoice({ invoiceNumber: "B", tableData: [{ description: "x", quantity: "1.234", price: "5" }] });
    const zeroQuantity = oldInvoice({ invoiceNumber: "C", tableData: [{ description: "x", quantity: "0", price: "5" }] });
    const longPrice = oldInvoice({ invoiceNumber: "D", tableData: [{ description: "x", quantity: "1", price: "19.999" }] });
    const textPrice = oldInvoice({ invoiceNumber: "E", tableData: [{ description: "x", quantity: "1", price: "12abc" }] });
    const noPrice = oldInvoice({ invoiceNumber: "F", tableData: [{ description: "x", quantity: "1" }] });
    const notAList = oldInvoice({ invoiceNumber: "G", tableData: "nope" });
    await insert([], [noDescription, badQuantity, zeroQuantity, longPrice, textPrice, noPrice, notAList]);

    const result = await migrate();

    expect(reasonsFor(result, noDescription)).toEqual(["line 1 has no description"]);
    expect(reasonsFor(result, badQuantity)).toEqual(["line 1 has an invalid quantity"]);
    expect(reasonsFor(result, zeroQuantity)).toEqual(["line 1 has an invalid quantity"]);
    expect(reasonsFor(result, longPrice)).toEqual(["line 1 has an invalid price"]);
    expect(reasonsFor(result, textPrice)).toEqual(["line 1 has an invalid price"]);
    expect(reasonsFor(result, noPrice)).toEqual(["line 1 has an invalid price"]);
    expect(reasonsFor(result, notAList)).toEqual(["tableData is not a list"]);
    const stored = await invoiceOf(longPrice);
    expect(stored.finalPrice).toBe(858);
    expect(stored).not.toHaveProperty("finalPriceCents");
  });

  it("converts an invoice with no lines from its stored subtotal", async () => {
    const noRows = oldInvoice({ invoiceNumber: "A", tableData: undefined, subtotal: 100.1, finalPrice: 107.35 });
    const emptyRows = oldInvoice({ invoiceNumber: "B", tableData: [], subtotal: 50, finalPrice: 53.63 });
    await insert([], [noRows, emptyRows]);

    const result = await migrate();

    // 10010 cents at 7.25% = 725.725 -> 726
    expect(await invoiceOf(noRows)).toMatchObject({ lineItems: [], subtotalCents: 10010, taxCents: 726, finalPriceCents: 10736 });
    expect(await invoiceOf(emptyRows)).toMatchObject({ lineItems: [], subtotalCents: 5000, taxCents: 363, finalPriceCents: 5363 });
    expect(noticesFor(result, noRows)).toEqual(["final price changes from $107.35 to $107.36"]);
  });

  it("reports an invoice with no lines and no usable subtotal", async () => {
    const none = oldInvoice({ invoiceNumber: "A", tableData: undefined, subtotal: undefined });
    const negative = oldInvoice({ invoiceNumber: "B", tableData: [], subtotal: -5 });
    await insert([], [none, negative]);

    const result = await migrate();

    expect(reasonsFor(result, none)).toEqual(["no lines, and no usable subtotal"]);
    expect(reasonsFor(result, negative)).toEqual(["no lines, and no usable subtotal"]);
  });

  it("keeps a valid stored taxRate, and fills a missing or invalid one from the state", async () => {
    const stored = oldInvoice({ invoiceNumber: "A", taxRate: 5, stateAddress: "CA" });
    const missing = oldInvoice({ invoiceNumber: "B", taxRate: undefined, stateAddress: "CA" });
    const invalid = oldInvoice({ invoiceNumber: "C", taxRate: 150, stateAddress: "NY" });
    await insert([], [stored, missing, invalid]);

    await migrate();

    expect((await invoiceOf(stored)).taxRate).toBe(5);
    expect((await invoiceOf(missing)).taxRate).toBe(7.25);
    expect((await invoiceOf(invalid)).taxRate).toBe(4);
  });

  it("reports an invoice with no rate and no known state", async () => {
    const noState = oldInvoice({ invoiceNumber: "A", taxRate: undefined, stateAddress: undefined });
    const unknown = oldInvoice({ invoiceNumber: "B", taxRate: undefined, stateAddress: "ZZ" });
    const proto = oldInvoice({ invoiceNumber: "C", taxRate: undefined, stateAddress: "constructor" });
    await insert([], [noState, unknown, proto]);

    const result = await migrate();

    for (const doc of [noState, unknown, proto]) {
      expect(reasonsFor(result, doc)).toEqual(["no valid taxRate, and stateAddress is missing or not a known state"]);
    }
  });

  it("reports an amount too large to store", async () => {
    const huge = oldInvoice({ tableData: [{ description: "x", quantity: "1", price: "999999999999999999" }] });
    await insert([], [huge]);

    const result = await migrate();

    expect(reasonsFor(result, huge)).toHaveLength(1);
    expect(await invoiceOf(huge)).not.toHaveProperty("finalPriceCents");
  });

  it("leaves a current invoice and its phone copy untouched (ADR-008)", async () => {
    const current = {
      _id: newId(),
      ownerId: firstUser,
      customerId: newId(),
      companyName: "Acme Plumbing",
      phoneNumber: "(555) 123-4567",
      stateAddress: "CA",
      dateOfService: new Date("2026-03-15T00:00:00.000Z"),
      invoiceNumber: "INV-9",
      lineItems: [],
      taxRate: 7.25,
      subtotalCents: 100,
      taxCents: 7,
      finalPriceCents: 107,
    };
    await insert([], [current]);

    const result = await migrate();

    expect(result.changes).toEqual([]);
    expect(await invoiceOf(current)).toEqual(current);
  });

  it("converts an invoice by one concern even when another is reported", async () => {
    const doc = oldInvoice({ dateOfService: "13/45/2026" });
    await insert([], [doc]);

    const result = await migrate();

    expect(reasonsFor(result, doc)).toHaveLength(1);
    expect(result.changes[0].fields).toEqual(["money"]);
    expect((await invoiceOf(doc)).dateOfService).toBe("13/45/2026");
  });
});

describe("indexes", () => {
  it("builds a blocked index on a later run, once the data allows it", async () => {
    const a = oldCustomer({ phoneNumber: "(555) 123-4567" });
    const b = oldCustomer({ phoneNumber: "555.123.4567" });
    const first = oldInvoice({ invoiceNumber: "INV-1" });
    const second = oldInvoice({ invoiceNumber: "INV-1" });
    await insert([a, b], [first, second]);

    const blocked = await migrate();
    expect(indexOf(blocked, "customers").status).toBe("blocked");
    expect(indexOf(blocked, "invoices").status).toBe("blocked");

    // The owner fixes the duplicates by hand
    await CustomerModel.collection.updateOne({ _id: b._id }, { $set: { phoneNumber: "5559990000" } });
    await InvoiceModel.collection.updateOne({ _id: second._id }, { $set: { invoiceNumber: "INV-2" } });

    const fixed = await migrate();

    expect(fixed.problems).toEqual([]);
    expect(indexOf(fixed, "customers").status).toBe("built");
    expect(indexOf(fixed, "invoices").status).toBe("built");
    expect(await CustomerModel.collection.indexExists("ownerId_1_phoneNumber_1")).toBe(true);
    expect(await InvoiceModel.collection.indexExists("ownerId_1_invoiceNumber_1")).toBe(true);
    expect(exitCodeFor(fixed)).toBe(0);
  });

  it("does not let a row without an invoiceNumber block the partial index", async () => {
    const withNumber = oldInvoice({ invoiceNumber: "INV-1" });
    const without = oldInvoice({ invoiceNumber: undefined });
    const alsoWithout = oldInvoice({ invoiceNumber: undefined });
    await insert([], [withNumber, without, alsoWithout]);

    const result = await migrate();

    expect(indexOf(result, "invoices").status).toBe("built");
    expect(result.problems).toHaveLength(2);
  });
});

describe("a dry run", () => {
  it("lists everything and writes nothing, indexes included", async () => {
    await insert(
      [oldCustomer(), oldCustomer({ phoneNumber: "555-1234" })],
      [oldInvoice({ invoiceNumber: "A", finalPrice: 1 }), oldInvoice({ invoiceNumber: "B", dateOfService: "banana" })]
    );
    const before = await snapshot();
    const lines = [];

    const result = await migrate({ dryRun: true, log: (line) => lines.push(line) });

    expect(await snapshot()).toEqual(before);
    expect(result.changes).toHaveLength(3); // the customer's phone, invoice A's money, invoice B's money
    expect(result.notices).toHaveLength(1); // invoice A: 1 -> 858.00
    expect(result.problems).toHaveLength(2); // the short phone, the unreadable date
    expect(indexOf(result, "customers").status).toBe("buildable");
    expect(indexOf(result, "invoices").status).toBe("buildable");
    expect(lines[0]).toContain("DRY RUN");
    expect(exitCodeFor(result)).toBe(1);
  });

  it("exits 0 on clean data, and reports a blocked index without building it", async () => {
    await insert([oldCustomer()], [oldInvoice()]);
    const clean = await migrate({ dryRun: true });
    expect(exitCodeFor(clean)).toBe(0);
    expect(await CustomerModel.collection.indexExists("ownerId_1_phoneNumber_1")).toBe(false);

    await insert([oldCustomer({ phoneNumber: "555 123 4567" })], []);
    const blocked = await migrate({ dryRun: true });
    expect(indexOf(blocked, "customers").status).toBe("blocked");
    expect(exitCodeFor(blocked)).toBe(1);
  });
});

describe("a second run", () => {
  it("changes nothing", async () => {
    await insert(
      [oldCustomer(), oldCustomer({ phoneNumber: "(555) 999-0000" })],
      [oldInvoice({ invoiceNumber: " A " }), oldInvoice({ invoiceNumber: "B", tableData: undefined, subtotal: 12.34 })]
    );

    const first = await migrate();
    const after = await snapshot();
    const second = await migrate();

    expect(first.changes).toHaveLength(4);
    expect(second.changes).toEqual([]);
    expect(second.notices).toEqual([]);
    expect(second.problems).toEqual([]);
    expect(second.indexes.map((i) => i.status)).toEqual(["exists", "exists"]);
    expect(await snapshot()).toEqual(after);
    expect(exitCodeFor(second)).toBe(0);
  });

  it("reports the same problems again, and changes nothing", async () => {
    const bad = oldInvoice({ dateOfService: "banana" });
    await insert([], [bad]);

    await migrate();
    const after = await snapshot();
    const second = await migrate();

    expect(second.changes).toEqual([]);
    expect(reasonsFor(second, bad)).toHaveLength(1);
    expect(await snapshot()).toEqual(after);
  });
});

describe("the report", () => {
  it("is logged line by line: counts, then each item with its _id and reason", async () => {
    const bad = oldInvoice({ dateOfService: "banana" });
    await insert([], [bad]);
    const lines = [];

    await migrate({ log: (line) => lines.push(line) });

    const text = lines.join("\n");
    expect(text).toContain("Changes: 0 users, 0 customers, 1 invoices. Notices: 0. Problems: 1.");
    expect(text).toContain(`invoices ${bad._id}: dateOfService is missing or not a real date (MM/DD/YYYY)`);
  });

  it("prints no stored value: not a phone number, an invoice number or a name", async () => {
    const lines = [];
    await insert(
      [oldCustomer({ phoneNumber: "(555) 123-4567" }), oldCustomer({ phoneNumber: "555.123.4567" })],
      [oldInvoice({ invoiceNumber: "SECRET-7" }), oldInvoice({ invoiceNumber: "SECRET-7" })]
    );

    await migrate({ log: (line) => lines.push(line) });

    const text = lines.join("\n");
    expect(text).not.toContain("1234567");
    expect(text).not.toContain("SECRET-7");
    expect(text).not.toContain("Acme");
  });
});

// An unowned customer or invoice: ownerId stored as null (undefined is stored as null by the driver)
const unowned = { ownerId: undefined };

const oldIndexes = async () => {
  await CustomerModel.collection.createIndex({ phoneNumber: 1 }, { unique: true, name: "phoneNumber_1" });
  // Named differently on purpose: the old index is found by its key pattern
  await InvoiceModel.collection.createIndex(
    { invoiceNumber: 1 },
    { unique: true, name: "legacy_invoice_number", partialFilterExpression: { invoiceNumber: { $type: "string" } } }
  );
};

const indexNames = async (Model) => (await Model.collection.indexes()).map((index) => index.name);

describe("migrate without a first user", () => {
  it("throws when ownerOid is missing or empty", async () => {
    await expect(migrateWith({})).rejects.toThrow("ownerOid");
    await expect(migrateWith({ ownerOid: "" })).rejects.toThrow("ownerOid");
    await expect(migrateWith({ ownerOid: "   " })).rejects.toThrow("ownerOid");
    await expect(migrateWith({ ownerOid: 42 })).rejects.toThrow("ownerOid");
  });
});

describe("the first user", () => {
  it("is found by its oid and not created again", async () => {
    const customer = oldCustomer({ ...unowned });
    await insert([customer], []);

    const result = await migrate();

    expect(await UserModel.countDocuments()).toBe(1);
    expect(result.changes.filter((change) => change.collection === "users")).toEqual([]);
    expect((await customerOf(customer)).ownerId).toEqual(firstUser);
  });

  it("is created in a real run when no record has the oid, and owns the unowned data", async () => {
    await UserModel.deleteMany({});
    const customer = oldCustomer({ ...unowned });
    await insert([customer], []);

    const result = await migrate();

    const users = await UserModel.collection.find({}).toArray();
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ oid: TEST_OID, createdAt: expect.any(Date), updatedAt: expect.any(Date) });
    expect(result.changes).toContainEqual({ collection: "users", _id: String(users[0]._id), fields: ["created"] });
    expect((await customerOf(customer)).ownerId).toEqual(users[0]._id);
  });

  it("is only reported in a dry run: no record is created and no placeholder is written", async () => {
    await UserModel.deleteMany({});
    await insert([oldCustomer({ ...unowned })], [oldInvoice({ ...unowned })]);
    const before = await snapshot();
    const lines = [];

    const result = await migrate({ dryRun: true, log: (line) => lines.push(line) });

    expect(await snapshot()).toEqual(before);
    expect(await UserModel.countDocuments()).toBe(0);
    expect(result.changes).toContainEqual({
      collection: "users",
      _id: "(new)",
      fields: ["would create the first user's record"],
    });
    expect(lines.join("\n")).toContain("would create the first user's record");
    expect(lines.join("\n")).not.toContain(TEST_OID);
  });
});

describe("ownership", () => {
  it("gives a record to the first user when its ownerId is missing, null, not an ObjectId or names no user", async () => {
    const missingField = oldCustomer({ phoneNumber: "5550000001" });
    delete missingField.ownerId;
    const customers = [
      missingField,
      oldCustomer({ phoneNumber: "5550000002", ownerId: null }),
      oldCustomer({ phoneNumber: "5550000003", ownerId: String(firstUser) }),
      oldCustomer({ phoneNumber: "5550000004", ownerId: newId() }),
    ];
    const missingInvoiceField = currentInvoice({ invoiceNumber: "A" });
    delete missingInvoiceField.ownerId;
    const invoices = [
      missingInvoiceField,
      currentInvoice({ invoiceNumber: "B", ownerId: null }),
      currentInvoice({ invoiceNumber: "C", ownerId: String(firstUser) }),
      currentInvoice({ invoiceNumber: "D", ownerId: newId() }),
    ];
    await insert(customers, invoices);

    const result = await migrate();

    for (const doc of customers) expect((await customerOf(doc)).ownerId).toEqual(firstUser);
    for (const doc of invoices) expect((await invoiceOf(doc)).ownerId).toEqual(firstUser);
    expect(result.changes).toHaveLength(8);
    for (const change of result.changes) expect(change.fields).toEqual(["ownerId"]);
  });

  it("leaves a record that belongs to another user with that user", async () => {
    const other = await testUserId(OTHER_OID);
    const customer = oldCustomer({ ownerId: other });
    const invoice = currentInvoice({ ownerId: other });
    await insert([customer], [invoice]);

    const result = await migrate();

    expect(result.changes).toEqual([{ collection: "customers", _id: String(customer._id), fields: ["phoneNumber"] }]);
    expect((await customerOf(customer)).ownerId).toEqual(other);
    expect((await invoiceOf(invoice)).ownerId).toEqual(other);
  });

  it("treats the same phone or invoice number under two owners as no clash", async () => {
    const other = await testUserId(OTHER_OID);
    await insert(
      [oldCustomer({ ...unowned }), oldCustomer({ ownerId: other })],
      [currentInvoice({ ...unowned, invoiceNumber: "INV-1" }), currentInvoice({ ownerId: other, invoiceNumber: "INV-1" })]
    );

    const result = await migrate();

    expect(result.problems).toEqual([]);
    expect(indexOf(result, "customers").status).toBe("built");
    expect(indexOf(result, "invoices").status).toBe("built");
    expect(exitCodeFor(result)).toBe(0);
  });

  it("reports a customer that would clash with one the first user already has, leaves it unowned and blocks the index", async () => {
    const mine = oldCustomer({ phoneNumber: "5551234567" });
    const stray = oldCustomer({ ...unowned, phoneNumber: "(555) 123-4567" });
    const fine = oldCustomer({ ...unowned, phoneNumber: "5559990000" });
    await insert([mine, stray, fine], []);

    const result = await migrate();

    expect(reasonsFor(result, stray)).toEqual([`phoneNumber is the same as customer ${mine._id} once normalized`]);
    expect((await customerOf(stray)).ownerId).toBeNull();
    expect((await customerOf(stray)).phoneNumber).toBe("(555) 123-4567");
    expect((await customerOf(fine)).ownerId).toEqual(firstUser);
    expect(indexOf(result, "customers").status).toBe("blocked");
    expect(exitCodeFor(result)).toBe(1);
  });

  it("reports an invoice that would clash with one the first user already has, leaves it unowned and blocks the index", async () => {
    const mine = currentInvoice({ invoiceNumber: "INV-1" });
    const stray = currentInvoice({ ...unowned, invoiceNumber: "INV-1 " });
    await insert([], [mine, stray]);

    const result = await migrate();

    expect(reasonsFor(result, stray)).toEqual([`invoiceNumber is the same as invoice ${mine._id} once trimmed`]);
    const stored = await invoiceOf(stray);
    expect(stored.ownerId).toBeNull();
    expect(stored.invoiceNumber).toBe("INV-1 ");
    expect(indexOf(result, "invoices").status).toBe("blocked");
    expect(exitCodeFor(result)).toBe(1);
  });
});

describe("customer ids", () => {
  const link = (overrides = {}) => currentInvoice({ customerId: undefined, ...overrides });

  it("links an invoice to the customer with the same phone number, as typed or as digits", async () => {
    const customer = oldCustomer({ ...unowned, phoneNumber: "(555) 123-4567" });
    const typed = link({ invoiceNumber: "A", phoneNumber: "555.123.4567" });
    const digits = link({ invoiceNumber: "B", phoneNumber: "5551234567" });
    await insert([customer], [typed, digits]);

    const result = await migrate();

    expect((await invoiceOf(typed)).customerId).toEqual(customer._id);
    expect((await invoiceOf(digits)).customerId).toEqual(customer._id);
    expect(result.changes.find((c) => c._id === String(typed._id)).fields).toEqual(["customerId"]);
    expect(result.notices).toEqual([]);
    expect((await invoiceOf(typed)).phoneNumber).toBe("555.123.4567"); // the invoice's copy is never rewritten
  });

  it("links, and lists a notice, when the company name differs; case and spaces do not count", async () => {
    const customer = oldCustomer({ phoneNumber: "5551234567", companyName: "Acme Plumbing" });
    const same = link({ invoiceNumber: "A", companyName: "  ACME   plumbing " });
    const differs = link({ invoiceNumber: "B", companyName: "Acme Plumbing LLC" });
    await insert([customer], [same, differs]);

    const result = await migrate();

    expect((await invoiceOf(same)).customerId).toEqual(customer._id);
    expect((await invoiceOf(differs)).customerId).toEqual(customer._id);
    expect(noticesFor(result, same)).toEqual([]);
    expect(noticesFor(result, differs)).toEqual([
      `linked to customer ${customer._id}, but the company name differs from the customer's`,
    ]);
    expect(result.problems).toEqual([]);
    expect(exitCodeFor(result)).toBe(0);
  });

  it("lists a notice and writes no id when no customer matches, or when the phone number is unusable", async () => {
    const customer = oldCustomer({ phoneNumber: "5551234567" });
    const none = link({ invoiceNumber: "A", phoneNumber: "5550000000" });
    const short = link({ invoiceNumber: "B", phoneNumber: "555-1234" });
    await insert([customer], [none, short]);

    const result = await migrate();

    for (const doc of [none, short]) {
      expect(noticesFor(result, doc)).toEqual(["no customer matches the phone number, so it keeps no customer id"]);
      expect((await invoiceOf(doc)).customerId ?? null).toBeNull();
    }
    expect(result.changes).toEqual([]);
    expect(exitCodeFor(result)).toBe(0);
  });

  it("lists a notice and writes no id when more than one customer matches", async () => {
    const a = oldCustomer({ phoneNumber: "(555) 123-4567" });
    const b = oldCustomer({ phoneNumber: "5551234567" });
    const doc = link();
    await insert([a, b], [doc]);

    const result = await migrate();

    expect(noticesFor(result, doc)).toEqual([
      "more than one customer matches the phone number, so it keeps no customer id",
    ]);
    expect((await invoiceOf(doc)).customerId ?? null).toBeNull();
  });

  it("matches an invoice only with the customers of its own owner", async () => {
    const other = await testUserId(OTHER_OID);
    const mine = oldCustomer({ phoneNumber: "5551234567" });
    const theirs = oldCustomer({ ownerId: other, phoneNumber: "5551234567" });
    const otherInvoice = link({ ownerId: other, invoiceNumber: "A" });
    const unmatched = link({ ownerId: other, invoiceNumber: "B", phoneNumber: "5550000000" });
    await insert([mine, theirs], [otherInvoice, unmatched]);

    const result = await migrate();

    expect((await invoiceOf(otherInvoice)).customerId).toEqual(theirs._id);
    expect(noticesFor(result, unmatched)).toHaveLength(1);
  });

  it("does not match an invoice with the customer of another owner", async () => {
    const other = await testUserId(OTHER_OID);
    const mine = oldCustomer({ phoneNumber: "5551234567" });
    const otherInvoice = link({ ownerId: other });
    await insert([mine], [otherInvoice]);

    const result = await migrate();

    expect(noticesFor(result, otherInvoice)).toEqual(["no customer matches the phone number, so it keeps no customer id"]);
    expect((await invoiceOf(otherInvoice)).customerId ?? null).toBeNull();
  });

  it("leaves an invoice that already has a customerId as it is", async () => {
    const customer = oldCustomer({ phoneNumber: "5551234567" });
    const elsewhere = newId();
    const doc = currentInvoice({ customerId: elsewhere });
    await insert([customer], [doc]);

    await migrate();

    expect((await invoiceOf(doc)).customerId).toEqual(elsewhere);
  });
});

describe("the old unique indexes", () => {
  it("are dropped by their key pattern once the per-owner ones exist, and a hand-made index stays", async () => {
    await oldIndexes();
    await CustomerModel.collection.createIndex({ companyName: 1 }, { name: "mine_by_name" });
    await insert([oldCustomer()], [oldInvoice()]);

    const result = await migrate();

    expect(result.indexes).toEqual([
      { collection: "customers", name: "ownerId_1_phoneNumber_1", status: "built" },
      { collection: "invoices", name: "ownerId_1_invoiceNumber_1", status: "built" },
      { collection: "customers", name: "phoneNumber_1", status: "dropped" },
      { collection: "invoices", name: "legacy_invoice_number", status: "dropped" },
    ]);
    expect(await indexNames(CustomerModel)).toEqual(expect.arrayContaining(["ownerId_1_phoneNumber_1", "mine_by_name"]));
    expect(await indexNames(CustomerModel)).not.toContain("phoneNumber_1");
    expect(await indexNames(InvoiceModel)).not.toContain("legacy_invoice_number");
    expect(exitCodeFor(result)).toBe(0);
  });

  it("are kept while the per-owner index is blocked, and dropped on a later run", async () => {
    await oldIndexes();
    const a = oldCustomer({ phoneNumber: "(555) 123-4567" });
    const b = oldCustomer({ phoneNumber: "555.123.4567" });
    await insert([a, b], []);

    const blocked = await migrate();

    expect(blocked.indexes).toContainEqual({
      collection: "customers",
      name: "phoneNumber_1",
      status: "kept",
      reason: "the per-owner index is not built yet",
    });
    expect(await indexNames(CustomerModel)).toContain("phoneNumber_1");
    expect(exitCodeFor(blocked)).toBe(1);

    await CustomerModel.collection.updateOne({ _id: b._id }, { $set: { phoneNumber: "5559990000" } });
    const fixed = await migrate();

    expect(fixed.indexes).toContainEqual({ collection: "customers", name: "phoneNumber_1", status: "dropped" });
    expect(await indexNames(CustomerModel)).not.toContain("phoneNumber_1");
    expect(exitCodeFor(fixed)).toBe(0);
  });

  it("are reported as 'would drop' in a dry run and left in place", async () => {
    await oldIndexes();
    await insert([oldCustomer()], [oldInvoice()]);
    const before = await snapshot();

    const result = await migrate({ dryRun: true });

    expect(result.indexes.filter((i) => i.status === "would drop").map((i) => i.name)).toEqual([
      "phoneNumber_1",
      "legacy_invoice_number",
    ]);
    expect(await snapshot()).toEqual(before);
    expect(exitCodeFor(result)).toBe(0);
  });
});

describe("while an old database-wide index still exists", () => {
  const changeFields = (result, doc) =>
    result.changes.filter((c) => c._id === String(doc._id)).flatMap((c) => c.fields);

  it("holds back a customer phone that would equal another owner's, so the write cannot fail, and converts it once the old index is gone", async () => {
    await oldIndexes();
    const other = await testUserId(OTHER_OID);
    const theirs = oldCustomer({ ownerId: other, phoneNumber: "5551234567" });
    const stray = oldCustomer({ ...unowned, phoneNumber: "(555) 123-4567" });
    await insert([theirs, stray], []);
    const before = await snapshot();

    const dry = await migrate({ dryRun: true });
    expect(await snapshot()).toEqual(before);
    const expected = [`phoneNumber once normalized would be the same as customer ${theirs._id}, and the old unique index is still in place; run again once it is dropped`];
    expect(reasonsFor(dry, stray)).toEqual(expected);

    const real = await migrate();

    expect(reasonsFor(real, stray)).toEqual(expected);
    expect(real.problems).toEqual(dry.problems);
    const stored = await customerOf(stray);
    expect(stored.ownerId).toEqual(firstUser);
    expect(stored.phoneNumber).toBe("(555) 123-4567");
    expect(changeFields(real, stray)).toEqual(["ownerId"]);
    expect(real.indexes).toContainEqual({ collection: "customers", name: "ownerId_1_phoneNumber_1", status: "built" });
    expect(real.indexes).toContainEqual({ collection: "customers", name: "phoneNumber_1", status: "dropped" });
    expect(exitCodeFor(real)).toBe(1);

    // Once the old index is gone the value converts, and then nothing is left to do
    const second = await migrate();
    expect(second.problems).toEqual([]);
    expect(second.changes).toEqual([{ collection: "customers", _id: String(stray._id), fields: ["phoneNumber"] }]);
    expect((await customerOf(stray)).phoneNumber).toBe("5551234567");
    expect(exitCodeFor(second)).toBe(0);
    expect((await migrate()).changes).toEqual([]);
  });

  it("holds back an invoice number that would equal another owner's, and keeps its other conversions", async () => {
    await oldIndexes();
    const other = await testUserId(OTHER_OID);
    const theirs = currentInvoice({ ownerId: other, invoiceNumber: "INV-1" });
    const stray = oldInvoice({ ...unowned, invoiceNumber: " INV-1 " });
    await insert([], [theirs, stray]);

    const dry = await migrate({ dryRun: true });
    const real = await migrate();

    const expected = [`invoiceNumber once trimmed would be the same as invoice ${theirs._id}, and the old unique index is still in place; run again once it is dropped`];
    expect(reasonsFor(dry, stray)).toEqual(expected);
    expect(reasonsFor(real, stray)).toEqual(expected);
    const stored = await invoiceOf(stray);
    expect(stored.invoiceNumber).toBe(" INV-1 ");
    expect(stored.ownerId).toEqual(firstUser);
    expect(stored.finalPriceCents).toBe(85800);
    expect(real.indexes).toContainEqual({ collection: "invoices", name: "legacy_invoice_number", status: "dropped" });

    const second = await migrate();
    expect(second.problems).toEqual([]);
    expect(changeFields(second, stray)).toEqual(["invoiceNumber"]);
    expect((await invoiceOf(stray)).invoiceNumber).toBe("INV-1");
  });

  it("holds back two values that would become equal, and a value that would equal one left as it is", async () => {
    await oldIndexes();
    const a = oldCustomer({ phoneNumber: "(555) 111-2222" });
    const b = oldCustomer({ phoneNumber: "555.111.2222", ownerId: await testUserId(OTHER_OID) });
    await insert([a, b], []);

    const result = await migrate();

    expect(reasonsFor(result, a)).toHaveLength(1);
    expect(reasonsFor(result, b)).toHaveLength(1);
    expect((await customerOf(a)).phoneNumber).toBe("(555) 111-2222");
    expect((await customerOf(b)).phoneNumber).toBe("555.111.2222");
  });

  it("does not hold anything back when no old index exists", async () => {
    const other = await testUserId(OTHER_OID);
    const theirs = oldCustomer({ ownerId: other, phoneNumber: "5551234567" });
    const stray = oldCustomer({ ...unowned, phoneNumber: "(555) 123-4567" });
    await insert([theirs, stray], []);

    const result = await migrate();

    expect(result.problems).toEqual([]);
    expect((await customerOf(stray)).phoneNumber).toBe("5551234567");
  });
});

describe("records that clash only with each other", () => {
  it("customers with different raw phones that normalize alike are both given to the first user, reported, and block the index", async () => {
    await oldIndexes();
    const a = oldCustomer({ ...unowned, phoneNumber: "(555) 123-4567" });
    const b = oldCustomer({ ...unowned, phoneNumber: "555.123.4567" });
    const invoice = currentInvoice({ customerId: undefined, phoneNumber: "5551234567" });
    await insert([a, b], [invoice]);

    const result = await migrate();

    expect((await customerOf(a)).ownerId).toEqual(firstUser);
    expect((await customerOf(b)).ownerId).toEqual(firstUser);
    expect((await customerOf(a)).phoneNumber).toBe("(555) 123-4567");
    expect(reasonsFor(result, a)).toEqual([`phoneNumber is the same as customer ${b._id} once normalized`]);
    expect(reasonsFor(result, b)).toEqual([`phoneNumber is the same as customer ${a._id} once normalized`]);
    expect(indexOf(result, "customers").status).toBe("blocked");
    expect(result.indexes).toContainEqual(expect.objectContaining({ name: "phoneNumber_1", status: "kept" }));
    expect(noticesFor(result, invoice)).toEqual(["more than one customer matches the phone number, so it keeps no customer id"]);
    expect((await invoiceOf(invoice)).customerId).toBeNull();
    expect(exitCodeFor(result)).toBe(1);
  });

  it("invoices with numbers that trim alike are both given to the first user and reported", async () => {
    const a = currentInvoice({ ...unowned, invoiceNumber: "INV-1" });
    const b = currentInvoice({ ...unowned, invoiceNumber: "INV-1 " });
    await insert([], [a, b]);

    const result = await migrate();

    expect((await invoiceOf(a)).ownerId).toEqual(firstUser);
    expect((await invoiceOf(b)).ownerId).toEqual(firstUser);
    expect(reasonsFor(result, a)).toHaveLength(1);
    expect(reasonsFor(result, b)).toHaveLength(1);
    expect(indexOf(result, "invoices").status).toBe("blocked");
  });

  it("records with the identical raw value stay unowned, as the index could not take them together", async () => {
    const a = oldCustomer({ ...unowned, phoneNumber: "(555) 123-4567" });
    const b = oldCustomer({ ...unowned, phoneNumber: "(555) 123-4567" });
    const c = oldCustomer({ ...unowned, phoneNumber: "555.123.4567" });
    const x = currentInvoice({ ...unowned, invoiceNumber: "INV-1" });
    const y = currentInvoice({ ...unowned, invoiceNumber: "INV-1" });
    await insert([a, b, c], [x, y]);

    const result = await migrate();

    expect((await customerOf(a)).ownerId).toBeNull();
    expect((await customerOf(b)).ownerId).toBeNull();
    expect((await customerOf(c)).ownerId).toEqual(firstUser);
    expect((await invoiceOf(x)).ownerId).toBeNull();
    expect((await invoiceOf(y)).ownerId).toBeNull();
    expect(reasonsFor(result, a)).toHaveLength(1);
    expect(exitCodeFor(result)).toBe(1);
  });
});

describe("a whole pre-epic database", () => {
  const seed = async () => {
    await oldIndexes();
    const customer = oldCustomer({ ...unowned, phoneNumber: "(555) 123-4567" });
    const lost = oldCustomer({ ...unowned, phoneNumber: "(555) 222-3333", companyName: "Lost Co" });
    const invoices = [
      oldInvoice({ ...unowned, customerId: undefined, invoiceNumber: "INV-1" }),
      oldInvoice({ ...unowned, customerId: undefined, invoiceNumber: "INV-2", phoneNumber: "5558887777" }),
    ];
    await insert([customer, lost], invoices);
    return { customer, invoices };
  };

  it("writes nothing in a dry run and changes nothing on a second run", async () => {
    await seed();
    await UserModel.deleteMany({});
    const before = await snapshot();

    const dry = await migrate({ dryRun: true });
    expect(await snapshot()).toEqual(before);
    expect(dry.changes.length).toBeGreaterThan(0);

    const first = await migrate();
    const after = await snapshot();
    const second = await migrate();

    expect(first.changes.length).toBe(dry.changes.length);
    expect(second.changes).toEqual([]);
    expect(second.problems).toEqual([]);
    expect(second.indexes.map((i) => i.status)).toEqual(["exists", "exists"]);
    // The invoice nobody matches is noticed again; that is all
    expect(second.notices).toHaveLength(1);
    expect(await snapshot()).toEqual(after);
    expect(exitCodeFor(second)).toBe(0);
  });

  it("shows every old record to the first user through the API, and none to a second user", async () => {
    const { customer, invoices } = await seed();
    await migrate();

    const mine = await request(app).get("/api/v2/customers");
    const myInvoices = await request(app).get("/api/v2/invoices");
    const outsider = await authHeader({ oid: OTHER_OID });
    const theirCustomers = await plainRequest(app).get("/api/v2/customers").set("Authorization", outsider);
    const theirInvoices = await plainRequest(app).get("/api/v2/invoices").set("Authorization", outsider);

    expect(mine.body.data).toHaveLength(2);
    expect(myInvoices.body.data).toHaveLength(2);
    expect(theirCustomers.body.data).toEqual([]);
    expect(theirInvoices.body.data).toEqual([]);

    const linked = await request(app).get(`/api/v2/invoices?customerId=${customer._id}`);
    expect(linked.body.data.map((invoice) => invoice._id)).toEqual([String(invoices[0]._id)]);

    // The old unique indexes are gone: a second user can save a phone number the first user has
    const created = await plainRequest(app)
      .post("/api/v2/customers")
      .set("Authorization", outsider)
      .send({ companyName: "Same Phone Inc", phoneNumber: "5551234567", stateAddress: "CA" });
    expect(created.status).toBe(201);

    // ... and an invoice number the first user has (on a customer of their own)
    const invoice = await plainRequest(app)
      .post("/api/v2/invoices")
      .set("Authorization", outsider)
      .send({
        customerId: created.body.data._id,
        companyName: "Same Phone Inc",
        phoneNumber: "5551234567",
        stateAddress: "CA",
        dateOfService: "2026-03-15",
        invoiceNumber: "INV-1",
        jobDescription: "Replace water heater",
        lineItems: [{ description: "Water heater", quantity: 1, unitPriceCents: 80000 }],
      });
    expect(invoice.status).toBe(201);
  });
});

describe("the report and the oid", () => {
  it("prints neither the oid nor a company name", async () => {
    await UserModel.deleteMany({});
    await insert(
      [oldCustomer({ ...unowned })],
      [oldInvoice({ ...unowned, customerId: undefined, companyName: "Different Name LLC" })]
    );
    const lines = [];

    await migrate({ log: (line) => lines.push(line) });

    const text = lines.join("\n");
    expect(text).toContain("users");
    expect(text).not.toContain(TEST_OID);
    expect(text).not.toContain("Acme");
    expect(text).not.toContain("Different Name");
  });
});

describe("describeTarget", () => {
  it("names the host and database, never the credentials", () => {
    const text = describeTarget("mongodb+srv://some-user:some-secret@cluster0.example.mongodb.net/invoices?retryWrites=true");

    expect(text).toBe("host cluster0.example.mongodb.net, database invoices");
    expect(text).not.toContain("some-user");
    expect(text).not.toContain("some-secret");
  });

  it("handles a local URL, several hosts, and an address it cannot read", () => {
    expect(describeTarget("mongodb://127.0.0.1:27017/API-test")).toBe("host 127.0.0.1:27017, database API-test");
    expect(describeTarget("mongodb://u:p@a:1,b:2/db")).toBe("host a:1,b:2, database db");
    expect(describeTarget("not a url")).not.toContain("not a url");
  });
});
