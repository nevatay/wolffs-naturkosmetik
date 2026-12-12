import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../generated/prisma/client";
import { setAdminPassword } from "../lib/admin-auth";
import { populateDemo } from "./demo-data";

const resolve = createRequire(import.meta.url).resolve;

async function run() {
  // Allocate a new directory atomically. Never open an existing database or use
  // a caller's DATABASE_URL, including for the migration and child processes.
  const path = join(mkdtempSync(join(process.cwd(), "prisma", "demo-")), "demo.db");
  const url = "file:" + path.replaceAll("\\", "/");
  const env = { ...process.env, DATABASE_URL: url, PUBLIC_APP_ORIGIN: "" };
  execFileSync(process.execPath, [resolve("prisma/build/index.js"), "migrate", "deploy"], {
    env, stdio: "inherit",
  });
  const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
  const password = randomBytes(18).toString("base64url");
  try {
    await populateDemo(db, new Date());
    await setAdminPassword(db, password);
  } finally {
    await db.$disconnect();
  }
  console.log("Demo-Datenbank:", path);
  console.log("Demo-Passphrase:", password);
  if (process.argv.includes("--prepare")) return;

  console.log("Demo unter http://127.0.0.1:3100/anmelden · Zum Beenden Ctrl+C drücken.");
  const start = (args: string[]) => spawn(process.execPath, args, { env, stdio: "inherit" });
  const app = start([resolve("next/dist/bin/next"), "dev", "--hostname", "127.0.0.1", "--port", "3100"]);
  const watcher = start(["--import", "tsx", "scripts/watch-test-notifications.ts"]);
  let stopping = false;
  function stop(code: number) {
    if (stopping) return;
    stopping = true;
    process.exitCode = code;
    for (const child of [app, watcher]) {
      if (child.exitCode === null && !child.signalCode) child.kill("SIGTERM");
    }
  }
  // npm may forward the terminal signal a second time during shutdown.
  process.on("SIGINT", () => stop(0));
  process.on("SIGTERM", () => stop(0));
  for (const child of [app, watcher]) {
    child.once("error", error => { console.error(error.message); stop(1); });
    child.once("exit", code => stop(code ?? 1));
  }
}

run().catch(error => {
  console.error("Demo konnte nicht gestartet werden.", error);
  process.exitCode = 1;
});
