import Link from "next/link";
import { Header } from "../header";
import { LoginForm } from "./form";

export const metadata = { title: "Anmelden", robots: { index: false, follow: false } };

export default function LoginPage() {
  return (
    <>
      <Header />
      <main className="shell dashboard checkout">
        <h1>Verwaltung anmelden</h1>
        <LoginForm />
        <Link className="checkout-link" href="/bestellen">Zur Website-Bestellung</Link>
      </main>
    </>
  );
}
