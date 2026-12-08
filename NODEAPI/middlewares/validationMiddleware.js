/**
 * Validation Middleware
 * Validates request data before passing to controllers
 * API v1.0+
 */

const { ValidationError } = require("../utils/errors");
const {
  validateCustomerData,
  validateBusinessData,
  validateInvoiceData,
  validateInvoiceQuery,
} = require("../utils/validators");

const validateCustomerInput = (req, res, next) => {
  const { isValid, errors } = validateCustomerData(req.body);

  if (!isValid) {
    const error = new ValidationError(errors.join("; "));
    error.errors = errors;
    return next(error);
  }

  next();
};

const validateBusinessInput = (req, res, next) => {
  const { isValid, errors } = validateBusinessData(req.body);

  if (!isValid) {
    const error = new ValidationError(errors.join("; "));
    error.errors = errors;
    return next(error);
  }

  next();
};

const validateInvoiceInput = (req, res, next) => {
  const { isValid, errors } = validateInvoiceData(req.body);

  if (!isValid) {
    const error = new ValidationError(errors.join("; "));
    error.errors = errors;
    return next(error);
  }

  next();
};

const validateInvoiceQueryInput = (req, res, next) => {
  const { isValid, errors } = validateInvoiceQuery(req.query);

  if (!isValid) {
    const error = new ValidationError(errors.join("; "));
    error.errors = errors;
    return next(error);
  }

  next();
};

module.exports = {
  validateCustomerInput,
  validateBusinessInput,
  validateInvoiceInput,
  validateInvoiceQueryInput,
};
