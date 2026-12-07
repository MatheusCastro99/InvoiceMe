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
  },
  {
    timestamps: true,
  }
);

const UserModel = mongoose.model("User", userSchema);

module.exports = UserModel;
