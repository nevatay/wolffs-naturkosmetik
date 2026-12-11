import Link from "next/link";
import { requireAdmin } from "@/lib/admin-access";
import { db } from "@/lib/db";
import { integer } from "@/lib/inventory";
import { Header } from "../../header";

export const metadata = { title: "Testpostausgang", robots: { index: false, follow: false } };

const timestamp = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short",
});
const pageSize = 30;

export default async function TestOutboxPage({ searchParams }: {
  searchParams: Promise<{ seite?: string | string[] }>;
}) {
  await requireAdmin();
  const { seite } = await searchParams;
  const requested = typeof seite === "string" ? integer(seite) ?? 1 : 1;
  const { entries, page, pages, state } = await db.$transaction(async (tx) => {
    const state = await tx.testNotificationProcess.findUnique({ where: { id: 1 } });
    const total = await tx.testNotification.count();
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.max(1, Math.min(requested, pages));
    const entries = await tx.testNotification.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize, take: pageSize, include: { event: true },
    });
    return { entries, page, pages, state };
  });

  return <>
    <Header active="loyalty" />
    <main className="shell dashboard">
      <h1>Testpostausgang</h1>
      <section className="panel" aria-labelledby="outbox-mode">
        <h2 id="outbox-mode">Lokale E-Mail-Vorschauen</h2>
        <p className="muted mt-2">Der Prüfprozess erstellt Testnachrichten für aktive Stammkundinnen. Die App speichert sie hier, ohne sie zu versenden.</p>
      </section>
      <Link prefetch={false} className="checkout-link" href="/stammkundinnen">Zurück zu Stammkundinnen</Link>
      {entries.length ? <ul className="mt-4 space-y-4">
        {entries.map((entry) => <li key={entry.id} className="panel stock">
          <h2>{entry.subject}</h2>
          <p className="muted tabular-nums">
            {entry.event.kind === "NEW_BATCH" ? "Neue Charge" : "Restposten"} · Charge #{entry.event.batchId} ·{" "}
            <time dateTime={entry.createdAt.toISOString()}>{timestamp.format(entry.createdAt)} Uhr</time>
          </p>
          <p className="mt-2 break-words"><strong>Empfängerin</strong> {entry.recipientName} · {entry.recipientEmail}</p>
          <p className="mt-4 whitespace-pre-wrap break-words">{entry.body}</p>
        </li>)}
      </ul> : <section className="panel empty mt-4">
        <p>{state ? "Derzeit gibt es keine Testnachrichten." : "Der erste Prüflauf steht noch aus."}</p>
        <p className="muted">
          {state ? "Lade diese Seite nach dem nächsten Prüflauf neu."
            : <>Starte den Prüfprozess im Projektordner mit <code>npm run notifications:watch</code> und lade diese Seite neu.</>}
        </p>
      </section>}
      {pages > 1 && <nav className="mt-4 flex flex-wrap items-center gap-4" aria-label="Seiten des Testpostausgangs">
        {page > 1 && <Link prefetch={false} className="checkout-link" href={`?seite=${page - 1}`} rel="prev">Zurück</Link>}
        <span className="muted tabular-nums">Seite {page} von {pages}</span>
        {page < pages && <Link prefetch={false} className="checkout-link" href={`?seite=${page + 1}`} rel="next">Weiter</Link>}
      </nav>}
    </main>
  </>;
}
