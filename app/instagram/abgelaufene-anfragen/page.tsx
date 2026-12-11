import Link from "next/link";
import { requireAdmin } from "@/lib/admin-access";
import { db } from "@/lib/db";
import { getExpiredRequests } from "@/lib/expired-requests";
import { followUpMessage, instagramProfile } from "@/lib/follow-up-message";
import { salesChannelLabel } from "@/lib/sales-channel";
import { Header } from "../../header";
import { ContactDraft } from "./contact-draft";

export const metadata = { title: "Abgelaufene Anfragen", robots: { index: false, follow: false } };

const date = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin",
});

export default async function ExpiredRequestsPage() {
  await requireAdmin();
  const requests = await getExpiredRequests(db);

  return <>
    <Header active="instagram" />
    <main className="shell dashboard">
      <h1>Abgelaufene Anfragen</h1>
      <Link prefetch={false} className="checkout-link" href="/instagram">Zurück zu Kunden &amp; Instagram</Link>
      {requests.length ? <ul className="mt-4 space-y-4">
        {requests.map(({ id, channel, confirmationExpiresAt, customer, duplicateHandle }) => {
          const message = followUpMessage(customer.name, id);
          const handle = channel === "INSTAGRAM" ? customer.contactHandle : null;
          const profile = handle && !duplicateHandle ? instagramProfile(handle) : undefined;
          return <li key={id} className="panel stock">
            <h2>{customer.name} · Anfrage #{id}</h2>
            <p className="muted tabular-nums">
              {salesChannelLabel[channel]} · Abgelaufen am{" "}
              <time dateTime={confirmationExpiresAt!.toISOString()}>{date.format(confirmationExpiresAt!)} Uhr</time>
            </p>
            <p className="mt-2 break-words">{customer.email}
              {handle && <> · @{handle}{duplicateHandle && <span className="badge ml-2">Handle mehrfach vergeben</span>}</>}
            </p>
            <Link prefetch={false} className="checkout-link" href={`/instagram?customer=${customer.id}#customer-order-${id}`}>Anfrage in der Bestellhistorie öffnen</Link>
            <ContactDraft email={customer.email} initialSubject={message.subject} initialBody={message.body} profile={profile} />
          </li>;
        })}
      </ul> : <section className="panel empty mt-4">
        <p>Es gibt derzeit keine offenen Anfragen mit abgelaufenem Bestätigungslink.</p>
      </section>}
    </main>
  </>;
}
