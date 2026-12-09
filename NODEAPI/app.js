/**
 * InvoiceMe API
 * Express application: middleware, routes, and error handling.
 * Has no side effects on require (no database connection, no listening port),
 * so tests can import it directly. server.js does the bootstrapping.
 * API v1.0+
 */

const express = require("express");
const cors = require("cors");
const customerRoute = require("./routes/customerRoute");
const taxRoute = require("./routes/taxRoute");
const invoiceRoute = require("./routes/invoiceRoute");
const businessRoute = require("./routes/businessRoute");
const errorMiddleware = require("./middlewares/errorMiddleware");
const authMiddleware = require("./middlewares/authMiddleware");
const userMiddleware = require("./middlewares/userMiddleware");
const { ForbiddenError } = require("./utils/errors");
const { RESPONSE_MESSAGES: MESSAGES } = require("./utils/constants");

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

// Initialize Express App
const app = express();
app.set("frontendUrl", FRONTEND_URL);

// CORS Configuration
const allowedOrigins = new Set([
  FRONTEND_URL,
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:5174",
]);

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.has(origin)) {
      return callback(null, true);
    }

    // Name the refused origin in the server log only, never in the response
    console.warn("CORS: origin not allowed:", JSON.stringify(origin));
    return callback(new ForbiddenError(MESSAGES.ORIGIN_NOT_ALLOWED), false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  optionsSuccessStatus: 200,
};

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// A request with no body leaves req.body undefined; treat it as an empty body so it gets the same 400 as {}
app.use((req, res, next) => {
  req.body ??= {};
  next();
});
app.use(cors(corsOptions));

// Health Check Routes
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "InvoiceMe Business Maintenance API",
    version: "v2.51",
    status: "running",
  });
});

app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Health check passed",
    timestamp: new Date().toISOString(),
  });
});

// API Routes - every request needs a signed-in user (ADR-014) and gets that user's local record (ADR-015);
// /, /health and CORS preflight stay open
app.use("/api/v2", authMiddleware, userMiddleware);
app.use("/api/v2/customers", customerRoute);
app.use("/api/v2/tax", taxRoute);
app.use("/api/v2/invoices", invoiceRoute);
app.use("/api/v2/business", businessRoute);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
    path: req.originalUrl,
  });
});

// Global Error Handler (MUST be last)
app.use(errorMiddleware);

module.exports = app;
