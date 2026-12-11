import { connection } from "next/server";
import { Header } from "../../../header";
import { openWebsiteCheckout } from "./actions";
import { WebsiteAccessForm } from "./form";

export const metadata = { title: "Bestellzugang", robots: { index: false, follow: false } };

export default async function WebsiteAccessPage({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  return (
    <>
      <Header />
      <main className="shell dashboard checkout">
        <h1>Persönlicher Bestellzugang</h1>
        <WebsiteAccessForm open={openWebsiteCheckout.bind(null, token)} />
      </main>
    </>
  );
}
