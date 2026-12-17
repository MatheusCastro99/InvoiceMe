/**
 * Business Model
 * A user's business profile (ADR-015): the details the invoice PDF prints at the top. One per user: the
 * unique index on `ownerId` is what keeps it one, so the controller upserts by owner instead of
 * checking first. server.js builds the index before the API takes requests (BusinessModel.init()).
 * API v2.4+ (invoiceLayout: v2.6)
 */

const mongoose = require("mongoose");
const { normalizePhoneNumber } = require("../utils/validators");
const { PAYMENT_METHODS, INVOICE_LAYOUTS } = require("../utils/constants");

const businessSchema = mongoose.Schema(
  {
    // The user this profile belongs to (ADR-015). Set from req.user.id, never from the request body.
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
      unique: true,
    },

    businessName: {
      type: String,
      required: [true, "please enter the business name"],
    },

    phoneNumber: {
      type: String,
      required: [true, "please enter the phone number"],
      set: normalizePhoneNumber,
    },

    email: { type: String, default: "" },
    streetAddress: { type: String, default: "" },
    cityAddress: { type: String, default: "" },
    stateAddress: { type: String, default: "" },
    zipAddress: { type: String, default: "" },

    // Labels from PAYMENT_METHODS, kept in the order the user ticked them; the PDF prints them in list order
    paymentMethods: {
      type: [{ type: String, enum: PAYMENT_METHODS }],
      default: [],
    },

    // The PDF layout every invoice uses; Mongoose also fills the default into a profile saved before v2.6 when it is read
    invoiceLayout: {
      type: String,
      enum: INVOICE_LAYOUTS,
      default: INVOICE_LAYOUTS[0],
    },
  },
  {
    timestamps: true,
  }
);

const BusinessModel = mongoose.model("Business", businessSchema);

module.exports = BusinessModel;
