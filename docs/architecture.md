# Architektur

Next.js mit App Router und TypeScript bildet die Grundlage der Anwendung. Seiten und Layout liegen in `app/`. Tailwind CSS wird über `app/globals.css` eingebunden. Die gestalterische Richtung wird mit F-001 in `docs/decisions.md` festgehalten.

Prisma 7 verwaltet SQLite. Die lokale Datenbank ist als `prisma/dev.db` konfiguriert. Damit kann das Projekt ohne separaten Datenbankserver entwickelt werden. `prisma.config.ts` enthält den Datenbankpfad, `prisma/schema.prisma` definiert den SQLite-Connector. Die erste Migration legt Produkte und Produktionschargen an. Änderungen am Modell werden mit `npx prisma migrate dev` als Migration erfasst.

## Lokal starten

1. Abhängigkeiten installieren mit `npm ci`.
2. Datenbank vorbereiten mit `npx prisma migrate dev`.
3. Entwicklungsserver starten mit `npm run dev`.
4. `http://localhost:3000` aufrufen.

Mit `npm test` werden die Bestandsregeln gegen eine temporäre SQLite-Datenbank geprüft. Mit `npm run lint` lässt sich der Quellcode prüfen. `npx prisma validate` prüft die Prisma-Konfiguration und das Schema.
