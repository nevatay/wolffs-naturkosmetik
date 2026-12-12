# Architektur der lokalen Anwendung

Die [README](../README.md#erstinstallation) enthält die zentrale Installations- und Startanleitung einschließlich der Kontoeinrichtung. Die [Testanleitung](testanleitung.md) beschreibt die Abläufe mit fiktiven Daten.

## Aufbau

| Bestandteil | Aufgabe |
|---|---|
| `app/` | Next.js mit App Router und TypeScript. Seiten lesen Daten auf dem Server. Interaktive Formulare übergeben Eingaben an serverseitige Aktionen. |
| `app/layout.tsx`, `app/globals.css`, `app/header.tsx`, `app/navigation.tsx` | Gemeinsames Layout, lokal eingebundene Schriften, Tailwind CSS und mobile Navigation. Die Gestaltung ist in den [Entscheidungen](decisions.md) festgehalten. |
| `lib/` | Geschäftsregeln, Eingabeprüfung, Preisberechnung, Bestandsführung, Auswertungen und Zugriffskontrolle. |
| `prisma/schema.prisma`, `prisma/migrations/` | Datenmodell und versionierte Änderungen für SQLite mit Prisma 7. |
| `prisma.config.ts`, `lib/db.ts` | Datenbankpfad für Prisma-Befehle und Anwendung. Beide verwenden standardmäßig `prisma/dev.db` oder die gesetzte `DATABASE_URL`. |
| `scripts/` | Interaktive Kontoeinrichtung und separater Prüfprozess für den Testpostausgang. |
| `tests/` | Automatisierte Tests für Bestände, Bestellungen, Kundensuche und Verwaltungsanmeldung. |

## Zugriff und Bestellwege

- Die Verwaltung erfordert eine Sitzung. Geschützte Seiten und schreibende Aktionen prüfen den Zugang auf dem Server. Die Sitzung endet nach 60 Minuten Inaktivität oder spätestens nach zwölf Stunden.
- Öffentliche Gastbestellungen erhalten einen separaten Gasteintrag. Der persönliche Website-Zugang verbindet eine einmalige Einlösung mit einer zeitlich begrenzten Bestellsitzung. Vor dem Abschicken prüft der Server die Bestellübersicht erneut.
- Instagram und E-Mail verwenden auftragsbezogene Bestätigungslinks mit 24 Stunden Gültigkeit. Verbindlichkeit und Reservierung beginnen mit der Bestätigung. Messeverkäufe erfassen bestellte und unmittelbar übergebene Stücke getrennt.

## Weg einer Bestellung durch die Anwendung

1. **Preis und Bestätigung** — `orders.ts`, `instagram.ts`, `fair.ts` und `reseller.ts` prüfen unter anderem Mengen, Allergenangaben und Konditionen. Vereinbarte Stückpreise bleiben an der Position erhalten.
2. **Bestand und Lieferung** — `inventory.ts` berechnet freie Mengen, Reservierungen und offenen Bedarf aus Chargen und Bestellpositionen. `deliveries.ts` ordnet Lieferpositionen den zulässigen Chargen mit dem frühesten MHD zu. Eine Position kann aus mehreren Chargen stammen. Beim Restpostenverkauf wird die ausdrücklich gewählte Charge gebucht.
3. **Rechnung und Zahlung** — `invoices.ts` erlaubt je Bestellung höchstens eine interne Rechnung und mehrere Zahlungen. Der offene Betrag ergibt sich aus Rechnungssumme und Zahlungseingängen.
4. **Treue und Historie** — `loyalty.ts` berücksichtigt vollständige Lieferung, Zahlung, Ausschlüsse, Nachfrist und Verlängerungen. Ein Storno gibt offene Reservierungen frei. Bereits gelieferte Mengen und vorhandene Zahlungen bleiben nachvollziehbar.
5. **Auswertungen und Angebote** — `minimum-stock.ts`, `customer-behavior.ts` und `sales-recommendations.ts` werten unterschiedliche Zeiträume und Bestellzustände aus. `expired-requests.ts` und `follow-up-message.ts` unterstützen die Kontaktaufnahme nach Linkablauf.

Die genannten Module liegen in `lib/`. Zusammengehörige Buchungen laufen in Datenbanktransaktionen. Die App verwendet eine lokale SQLite-Datei ohne separaten Datenbankserver.

## Separate Demonstrationsdatenbank

`npm run demo` startet `scripts/demo.ts`. Es legt bei jedem Aufruf ein eigenes Verzeichnis an und bindet Migrationen, Prisma-Client, Entwicklungsserver und Prüfprozess an die neue SQLite-Datei. Eine bereits gesetzte Datenbankadresse wird für die Demo überschrieben. Das Verwaltungskonto der Demo erhält eine zufällige Passphrase.

`scripts/demo-data.ts` erzeugt synthetische Stammdaten und datiert die Vorgänge relativ zum Start. Verkäufe, Bestätigungen, Zahlungen und Nachrichtenvorschauen nutzen die vorhandenen Fachfunktionen. Der Start prüft unter anderem die Bestellzahlen der drei Treuebeispiele. `tests/demo.test.ts` überprüft den Datensatz zu einem abweichenden Zeitpunkt an einer Berliner Tagesgrenze.

## Testpostausgang

`scripts/watch-test-notifications.ts` ruft `lib/test-notifications.ts` unabhängig vom Browser auf. App und Prüfprozess verwenden dieselbe Datenbank. Die gespeicherten Ereignisse verhindern doppelte Vorschauen für dieselbe Empfängerin, Charge und denselben Anlass. Die Verwaltung zeigt die Einträge unter **Stammkundinnen → Testpostausgang**. Externe Nachrichten werden nicht versendet.

## Entwicklung und Prüfung

Die Erstinstallation übernimmt vorhandene Migrationen mit `npx prisma migrate deploy`. Nur bei einer geplanten Modelländerung in der Entwicklung erzeugt `npx prisma migrate dev` eine neue Migration. Datenbank und generierter Prisma-Client gehören nicht zum Git-Bestand.

Die [technischen Prüfungen](../README.md#technische-prüfungen) und die [historischen Testergebnisse](backlog.md) sind getrennt dokumentiert.
