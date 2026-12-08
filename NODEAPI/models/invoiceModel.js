const mongoose = require("mongoose");

// Money is stored as integer cents (ADR-012). Rows from before v1.26 keep finalPrice, subtotal and tableData
// (dollars) as raw fields until `npm run migrate:v2` converts them (Docs/README.md); they are not part of this schema.
const isCents = {
  validator: Number.isSafeInteger,
  message: "{PATH} must be a whole number of cents",
};

const lineItemSchema = new mongoose.Schema(
  {
    description: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0 },
    unitPriceCents: { type: Number, required: true, min: 0, validate: isCents },
    lineTotalCents: { type: Number, required: true, min: 0, validate: isCents },
  },
  { _id: false }
);

const invoiceSchema = mongoose.Schema(
  {
    // The user this record belongs to (ADR-015). Set by the controllers from req.user.id, never from the request body.
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    // The customer this invoice was made for (ADR-008, #184). Used only to find a customer's invoices; the fields
    // below are the copy taken when the invoice was saved. Not schema-required: invoices from before #184 have no id
    // (`npm run migrate:v2` gives them one where a customer matches), and the validator requires it on every new invoice.
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      immutable: true,
    },

    companyName: {
      type: String,
      required: [true, "Please enter Customer Name"],
    },

    phoneNumber: {
      type: String,
      required: [true, "please enter the phone number"],
    },

    companyEmail: {
      type: String,
      required: false,
    },

    streetAddress: {
      type: String,
      required: false,
    },

    cityAddress: {
      type: String,
      required: false,
    },

    stateAddress: {
      type: String,
      required: false,
    },

    zipAddress: {
      type: String,
      required: false,
    },

    dateOfService: {
      type: Date,
      required: [true, "Please enter Date"],
    },

    invoiceNumber: {
      type: String,
      required: [true, "Please enter Invoice Number"],
      trim: true,
    },

    jobDescription: {
      type: String,
      required: false,
    },

    lineItems: {
      type: [lineItemSchema],
      default: [],
    },

    // The tax rate used, as a percentage (7.25); the server sets it from the state
    taxRate: {
      type: Number,
      required: [true, "Please enter Tax Rate"],
    },

    subtotalCents: {
      type: Number,
      required: [true, "Please enter Subtotal"],
      min: 0,
      validate: isCents,
    },

    taxCents: {
      type: Number,
      required: [true, "Please enter Tax"],
      min: 0,
      validate: isCents,
    },

    finalPriceCents: {
      type: Number,
      required: [true, "Please enter Final Price"],
      min: 0,
      validate: isCents,
    },
  },
  {
    timestamps: true,
    toJSON: {
      // dateOfService is stored at UTC midnight and answered as YYYY-MM-DD.
      // A value that is not a valid Date (an old row) is left as it is: toISOString() would throw.
      transform: (doc, ret) => {
        const date = ret.dateOfService;
        if (date instanceof Date && !Number.isNaN(date.getTime())) {
          ret.dateOfService = date.toISOString().slice(0, 10);
        }
        return ret;
      },
    },
  }
);

// Unique invoice numbers within one user's invoices (ADR-015). The index is partial so old rows without a number
// don't collide with each other, and it leads with ownerId so it also serves the owner-only list query.
// server.js builds it before the API takes requests (InvoiceModel.init()).
invoiceSchema.index(
  { ownerId: 1, invoiceNumber: 1 },
  { unique: true, partialFilterExpression: { invoiceNumber: { $type: "string" } } }
);

// Lists one customer's invoices (GET /invoices?customerId=); leads with ownerId like the index above.
invoiceSchema.index({ ownerId: 1, customerId: 1 });

const InvoiceModel = mongoose.model("Invoice", invoiceSchema);

module.exports = InvoiceModel;
