import { Navigation } from "./navigation";
import Link from "next/link";
import { Boxes, Receipt, Leaf, Store, ShoppingBag, Truck, Users, HeartHandshake, ChartNoAxesColumnIncreasing } from "lucide-react";
import { logout } from "./anmelden/actions";

export function Header({ active }: { active?: "inventory" | "instagram" | "delivery" | "invoice" | "sales" | "loyalty" | "behavior" } = {}) {
  return (
    <header className="topbar">
      <div className="shell topbar-inner">
        <span className="brand"><Leaf size={23} aria-hidden="true" /> Wolff’s Naturkosmetik</span>
        {active && <Navigation>
          <Link prefetch={false} href="/" aria-current={active === "inventory" ? "page" : undefined}>
            <Boxes size={17} aria-hidden="true" /> Produktion &amp; Bestand
          </Link>
          <Link href="/bestellen">
            <ShoppingBag size={17} aria-hidden="true" /> Website-Bestellung
          </Link>
          <Link prefetch={false} href="/instagram" aria-current={active === "instagram" ? "page" : undefined}>
            <Users size={17} aria-hidden="true" /> Kunden &amp; Instagram
          </Link>
          <Link prefetch={false} href="/verkaeufe" aria-current={active === "sales" ? "page" : undefined}>
            <Store size={17} aria-hidden="true" /> E-Mail &amp; Messe
          </Link>
          <Link prefetch={false} href="/stammkundinnen" aria-current={active === "loyalty" ? "page" : undefined}>
            <HeartHandshake size={17} aria-hidden="true" /> Stammkundinnen
          </Link>
          <Link prefetch={false} href="/auslieferung" aria-current={active === "delivery" ? "page" : undefined}>
            <Truck size={17} aria-hidden="true" /> Auslieferung
          </Link>
          <Link prefetch={false} href="/rechnungen" aria-current={active === "invoice" ? "page" : undefined}>
            <Receipt size={17} aria-hidden="true" /> Rechnungen
          </Link>
          <Link prefetch={false} href="/kundenverhalten" aria-current={active === "behavior" ? "page" : undefined}>
            <ChartNoAxesColumnIncreasing size={17} aria-hidden="true" /> Kundenverhalten
          </Link>
          <form action={logout}><button>Abmelden</button></form>
        </Navigation>}
      </div>
    </header>
  );
}
