/**
 * HTTP and unit tests: userMiddleware (ADR-015). The first /api/v2/ request for an `oid` creates one
 * local user record, later requests reuse it, and a request that fails the sign-in check creates none.
 */

const request = require("supertest");
const app = require("../app");
const UserModel = require("../models/userModel");
const userMiddleware = require("../middlewares/userMiddleware");
const { UnauthorizedError } = require("../utils/errors");
const { RESPONSE_MESSAGES } = require("../utils/constants");
const { signTestToken, TEST_OID } = require("./setup/tokenHelper");

const SECOND_OID = "00000000-0000-4000-8000-000000000002";

const getAs = async (oid, path = "/api/v2/customers") =>
  request(app).get(path).set("Authorization", `Bearer ${await signTestToken({ oid })}`);

describe("userMiddleware", () => {
  beforeAll(async () => {
    await UserModel.init();
  });

  it("creates one user record on the first request for an oid", async () => {
    const res = await getAs(TEST_OID);

    expect(res.status).toBe(200);
    const users = await UserModel.find({});
    expect(users).toHaveLength(1);
    expect(users[0].oid).toBe(TEST_OID);
  });

  it("reuses the record on a second request", async () => {
    await getAs(TEST_OID);
    const [first] = await UserModel.find({});

    const res = await getAs(TEST_OID, "/api/v2/invoices");

    expect(res.status).toBe(200);
    const users = await UserModel.find({});
    expect(users).toHaveLength(1);
    expect(users[0].id).toBe(first.id);
  });

  it("gives two oids two users", async () => {
    await getAs(TEST_OID);
    await getAs(SECOND_OID);

    const users = await UserModel.find({});
    expect(users).toHaveLength(2);
    expect(users.map((user) => user.oid).sort()).toEqual([TEST_OID, SECOND_OID].sort());
  });

  it("leaves exactly one record when a new user's first requests arrive together", async () => {
    const responses = await Promise.all(Array.from({ length: 5 }, () => getAs(SECOND_OID)));

    expect(responses.map((res) => res.status)).toEqual([200, 200, 200, 200, 200]);
    expect(await UserModel.countDocuments({ oid: SECOND_OID })).toBe(1);
  });

  it("creates no user for a request without a token", async () => {
    const res = await request(app).get("/api/v2/customers");

    expect(res.status).toBe(401);
    expect(await UserModel.countDocuments()).toBe(0);
  });

  it("creates no user for a request with an invalid token", async () => {
    const res = await request(app).get("/api/v2/customers").set("Authorization", "Bearer not-a-token");

    expect(res.status).toBe(401);
    expect(await UserModel.countDocuments()).toBe(0);
  });

  it("passes an UnauthorizedError to next when req.user has no oid", async () => {
    const next = jest.fn();

    await userMiddleware({}, {}, next);

    expect(next).toHaveBeenCalledTimes(1);
    const error = next.mock.calls[0][0];
    expect(error).toBeInstanceOf(UnauthorizedError);
    expect(error.message).toBe(RESPONSE_MESSAGES.SIGN_IN_REQUIRED);
    expect(await UserModel.countDocuments()).toBe(0);
  });

  it("sets req.user to the local id and the oid", async () => {
    const req = { user: { oid: TEST_OID } };
    const next = jest.fn();

    await userMiddleware(req, {}, next);

    expect(next).toHaveBeenCalledWith();
    const stored = await UserModel.findOne({ oid: TEST_OID });
    expect(req.user).toEqual({ id: stored._id, oid: TEST_OID });
  });
});
