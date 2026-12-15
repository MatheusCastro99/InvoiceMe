/**
 * Local sandbox launcher (#201)
 * One command that runs the whole app on made-up data, apart from `npm run dev` and from any real database.
 * In order it starts: an in-memory MongoDB, the dev signer (scripts/devAuth.js), server.js as a child process
 * pointed at both, the made-up data (sent through the API with the dev token, so every record passes the
 * validators and the server sets ownerId and computes tax and price), and the Vite dev server.
 *
 * Run it with `npm run dev:sandbox`. The API listens on 3100 and the frontend on 5180 (a taken port stops it with a
 * message); the database and the signer use free ports. Sign in at http://localhost:5180: the Sign in button
 * starts a dev session, with no Microsoft page. Everything dies with the process (Ctrl+C), and a failing part stops
 * all of it and exits 1.
 *
 * The API child never reads a local .env for its database: its environment carries no DOTENV_* variable (dotenv
 * would otherwise let a shell variable override or redirect it) and always carries the in-memory MONGO_URL.
 * The launcher itself never calls dotenv and never prints the token. Requiring this file starts nothing: only the
 * command line runs the launcher, and the pieces are exported for the tests.
 * API v2.1+
 */

const fs = require("fs");
const net = require("net");
const path = require("path");
const { spawn } = require("child_process");
const { startDevSigner } = require("./devAuth");

const API_PORT = 3100;
const VITE_PORT = 5180;
const FRONTEND_URL = `http://localhost:${VITE_PORT}`;
const API_DIR = path.resolve(__dirname, "..");
const SERVER_FILE = path.join(API_DIR, "server.js");
const FRONTEND_DIR = path.resolve(API_DIR, "..", "FRONTEND");
const VITE_FILE = path.join(FRONTEND_DIR, "node_modules", "vite", "bin", "vite.js");

const START_TIMEOUT_MS = 60000;
const STOP_TIMEOUT_MS = 5000;
// How long the launcher waits before it takes a child's exit as a failure: on macOS and Linux a Ctrl+C reaches the
// children too. On Windows it doesn't (they run without a console), so stop() is what ends them there.
const EXIT_GRACE_MS = 300;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The API child's environment: the base environment without any DOTENV_* variable, plus the settings the API
 * already reads. MONGO_URL is always the one given, so nothing in a local .env can name another database.
 * @param {object} options
 * @param {object} options.baseEnv the environment to start from (usually process.env)
 * @param {string} options.mongoUrl the in-memory database's address
 * @param {object} options.signerEnv the four ENTRA_* values from startDevSigner()
 * @param {number} options.port the API's port
 * @param {string} [options.frontendUrl] the frontend's address, for CORS
 * @returns {object}
 */
const apiEnv = ({ baseEnv, mongoUrl, signerEnv, port, frontendUrl = FRONTEND_URL }) => {
  const env = {};
  Object.entries(baseEnv).forEach(([name, value]) => {
    if (!/^dotenv_/i.test(name)) env[name] = value;
  });
  return { ...env, ...signerEnv, MONGO_URL: mongoUrl, PORT: String(port), FRONTEND_URL: frontendUrl };
};

// Whether nothing listens on the port: tried on all interfaces, then on each loopback address alone (on Windows a
// listener on one address does not always collide with a wildcard probe). A machine without IPv6 skips "::1".
const isPortFree = async (port) => {
  for (const host of [undefined, "127.0.0.1", "::1"]) {
    const free = await new Promise((resolve) => {
      const probe = net.createServer();
      probe.once("error", (err) => resolve(err.code === "EADDRNOTAVAIL" || err.code === "EAFNOSUPPORT"));
      probe.listen(port, host, () => probe.close(() => resolve(true)));
    });
    if (!free) return false;
  }
  return true;
};

// Starts a child with the Node that runs the launcher, with no shell, so a kill reaches it on every platform
const spawnNode = ({ args, cwd, env, name, onOutput }) => {
  const child = spawn(process.execPath, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  const state = { name, exited: false, exitCode: null, tail: [] };
  const forward = (chunk) => {
    String(chunk)
      .split(/\r?\n/)
      .filter((line) => line.trim() !== "")
      .forEach((line) => {
        state.tail.push(line);
        if (state.tail.length > 20) state.tail.shift();
        if (onOutput) onOutput(line);
      });
  };
  child.stdout.on("data", forward);
  child.stderr.on("data", forward);
  state.exit = new Promise((resolve) => {
    child.once("exit", (code, signal) => {
      state.exited = true;
      state.exitCode = code ?? signal;
      resolve(state.exitCode);
    });
    child.once("error", (err) => {
      state.exited = true;
      state.exitCode = err.message;
      forward(err.message);
      resolve(state.exitCode);
    });
  });
  return { child, state };
};

// Ends a child and waits until it is gone (a kill that goes unanswered is made forced after a few seconds)
const stopChild = async ({ child, state }) => {
  if (state.exited) return;
  child.kill();
  const forced = setTimeout(() => child.kill("SIGKILL"), STOP_TIMEOUT_MS);
  await state.exit;
  clearTimeout(forced);
};

// Polls a URL until it answers, or rejects when the child exits first or the time runs out
const waitForHttp = async ({ url, state, timeoutMs = START_TIMEOUT_MS }) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (state.exited) {
      throw new Error(`${state.name} exited (${state.exitCode}) before it answered at ${url}:\n${state.tail.join("\n")}`);
    }
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1000) });
      if (res.ok && !state.exited) return;
    } catch {
      // Not up yet
    }
    await sleep(150);
  }
  throw new Error(`${state.name} did not answer at ${url} within ${timeoutMs / 1000} s:\n${state.tail.join("\n")}`);
};

/**
 * Starts server.js as a child process and resolves once GET /health answers. Rejects if the child exits first.
 * @param {object} options
 * @param {string} options.cwd the child's working directory (dotenv looks for .env there)
 * @param {object} options.env the child's whole environment, normally from apiEnv(); env.PORT is the port
 * @param {(line: string) => void} [options.onOutput] gets each line the child prints
 * @param {number} [options.timeoutMs]
 * @param {(proc: object) => void} [options.onSpawn] gets the process as soon as it starts, so a stop can end it
 * @returns {Promise<{ port: number, child: object, state: object, stop: () => Promise<void> }>}
 */
const startApi = async ({ cwd, env, onOutput, timeoutMs, onSpawn }) => {
  const port = Number(env.PORT);
  const proc = spawnNode({ args: [SERVER_FILE], cwd, env, name: "The API", onOutput });
  if (onSpawn) onSpawn(proc);
  try {
    await waitForHttp({ url: `http://127.0.0.1:${port}/health`, state: proc.state, timeoutMs });
  } catch (err) {
    await stopChild(proc);
    throw err;
  }
  return { port, ...proc, stop: () => stopChild(proc) };
};

const startVite = async ({ env, onOutput, onSpawn }) => {
  const proc = spawnNode({
    args: [VITE_FILE, "--port", String(VITE_PORT), "--strictPort"],
    cwd: FRONTEND_DIR,
    env,
    name: "The frontend",
    onOutput,
  });
  if (onSpawn) onSpawn(proc);
  try {
    await waitForHttp({ url: FRONTEND_URL, state: proc.state });
  } catch (err) {
    await stopChild(proc);
    throw err;
  }
  return { ...proc, stop: () => stopChild(proc) };
};

// ---- The made-up data (every name, number and address is fictional) ----

const BUSINESS = {
  businessName: "Sandbox Plumbing & Heating",
  phoneNumber: "5550100000",
  email: "office@sandbox.example",
  streetAddress: "100 Example Way",
  cityAddress: "Austin",
  stateAddress: "TX",
  zipAddress: "78701",
  paymentMethods: ["Cash", "Check", "Zelle"],
};

const CUSTOMER_NAMES = [
  "Maple Street Bakery",
  "Harbor View Dental",
  "Blue Heron Cafe",
  "Northgate Auto Repair",
  "Juniper Flower Shop",
  "Cedar Ridge Yoga Studio",
  "Lakeside Hardware",
  "Orchard Lane Pharmacy",
  "Summit Bike Works",
  "Copper Kettle Diner",
  "Willow Creek Vet Clinic",
  "Granite Peak Fitness",
  "Evergreen Print Shop",
  "Riverbend Bookstore",
  "Silver Oak Realty",
  "Pioneer Laundry",
  "Sunrise Child Care",
  "Iron Gate Welding",
  "Magnolia Tea House",
  "Clearwater Pool Supply",
  "Prairie Wind Farm Stand",
  "Lantern Hill Inn",
  "Redwood Tile & Stone",
  "Birchwood Barber Shop",
  "Foxglove Garden Center",
];

const STATES = ["TX", "CA", "FL", "NY", "WA", "OR", "CO", "IL"];
const CITIES = ["Austin", "Fresno", "Tampa", "Albany", "Tacoma", "Salem", "Boulder", "Peoria"];
const JOBS = [
  ["Water heater service", 1, 18500],
  ["Pipe repair", 2, 7500],
  ["Boiler inspection", 1, 12000],
  ["Drain cleaning", 1, 9500],
  ["Faucet replacement", 3, 4200],
  ["Parts and materials", 4, 1850],
];

// Every 7 days back from today: 20 invoices reach back 133 days, which touches at least 4 calendar months
const INVOICE_COUNT = 20;
const DELETED_CUSTOMER_INDEX = 2;

const isoDaysAgo = (days) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

/**
 * Sends the made-up data to a running API with the dev token: a business profile, 25 customers (more than one
 * page of cards), 20 invoices dated across at least 3 months, and then the deletion of one customer who has an
 * invoice (the invoice stays, as it does in real use). Throws on any answer that is not a success, naming the step.
 * @param {string} baseUrl the API's address, without a trailing slash
 * @param {string} token the dev signer's access token
 * @returns {Promise<{ customers: number, invoices: number }>}
 */
const seedSandbox = async (baseUrl, token) => {
  const send = async (step, method, route, body) => {
    let res;
    try {
      res = await fetch(`${baseUrl}/api/v2${route}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (err) {
      throw new Error(`Seeding failed at "${step}": ${err.cause?.message || err.message}`);
    }
    const payload = await res.json().catch(() => ({}));
    if (!res.ok || payload.success === false) {
      throw new Error(`Seeding failed at "${step}": ${res.status} ${payload.message || ""}`.trim());
    }
    return payload.data;
  };

  await send("business profile", "PUT", "/business", BUSINESS);

  const customers = [];
  for (const [index, companyName] of CUSTOMER_NAMES.entries()) {
    const body = {
      companyName,
      phoneNumber: `555010${String(index + 1).padStart(4, "0")}`,
      companyEmail: `billing${index + 1}@sandbox.example`,
      contactName: `Contact ${index + 1}`,
      streetAddress: `${100 + index} Example Street`,
      cityAddress: CITIES[index % CITIES.length],
      stateAddress: STATES[index % STATES.length],
      zipAddress: String(10000 + index * 37),
    };
    customers.push(await send(`customer ${index + 1}`, "POST", "/customers", body));
  }

  // The first 10 customers get the invoices, some of them several
  for (let index = 0; index < INVOICE_COUNT; index += 1) {
    const customer = customers[index % 10];
    const lineItems = [JOBS[index % JOBS.length], JOBS[(index + 3) % JOBS.length]]
      .slice(0, 1 + (index % 2))
      .map(([description, quantity, unitPriceCents]) => ({ description, quantity, unitPriceCents }));
    await send(`invoice ${index + 1}`, "POST", "/invoices", {
      customerId: customer._id,
      companyName: customer.companyName,
      phoneNumber: customer.phoneNumber,
      companyEmail: customer.companyEmail,
      streetAddress: customer.streetAddress,
      cityAddress: customer.cityAddress,
      stateAddress: customer.stateAddress,
      zipAddress: customer.zipAddress,
      dateOfService: isoDaysAgo(index * 7 + 2),
      invoiceNumber: `SBX-${String(index + 1).padStart(4, "0")}`,
      jobDescription: lineItems[0].description,
      lineItems,
    });
  }

  await send("deleting a customer", "DELETE", `/customers/${customers[DELETED_CUSTOMER_INDEX]._id}`);
  return { customers: customers.length, invoices: INVOICE_COUNT };
};

// ---- The command ----

const main = async () => {
  const children = [];
  let mongod = null;
  let signer = null;
  let stopping = null;

  const stop = (code) => {
    if (!stopping) {
      stopping = (async () => {
        await Promise.all(children.map((proc) => stopChild(proc).catch(() => {})));
        if (signer) await signer.close().catch(() => {});
        if (mongod) await mongod.stop().catch(() => {});
      })().then(
        () => process.exit(code),
        () => process.exit(1)
      );
    }
    return stopping;
  };

  const fail = (message) => {
    console.error(message);
    return stop(1);
  };

  process.on("SIGINT", () => stop(0));
  process.on("SIGTERM", () => stop(0));

  // Each child is listed as soon as it starts, so a stop during start-up ends it too (a child that starts after
  // the stop began is ended at once)
  const register = (proc) => {
    children.push(proc);
    if (stopping) stopChild(proc).catch(() => {});
  };

  // A part that exits on its own takes the rest down (after a short wait: on macOS and Linux Ctrl+C ends the children too)
  const watch = (proc) => {
    proc.state.exit.then(() => {
      setTimeout(() => {
        if (!stopping) fail(`${proc.state.name} stopped (${proc.state.exitCode}). Stopping everything.`);
      }, EXIT_GRACE_MS);
    });
  };
  const show = (tag) => (line) => console.log(`[${tag}] ${line}`);

  try {
    for (const port of [API_PORT, VITE_PORT]) {
      if (!(await isPortFree(port))) {
        throw new Error(`Port ${port} is in use. Stop what is using it (is a sandbox already running?) and run this again.`);
      }
    }
    if (!fs.existsSync(VITE_FILE)) {
      throw new Error("The frontend is not installed: run `npm ci` in FRONTEND, then run this again.");
    }

    // Required here, not at the top: the in-memory database is only needed by the command
    const { MongoMemoryServer } = require("mongodb-memory-server");
    console.log("Starting the in-memory database (the first run downloads a MongoDB binary)...");
    mongod = await MongoMemoryServer.create();
    signer = await startDevSigner({ port: 0 });

    console.log("Starting the API...");
    const api = await startApi({
      cwd: API_DIR,
      env: apiEnv({
        baseEnv: process.env,
        mongoUrl: mongod.getUri("sandbox"),
        signerEnv: signer.env,
        port: API_PORT,
      }),
      onOutput: show("api"),
      onSpawn: register,
    });
    watch(api);

    console.log("Adding the made-up data...");
    const seeded = await seedSandbox(`http://127.0.0.1:${API_PORT}`, signer.token);
    console.log(`Added a business profile, ${seeded.customers} customers and ${seeded.invoices} invoices.`);

    console.log("Starting the frontend...");
    const vite = await startVite({
      env: { ...process.env, VITE_API_BASE_URL: `http://localhost:${API_PORT}`, VITE_DEV_AUTH_TOKEN: signer.token },
      onOutput: show("vite"),
      onSpawn: register,
    });
    watch(vite);

    console.log(`\nSandbox ready: ${FRONTEND_URL}`);
    console.log(`Sign in opens the app with no Microsoft page. The API is on port ${API_PORT}.`);
    console.log("The data lives in memory and dies with this process. Ctrl+C stops everything.\n");
  } catch (err) {
    // After a Ctrl+C the start-up step it interrupted fails too; that is not worth a message
    await (stopping || fail(err.message));
  }
};

if (require.main === module) {
  main();
}

module.exports = { apiEnv, isPortFree, startApi, seedSandbox, API_PORT, VITE_PORT };
