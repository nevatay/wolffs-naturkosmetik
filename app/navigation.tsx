"use client";

import { Menu, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

export function Navigation({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <div className="navigation" onKeyDown={(event) => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        toggle.current?.focus();
      }
    }}>
      <button type="button" ref={toggle} className="menu-toggle secondary-button"
        aria-expanded={open} aria-controls="main-nav" aria-label="Menü"
        onClick={() => setOpen(!open)}>
        {open ? <X aria-hidden size={21} /> : <Menu aria-hidden size={21} />}
        <span>Menü</span>
      </button>
      <nav id="main-nav" aria-label="Hauptnavigation" onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("a")) setOpen(false);
      }}>
        {children}
      </nav>
    </div>
  );
}
