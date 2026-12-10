import Link from "next/link";
import { Boxes, Receipt, Leaf, ShoppingBag, Truck, Users } from "lucide-react";

export function Header({ active }: { active: "inventory" | "order" | "instagram" | "delivery" | "invoice" }) {
  return (
    <header className="topbar">
      <div className="shell topbar-inner">
        <span className="brand"><Leaf size={23} aria-hidden="true" /> Wolff’s Naturkosmetik</span>
        <nav aria-label="Hauptnavigation">
          <Link href="/" aria-current={active === "inventory" ? "page" : undefined}>
            <Boxes size={17} aria-hidden="true" /> Produktion &amp; Bestand
          </Link>
          <Link href="/bestellen" aria-current={active === "order" ? "page" : undefined}>
            <ShoppingBag size={17} aria-hidden="true" /> Website-Bestellung
          </Link>
          <Link href="/instagram" aria-current={active === "instagram" ? "page" : undefined}>
            <Users size={17} aria-hidden="true" /> Kunden &amp; Instagram
          </Link>
          <Link href="/auslieferung" aria-current={active === "delivery" ? "page" : undefined}>
            <Truck size={17} aria-hidden="true" /> Auslieferung
          </Link>
          <Link href="/rechnungen" aria-current={active === "invoice" ? "page" : undefined}>
            <Receipt size={17} aria-hidden="true" /> Rechnungen
          </Link>
        </nav>
      </div>
    </header>
  );
}
