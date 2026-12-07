/**
 * User Middleware
 * Finds or creates the local user record for the signed-in user (ADR-015). Runs right after
 * authMiddleware on every /api/v2/ request and replaces `req.user` with `{ id, oid }`: `id` is the
 * local user's _id, the only value handlers use as `ownerId`; `oid` is the Entra id it was found by.
 * One atomic upsert, so a new user's first requests arriving together still leave one record.
 * API v2.2+
 */

const asyncHandler = require("express-async-handler");
const UserModel = require("../models/userModel");
const { UnauthorizedError } = require("../utils/errors");
const { RESPONSE_MESSAGES } = require("../utils/constants");

const userMiddleware = asyncHandler(async (req, res, next) => {
  const oid = req.user?.oid;
  if (typeof oid !== "string" || oid.length === 0) {
    throw new UnauthorizedError(RESPONSE_MESSAGES.SIGN_IN_REQUIRED);
  }

  const user = await UserModel.findOneAndUpdate(
    { oid },
    { $setOnInsert: { oid } },
    { upsert: true, returnDocument: "after" }
  );

  req.user = { id: user._id, oid };
  next();
});

module.exports = userMiddleware;
