import { setTimeout as wait } from "node:timers/promises";
import { db } from "../lib/db";
import { checkTestNotifications } from "../lib/test-notifications";

const interval = 60_000;
const stop = new AbortController();
const once = process.argv.includes("--once");

process.once("SIGINT", () => stop.abort());
process.once("SIGTERM", () => stop.abort());

async function run() {
  console.log(once ? "Lokaler Testpostausgang: einmalige Prüfung." : "Lokaler Testpostausgang: Prüfung im Minutenabstand.");
  do {
    try {
      const result = await checkTestNotifications(db);
      if (result.initialized) console.log("Erste Prüfung abgeschlossen. Bestehende Restposten wurden als Ausgangsbestand erfasst.");
      if (result.created || once) console.log(`Neue Testeinträge: ${result.created}.`);
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? ` (${error.code})` : "";
      console.error(`Prüfung des Testpostausgangs fehlgeschlagen${code}. Prüfe Datenbankpfad und Migrationen.`);
      if (once) {
        process.exitCode = 1;
        break;
      }
    }
    if (!once && !stop.signal.aborted) {
      await wait(interval, undefined, { signal: stop.signal }).catch((error: unknown) => {
        if (!stop.signal.aborted) throw error;
      });
    }
  } while (!once && !stop.signal.aborted);
}

void run().finally(() => db.$disconnect());
