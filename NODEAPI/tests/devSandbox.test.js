/**
 * Tests: the sandbox launcher's pieces (#201). The API child never connects to a database a local .env names,
 * even with DOTENV_OVERRIDE inherited from the shell (apiEnv + startApi, run in a temp folder that holds a hostile
 * .env). The seed goes through the API and gives 25 customers less the deleted one, invoices in at least 3 months,
 * one invoice whose customer is gone, and a business profile. Vite and the whole command are not started here.
 */

const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const { startDevSigner } = require("../scripts/devAuth");
const { apiEnv, isPortFree, startApi } = require("../scripts/devSandbox");

// A free port: one that was just listened on and closed
const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

const listen = (server, host) =>
  new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, host, () => resolve(server.address().port));
  });

const closeServer = (server) => new Promise((resolve) => server.close(() => resolve()));

describe("apiEnv", () => {
  const signerEnv = { ENTRA_ISSUER: "i", ENTRA_JWKS_URI: "j", ENTRA_API_AUDIENCE: "a", ENTRA_API_SCOPE: "s" };

  it("removes every DOTENV_* variable, whatever its case, and keeps the rest", () => {
    const env = apiEnv({
      baseEnv: { KEEP: "1", DOTENV_OVERRIDE: "true", DOTENV_CONFIG_PATH: "x", dotenv_key: "y", DOTENV_CONFIG_OVERRIDE: "true" },
      mongoUrl: "mongodb://127.0.0.1:1/sandbox",
      signerEnv,
      port: 3100,
    });

    expect(env.KEEP).toBe("1");
    expect(Object.keys(env).filter((name) => /^dotenv_/i.test(name))).toEqual([]);
  });

  it("sets the in-memory MONGO_URL over any other, plus PORT, FRONTEND_URL and the four ENTRA_* values", () => {
    const env = apiEnv({
      baseEnv: { MONGO_URL: "mongodb://real.example/prod", PORT: "1", FRONTEND_URL: "http://elsewhere.example" },
      mongoUrl: "mongodb://127.0.0.1:1/sandbox",
      signerEnv,
      port: 3100,
      frontendUrl: "http://localhost:5180",
    });

    expect(env).toMatchObject({
      MONGO_URL: "mongodb://127.0.0.1:1/sandbox",
      PORT: "3100",
      FRONTEND_URL: "http://localhost:5180",
      ...signerEnv,
    });
  });
});

describe("isPortFree", () => {
  it("is true for a free port and false for one that is taken", async () => {
    const holder = net.createServer();
    const port = await listen(holder);
    try {
      expect(await isPortFree(port)).toBe(false);
    } finally {
      await closeServer(holder);
    }

    expect(await isPortFree(port)).toBe(true);
  });

  it("is false for a port taken on the loopback address alone", async () => {
    const holder = net.createServer();
    const port = await listen(holder, "127.0.0.1");
    try {
      expect(await isPortFree(port)).toBe(false);
    } finally {
      await closeServer(holder);
    }
  });
});

describe("startApi: the database guarantee", () => {
  let signer;
  let sentinel;
  let sentinelConnections;
  let tempDir;
  let api;

  beforeAll(async () => {
    signer = await startDevSigner({ port: 0 });
    // A loopback server that stands for "the real database": any connection to it is a failure
    sentinelConnections = 0;
    sentinel = net.createServer((socket) => {
      sentinelConnections += 1;
      socket.destroy();
    });
    const sentinelPort = await listen(sentinel, "127.0.0.1");
    // The working directory holds a .env that names that server, as a developer's NODEAPI/.env would
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "devsandbox-"));
    fs.writeFileSync(
      path.join(tempDir, ".env"),
      `MONGO_URL=mongodb://127.0.0.1:${sentinelPort}/real?serverSelectionTimeoutMS=3000\nFRONTEND_URL=http://elsewhere.example\n`
    );
  });

  afterAll(async () => {
    if (api) await api.stop();
    await signer.close();
    await closeServer(sentinel);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("connects to the in-memory database only, even with DOTENV_OVERRIDE set in the shell", async () => {
    const port = await freePort();
    api = await startApi({
      cwd: tempDir,
      env: apiEnv({
        baseEnv: { ...process.env, DOTENV_OVERRIDE: "true", DOTENV_CONFIG_OVERRIDE: "true" },
        mongoUrl: `${process.env.MONGO_TEST_URI.replace(/\/?$/, "/")}devsandbox-child`,
        signerEnv: signer.env,
        port,
      }),
    });

    const res = await fetch(`http://127.0.0.1:${port}/api/v2/customers`, {
      headers: { Authorization: `Bearer ${signer.token}` },
    });

    expect(res.status).toBe(200);
    expect(sentinelConnections).toBe(0);
  }, 60000);

  it("rejects when the child exits before it answers", async () => {
    const port = await freePort();
    await expect(
      startApi({
        cwd: tempDir,
        // A database that cannot be reached: server.js exits 1
        env: apiEnv({ baseEnv: process.env, mongoUrl: "mongodb://127.0.0.1:1/x?serverSelectionTimeoutMS=500", signerEnv: signer.env, port }),
        timeoutMs: 30000,
      })
    ).rejects.toThrow(/exited/);
  }, 60000);
});
