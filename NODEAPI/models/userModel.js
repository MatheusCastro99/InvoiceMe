/**
 * User Model
 * The local user record behind every customer and invoice (ADR-015). One record per Entra `oid`,
 * created by userMiddleware on the user's first request. server.js builds the unique index on `oid`
 * before the API takes requests (UserModel.init()).
 * API v2.2+
 */

const mongoose = require("mongoose");

const userSchema = mongoose.Schema(
  {
    oid: {
      type: String,
      required: true,
      unique: true,
    },

    // When the user saved their business profile or skipped the first-sign-in prompt (v2.4). Set by the
    // business controller, once; unset means the welcome screen is still due.
    businessPromptDoneAt: {
      type: Date,
      required: false,
    },
  },
  {
    timestamps: true,
  }
);

const UserModel = mongoose.model("User", userSchema);

module.exports = UserModel;
