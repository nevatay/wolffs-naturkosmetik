# Wolff’s Naturkosmetik

Lokales Hochschulprojekt zur Verwaltung von Kunden, Bestellungen, Lagerbestand und Chargen. Die App verbindet Website, Instagram, E-Mail und Messe in einem gemeinsamen Bestand. Sie unterstützt die Auslieferung, individuelle Wiederverkäuferpreise, Rechnungen, Teilzahlungen und ein Stammkundinnenprogramm.

## Schnellstart für die Prüfung

Nach dem Entpacken oder Klonen im Ordner mit `package.json` diese beiden Befehle ausführen. Die [Voraussetzungen](#voraussetzungen) und der Git-Befehl stehen weiter unten.

```sh
npm ci
npm run demo
```

1. Warten, bis das Terminal **Demo-Passphrase** und die Startmeldung des Servers anzeigt. Das Terminal offen lassen.
2. [Demo anmelden](http://127.0.0.1:3100/anmelden) öffnen und die zufällig erzeugte Passphrase aus dem Terminal eingeben.
3. Dem [Rundgang durch alle 14 Features](docs/testanleitung.md#demorundgang) folgen. Historische Verkäufe, abgelaufene Links, Stammkundinnen und Nachrichtenvorschauen sind sofort verfügbar.
4. Über **Abmelden** die Sitzung beenden und mit `Ctrl+C` im Terminal die Demo einschließlich Prüfprozess stoppen.

**Die Demo verwendet eine eigene Datenbank.** Jeder Start erzeugt einen neuen Ordner unter `prisma/demo-…/` mit einer neuen `demo.db` und einer eigenen Passphrase. Bereits vorhandene Datenbanken bleiben erhalten. Die Demo ignoriert eine gesetzte `DATABASE_URL`, führt Migrationen selbst aus und startet den Testpostausgang mit. Der Ordner wird von Git ignoriert. Alte Demoordner können nach dem Stoppen bei Bedarf einzeln entfernt werden.

Zum Wiederholen genügt `npm run demo`. Änderungen aus früheren Durchläufen werden nicht übernommen. Die normale App und die Demo benötigen jeweils den Next.js-Entwicklungsserver. Im selben Projektordner zuerst die laufende Instanz mit `Ctrl+C` beenden. Für parallelen Betrieb zwei Projektordner verwenden und die Demo über 127.0.0.1, die normale App über localhost öffnen.

## Voraussetzungen

- Node.js 24.x mit npm ist eine passende Wahl gemäß den Abhängigkeiten in `package-lock.json`. Die vorangegangene lokale Prüfung lief mit Node.js 26.13.1 auf macOS. Versionen mit `node --version` und `npm --version` prüfen.
- Terminal mit Schreibzugriff im Projektordner, aktueller Browser und Internetzugang zum Herunterladen der Abhängigkeiten. Bei Installation per Git sind Git und Lesezugriff auf das Repository erforderlich.
- SQLite läuft als lokale Datei. Für die Erstinstallation werden weder ein Datenbankserver noch externe Konten, API-Schlüssel oder eine `.env`-Datei benötigt.

## Erstinstallation

Wer nur die Demo prüfen möchte, wechselt nach Schritt 1 zum [Schnellstart](#schnellstart-für-die-prüfung). Die Schritte 2 bis 5 richten die reguläre Anwendung mit einer eigenen, zunächst leeren Datenbank ein.

1. Das bereitgestellte ZIP entpacken und im Ordner mit `package.json` ein Terminal öffnen. Alternativ das Repository klonen und in den Projektordner wechseln.

   ```sh
   git clone https://github.com/nevatay/wolffs-naturkosmetik.git
   cd wolffs-naturkosmetik
   ```

2. Für die Prüfung einen **frischen Projektordner** verwenden. Bei einer bestehenden Installation vorher die App und den Prüfprozess stoppen und die Datenbank sichern. Ohne gesetzte `DATABASE_URL` entsteht beim Einrichten automatisch `prisma/dev.db`. Alle folgenden Befehle im selben Projektordner ausführen.

   ```sh
   npm ci
   npx prisma migrate deploy
   npx prisma generate
   ```

   Damit werden die festgelegten Paketversionen installiert, vorhandene Migrationen angewendet und der Datenbankzugriff generiert. Die Datenbank enthält zunächst keine fachlichen Beispieldaten.

3. Das lokale Verwaltungskonto einrichten.

   ```sh
   npm run admin:password
   ```

   Eine eigene Passphrase zweimal eingeben. Sie muss mindestens 15 Zeichen lang sein und darf höchstens 256 Byte umfassen. Das Terminal zeigt beim Tippen keine Zeichen. Es gibt keinen vorgegebenen Benutzernamen oder Passwortwert für die Eingabe. Ein erneuter Aufruf ändert die Passphrase und beendet bestehende Verwaltungssitzungen.

4. Die App starten und das Terminal offen lassen.

   ```sh
   npm run dev -- --hostname 127.0.0.1
   ```

5. [Verwaltung anmelden](http://localhost:3000/anmelden) öffnen und die selbst gewählte Passphrase eingeben. Die Seite **Produktion & Bestand** ist der Ausgangspunkt für den manuellen Aufbau ab [F-001](docs/testanleitung.md#f-001). Auf schmalen Bildschirmen öffnet der Menüknopf die Navigation.

## Beenden und erneut starten

Über **Abmelden** die Verwaltungssitzung beenden. Im Terminal stoppt `Ctrl+C` den jeweiligen Prozess. Die lokalen Daten bleiben erhalten. Für weitere Starts genügt im Projektordner folgendes Kommando.

```sh
npm run dev -- --hostname 127.0.0.1
```

Bei einem Wechsel des Projektstands zuerst die Daten sichern und die Installationsbefehle aus Schritt 2 wiederholen. Die Passphrase bleibt bei derselben Datenbank erhalten.

## Welche Funktionen lassen sich prüfen?

| Bereich | Abläufe |
|---|---|
| Produktion & Bestand | F-001 Produkte und Chargen, F-008 Restposten, F-010 Mindestbestand, F-014 Angebote |
| Website-Bestellung | F-002 Gastbestellung, persönliche Bestellung, Bestätigung und Reservierung |
| Kunden & Instagram | F-003 Kundenpflege und Bestätigungslink, F-005 Konditionen, F-011 abgelaufene Anfragen |
| Auslieferung und Rechnungen | F-004 Teil- und Volllieferung mit Chargenverfolgung, F-006 Rechnungen und Zahlungen |
| E-Mail & Messe | F-007 E-Mail-Anfragen und direkte Übergaben |
| Stammkundinnen und Kundenverhalten | F-009 Status und Vorteile, F-012 Testpostausgang, F-013 Auswertungen |

### Öffentliche und persönliche Bestellungen

[Website-Bestellung](http://localhost:3000/bestellen) funktioniert ohne Verwaltungsanmeldung. Gäste bestellen zum regulären Preis. Eine übereinstimmende E-Mail-Adresse schaltet keine persönlichen Konditionen frei.

Für eine persönliche Bestellung unter **Kunden & Instagram** einen gespeicherten Kunden auswählen und unter **Persönlicher Bestellzugang** auf **Bestellzugang erstellen** klicken. Den Link lokal in einem separaten privaten Browserfenster öffnen und **Bestellzugang öffnen** wählen. Er ist 24 Stunden gültig und einmal einlösbar. Die Bestellsitzung dauert eine Stunde. Ein neuer Link ersetzt den offenen Link. **Offenen Link widerrufen** sperrt einen unbenutzten Zugang.

**Bestellung prüfen** zeigt Preise, Rabatte, Zahlungsfrist und voraussichtliche Reservierung. Erst **Bestellung abschicken** bucht verbindlich. Der Bestätigungslink für Instagram oder E-Mail gilt dagegen für eine bereits erfasste Anfrage.

### Lokaler Testpostausgang

Dieser Abschnitt gilt für die reguläre App. Die Demo startet den Prüfprozess automatisch. Für F-012 zuerst eine aktive Stammkundin vorbereiten. In einem zweiten Terminal im selben Projektordner mit derselben Datenbank starten.

```sh
npm run notifications:watch
```

Der Prozess prüft beim Start und danach jede Minute, auch bei geschlossenem Browser. Bestehende frei verkäufliche Restposten bilden beim ersten Lauf den Ausgangsbestand. Erst danach eine neue geeignete Charge einbuchen und **Stammkundinnen → Testpostausgang** nach der nächsten Prüfung neu laden. [F-012 im Detail](docs/testanleitung.md#f-012) beschreibt die Voraussetzungen und erwarteten Vorschauen.

Mit `Ctrl+C` beenden. Für einen einzelnen Prüflauf genügt `npm run notifications:watch -- --once`.

## Technische Prüfungen

Nach der Installation im Projektordner ausführen. Für den Build den Entwicklungsserver vorher stoppen.

| Befehl | Zweck |
|---|---|
| `npm test` | Prisma-Client generieren und automatisierte Tests einschließlich BR-01 bis BR-05 ausführen. Datenbanktests verwenden temporäre Datenbanken. |
| `npm run lint` | Quellcode mit ESLint prüfen |
| `npx tsc --noEmit` | TypeScript prüfen |
| `npx prisma validate` | Datenbankschema prüfen |
| `npm run build -- --webpack` | Produktionsbuild erstellen |

Der aktuelle Prüfstand umfasst 63 automatisierte Tests einschließlich eines Tests der Demo mit einem abweichenden Datum. Die separaten Browserprüfungen im [Backlog](docs/backlog.md) gehören nicht zu `npm test`.

## Häufige Probleme

| Beobachtung | Lösung |
|---|---|
| `npm` fehlt oder die Node-Version ist ungeeignet | Node.js mit npm installieren, Terminal neu öffnen und Versionen prüfen. |
| Installation von `better-sqlite3` schlägt fehl | Node-Version und Plattform prüfen. Falls npm eine lokale Kompilierung verlangt, die im Fehler genannten Entwicklungswerkzeuge installieren und `npm ci` wiederholen. |
| Tabellen oder Prisma-Client fehlen | Im richtigen Ordner Schritt 2 wiederholen. Die Ausgabe der Migrationen auf Fehler prüfen. |
| Anmeldung schlägt fehl | Datenbankpfad prüfen. Bei vergessener Passphrase Schritt 3 wiederholen. Nach fünf Fehlversuchen das 15-Minuten-Zeitfenster beachten. |
| Demo startet nicht | Port 3100 freihalten und andere Next.js-Instanzen im selben Ordner beenden. Bei fehlendem Prisma-Client nach der Installation `npx prisma generate` ausführen. |
| Port 3000 ist belegt | Bereits laufende Instanz prüfen oder den im Terminal angezeigten Port in allen lokalen Adressen verwenden. Bei einem zweiten Server im selben Projekt zuerst den ersten stoppen. |
| Links funktionieren nicht oder Daten fehlen | Auf demselben Rechner bleiben und durchgehend denselben Hostnamen und Port verwenden. Bei alten Links Ablauf und Einlösung prüfen. |
| Testpostausgang bleibt leer | Prüfen, ob beide Terminals denselben Datenbankpfad verwenden, der Prozess läuft und die Charge erst nach der ersten Prüfung verfügbar wurde. Aktiven Status, freie Menge und Allergenprüfung kontrollieren. |

## Rahmen der lokalen Version

Instagram und E-Mail werden manuell erfasst. Links können lokal kopiert und geöffnet werden. Nachrichtenvorschauen werden nicht verschickt. Rechnungen dienen der internen Zahlungsübersicht. Am Messestand braucht die App Zugriff auf den laufenden Server. Rückerstattungen, Offline-Abgleich und detaillierte Nachproduktionsplanung sind offen.

Die reguläre Installation verwendet die lokale Standarddatenbank. Falls `DATABASE_URL` gesetzt ist, muss sie bei Migration, Kontoeinrichtung, App und Prüfprozess denselben SQLite-Pfad bezeichnen. Für einen unabhängigen Durchlauf empfiehlt sich ein weiterer frischer Projektordner ohne gesetzte Umgebungsvariable.

Für eine externe Bereitstellung wären der Produktionsmodus hinter HTTPS, eine erreichbare HTTPS-Adresse in `PUBLIC_APP_ORIGIN` und geschützte Datenbankdateien und Sicherungen erforderlich. Der Proxy muss den öffentlichen Host korrekt weitergeben und interne Antworten vom gemeinsamen Cache ausschließen. Keine Anmeldedaten, Cookies oder vollständigen URLs mit `/bestaetigen/` oder `/bestellen/zugang/` protokollieren. Persönliche Zugänge nur über einen verifizierten Kontaktweg weitergeben.

## Weiterführende Dokumente

- [Testanleitung mit fiktiven Daten](docs/testanleitung.md)
- [Fachliche Anforderungen](SPEC.md)
- [Architektur](docs/architecture.md)
- [Backlog und Prüfhistorie](docs/backlog.md)
- [Entscheidungen und offene Fragen](docs/decisions.md)
- [Arbeitsanweisungen für den Coding-Agenten](AGENTS.md)
