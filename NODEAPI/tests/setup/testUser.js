/**
 * Test user helper
 * `testUserId(oid)` upserts the local user record for an Entra `oid` the same way userMiddleware does
 * (ADR-015) and returns its _id, so a test can seed a customer or invoice that belongs to that user.
 * The default oid is the one in every valid test token (TEST_OID).
 */

const UserModel = require("../../models/userModel");
const { TEST_OID } = require("./tokenHelper");

const testUserId = async (oid = TEST_OID) => {
  const user = await UserModel.findOneAndUpdate({ oid }, { $setOnInsert: { oid } }, { upsert: true, returnDocument: "after" });
  return user._id;
};

module.exports = { testUserId };
