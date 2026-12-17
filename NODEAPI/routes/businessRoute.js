/**
 * Business Routes
 * API v2.4+ (invoiceLayout: v2.6)
 * Base: /api/v2/business
 */

const express = require("express");
const {
  getBusiness,
  updateBusiness,
  skipBusinessPrompt,
} = require("../controllers/businessController");
const { validateBusinessInput } = require("../middlewares/validationMiddleware");

const router = express.Router();

/**
 * @route GET /api/v2/business
 * @returns {Object} { profile, showWelcome }: the user's profile or null
 */
router.get("/", getBusiness);

/**
 * @route PUT /api/v2/business
 * @body {string} businessName - Required
 * @body {string} phoneNumber - Required
 * @body {string} email, streetAddress, cityAddress, stateAddress, zipAddress - Optional
 * @body {string[]} paymentMethods - Optional, distinct labels from the fixed list
 * @body {string} invoiceLayout - Optional, "letterhead" (default), "side-column" or "emerald-band"
 * @returns {Object} { profile, showWelcome: false }: the saved profile
 */
router.put("/", validateBusinessInput, updateBusiness);

/**
 * @route POST /api/v2/business/skip
 * @returns {Object} { profile, showWelcome: false }
 */
router.post("/skip", skipBusinessPrompt);

module.exports = router;
