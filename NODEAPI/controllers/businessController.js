/**
 * Business Controller
 * Reads and saves the signed-in user's business profile, and records that the first-sign-in prompt is
 * done. Every query is by `ownerId`, which is `req.user.id` (ADR-015), never a request field.
 * API v2.4+
 */

const asyncHandler = require("express-async-handler");
const BusinessModel = require("../models/businessModel");
const UserModel = require("../models/userModel");
const { RESPONSE_MESSAGES: MESSAGES, INVOICE_LAYOUTS } = require("../utils/constants");
const { normalizePhoneNumber } = require("../utils/validators");

// Sets the user's date once: a user who already has it keeps the first one
const markPromptDone = (userId) =>
  UserModel.updateOne(
    { _id: userId, businessPromptDoneAt: null },
    { $set: { businessPromptDoneAt: new Date() } }
  );

// A text field as the profile stores it: what was sent, or empty when it was left out
const textOrEmpty = (value) => (typeof value === "string" ? value : "");

/**
 * Get the user's business profile
 * @route GET /api/v2/business
 * @returns {Object} { profile: the profile or null, showWelcome: true until the user saves or skips }
 */
const getBusiness = asyncHandler(async (req, res) => {
  const [profile, user] = await Promise.all([
    BusinessModel.findOne({ ownerId: req.user.id }),
    UserModel.findById(req.user.id).select("businessPromptDoneAt"),
  ]);

  res.status(200).json({
    success: true,
    data: { profile, showWelcome: !user?.businessPromptDoneAt },
  });
});

/**
 * Create or replace the user's business profile
 * @route PUT /api/v2/business
 * @body {string} businessName - Required
 * @body {string} phoneNumber - Required
 * @body {string} invoiceLayout - Optional, one of INVOICE_LAYOUTS; left out is "letterhead"
 */
const updateBusiness = asyncHandler(async (req, res) => {
  const { body } = req;

  // Known fields only, so nothing else in the body (an ownerId, an update operator) reaches the query.
  // A field left out is stored empty: a cleared field is cleared.
  const fields = {
    businessName: body.businessName,
    phoneNumber: normalizePhoneNumber(body.phoneNumber),
    email: textOrEmpty(body.email),
    streetAddress: textOrEmpty(body.streetAddress),
    cityAddress: textOrEmpty(body.cityAddress),
    stateAddress: textOrEmpty(body.stateAddress),
    zipAddress: textOrEmpty(body.zipAddress),
    paymentMethods: Array.isArray(body.paymentMethods) ? body.paymentMethods : [],
    // The validator refused anything else; a layout left out is the default (the profile is replaced as a whole)
    invoiceLayout: body.invoiceLayout ?? INVOICE_LAYOUTS[0],
  };

  // One atomic upsert on the unique ownerId: a profile is created or replaced, never duplicated
  const profile = await BusinessModel.findOneAndUpdate(
    { ownerId: req.user.id },
    { $set: fields },
    { upsert: true, returnDocument: "after", runValidators: true }
  );

  await markPromptDone(req.user.id);

  res.status(200).json({
    success: true,
    message: MESSAGES.BUSINESS_SAVED,
    data: { profile, showWelcome: false },
  });
});

/**
 * Record that the user skipped the first-sign-in prompt (safe to repeat)
 * @route POST /api/v2/business/skip
 * @returns {Object} { profile: as stored (usually null), showWelcome: false }
 */
const skipBusinessPrompt = asyncHandler(async (req, res) => {
  await markPromptDone(req.user.id);

  const profile = await BusinessModel.findOne({ ownerId: req.user.id });

  res.status(200).json({
    success: true,
    data: { profile, showWelcome: false },
  });
});

module.exports = {
  getBusiness,
  updateBusiness,
  skipBusinessPrompt,
};
