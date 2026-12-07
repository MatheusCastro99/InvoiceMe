const mongoose = require("mongoose");
const { normalizePhoneNumber } = require("../utils/validators");

const customerSchema = mongoose.Schema(
  {
    // The user this record belongs to (ADR-015). Set by the controllers from req.user.id, never from the request body.
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    companyName: {
      type: String,
      required: [true, "please enter the company name"],
    },

    phoneNumber: {
      type: String,
      required: [true, "please enter the phone number"],
      set: normalizePhoneNumber,
    },

    companyEmail: {
      type: String,
      required: false,
    },

    contactName: {
      type: String,
      required: false,
    },

    image: {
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
  },
  {
    timestamps: true,
  }
);

// A phone number is unique within one user's customers (ADR-015). The compound index leads with ownerId,
// so it also serves the owner-only list and count queries. server.js builds it before the API takes
// requests (CustomerModel.init()).
customerSchema.index({ ownerId: 1, phoneNumber: 1 }, { unique: true });

const CustomerModel = mongoose.model("Customer", customerSchema);

module.exports = CustomerModel;
