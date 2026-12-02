import Link from "next/link";
import { Boxes, Leaf, ShoppingBag } from "lucide-react";

export function Header({ active }: { active: "inventory" | "order" }) {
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
        </nav>
      </div>
    </header>
  );
}
