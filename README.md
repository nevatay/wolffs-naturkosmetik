# wolffs-naturkosmetik
Projekt zur Entwicklung einer Anwendung für Wolff's Naturkosmetik

## Lokaler Testpostausgang

Führe die Projektbefehle aus dem Repository-Verzeichnis aus. Starte die App mit `npm run dev`. Der folgende Befehl startet den automatischen Prüfprozess in einem zweiten Terminal.

```sh
npm run notifications:watch
```

Der Prozess prüft direkt beim Start und danach im Minutenabstand. Beende ihn mit `Ctrl+C`. Für eine einzelne Prüfung verwende `npm run notifications:watch -- --once`.

Öffne in der App **Stammkundinnen → Testpostausgang** und lade die Seite nach dem nächsten Prüflauf neu. Die Einträge sind lokale E-Mail-Vorschauen. Es werden keine echten Nachrichten versendet.

App und Prüfprozess verwenden standardmäßig `prisma/dev.db`. Falls du `DATABASE_URL` für eine Datenbankkopie setzt, verwende in beiden Terminals dieselbe URL und wende die Prisma-Migrationen vorher auf diese Datenbank an. Beim allerersten Lauf werden bereits frei verkäufliche Restposten als Ausgangsbestand erfasst. Starte den Prozess vor der Chargenbuchung, wenn du den vollständigen Ablauf manuell testen möchtest.
