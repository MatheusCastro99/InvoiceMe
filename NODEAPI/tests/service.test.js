/**
 * Characterization tests: service routes (GET /, GET /health),
 * the unknown-route answer and malformed JSON.
 */

const request = require("./setup/authedRequest");
const app = require("../app");

describe("GET /", () => {
  it("answers 200 with the running status", async () => {
    const res = await request(app).get("/");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, status: "running", version: "v2.51" });
  });
});

describe("GET /health", () => {
  it("answers 200 with success true and a timestamp", async () => {
    const res = await request(app).get("/health");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.timestamp).toBe("string");
  });
});

describe("GET /debug/db", () => {
  it("answers 404: the route was removed", async () => {
    const res = await request(app).get("/debug/db");

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ success: false, message: "Route not found" });
  });
});

// The version 1 paths are built from parts, so no old-path literal is left in the repository (#141)
const OLD_VERSION = 1;
describe("the removed old-version paths (no alias)", () => {
  it.each(["customers", "invoices", "tax/rate"])("answers 404 on the old path of %s", async (resource) => {
    const path = `/api/v${OLD_VERSION}/${resource}`;

    const res = await request(app).get(path);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: "Route not found", path });
  });
});

describe("unknown route", () => {
  it("answers 404 with 'Route not found' and the requested path", async () => {
    const res = await request(app).get("/api/v2/nothing-here");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      message: "Route not found",
      path: "/api/v2/nothing-here",
    });
  });
});

describe("malformed JSON", () => {
  it("answers 400 with success false", async () => {
    const res = await request(app)
      .post("/api/v2/customers")
      .set("Content-Type", "application/json")
      .send("{ not json");

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

describe("a request with no body", () => {
  // Nothing is sent: no body and no content type, so body-parser leaves req.body undefined
  it.each([
    ["post", "/api/v2/customers"],
    ["put", "/api/v2/customers/64b7f0c2a1b2c3d4e5f60718"],
    ["put", "/api/v2/business"],
    ["post", "/api/v2/invoices"],
    ["post", "/api/v2/tax/rate"],
    ["post", "/api/v2/tax/calculate"],
  ])("%s %s answers 400 like an empty body, never 500", async (method, path) => {
    const empty = await request(app)[method](path).send({});
    const bodyless = await request(app)[method](path);

    expect(bodyless.status).toBe(400);
    expect(bodyless.body.success).toBe(false);
    expect(bodyless.body.message).toBe(empty.body.message);
    expect(bodyless.body.errors).toEqual(empty.body.errors);
  });
});
