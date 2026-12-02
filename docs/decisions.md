# Entscheidungen

| Datum | Entscheidung | Begründung |
| --- | --- | --- |
| 2026-12-02 | F-001 erhält eine ruhige Gestaltung mit warmen Cremeflächen, Waldgrün für Hauptaktionen und Navigation, Fraunces für Überschriften und DM Sans für Formulare und Bestandsdaten. | Der Bestand bleibt auch bei vielen Produkten gut lesbar, und die Gestaltung passt zur Naturkosmetik. |
| 2026-12-02 | Vorläufig erfasst Nina alle relevanten Allergene eines Produkts in einem gemeinsamen freien Textfeld. | So lassen sich mehrere Allergene bereits bei der Produktanlage dokumentieren. Eine getrennte Erfassung je Allergen und die Dokumentation der jeweiligen Bestätigung bleiben fachlich offen. |
| 2026-12-02 | Nach der Sicherheitsprüfung bleibt Prisma 7 im Einsatz. Sobald eine kompatible Aktualisierung verfügbar ist, wird der Befund mit `npm audit` und einer Kontrolle der aufgelösten Effect-Version erneut geprüft. | Der vom Audit vorgeschlagene Wechsel auf Prisma 6.12.0 widerspricht der Projektvorgabe für Prisma 7. Die Codeprüfung hat für F-001 keinen Pfad von den Formulareingaben zur betroffenen Prüffunktion ergeben. |
| 2026-12-02 | F-002 lässt den gesamten aktuellen Allergenhinweis pro ausgewähltem Produkt bestätigen und speichert den bestätigten Wortlaut an der Bestellposition. | Nina kann nachvollziehen, welche Informationen beim Abschicken vorlagen. Eine getrennte Bestätigung einzelner Allergene bleibt fachlich offen. |
| 2026-12-02 | Der Website-Ablauf verwendet reguläre Verkaufspreise. Neue Kundeneinträge gelten als privat, und bei derselben E-Mail-Adresse wird der bestehende Eintrag verwendet. | So verwendet die Website bereits vorhandene Kundeneinträge weiter. Konditionen für Wiederverkäufer gehören zu F-005. |
| 2026-12-02 | Die Fälligkeit für Privatkundinnen liegt 48 Stunden nach der verbindlichen Bestätigung und wird in Berliner Ortszeit angezeigt. | Auch über einen Wechsel der Sommerzeit hinweg stehen genau 48 Stunden zur Verfügung. Was bei Fristablauf geschieht, bleibt fachlich offen. |
| 2026-12-02 | Die Reservierung erfolgt auf Produktebene. Der verfügbare Bestand ergibt sich aus dem Chargenbestand abzüglich der reservierten Mengen. | Nina sieht den offenen Bedarf je Produkt und entscheidet über Nachproduktion und Liefertermin. Die Auswahl der Liefercharge folgt in F-004. |

## Sicherheitsprüfung vom 02.12.2026

`npm audit` meldete drei Befunde mit hoher Schwere entlang einer Abhängigkeitskette. `prisma@7.10.1` verwendet `@prisma/config@7.10.1`, das `effect@3.20.0` einbindet. Bei bestimmten Textprüfungen kann die zugrunde liegende Schwachstelle den laufenden Prozess vorübergehend blockieren. Sie ist ab Effect 3.22.1 behoben. [GitHub-Sicherheitsmeldung zu CVE-2026-121707](https://github.com/advisories/GHSA-7589-6fvf-x4pw)

In F-001 prüft der Anwendungscode die Eingaben für Produkte und Chargen und speichert sie über den Prisma-Client. Die betroffene Abhängigkeit ist Teil der Prisma-Konfiguration für Entwicklungsbefehle wie Datenbankmigrationen. Auf Grundlage der geprüften Eingabepfade wird das praktische Risiko für den aktuellen Ablauf als gering eingeschätzt.
