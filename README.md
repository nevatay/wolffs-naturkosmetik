# wolffs-naturkosmetik
Projekt zur Entwicklung einer Anwendung für Wolff's Naturkosmetik

## Ninas Verwaltungskonto einrichten

1. Öffne ein Terminal im Projektordner. Installiere bei Bedarf die Abhängigkeiten mit `npm ci`.
2. Sichere eine vorhandene SQLite-Datenbank. Wende die Migrationen mit `npx prisma migrate deploy` an und führe anschließend `npx prisma generate` aus. Standardmäßig verwendet die App `prisma/dev.db`. Falls du `DATABASE_URL` setzt, verwende denselben Wert bei Migration, Kontoeinrichtung, App und Testpostausgang.
3. Führe `npm run admin:password` aus. Gib Ninas Passphrase verdeckt ein und wiederhole sie. Sie muss mindestens 15 Zeichen lang sein und darf höchstens 256 Byte umfassen. Für einen späteren Passwortwechsel verwendest du denselben Befehl. Er meldet alle bisherigen Sitzungen ab.
4. Starte die lokale App mit `npm run dev -- --hostname 127.0.0.1` und öffne `http://localhost:3000/anmelden`. Gib die Passphrase ein. **Abmelden** steht in der Verwaltungsnavigation.

Für eine öffentliche Bereitstellung verwende den Produktionsmodus hinter HTTPS. Der Proxy muss den öffentlichen Host korrekt weitergeben und interne Antworten vom gemeinsamen Cache ausschließen. Speichere keine Request-Bodies der Anmeldung, Cookie-Header oder vollständigen Bestätigungs-URLs in Zugriffsprotokollen. Beschränke Dateizugriff auf SQLite und Sicherungen auf die berechtigten Betriebskonten. Öffentliche Gastbestellungen und Bestätigungslinks verwenden dieselbe App und benötigen keine Verwaltungsanmeldung.

## Persönlichen Website-Bestellzugang ausstellen

1. Öffne in der Verwaltung **Kunden & Instagram** und wähle den bestehenden Kundeneintrag.
2. Klicke unter **Persönlicher Bestellzugang** auf **Bestellzugang erstellen**. Kopiere den Link und sende ihn über einen bereits verifizierten Kontaktweg. Ein neuer Link ersetzt den offenen Link. **Offenen Link widerrufen** sperrt einen noch unbenutzten Zugang.
3. Die Kundin öffnet den Link und klickt auf **Bestellzugang öffnen**. Der Link gilt 24 Stunden und kann einmal verwendet werden. Die anschließende Sitzung gilt eine Stunde und erlaubt ausschließlich Website-Bestellungen.
4. Im Checkout sieht die Kundin nach **Bestellung prüfen** den Preis, Rabatt, die Zahlungsfrist und die voraussichtlich reservierbare Menge vor **Bestellung abschicken**. Ohne persönlichen Zugang kann sie als Gast zum regulären Preis bestellen.

Für lokale Tests muss der Link auf demselben Rechner geöffnet werden. Für externe Empfängerinnen muss `PUBLIC_APP_ORIGIN` die erreichbare HTTPS-Adresse enthalten. Schließe auch vollständige URLs mit `/bestellen/zugang/` aus den Zugriffsprotokollen aus.

## Lokaler Testpostausgang

1. Starte die App im Projektordner und melde dich mit Ninas Verwaltungskonto an. Verwende für Tests eine Datenbankkopie mit synthetischen Kontaktdaten. Setze in beiden Terminals dieselbe `DATABASE_URL` und wende die Prisma-Migrationen vorher auf die Kopie an. Ohne `DATABASE_URL` verwenden App und Prüfprozess `prisma/dev.db`.
2. Starte den Prüfprozess im zweiten Terminal mit `npm run notifications:watch`. Er prüft direkt beim Start und danach einmal pro Minute, auch bei geschlossenem Browser. Bereits frei verkäufliche Restposten bilden beim ersten Lauf den Ausgangsbestand.
3. Buche nach dem ersten Prüflauf eine frei verfügbare Charge mit geprüften Allergenangaben. Für eine Restpostenvorschau wähle ein MHD innerhalb der nächsten 29 Tage. Für eine Vorabvorschau setze einen Vorabzugang und warte, bis das Fenster beginnt. Für Vorschauen muss mindestens eine Privatkundin aktiven Stammkundinnenstatus haben.
4. Öffne **Stammkundinnen → Testpostausgang** und lade die Seite nach dem nächsten Prüflauf neu. Dort stehen Empfängerin, Betreff, Inhalt, Anlass und Erstellungszeit. Das sind lokal gespeicherte Vorschauen. Der Prozess benötigt keinen Versanddienst und verschickt keine Nachrichten.
5. Beende den Prozess mit `Ctrl+C`. Für eine einzelne Prüfung verwende `npm run notifications:watch -- --once`.
