/**
 * v2 data migration (#141, #186)
 * Converts a database written before API v2.0 to the v2 shapes: phone numbers as 10 digits,
 * dateOfService as a Date at UTC midnight, invoiceNumber trimmed, and money as integer cents
 * (lineItems, subtotalCents, taxCents, finalPriceCents). It also gives every unowned customer and invoice
 * to the first user (ADR-015), links each invoice that has no customerId to the one customer of the same
 * owner with the same phone number (ADR-008), builds the per-owner unique indexes and then drops the old
 * database-wide ones.
 *
 * Run it with `npm run migrate:v2 [-- --dry-run]`, with MIGRATION_OWNER_OID set to the first user's Entra
 * oid (the procedure is in Docs/README.md).
 * It reads and writes the raw collections: Mongoose would cast an old row and drop what the schema no
 * longer has. A record it cannot convert is left untouched and reported (_id and reason); nothing is ever
 * deleted or merged. A second run changes nothing, except converting a value the first run held back while
 * the old index existed. The report prints _ids and reasons only.
 * migrate() uses the connected mongoose; only the command line connects (see main()).
 * API v2.0+
 */

const path = require("path");
const mongoose = require("mongoose");
const CustomerModel = require("../models/customerModel");
const InvoiceModel = require("../models/invoiceModel");
const UserModel = require("../models/userModel");
const { ValidationError } = require("../utils/errors");
const { STATE_TAX_RATES } = require("../utils/constants");
const { computeInvoiceTotals } = require("../utils/money");
const {
  normalizePhoneNumber,
  validateDateOfService,
  isValidQuantity,
  isValidTaxRate,
  isKnownState,
} = require("../utils/validators");

const OLD_DATE = /^(\d{2})\/?(\d{2})\/?(\d{4})$/;
const OLD_PRICE = /^\d+(\.\d{1,2})?$/;
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

const isBlank = (value) =>
  value === undefined || value === null || (typeof value === "string" && value.trim() === "");

const dollars = (cents) => `$${(cents / 100).toFixed(2)}`;

// A price as written in the old rows ("19.99", "5", or a number) as whole cents, by splitting the text:
// no float math. Returns null when it is not a price with at most 2 decimals or does not fit a safe integer.
const priceToCents = (value) => {
  const text = typeof value === "number" ? String(value) : value;
  if (typeof text !== "string" || !OLD_PRICE.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  return cents > MAX_SAFE ? null : Number(cents);
};

// Collects what a run found. Each item is { collection, _id, reason } (a change lists its fields).
const createResult = () => ({ changes: [], notices: [], problems: [], indexes: [] });

const idOf = (doc) => String(doc._id);

const others = (group, doc) =>
  group
    .filter((member) => member !== doc)
    .map(idOf)
    .join(", ");

// Who owns a record once this run is done. The first user gets every unowned record (ADR-015): one whose ownerId
// is missing, null, not an ObjectId, or names no record in `users`. A record of any other user keeps its owner.
const createOwnership = (firstUserId, userIds) => {
  const isUnowned = (doc) => !(doc.ownerId && doc.ownerId._bsontype === "ObjectId") || !userIds.has(String(doc.ownerId));
  return { isUnowned, finalOwner: (doc) => (isUnowned(doc) ? String(firstUserId) : String(doc.ownerId)) };
};

// What a unique index sees: an owner and a value, so the same value under two owners is no duplicate
const indexKey = (owner, value) => JSON.stringify([owner, value === undefined ? null : value]);

const hasDuplicates = (keys) => new Set(keys).size < keys.length;

const TEN_DIGITS = /^\d{10}$/;

// While the old database-wide unique index exists, a write that gives a record the value another record stores
// (under any owner) fails with error 11000. So a value change that would do that is reported and held back: the
// record keeps its value for now, its other concerns still convert, and a later run (once the old index is
// dropped) converts the value. `proposed` maps each record to the value this run would write; held-back ones leave it.
const holdBackClashes = (docs, field, proposed, collection, noun, how, result) => {
  const stored = (doc) => proposed.get(doc) ?? doc[field];
  const byValue = new Map();
  for (const doc of docs) {
    if (typeof doc[field] !== "string") continue;
    const value = stored(doc);
    if (!byValue.has(value)) byValue.set(value, []);
    byValue.get(value).push(doc);
  }
  for (const doc of [...proposed.keys()]) {
    const clash = byValue.get(proposed.get(doc)).filter((other) => other !== doc);
    if (clash.length === 0) continue;
    result.problems.push({
      collection,
      _id: idOf(doc),
      reason: `${field} once ${how} would be the same as ${noun} ${clash.map(idOf).join(", ")}, and the old unique index is still in place; run again once it is dropped`,
    });
    proposed.delete(doc);
  }
};

// Whether a record of a clash group (same final owner, same value) stays unowned: only when the group holds a
// record the first user already owns, or another member stores the identical raw value (moving both could break an
// existing per-owner index). Any other unowned member goes to the first user, and the clash is still reported.
const staysUnowned = (doc, group, ownership, field) =>
  ownership.isUnowned(doc) &&
  (group.some((member) => !ownership.isUnowned(member)) ||
    group.some((member) => member !== doc && member[field] === doc[field]));

// Customers: phone numbers as digits, and the first user as owner. A customer whose (owner, phone) is shared is
// reported and left as it is (see staysUnowned for who keeps no owner). Returns the writes, the (owner, phone) key
// of every customer (what the unique index will see), and the customers an invoice can be linked to.
const planCustomers = (customers, ownership, firstUserId, oldIndexExists, result) => {
  const newPhones = new Map();
  const finals = new Map(customers.map((doc) => [doc, doc.phoneNumber]));
  const unowned = new Set();
  const groups = new Map();

  for (const doc of customers) {
    if (typeof doc.phoneNumber !== "string") {
      result.problems.push({ collection: "customers", _id: idOf(doc), reason: "phoneNumber is missing or not text" });
      continue;
    }
    const digits = normalizePhoneNumber(doc.phoneNumber);
    if (!TEN_DIGITS.test(digits)) {
      result.problems.push({
        collection: "customers",
        _id: idOf(doc),
        reason: "phoneNumber is not 10 digits once normalized",
      });
      continue;
    }
    const groupKey = indexKey(ownership.finalOwner(doc), digits);
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    groups.get(groupKey).push({ doc, digits });
  }

  for (const members of groups.values()) {
    const group = members.map((member) => member.doc);
    if (group.length > 1) {
      for (const { doc, digits } of members) {
        finals.set(doc, digits); // left as it is, but the index cannot be built on these
        if (staysUnowned(doc, group, ownership, "phoneNumber")) unowned.add(doc);
        result.problems.push({
          collection: "customers",
          _id: idOf(doc),
          reason: `phoneNumber is the same as customer ${others(group, doc)} once normalized`,
        });
      }
      continue;
    }
    const [{ doc, digits }] = members;
    if (doc.phoneNumber !== digits) {
      newPhones.set(doc, digits);
      finals.set(doc, digits);
    }
  }

  if (oldIndexExists) holdBackClashes(customers, "phoneNumber", newPhones, "customers", "customer", "normalized", result);

  const ops = [];
  const linkable = [];
  for (const doc of customers) {
    const $set = {};
    const fields = [];
    const leftUnowned = unowned.has(doc);
    if (ownership.isUnowned(doc) && !leftUnowned) {
      $set.ownerId = firstUserId;
      fields.push("ownerId");
    }
    if (newPhones.has(doc)) {
      $set.phoneNumber = newPhones.get(doc);
      fields.push("phoneNumber");
    }
    if (fields.length > 0) {
      ops.push({ updateOne: { filter: { _id: doc._id }, update: { $set } } });
      result.changes.push({ collection: "customers", _id: idOf(doc), fields });
    }
    const phone = finals.get(doc);
    if (!leftUnowned && typeof phone === "string" && TEN_DIGITS.test(phone)) {
      linkable.push({ _id: doc._id, owner: ownership.finalOwner(doc), phone, companyName: doc.companyName });
    }
  }

  return {
    ops,
    indexKeys: customers.map((doc) => indexKey(ownership.finalOwner(doc), finals.get(doc))),
    linkable,
  };
};

// Invoices, invoiceNumber: trimmed, unless equal numbers of one owner remain (those are reported and left; see
// staysUnowned for who keeps no owner). Returns each invoice's new number (when it changes), the invoices that stay
// unowned, and the (owner, number) key of every invoice that has a number (what the partial unique index will see).
const planInvoiceNumbers = (invoices, ownership, oldIndexExists, result) => {
  const newNumbers = new Map();
  const finals = new Map();
  const unowned = new Set();
  const groups = new Map();

  for (const doc of invoices) {
    if (typeof doc.invoiceNumber !== "string") {
      result.problems.push({ collection: "invoices", _id: idOf(doc), reason: "invoiceNumber is missing or not text" });
      continue;
    }
    finals.set(doc, doc.invoiceNumber);
    const trimmed = doc.invoiceNumber.trim();
    if (trimmed === "") {
      result.problems.push({ collection: "invoices", _id: idOf(doc), reason: "invoiceNumber is empty" });
      continue;
    }
    const groupKey = indexKey(ownership.finalOwner(doc), trimmed);
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    groups.get(groupKey).push({ doc, trimmed });
  }

  for (const members of groups.values()) {
    const group = members.map((member) => member.doc);
    if (group.length > 1) {
      for (const { doc, trimmed } of members) {
        finals.set(doc, trimmed); // left as it is, but the index cannot be built on these
        if (staysUnowned(doc, group, ownership, "invoiceNumber")) unowned.add(doc);
        result.problems.push({
          collection: "invoices",
          _id: idOf(doc),
          reason: `invoiceNumber is the same as invoice ${others(group, doc)}${
            group.some((member) => member.invoiceNumber !== trimmed) ? " once trimmed" : ""
          }`,
        });
      }
      continue;
    }
    const [{ doc, trimmed }] = members;
    if (doc.invoiceNumber !== trimmed) {
      newNumbers.set(doc, trimmed);
      finals.set(doc, trimmed);
    }
  }

  if (oldIndexExists) holdBackClashes(invoices, "invoiceNumber", newNumbers, "invoices", "invoice", "trimmed", result);

  return {
    newNumbers,
    unowned,
    indexKeys: [...finals].map(([doc, value]) => indexKey(ownership.finalOwner(doc), value)),
  };
};

// dateOfService: an old MM/DD/YYYY string (the old pattern also let MMDDYYYY through) as a UTC midnight Date.
// Returns { value } to write, {} to leave it, or { problem }.
const planDate = (doc) => {
  const stored = doc.dateOfService;
  if (stored instanceof Date) return {};
  const match = typeof stored === "string" ? OLD_DATE.exec(stored) : null;
  if (match) {
    const [, month, day, year] = match;
    if (validateDateOfService(`${year}-${month}-${day}`)) {
      return { value: new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))) };
    }
  }
  return { problem: "dateOfService is missing or not a real date (MM/DD/YYYY)" };
};

// The old tableData rows as v2 line items. Returns { lines } or { problem }.
const planLines = (tableData) => {
  if (tableData === undefined || tableData === null) return { lines: [] };
  if (!Array.isArray(tableData)) return { problem: "tableData is not a list" };

  const lines = [];
  const problems = [];
  tableData.forEach((row, index) => {
    const label = `line ${index + 1}`;
    if (row === null || typeof row !== "object") {
      problems.push(`${label} is not a row`);
      return;
    }
    if (isBlank(row.description) && isBlank(row.price)) return; // an empty row the page left behind

    if (typeof row.description !== "string" || row.description.trim() === "") {
      problems.push(`${label} has no description`);
      return;
    }
    const quantity = typeof row.quantity === "string" || typeof row.quantity === "number" ? Number(row.quantity) : NaN;
    if (!isValidQuantity(quantity)) {
      problems.push(`${label} has an invalid quantity`);
      return;
    }
    const unitPriceCents = priceToCents(row.price);
    if (unitPriceCents === null) {
      problems.push(`${label} has an invalid price`);
      return;
    }
    lines.push({ description: row.description.trim(), quantity, unitPriceCents });
  });

  return problems.length > 0 ? { problem: problems.join("; ") } : { lines };
};

// The money fields: the rows (or the stored subtotal) recomputed by today's rules (ADR-004, ADR-012).
// Returns { set, unset, notice } or { problem } or {} when the invoice is already in cents.
const planMoney = (doc) => {
  const hasOldFields = doc.finalPrice !== undefined || doc.subtotal !== undefined || doc.tableData !== undefined;
  if (!hasOldFields && doc.finalPriceCents !== undefined && doc.finalPriceCents !== null) return {};

  let taxRate = null;
  if (isValidTaxRate(doc.taxRate)) taxRate = doc.taxRate;
  else if (isKnownState(doc.stateAddress)) taxRate = STATE_TAX_RATES[doc.stateAddress];
  if (taxRate === null) {
    return { problem: "no valid taxRate, and stateAddress is missing or not a known state" };
  }

  const { lines, problem } = planLines(doc.tableData);
  if (problem) return { problem };

  let subtotalCents;
  if (lines.length === 0) {
    const subtotal = doc.subtotal;
    subtotalCents = typeof subtotal === "number" && Number.isFinite(subtotal) && subtotal >= 0 ? Math.round(subtotal * 100) : NaN;
    if (!Number.isSafeInteger(subtotalCents)) {
      return { problem: "no lines, and no usable subtotal" };
    }
  }

  let totals;
  try {
    totals = computeInvoiceTotals({ lineItems: lines, subtotalCents, taxRate });
  } catch (error) {
    if (error instanceof ValidationError) return { problem: error.message };
    throw error;
  }

  const oldFinal = doc.finalPrice;
  let notice = null;
  if (typeof oldFinal === "number" && Number.isFinite(oldFinal)) {
    const oldCents = Math.round(oldFinal * 100);
    if (oldCents !== totals.finalPriceCents) {
      notice = `final price changes from ${dollars(oldCents)} to ${dollars(totals.finalPriceCents)}`;
    }
  } else {
    notice = `no stored final price; it is now ${dollars(totals.finalPriceCents)}`;
  }

  return {
    set: {
      lineItems: totals.lineItems,
      subtotalCents: totals.subtotalCents,
      taxCents: totals.taxCents,
      finalPriceCents: totals.finalPriceCents,
      taxRate,
    },
    unset: { finalPrice: "", subtotal: "", tableData: "" },
    notice,
  };
};

// A company name compared the way a person would: trimmed, repeated spaces and case ignored
const sameName = (a, b) => {
  const plain = (name) => (typeof name === "string" ? name.trim().replace(/\s+/g, " ").toLowerCase() : null);
  return plain(a) !== null && plain(a) === plain(b);
};

// The customer an invoice with no customerId belongs to (ADR-008): the one customer of its owner with the same
// 10-digit phone number. A company name that differs still links, and is noticed; no match, or two, is noticed.
const planCustomerLink = (doc, owner, linkable, result) => {
  const digits = typeof doc.phoneNumber === "string" ? normalizePhoneNumber(doc.phoneNumber) : null;
  const matches = linkable.filter((customer) => customer.owner === owner && customer.phone === digits);
  const notice = (reason) => {
    result.notices.push({ collection: "invoices", _id: idOf(doc), reason });
  };
  if (matches.length === 0) {
    notice("no customer matches the phone number, so it keeps no customer id");
    return null;
  }
  if (matches.length > 1) {
    notice("more than one customer matches the phone number, so it keeps no customer id");
    return null;
  }
  const [customer] = matches;
  if (!sameName(doc.companyName, customer.companyName)) {
    notice(`linked to customer ${customer._id}, but the company name differs from the customer's`);
  }
  return customer._id;
};

const planInvoices = (invoices, ownership, firstUserId, linkable, oldIndexExists, result) => {
  const { newNumbers, unowned, indexKeys } = planInvoiceNumbers(invoices, ownership, oldIndexExists, result);
  const ops = [];

  for (const doc of invoices) {
    const $set = {};
    const $unset = {};
    const fields = [];
    const id = idOf(doc);
    const leftUnowned = unowned.has(doc);

    if (ownership.isUnowned(doc) && !leftUnowned) {
      $set.ownerId = firstUserId;
      fields.push("ownerId");
    }

    const date = planDate(doc);
    if (date.problem) result.problems.push({ collection: "invoices", _id: id, reason: date.problem });
    else if (date.value) {
      $set.dateOfService = date.value;
      fields.push("dateOfService");
    }

    if (newNumbers.has(doc)) {
      $set.invoiceNumber = newNumbers.get(doc);
      fields.push("invoiceNumber");
    }

    const money = planMoney(doc);
    if (money.problem) result.problems.push({ collection: "invoices", _id: id, reason: money.problem });
    else if (money.set) {
      Object.assign($set, money.set);
      Object.assign($unset, money.unset);
      fields.push("money");
      if (money.notice) result.notices.push({ collection: "invoices", _id: id, reason: money.notice });
    }

    if (doc.customerId === undefined || doc.customerId === null) {
      if (!leftUnowned) {
        const customerId = planCustomerLink(doc, ownership.finalOwner(doc), linkable, result);
        if (customerId) {
          $set.customerId = customerId;
          fields.push("customerId");
        }
      }
    }

    if (fields.length > 0) {
      const update = { $set };
      if (Object.keys($unset).length > 0) update.$unset = $unset;
      ops.push({ updateOne: { filter: { _id: doc._id }, update } });
      result.changes.push({ collection: "invoices", _id: id, fields });
    }
  }

  return { ops, indexKeys };
};

// listIndexes fails on a collection that does not exist yet (error 26): then there is no index
const indexExists = async (Model, name) => {
  try {
    return await Model.collection.indexExists(name);
  } catch (error) {
    if (error.code === 26) return false;
    throw error;
  }
};

// Builds (or, in a dry run, only checks that it can build) one model's unique index. An index that is
// blocked by duplicates is reported and not built.
const planIndex = async (Model, collection, name, blocked, dryRun) => {
  const entry = { collection, name };
  if (await indexExists(Model, name)) return { ...entry, status: "exists" };
  if (blocked) return { ...entry, status: "blocked", reason: "duplicates remain (see the problems)" };
  if (dryRun) return { ...entry, status: "buildable" };
  try {
    await Model.createIndexes();
    return { ...entry, status: "built" };
  } catch (error) {
    // The driver's message can quote a stored value, so only its code is reported
    return { ...entry, status: "failed", reason: `the database refused it (error ${error.code ?? error.name})` };
  }
};

// The old database-wide unique index of a collection (before #183), found by its key pattern whatever its name
const findOldIndex = async (Model, key) => {
  let indexes;
  try {
    indexes = await Model.collection.indexes();
  } catch (error) {
    if (error.code === 26) return null;
    throw error;
  }
  return indexes.find((index) => index.unique && JSON.stringify(index.key) === JSON.stringify(key)) ?? null;
};

// Drops the old index, but only once the per-owner one exists (or, in a dry run, can be built): a failed build
// must not leave the collection without uniqueness. Returns null when there is no old index.
const planOldIndexDrop = async (Model, collection, old, perOwner, dryRun) => {
  if (!old) return null;
  const entry = { collection, name: old.name };
  if (!["exists", "built", "buildable"].includes(perOwner.status)) {
    return { ...entry, status: "kept", reason: "the per-owner index is not built yet" };
  }
  if (dryRun) return { ...entry, status: "would drop" };
  try {
    await Model.collection.dropIndex(old.name);
    return { ...entry, status: "dropped" };
  } catch (error) {
    return { ...entry, status: "failed", reason: `the database refused it (error ${error.code ?? error.name})` };
  }
};

const readableReport = (result, dryRun) => {
  const lines = [];
  const count = (items, collection) => items.filter((item) => item.collection === collection).length;
  lines.push(dryRun ? "v2 migration, DRY RUN: nothing is written." : "v2 migration.");
  lines.push("It converts the v2 formats, gives unowned records to the first user, links invoices to customers and swaps the unique indexes.");
  lines.push(
    `Changes: ${count(result.changes, "users")} users, ${count(result.changes, "customers")} customers, ${count(result.changes, "invoices")} invoices.` +
      ` Notices: ${result.notices.length}. Problems: ${result.problems.length}.`
  );
  const section = (title, items, text) => {
    if (items.length === 0) return;
    lines.push("", `${title}:`);
    for (const item of items) lines.push(`  ${text(item)}`);
  };
  section("Changes", result.changes, (c) => `${c.collection} ${c._id}: ${c.fields.join(", ")}`);
  section("Notices", result.notices, (n) => `${n.collection} ${n._id}: ${n.reason}`);
  section("Problems (left untouched)", result.problems, (p) => `${p.collection} ${p._id}: ${p.reason}`);
  section("Indexes", result.indexes, (i) => `${i.collection} ${i.name}: ${i.status}${i.reason ? ` - ${i.reason}` : ""}`);
  return lines;
};

// The first user's id: the existing record for the oid, or a new one (in a dry run only a placeholder)
const findOrCreateFirstUser = async (users, ownerOid, dryRun, result) => {
  const existing = users.find((user) => user.oid === ownerOid);
  if (existing) return existing._id;
  if (dryRun) {
    result.changes.push({ collection: "users", _id: "(new)", fields: ["would create the first user's record"] });
    return new mongoose.Types.ObjectId();
  }
  // An upsert, like userMiddleware's, so a sign-in arriving meanwhile leaves one record
  const now = new Date();
  const user = await UserModel.collection.findOneAndUpdate(
    { oid: ownerOid },
    { $setOnInsert: { oid: ownerOid, createdAt: now, updatedAt: now } },
    { upsert: true, returnDocument: "after" }
  );
  result.changes.push({ collection: "users", _id: idOf(user), fields: ["created"] });
  return user._id;
};

/**
 * Converts the connected database. Writes nothing when dryRun is true (the user record and the indexes included).
 * @param {{ dryRun?: boolean, ownerOid: string, log?: (line: string) => void }} options ownerOid is the first
 *   user's Entra oid; it is never printed
 * @returns {Promise<{ changes: object[], notices: object[], problems: object[], indexes: object[] }>}
 */
const migrate = async ({ dryRun = false, ownerOid, log = () => {} } = {}) => {
  if (typeof ownerOid !== "string" || ownerOid.trim() === "") {
    throw new Error("migrate() needs ownerOid: the first user's Entra oid");
  }
  const result = createResult();

  const users = await UserModel.collection.find({}, { projection: { oid: 1 } }).toArray();
  const firstUserId = await findOrCreateFirstUser(users, ownerOid, dryRun, result);
  const ownership = createOwnership(firstUserId, new Set(users.map(idOf)));

  const customers = await CustomerModel.collection.find({}).toArray();
  const invoices = await InvoiceModel.collection.find({}).toArray();

  // Found before planning: while an old index exists, the values written below must not clash across owners
  const oldCustomerIndex = await findOldIndex(CustomerModel, { phoneNumber: 1 });
  const oldInvoiceIndex = await findOldIndex(InvoiceModel, { invoiceNumber: 1 });

  const customerPlan = planCustomers(customers, ownership, firstUserId, Boolean(oldCustomerIndex), result);
  const invoicePlan = planInvoices(invoices, ownership, firstUserId, customerPlan.linkable, Boolean(oldInvoiceIndex), result);

  if (!dryRun) {
    if (customerPlan.ops.length > 0) await CustomerModel.collection.bulkWrite(customerPlan.ops, { ordered: false });
    if (invoicePlan.ops.length > 0) await InvoiceModel.collection.bulkWrite(invoicePlan.ops, { ordered: false });
  }

  const customerIndex = await planIndex(CustomerModel, "customers", "ownerId_1_phoneNumber_1", hasDuplicates(customerPlan.indexKeys), dryRun);
  const invoiceIndex = await planIndex(InvoiceModel, "invoices", "ownerId_1_invoiceNumber_1", hasDuplicates(invoicePlan.indexKeys), dryRun);
  result.indexes.push(customerIndex, invoiceIndex);

  const oldIndexes = [
    await planOldIndexDrop(CustomerModel, "customers", oldCustomerIndex, customerIndex, dryRun),
    await planOldIndexDrop(InvoiceModel, "invoices", oldInvoiceIndex, invoiceIndex, dryRun),
  ];
  result.indexes.push(...oldIndexes.filter(Boolean));

  for (const line of readableReport(result, dryRun)) log(line);
  return result;
};

// 0 only when nothing is reported and the per-owner indexes are built (or, in a dry run, buildable) and no old
// index is left behind. Notices don't count.
const exitCodeFor = (result) => {
  const ready = ["exists", "built", "buildable", "dropped", "would drop"];
  const indexesReady = result.indexes.every((index) => ready.includes(index.status));
  return result.problems.length === 0 && indexesReady ? 0 : 1;
};

// "host and database" of a MongoDB URL, never its credentials
const describeTarget = (url) => {
  const match = /^mongodb(?:\+srv)?:\/\/(?:[^/]*@)?([^/?]+)(?:\/([^?]*))?/.exec(url);
  if (!match) return "an address in MONGO_URL that could not be read";
  return `host ${match[1]}, database ${match[2] || "(none: the driver's default)"}`;
};

// An error's name, plus its code when it has one; never its message, which can quote a stored value or the URL
const errorLabel = (error) => (error.code === undefined ? error.name : `${error.name}, error ${error.code}`);

const main = async (argv) => {
  const args = argv.slice(2);
  const unknown = args.filter((arg) => arg !== "--dry-run");
  if (unknown.length > 0) {
    console.error("Usage: npm run migrate:v2 [-- --dry-run]");
    return 1;
  }
  // `npm run migrate:v2 --dry-run` (no `--`) is eaten by npm: it passes no argument and sets this variable instead
  const dryRun = args.includes("--dry-run") || process.env.npm_config_dry_run === "true";

  require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });
  const url = process.env.MONGO_URL;
  if (!url) {
    console.error("MONGO_URL is not set. The migration needs the database named explicitly, so it will not run.");
    return 1;
  }

  const ownerOid = (process.env.MIGRATION_OWNER_OID || "").trim();
  if (!ownerOid) {
    console.error(
      "MIGRATION_OWNER_OID is not set. The migration must name the first user (the Entra oid of the user who gets the existing data), so it will not run. The procedure is in Docs/README.md."
    );
    return 1;
  }

  console.log(`Target: ${describeTarget(url)}`);
  try {
    // autoIndex and autoCreate off: Mongoose would otherwise build the indexes, and create any missing
    // collection, itself on connect, even in a dry run
    await mongoose.connect(url, { autoIndex: false, autoCreate: false });
  } catch (error) {
    console.error(`Could not connect to the database (${errorLabel(error)}). Check MONGO_URL.`);
    return 1;
  }

  try {
    const result = await migrate({ dryRun, ownerOid, log: console.log });
    return exitCodeFor(result);
  } catch (error) {
    console.error(`The migration stopped (${errorLabel(error)}). The database may be partly converted: run it again.`);
    return 1;
  } finally {
    await mongoose.disconnect();
  }
};

if (require.main === module) {
  main(process.argv).then((code) => {
    process.exitCode = code;
  });
}

module.exports = { migrate, exitCodeFor, describeTarget };
