import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { setAdminPassword } from "../lib/admin-auth";
import { db } from "../lib/db";

async function run() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Starte den Befehl in einem interaktiven Terminal.");
  }
  const silent = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const terminal = createInterface({ input: process.stdin, output: silent, terminal: true, historySize: 0 });
  const abort = new AbortController();
  terminal.on("SIGINT", () => abort.abort());
  terminal.on("close", () => abort.abort());
  async function readPassword(prompt: string) {
    process.stdout.write(prompt);
    try {
      return await terminal.question("", { signal: abort.signal });
    } finally {
      process.stdout.write("\n");
    }
  }
  try {
    const password = await readPassword("Neue Passphrase für Nina: ");
    const confirmation = await readPassword("Passphrase wiederholen: ");
    if (password !== confirmation) throw new Error("Die Eingaben stimmen nicht überein.");
    await setAdminPassword(db, password);
    console.log("Ninas Passphrase wurde gespeichert. Frühere Sitzungen sind abgemeldet.");
  } finally {
    terminal.close();
  }
}

run().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "";
  console.error(message.startsWith("Die ") || message.startsWith("Starte ") ? message
    : "Passphrase konnte nicht gespeichert werden. Prüfe Datenbankpfad und Migrationen.");
  process.exitCode = 1;
}).finally(() => db.$disconnect());
