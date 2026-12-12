# Backlog – Wolff’s Naturkosmetik

Phase 1 und Phase 2 bilden zusammen Version 1. Phase 3 enthält die späteren Erweiterungen. Der Backlog umfasst 14 Features, davon fünf in Phase 1.

Oberfläche, Datenmodell und Tests gehören zum jeweiligen Ablauf. Jede umgesetzte Geschäftsregel erhält mindestens einen Test. Bei den späteren Erweiterungen nennt die letzte Spalte den Bezug zu bestehenden Geschäftsregeln.

## Stand der lokalen Abnahme am 12.12.2026

Alle 14 Abläufe sind im vereinbarten lokalen Umfang fertig. Die Abnahme der Oberfläche umfasste 62 bestandene automatisierte Tests, Code- und Typprüfung sowie den Produktionsbuild. Die Browserprüfung umfasste zehn Kombinationen aus Browser und Bildschirmgröße. Die manuellen Designprüfungen waren erfolgreich. 320 Pixel Breite wurden ausschließlich automatisiert geprüft.

[Installation und Start](../README.md) · [Testanleitung für F-001 bis F-014](testanleitung.md) · [Entscheidungen](decisions.md)

Die lokale Abnahme umfasst interne Rechnungen, manuell weitergegebene Links und automatisch erstellte Nachrichtenvorschauen im Testpostausgang. Für Gastbestellungen und persönliche Website-Zugänge gelten die späteren Ergänzungen zu F-002. Externer Nachrichtenversand gehört nicht zum lokalen Umfang.

## Neuinstallation und Demoprüfung am 12.12.2026

Die [Demo](testanleitung.md#demorundgang) ist eine Prüfumgebung für die bestehenden 14 Abläufe. Der aktuelle Stand umfasst **63 bestandene automatisierte Tests** einschließlich eines zusätzlichen Tests für den zeitabhängigen Beispieldatensatz.

| Prüfung | Beobachtung |
|---|---|
| Reguläre Installation | Separater Klon mit lokal ergänztem Arbeitsstand, Node.js 26.13.1 und npm 11.20.0 auf macOS. Installation, 14 Migrationen, Prisma-Client, Schemaprüfung, Kontoeinrichtung, Anmeldung und beide Betriebsarten des Prüfprozesses erfolgreich. Der Testserver nutzte Port 3198, weil die Original-App Port 3000 belegte. |
| Demostart | In einem weiteren leeren Projektordner genügten `npm ci` und `npm run demo`. Keine reguläre Datenbank wurde benötigt. Erneute Starts verwendeten getrennte Dateien. Eine explizit gesetzte reguläre Datenbank blieb im Testklon bytegleich. |
| Chromium | F-001 bis F-014 mit fiktiven Daten geprüft. Der Prüfprozess ergänzte die neue Nachricht nach dem nächsten Minutenlauf. Nachfrist und Verlängerung wurden an einer bezahlten Bestellung kontrolliert. Der Konditionswechsel ließ vereinbarte Stückpreise unverändert. |
| Weitere Prüfungen | ESLint, TypeScript und Produktionsbuild mit Webpack erfolgreich. SQLite meldete bei der geprüften Demo keine Integritäts- oder Fremdschlüsselfehler. |
| Abhängigkeiten | npm meldete drei Befunde hoher Schwere zu derselben Abhängigkeitskette über Prisma, @prisma/config und effect. Die Versionen blieben unverändert. Siehe [Entscheidungen](decisions.md). |

## Featureübersicht

| ID | Name und Ablauf | Phase | Status | BR / Entitäten |
|---|---|---|---|---|
| F-001 | **Produktion einbuchen und Bestand prüfen.** Nina legt bei Bedarf ein Produkt mit regulärem Verkaufspreis, Allergen-Information und individuellem Mindestbestand an. Sie erfasst produzierte Menge, Herstellungsdatum und Mindesthaltbarkeitsdatum einer Charge und sieht danach den verfügbaren Bestand. | 1 | fertig | BR-02, BR-03 · Produkt, Charge |
| F-002 | **Website-Bestellung abschicken.** Die Kundin gibt ihre Kundendaten an, wählt Produkte und bestätigt bei relevanten Inhaltsstoffen die Allergen-Information. Mit „Bestellung abschicken“ wird die Bestellung verbindlich. Die App reserviert sofort die verfügbare Menge im gemeinsamen Bestand und zeigt die fehlende Menge als offenen Bedarf. Für Privatkundinnen beginnt die Zahlungsfrist von 48 Stunden mit der verbindlichen Bestellung. | 1 | fertig | BR-01, BR-02 · Kunde, Bestellung, Bestellposition, Produkt, Charge |
| F-003 | **Kundendaten pflegen und Instagram-Bestellung bestätigen lassen.** Nina findet den passenden Kundeneintrag oder legt ihn an. Sie kann Name, Kundentyp, E-Mail und den Instagram-Handle, falls vorhanden, pflegen. Sie erfasst die Anfrage und versendet den Bestätigungslink. Die Kundin bestätigt innerhalb von 24 Stunden ausdrücklich und bestätigt vorher gegebenenfalls die Allergen-Information. Erst dann reserviert die App sofort die verfügbare Menge, zeigt Fehlmengen als offenen Bedarf und startet für Privatkundinnen die Zahlungsfrist von 48 Stunden. Läuft der Link ab, bleibt die Ware frei. | 1 | fertig | BR-01, BR-02 · Kunde, Bestellung, Bestellposition, Produkt, Charge |
| F-004 | **Bestellung ausliefern und Chargen nachvollziehen.** Nina erfasst eine vollständige oder teilweise Lieferung. Die App verwendet automatisch zuerst die Charge mit dem frühesten Mindesthaltbarkeitsdatum und kann eine Bestellposition aus mehreren Chargen beliefern. Nina kann je Kundin und Bestellposition nachvollziehen, welche Menge aus welcher Charge geliefert wurde. Offene Mengen bleiben sichtbar, damit sie über Nachproduktion und Liefertermin entscheiden kann. | 1 | fertig | BR-02, BR-03 · Kunde, Bestellung, Bestellposition, Produkt, Charge |
| F-005 | **Wiederverkäuferbestellung zu vereinbarten Konditionen erfassen.** Nina hinterlegt Mindestbestellmenge, Rabatt, Zahlungsziel und Gültigkeitszeitraum je Wiederverkäufer. Erreicht die Summe aller Stückzahlen die Mindestbestellmenge, gelten die vereinbarten B2B-Konditionen. Darunter gilt automatisch der B2C-Preis. Neue Vereinbarungen gelten ab ihrem Gültigkeitsdatum für neue Bestellungen. Bestehende Bestellungen behalten ihre Konditionen. Ein Test für „Grüne Ecke“ prüft den Wechsel von 30 auf 14 Tage mit zusätzlichen 2 % Rabatt und den Erhalt der bisherigen Konditionen bei älteren Bestellungen. | 1 | fertig | BR-04 · Kunde, Konditionsvereinbarung, Bestellung, Bestellposition, Produkt |
| F-006 | **Rechnung erstellen und Zahlungen verbuchen.** Nina erstellt zu einer Bestellung die zugehörige Rechnung mit Gesamtbetrag und Fälligkeit. Die App übernimmt die geltende Zahlungsfrist. Nina erfasst eine oder mehrere Zahlungen mit Eingangsdatum, Betrag und Zahlungsart. Die App zeigt den offenen Betrag und den Status „offen“, „teilweise bezahlt“ oder „bezahlt“. | 2 | fertig | BR-01, BR-04 · Kunde, Konditionsvereinbarung, Bestellung, Bestellposition, Rechnung, Zahlung |
| F-007 | **E-Mail-Bestellungen und Messeverkäufe erfassen.** Nina erfasst Kundin, Produkte, Mengen und Verkaufskanal. Sobald die Bestellung oder der Verkauf verbindlich ist, aktualisiert die App den gemeinsamen Bestand unmittelbar. Übersteigt die Menge den verfügbaren Bestand, reserviert die App die verfügbare Menge und zeigt die Differenz als offenen Bedarf. | 2 | fertig | BR-01, BR-02, BR-03, BR-04 · Kunde, Bestellung, Bestellposition, Produkt, Charge, Konditionsvereinbarung |
| F-008 | **Restposten erkennen und verkaufen.** Die App zeigt Chargen mit weniger als 30 Tagen Restlaufzeit als mögliche Restposten. Nina legt den Rabatt selbst fest und erfasst den Verkauf zum Sonderpreis. Die App aktualisiert den gemeinsamen Bestand und hält die verkaufte Charge je Bestellposition fest. | 2 | fertig | BR-02, BR-03 · Kunde, Bestellung, Bestellposition, Produkt, Charge |
| F-009 | **Stammkundinnen erkennen und Vorteile gewähren.** Die App zeigt Nina Privatkundinnen mit vier oder fünf anrechenbaren Bestellungen in den letzten 365 Tagen und vergibt ab sechs automatisch den Stammkundinnenstatus. Es zählen vollständig bezahlte und abgeschlossene Bestellungen ohne Storno oder Rücksendung. Nach Unterschreiten der Schwelle gilt der Status noch 30 Tage und endet anschließend automatisch, sofern Nina ihn in einem begründeten Ausnahmefall nicht manuell verlängert hat. Mit aktivem Status erhält die Kundin 10 % Treuerabatt, 24 Stunden früher Zugang zu neuen Chargen und vorrangige Informationen über Restposten. | 2 | fertig | BR-05 · Kunde, Bestellung, Bestellposition, Rechnung, Zahlung, Produkt, Charge |
| F-010 | **Mindestbestand anhand bisheriger Verkäufe festlegen.** Nina ruft für ein Produkt einen automatisch aus bisherigen Verkäufen abgeleiteten Mindestbestandsvorschlag auf und legt auf dieser Grundlage den individuellen Mindestbestand fest. | 3 | fertig | Bezug zu BR-02 · Produkt, Bestellung, Bestellposition |
| F-011 | **Kundin nach abgelaufenem Bestätigungslink kontaktieren.** Nina findet die Anfrage mit dem abgelaufenen Link, nutzt eine E-Mail-Vorlage und nimmt über die vorgesehene Kontaktmöglichkeit erneut Kontakt zur Kundin auf. | 3 | fertig | Bezug zu BR-01 · Kunde, Bestellung |
| F-012 | **Benachrichtigungsvorschauen für Stammkundinnen prüfen.** Ein lokaler Prozess erstellt automatisch Vorschauen für neue Chargen, Vorabzugang und Restposten. Nina prüft Empfängerin und Nachricht im geschützten Testpostausgang. Produktiver Versand ist eine spätere Erweiterung. | 3 | fertig | Bezug zu BR-03, BR-05 · Kunde, Produkt, Charge |
| F-013 | **Kundenverhalten auswerten.** Nina wählt Zeitraum und Kundengruppe, prüft Wiederkäufe, meistgekaufte Produkte und Verkaufskanäle und öffnet aus der sortierbaren Kundentabelle die bestehende Bestellhistorie. | 3 | fertig | Bezug zu BR-05 · Kunde, Bestellung, Bestellposition, Produkt, Rechnung, Zahlung |
| F-014 | **Restpostenrabatt oder individuelle Verkaufsaktion auswählen.** Nina prüft Rabattvorschläge für frei verkäufliche Restposten und wählt bei Bedarf eine Kundin anhand ihrer Kaufhistorie aus. Sie passt den Rabatt an, kopiert ein persönliches Angebot oder bucht den Verkauf über das vorausgefüllte Formular. | 3 | fertig | Bezug zu BR-02, BR-03, BR-05 · Kunde, Bestellung, Bestellposition, Produkt, Charge, Rechnung, Zahlung |

## Entwicklungshistorie und Prüfberichte

Die nachfolgenden Berichte dokumentieren den jeweiligen Stand zum Prüfzeitpunkt. Frühere Testanzahlen, zwischenzeitliche Fehler und spätere Nachprüfungen bleiben zur Nachvollziehbarkeit erhalten. Namen, Nummern, Mengen und Beträge stammen aus damaligen Testdatenbanken. Eine reguläre Neuinstallation beginnt leer. Der optionale Demostart erzeugt einen eigenen Datenbestand. Für einen eigenen Durchlauf gelten die [fiktiven Beispiele der Testanleitung](testanleitung.md).

## Manuelle Tests für F-001

Am 02.12.2026 im Browser geprüft. Alle vier Prüfungen waren erfolgreich.

| Prüfung | Beobachtung |
| --- | --- |
| Produktanlage | Ein neues Produkt lässt sich speichern und erscheint in der Übersicht. |
| Chargenbuchung | Eine Charge lässt sich für ein Produkt einbuchen und erscheint beim zugehörigen Produkt. |
| Automatische Bestandsberechnung | Nach der Chargenbuchung aktualisiert sich der verfügbare Bestand automatisch. |
| Mindestbestandswarnung | Liegt der verfügbare Bestand unter dem festgelegten Mindestbestand, zeigt die Übersicht eine Warnung. |

## Manuelle Tests für F-002

Im Browser geprüft. Alle sechs Prüfungen waren erfolgreich.

| Prüfung | Beobachtung |
| --- | --- |
| Website-Bestellung | Die Bestellung über insgesamt 40 Stück ließ sich abschicken und wurde als verbindlich bestätigt. |
| Allergenbestätigung | Der Browser ließ das Abschicken erst nach Bestätigung des erforderlichen Allergenhinweises zu. |
| Zahlungsfrist | Für die Privatkundin wurde eine Zahlungsfrist von 48 Stunden ab der verbindlichen Bestätigung angezeigt. |
| Automatische Bestandsreservierung | Von den 40 bestellten Stück wurden 35 automatisch reserviert. |
| Offener Bedarf | Die fehlenden 5 Stück wurden als offener Bedarf angezeigt. |
| Mindestbestandswarnung | Die Bestandsübersicht zeigte die Warnung an, als der verfügbare Bestand unter dem Mindestbestand lag. |

## Tests für F-003

Die automatisierten Tests prüfen Kundenpflege, die Fristen aus BR-01, die Allergenbestätigung und den gemeinsamen Bestand nach BR-02. Ein lokaler HTTP-Test mit temporärer Datenbank hat Kundensuche, Anfrage, Link, Allergenpflicht, Bestätigung und Anzeige des offenen Bedarfs über die App geprüft.

Am 10.12.2026 wurden folgende Prüfungen im Browser erfolgreich durchgeführt.

| Prüfung | Beobachtung |
| --- | --- |
| Kundeneintrag anlegen | Der neue Eintrag ließ sich speichern und erschien in der Kundenliste. |
| Kundenauswahl | Ein Klick auf den Eintrag wählte die Kundin aus und gab das Instagram-Formular frei. |
| Bestätigungslink | Der Link wurde erstellt und die Gültigkeit von 24 Stunden angezeigt. |
| Allergenhinweis | Der erforderliche Allergenhinweis musste vor der Bestellung bestätigt werden. |
| Bestellbestätigung | Die Bestellung wurde verbindlich bestätigt. Die Zahlungsfrist betrug 48 Stunden ab der Bestätigung. |
| Bestätigungsseite neu laden | Die Bestätigungsseite ließ sich erneut laden. Eine lesende Datenbankprüfung ergab für die Kundin genau eine Instagram-Bestellung. |

Bestellung Nr. 4 ist bestätigt. Die Datenbank enthält 3 bestellte, 0 reservierte und 3 offene Stück.

Am selben Tag liefen alle 11 automatisierten Tests und der Produktionsbuild erfolgreich durch.

### Nachprüfung doppelter Übermittlungen

| Prüfung | Beobachtung |
|---|---|
| BR-01 · Wiederholte Erfassung | Doppelklick und paralleles Absenden derselben Formularerfassung erzeugten genau eine Anfrage mit demselben Bestätigungslink und ursprünglichem Ablaufzeitpunkt. Ein Validierungsfehler behielt die Kennung bei. Andere Kundendaten, Produkte oder Mengen wurden bei Wiederverwendung einer bereits gebuchten Kennung abgewiesen. |
| BR-01 und BR-02 · Bestätigung | Vor der Bestätigung wurde keine Ware reserviert. Parallele Bestätigungen reservierten die verfügbare Menge nur einmal, zeigten den verbleibenden Bedarf und setzten die private Zahlungsfrist einmal auf 48 Stunden ab Bestätigung. Nach 24 Stunden wurde der alte Link abgewiesen. |
| Neue Anfrage und Gesamtprüfung | **Weitere Anfrage erfassen** ließ dieselben Eingaben mit einem neuen Link zu. Chromium prüfte den Ablauf auf einer Datenbankkopie. Alle 62 automatisierten Tests, Codeprüfung, Typprüfung und Produktionsbuild waren erfolgreich. |
| Manueller Test mit der lokalen Entwicklungsdatenbank | Trotz Doppelklick wurde genau eine Bestellung erstellt und bestätigt. Die App reservierte fünf Stück. Danach waren 92 Stück verfügbar und 80 Stück reserviert. Der offene Bedarf blieb bei 112 Stück. |

### Nachprüfung der Kundensuche

Am 10.12.2026 waren alle 25 automatisierten Tests sowie Code- und Typprüfung erfolgreich. Die Browserprüfung in Chromium lief mit einer separaten Kopie der Entwicklungsdatenbank.

| Prüfung | Beobachtung |
| --- | --- |
| Schreibweisen | Gemischte Groß- und Kleinschreibung, Umlaute und Ersatzschreibweisen wie „Gruene“ führten zu denselben Treffern. Automatisierte Tests prüften auch zusammengesetzte Umlautzeichen und die E-Mail-Suche. |
| Trefferseiten | Im Browser waren alle 35 Treffer über zwei Seiten erreichbar. Ein automatisierter Test prüfte die vollständige, stabile Reihenfolge von 65 gleichnamigen Einträgen über drei Seiten. |
| Gleicher Instagram-Handle | Beide Treffer mit demselben Handle waren gekennzeichnet und zeigten Name, E-Mail, Kundentyp und Kunden-ID. Die Suche funktionierte mit und ohne `@`. |
| Auswahl und Suchkontext | Die Auswahl auf Seite 2 öffnete das richtige Bearbeitungsformular und behielt Suchbegriff sowie Seite bei. Eine neue Suche begann wieder auf Seite 1. |
| Manueller Browsertest · konkreter Suchbegriff | Die Eingabe `GRUENE ECKE` fand den gespeicherten Test-Wiederverkäufer mit „Grüne Ecke“ im Namen. Beim Anklicken öffnete sich das richtige Kundenformular und `GRUENE ECKE` blieb im Suchfeld stehen. |

### Nachprüfung der Bestellhistorie pro Kunde

Am 10.12.2026 waren alle 26 automatisierten Tests sowie Code- und Typprüfung erfolgreich. Beim manuellen Browsertest in Chromium wurde ein Kundeneintrag geöffnet, die Bestellhistorie geprüft und der Kundentyp im Formular in beide Richtungen geändert. Nach dem jeweiligen Neuladen waren weiterhin dieselben Bestellungen mit ihren ursprünglichen Konditionen sichtbar. Der Test lief mit einer separaten Kopie der Entwicklungsdatenbank.

| Prüfung | Beobachtung |
| --- | --- |
| Kanäle, Zeitangaben und Positionen | Website- und Instagram-Bestellungen erschienen gemeinsam und chronologisch absteigend. Erfassung und Bestätigung waren separat in Berliner Ortszeit sichtbar. Pro Position erschienen Produkt, Stückzahl, vereinbarter Stückpreis und Preisart. Der automatisierte Test prüfte zusätzlich die Reihenfolge nach Bestell-ID bei gleicher Erfassungszeit. |
| BR-01 · Bestellstatus und Kundenzuordnung | Offene Anfragen erschienen als „Wartet auf Bestätigung“, abgelaufene Links als „Link abgelaufen“ und verbindliche Bestellungen als „Bestätigt“. Bestellungen anderer Kunden wurden ausgeblendet. |
| BR-02 und BR-03 · Lieferung und Bedarf | Teil- und Volllieferungen waren getrennt vom Bestellstatus sichtbar. Bei der Teillieferung wurden die ausstehende Menge und der ungedeckte Bedarf getrennt angezeigt. Der Link öffnete den Lieferverlauf mit der zugeordneten Charge. Der automatisierte Test prüfte auch bestätigte Bestellungen ohne Lieferung. |
| BR-04 · Erhalt der Konditionen | Im Browser blieb die Historie nach dem Wechsel vom Wiederverkäufer zum Privatkunden und zurück vollständig erhalten. Der automatisierte Test bestätigte, dass eine Änderung des Produktpreises die gespeicherten Preise, Preisarten und vereinbarten Zahlungsziele in der Historie nicht verändert. |

## Tests für F-004

Am 10.12.2026 liefen nach der MHD-Korrektur alle 16 automatisierten Tests sowie die Code- und Typprüfung erfolgreich.

| Prüfung | Beobachtung |
| --- | --- |
| BR-02 · Zentraler Bestand | Die Tests bestätigen, dass Lieferungen den Chargenbestand und die Reservierung sofort vermindern. Reservierungen anderer Bestellungen bleiben über beide Verkaufskanäle geschützt. |
| BR-02 · Offene Mengen | Nach einer Teillieferung bleibt die Fehlmenge sichtbar. Freie Stücke aus einer neu eingebuchten Charge können die Bestellung vervollständigen. |
| BR-02 · Gültigkeit und Wiederholungen | Unbestätigte Bestellungen, fremde Positionen und Mengen über dem lieferbaren Bestand wurden abgewiesen. Wiederholte Buchungen wurden nur einmal gezählt. Bei gleichzeitigen Lieferungen wurden freie Stücke nur einmal verbraucht. |
| BR-03 · Chargenreihenfolge und Nachverfolgung | Die Charge mit dem früheren Mindesthaltbarkeitsdatum wurde zuerst geleert. Die restliche Menge kam aus der nächsten Charge. Die Zuordnung zu Kundin, Bestellposition, Charge und Stückzahl blieb im Lieferverlauf erhalten. Die Restpostenerkennung gehört zu F-008. |
| BR-02 und BR-03 · MHD-Korrektur | Die automatisierten Tests prüfen den MHD-Tageswechsel in Berliner Ortszeit, den Ausschluss abgelaufener Chargen, die Reihenfolge der verbleibenden Reservierungen und die erneute Deckung offener Mengen durch nachproduzierte Ware. Website und Instagram reservieren keine abgelaufenen Chargen. |

### Manueller Browsertest und lokale Nachprüfung

| Prüfung | Beobachtung |
| --- | --- |
| Manueller Browsertest vor der Korrektur | Die Buchung von zehn Stück war erfolgreich. Dabei wurde Charge #1 trotz überschrittenem MHD ausgewählt. Dieser Befund war der Anlass für die MHD-Korrektur. |
| Bestehender Lieferverlauf nach der Korrektur | Die lokale App zeigte die Kennzeichnung „MHD überschritten“ in der Chargenübersicht. Die bereits gebuchte Lieferung blieb im Lieferverlauf erhalten. |
| Korrigierter Ablauf im lokalen Produktionsbuild | Der erneute HTTP-Formulartest mit separater Datenbank bestätigte, dass die abgelaufene Charge mit acht Stück in der Übersicht markiert war. Ihre Stückzahl blieb bei beiden Lieferungen unverändert, und sie erschien in keiner Lieferzuordnung. |
| Chargenzuordnung bei Teil- und Volllieferung | Die erste Lieferbuchung über drei Stück nahm zwei Stück aus der haltbaren Charge mit dem früheren MHD und ein Stück aus der nächsten. Die zweite Lieferung nahm die letzten zwei bestellten Stück aus derselben nächsten Charge. Danach zeigte die App „Vollständig geliefert“ und den Lieferverlauf. Ein Stück blieb als haltbarer Bestand verfügbar. |
| Wiederholung und Mengenprüfung | Erneutes Absenden der ersten Lieferung erzeugte keine zweite Buchung. Drei angeforderte Stück wurden nach der Teillieferung mit dem Hinweis auf höchstens zwei lieferbare Stück abgewiesen. |

### Nachprüfung der mobilen Auslieferung

| Prüfung | Beobachtung |
|---|---|
| Chromium · 320 und 375 Pixel | Bestellpositionen und Lieferverlauf blieben auch bei langen Produkt- und Kundennamen ohne seitliches Scrollen lesbar. Liefermenge und Buchungsbutton waren per Touch erreichbar. Mengenfehler erschienen am Eingabefeld. Bei fehlendem Bestand oder stornierten Bestellungen blieb die Lieferbuchung gesperrt. |
| Chromium · 1280 Pixel und Größenwechsel | Die Tabellenansicht blieb erhalten. Eingetragene Mengen blieben beim Wechsel zur schmalen Ansicht und zurück erhalten. Das Mengenfeld und der Buchungsbutton waren per Tastatur erreichbar. |
| BR-02 und BR-03 · Teil- und Volllieferung | Die mobile Teillieferung buchte aus zwei Chargen nach frühestem MHD. Die anschließende Volllieferung am Desktop ergänzte den Lieferverlauf mit den korrekten Chargen und Mengen. Eine in einem zweiten Tab gebuchte Lieferung senkte die noch lieferbare Menge und die App wies die veraltete Eingabe am Feld ab. |
| Gesamtprüfung | Alle 62 automatisierten Tests, Codeprüfung, Typprüfung und Produktionsbuild waren erfolgreich. Browserbuchungen liefen ausschließlich auf einer Datenbankkopie. |
| Manueller Test mit der lokalen Entwicklungsdatenbank | Auf dem Mobilgerät wurden zuerst zwei und anschließend drei Stück derselben Bestellung gebucht. Nach der zweiten Buchung war die Bestellung vollständig ausgeliefert. Im Lieferverlauf waren beide Buchungen korrekt Charge Nr. 4 zugeordnet. |

## Tests für F-005

Am 10.12.2026 liefen alle 18 automatisierten Tests, die Code- und Typprüfung sowie der Produktionsbuild erfolgreich.

| Prüfung | Beobachtung |
| --- | --- |
| BR-04 · Mindestmenge und individueller Preis | Sechs Stück über zwei Produkte lösten die B2B-Konditionen aus. Bei fünf Stück und bei einem anderen Wiederverkäufer ohne Vereinbarung galt der reguläre Preis. |
| BR-04 · Verlauf und Gültigkeit | „Grüne Ecke“ wechselte zum Berliner Tageswechsel von 30 Tagen mit 10 % Test-Rabatt auf 14 Tage mit 12 %. Das Enddatum galt einschließlich. Nach dem Speichern der neuen Vereinbarung behielten bereits bestätigte Website- und Instagram-Bestellungen ihre Preise und Zahlungsziele. Eine vorher erfasste Instagram-Anfrage behielt auch bei späterer Bestätigung ihren alten Stückpreis und ihre Zahlungsfrist von 30 Tagen ab Bestätigung. |
| Formulareingaben | Unzulässige Stückzahlen, Rabatte, Zahlungsziele und Zeiträume wurden abgewiesen. Privatkundeneinträge und doppelte Startdaten konnten keine Vereinbarung erhalten. |
| Vorhandene Daten | Die Prisma-Migration wurde auf die lokale Datenbank angewendet. Ein Vergleich mit der Sicherung bestätigte, dass sämtliche zuvor vorhandenen Fachdaten unverändert übernommen wurden. Die Fremdschlüsselprüfung ergab keinen Befund. |

### Manuelle Tests und lokale Nachprüfung

| Prüfung | Beobachtung |
| --- | --- |
| Gespeicherten Wiederverkäufer auswählen | Der Treffer öffnete den zugehörigen Eintrag mit dem Konditionsformular. Nach der Korrektur führen der Trefferlink zum Eintrag und „Konditionen verwalten“ zum Formular. Trefferlink, Auswahlmarkierung und Sprungziele wurden an der laufenden App per HTTP nachgeprüft. |
| Vereinbarung speichern | Im lokalen Formulartest wurde die Vereinbarung gespeichert und erschien im Konditionsverlauf mit 14 Tagen Zahlungsziel. |
| Mindestmenge erreichen | Im lokalen Formulartest wurde eine Instagram-Bestellung über zwei Stück zum vereinbarten Stückpreis von 8,75 € mit 14 Tagen Zahlungsziel bestätigt. |
| Mindestmenge unterschreiten | Im lokalen Formulartest wurde eine Website-Bestellung über ein Stück zum regulären Preis von 10,00 € bestätigt. |
| Vorhandene Bestellungen | Der erneute lesende Vergleich mit der Sicherung vor F-005 bestätigte die ursprünglichen Zahlungsfristen aller vier damaligen Bestellungen sowie Preisart und Stückpreise aller vier damaligen Positionen. |

**Nachprüfung zum Kundentyp bei Instagram.** Wechsel von privat zu Wiederverkäufer und umgekehrt lassen die Zahlungsfrist der Anfrage unverändert. Ohne B2B-Vereinbarung bleiben 48 Stunden bei ursprünglich privaten Anfragen erhalten. Ursprüngliche Wiederverkäuferanfragen ohne B2B-Vereinbarung erhalten keine Frist, und vereinbarte 14 Tage bleiben bei B2B bestehen. Die Migration wurde zusätzlich mit drei älteren offenen Anfragen in einer separaten Datenbank geprüft. Alle vorhandenen Daten der lokalen Entwicklungsdatenbank wurden unverändert übernommen.

## Nachprüfung zur Produktbearbeitung und zu Allergenhinweisen

Am 10.12.2026 waren alle 22 automatisierten Tests sowie Code- und Typprüfung erfolgreich.

| Prüfung | Beobachtung |
| --- | --- |
| Produktdaten bearbeiten | Name, Preis, Mindestbestand und Hinweis ließen sich ändern. Chargen, bestätigte Stückpreise und bestätigte Hinweise blieben erhalten. Ein vorhandener Hinweis ließ sich nur mit ausdrücklicher Bestätigung vollständig entfernen. |
| BR-01 · Aktuelle Angaben | Neue, geänderte und entfernte Hinweise wurden für Website und Instagram getestet. Ungeprüfte Angaben verhinderten die verbindliche Bestätigung. Bei vorhandenen Hinweisen war die ausdrückliche Bestätigung des aktuellen Wortlauts erforderlich. |
| Lokaler HTTP-Formulartest | In einer separaten Datenbank wurde ein Produkt bearbeitet und sein Hinweis entfernt. Die zuvor geöffneten Website- und Instagram-Formulare wurden abgewiesen. Die Website behielt die Stückzahl und zeigte den neuen Preis. Instagram behielt den erfassten Preis. Beide Bestellungen ließen sich mit aktualisierten Formularen bestätigen. |
| Entwicklungsdaten | Nach der Migration stimmten alle zuvor vorhandenen Werte mit der Sicherung überein. Leere Altangaben wurden als ungeprüft eingestuft, vorhandene Hinweise blieben wirksam. |
| Manueller Browsertest · Produktbearbeitung | Der Verkaufspreis wurde auf 9,90 €, der Mindestbestand auf 15 Stück und der Allergenhinweis auf „Linalool, Limonene“ geändert. Nach dem Speichern wurden die neuen Werte in der Produktübersicht angezeigt. |
| Manueller Browsertest · Website-Bestellung | Die Website-Bestellseite zeigte anschließend den aktualisierten Verkaufspreis von 9,90 € und den Allergenhinweis „Linalool, Limonene“. |

## Tests für F-006

| Prüfung | Beobachtung |
| --- | --- |
| BR-01 · Verbindliche Bestätigung | Eine offene Instagram-Anfrage ließ sich nicht abrechnen. Bei Website und Instagram blieben es 48 Stunden ab Bestätigung über den Sommerzeitwechsel hinweg, auch bei späterer Rechnungsstellung. Eine Teillieferung änderte den Rechnungsbetrag nicht. |
| BR-04 · Historische Konditionen | Ältere Bestellungen von „Grüne Ecke“ behielten ihre Beträge und 30 Tage Zahlungsziel. Die neue Vereinbarung wurde mit 14 Tagen und dem neuen Stückpreis übernommen. Unterhalb der Mindestmenge wurde ein manuelles Fälligkeitsdatum verlangt. |
| Zahlungsbuchung | Die Tests prüften Teil- und Vollzahlung, Überfälligkeit, späte Zahlungen, unzulässige Eingaben und eine Rechnung über 0 €. Wiederholte Anfragen erzeugten keine doppelten Einträge. Von zwei gleichzeitigen Buchungen über den gesamten Restbetrag wurde eine angenommen. |
| Browsertest mit Datenbankkopie | Rechnung erstellt, bestehende Frist und manuelles Fälligkeitsdatum geprüft, zu hohen Betrag abgewiesen, Teil- und Restzahlung verbucht. Status und Zahlungshistorie waren nach erneutem Laden sichtbar. |
| Manueller Browsertest · Rechnungserstellung, Teil- und Vollzahlung | Eine Rechnung über 356,00 € wurde erstellt. Die Teilzahlung über 100,00 € und die Restzahlung über 256,00 € wurden erfolgreich gebucht. |
| Chromium-Nachprüfung · Dezimalbeträge | Auf einer Datenbankkopie wurde eine Rechnung über 267,00 € erstellt. Die Eingaben `100,50` und `100.50` wurden jeweils als 100,50 € gebucht. Die Eingabe `66,01` wurde mit Hinweis auf den offenen Betrag von 66,00 € abgewiesen. Die anschließende Buchung von `66,00` schloss die Rechnung ab. Alle 30 automatisierten Tests liefen erfolgreich. |
| Bestehende Testdaten | Der Vergleich vor und nach der Migration ergab identische Fachdaten und eine fehlerfreie Fremdschlüsselprüfung. Direkt nach der Migration waren die neuen Tabellen leer. |

## Tests für F-007

Am 10.12.2026 waren alle 34 automatisierten Tests, die Code- und Typprüfung sowie der Produktionsbuild erfolgreich. Die Browserprüfung lief in Chromium mit einer separaten Kopie der Entwicklungsdatenbank.

| Prüfung | Beobachtung |
|---|---|
| BR-01 und BR-02 · E-Mail-Bestätigung | Die Erfassung und die Wiederholung derselben Anfrage ließen den Bestand frei. Die Bestätigung verlangte den aktuellen Allergenhinweis, reservierte anschließend die noch verfügbaren Stücke und zeigte die Fehlmenge. Am Ablaufzeitpunkt wurde der Link abgewiesen. Die private Zahlungsfrist betrug genau 48 Stunden ab Bestätigung. |
| BR-02 · Messebestand | Der Test wies eine Übergabe oberhalb des freien Bestands ab und bestätigte, dass frühere Website-Reservierungen gedeckt blieben. Wiederholte Buchungen erzeugten nur eine Lieferung. Von zwei parallelen Verkäufen des letzten freien Stücks wurde genau einer gebucht. |
| BR-03 · Chargen und Haltbarkeit | Die Messeübergabe wurde auf zwei haltbare Chargen nach frühestem MHD verteilt. Die abgelaufene Charge blieb unverändert. Die gelieferten Stücke waren je Bestellung und Charge nachvollziehbar. |
| BR-01 und BR-04 · Allergene und Preise | Die Messebuchung erforderte die Bestätigung des aktuellen Hinweises. Die Tests prüften die Mindestmenge über mehrere Produkte, den regulären Preis darunter und den Erhalt der erfassten Preise und Zahlungsziele nach einer Konditionsänderung. |
| Chromium · Kundenanlage bis Bestandsübersicht | Kundeneintrag angelegt, E-Mail-Link erstellt und bestätigt. Die App wies anschließend sieben Stück Übergabemenge bei sechs freien Stück ab. Nach Korrektur buchte sie vier Stück aus zwei Chargen und zeigte zwei weitere Stück als reserviert sowie zwei als offenen Bedarf. Beide Kanäle erschienen in Kundenhistorie, Auslieferung und Rechnungen. |
| Bestehende Testdaten | Die Prisma-Migration für die Kanalwerte benötigte keine Änderung an den SQLite-Tabellen. Ein Vergleich aller Fachdatensätze mit der Sicherung vor der Migration ergab identische Werte. Die Fremdschlüsselprüfung war fehlerfrei. |

### Manuelle Tests mit der lokalen Entwicklungsdatenbank

| Prüfung | Beobachtung |
|---|---|
| 10.12.2026 · E-Mail-Bestellung Nr. 7 | Die Bestellung über fünf Stück Lavendelseife wurde per Link verbindlich bestätigt. Der bestätigte Allergenhinweis wurde gespeichert. Zum Bestätigungszeitpunkt standen alle fünf Stück als offener Bedarf, da der haltbare Bestand durch frühere Reservierungen beansprucht war. Die private Zahlungsfrist betrug 48 Stunden ab Bestätigung. |
| 10.12.2026 · Messeverkauf Nr. 8 | Von fünf bestellten Stück Lavendelseife wurden drei übergeben. Die App buchte sie aus Charge Nr. 2 mit dem frühesten gültigen MHD ab und erfasste zwei Stück als reserviert. Der bestätigte Allergenhinweis und die Chargenzuordnung sind gespeichert. |

## Tests für F-008

Am 10.12.2026 liefen alle 37 automatisierten Tests, die Code- und Typprüfung sowie der Produktionsbuild erfolgreich. Die Browserprüfung lief in Chromium mit einer separaten Kopie der Entwicklungsdatenbank.

| Prüfung | Beobachtung |
|---|---|
| BR-03 · MHD und Berliner Tageswechsel | Bei 30 Tagen Restlaufzeit war die Charge kein Kandidat, ab 29 Tagen schon. Am MHD-Tag war eine Buchung bis Ende des Berliner Kalendertags möglich. Um Mitternacht und bei bereits abgelaufenen Chargen wurde der Verkauf abgewiesen. |
| BR-02 · Bestand und Reservierungen | Bei acht Stück in der ausgewählten Charge und drei freien Stück über alle haltbaren Chargen wurde eine Buchung über vier Stück abgewiesen. Nur einer von zwei parallelen Verkäufen wurde gebucht. Dieselbe Buchung erneut abzusenden erzeugte keinen weiteren Bestandsabgang. Alle sechs zuvor reservierten Stück blieben gedeckt. |
| BR-03 · Chargenzuordnung | Die Buchung speicherte die tatsächlich übergebene Charge mit Menge, Bestellposition und Kundin. Eine Charge eines anderen Produkts wurde abgewiesen. Die reguläre Auswahl nach frühestem MHD ist durch die bestehenden Auslieferungs- und Messetests abgedeckt. |
| BR-01, BR-03 und BR-04 · Eingaben und Preis | Die Tests prüften MHD- und Allergenbestätigung, die Beschränkung auf Privatkundinnen, ungültige Rabatte, die Preisaktualisierung vor dem Buchen und die Rundung auf Cent. Eine spätere Änderung des regulären Preises änderte weder den vereinbarten Stückpreis noch den Rechnungsbetrag. Die Rechnung übernahm die private Frist von 48 Stunden. |
| Chromium · Übersicht, Verkauf, Auslieferung und Rechnung | Die Übersicht zeigte acht Stück Chargenbestand und drei freie Stück. Das Formular für die abgelaufene Charge war gesperrt. Vier Stück wurden abgewiesen, drei zum angezeigten Stückpreis von 11,29 € gebucht. Die Lieferung war vollständig, die Rechnung über 33,87 € wurde gespeichert und anschließend zeigte die Übersicht keinen freien Bestand für diese Charge. |
| Manueller Browsertest · Restpostenverkauf Nr. 9 | Für Charge Nr. 4 wurden fünf Stück mit 30 % Rabatt verkauft. Der gespeicherte Stückpreis betrug 6,93 €, der Gesamtbetrag 34,65 €. Der Chargenbestand sank von 20 auf 15 Stück und der verfügbare Bestand von 155 auf 150 Stück. Reservierungen und offener Bedarf blieben unverändert. |
| Vorhandene Testdaten | Die Prisma-Migration ergänzt die Preisart, ohne SQLite-Tabellen umzubauen. Der Vergleich vor und nach der Migration ergab identische Fachdaten. Datenbankintegrität und Fremdschlüsselprüfung waren fehlerfrei. |

## Tests für F-009

Am 11.12.2026 waren alle 42 automatisierten Tests, die Code- und Typprüfung sowie der Produktionsbuild mit Webpack erfolgreich. Chromium prüfte den Produktionsbuild mit einer separaten Kopie der Entwicklungsdatenbank.

| Prüfung | Beobachtung |
|---|---|
| BR-05 · Zählung und Ausschlüsse | Vier und fünf anrechenbare Bestellungen wurden angezeigt. Ab der sechsten vollständig gelieferten und bezahlten Bestellung wurde der Status aktiv. Unbestätigte, teilweise bezahlte und teilweise gelieferte Bestellungen sowie Wiederverkäufer blieben von der Qualifikation ausgeschlossen. Storno und Rücksendung wurden getrennt geprüft. |
| BR-05 · Fristen und Verlängerung | Geprüft wurden der exakte Ausfall aus dem 365-Tage-Fenster, der automatische Ablauf nach 30 Tagen, eine erneute Qualifikation und das Berliner Tagesende einer begründeten Verlängerung. |
| BR-05 · Verkauf und Freigabe | Website zum regulären Preis, E-Mail und Instagram mit Treuerabatt bei aktivem Status, regulärer Messeverkauf mit Treuerabatt und Restposten zum eigenen Sonderpreis wurden geprüft. Automatisierte Tests bestätigten Vorabzugang, Freigabe nach genau 24 Stunden, Schutz bestehender Reservierungen, Chargenzuordnung und Rechnungsbetrag. |
| Chromium · Bestellung bis Verlängerung | Die Übersicht zeigte fünf Bestellungen. Nach Lieferung und Zahlung der sechsten wurde der Status aktiv. Eine neue Charge wurde für den Vorabzugang eingebucht. Eine E-Mail-Bestellung mit 10 % Treuerabatt wurde bestätigt, reserviert und aus der Vorabcharge geliefert. Die Kennzeichnung als zurückgesendet löste die Nachfrist aus. Die begründete Verlängerung erschien in der Übersicht. |
| Vorhandene Testdaten | Die Prisma-Migration wurde auf einer Kopie und auf der lokalen Entwicklungsdatenbank angewendet. Alle bisherigen Werte der zehn vorhandenen Fachtabellen stimmten mit der Sicherung überein. Integritäts- und Fremdschlüsselprüfungen waren fehlerfrei. |

### Manueller Test mit der Entwicklungsdatenbank

Emma Test hatte zunächst 0 anrechenbare Bestellungen. Nach vollständiger Zahlung der Rechnung Nr. 2 zur Bestellung Nr. 9 zeigte die Stammkundinnenübersicht automatisch 1 anrechenbare Bestellung an.

## Tests für F-010

Am 11.12.2026 waren alle 44 automatisierten Tests, die Code- und Typprüfung und der Produktionsbuild mit Webpack erfolgreich.

| Prüfung | Beobachtung |
|---|---|
| BR-02 · Bestellhistorie und Berechnung | Die Tests prüften die vier Verkaufskanäle, offene Liefermengen, produktspezifische Summen, Ausschlüsse, fehlende Historie und die Rundung auf ganze Stück. Die Berliner Tagesgrenzen wurden auch beim Wechsel der Sommerzeit geprüft. |
| Chromium · Übernahme und Bestandswarnung | Bei 45 bestellten Stück im 90-Tage-Fenster zeigte die App 7 Stück als Vorschlag an. Die Übernahme befüllte das Feld, der gespeicherte Wert blieb bis zum ausdrücklichen Speichern bei 3. Danach erschien bei 5 verfügbaren Stück die Warnung. Nach einer Anpassung auf 5 verschwand sie. Bei einem Produkt ohne Bestellhistorie ließ sich der Mindestbestand weiterhin manuell ändern. |
| Vorhandene Daten | Die Browserprüfung lief mit einer separaten Kopie. Die Prüfsumme der Entwicklungsdatenbank blieb identisch. |

### Manueller Test mit der Entwicklungsdatenbank

Für die Lavendelseife schlug die App anhand von 152 bestellten Stück in 90 Tagen einen Mindestbestand von 24 Stück vor. Der Vorschlag wurde übernommen und gespeichert. Beim erneuten Öffnen zeigte die Produktbearbeitung den gespeicherten Mindestbestand von 24 Stück korrekt an.

## Tests für F-011

Am 11.12.2026 waren alle 47 automatisierten Tests, die Code- und Typprüfung und der Produktionsbuild mit Webpack erfolgreich.

| Prüfung | Beobachtung |
|---|---|
| BR-01 · Auswahl und Frist | Die Übersicht zeigte nur unbestätigte Instagram- und E-Mail-Anfragen mit tatsächlich abgelaufenem Link. Der genaue Ablaufzeitpunkt, fehlender Link oder Ablaufzeitpunkt, bestätigte Anfragen und andere Kanäle wurden geprüft. |
| Chromium · Kontaktvorbereitung | Bei einer E-Mail-Anfrage ließ sich die Vorlage bearbeiten und kopieren. Der geöffnete E-Mail-Entwurf enthielt den richtigen Empfänger und den bearbeiteten Inhalt. Der Test fing den Aufruf des Mailprogramms ab. Bei Instagram erschien der Profillink nur für einen eindeutigen Handle. Der Link zur Kundenhistorie führte zur passenden Anfrage. |
| BR-01 · Erneute Bestätigung | Automatisierte Tests und Chromium bestätigten, dass der alte Link ungültig blieb. Kontaktvorbereitung und erneute Anfrage ließen den Bestand frei. Erst die verbindliche Bestätigung über den neuen Link reservierte die bestellte Menge. |
| Vorhandene Daten | Die Browserprüfung lief mit einer separaten Kopie. Die Prüfsumme der Entwicklungsdatenbank blieb identisch. |

### Manueller Test mit der Entwicklungsdatenbank

Die Übersicht zeigte die abgelaufene Instagram-Anfrage #10 korrekt an. Die Kontaktvorlage enthielt den Kundennamen und die Anfragenummer. Die Nachricht ließ sich erfolgreich kopieren. Es wurde keine echte Nachricht verschickt.

## Tests für F-012

Am 11.12.2026 waren alle 48 automatisierten Tests, die Code- und Typprüfung und der Produktionsbuild mit Webpack erfolgreich.

| Prüfung | Beobachtung |
|---|---|
| BR-03 und BR-05 · Auslöser und Empfängerinnen | Die Tests prüften den Start des Vorabfensters, reguläre Chargen, erstmals verfügbare Restposten, den Ausgangsbestand und verpasste Vorabfenster. Eine vollständig reservierte Charge erzeugte keine Vorschau. Aktiver Status, Nachfrist und manuelle Verlängerung wurden bei der Empfängerauswahl berücksichtigt. |
| Wiederholungen und Neustart | Zwei getrennte Prozesse prüften gleichzeitig. Pro Kundin, Charge und Anlass blieb genau ein Eintrag bestehen. Ein späterer Prüflauf erzeugte keine Duplikate. |
| Chromium · Automatischer Testpostausgang | In einer separaten Datenbank wurden eine reguläre Charge und eine Vorabcharge in der App gebucht. Der automatische Minutenlauf erzeugte drei Vorschauen für die aktive Testkundin, darunter die Restpostenvorschau für die kurz haltbare reguläre Charge. Die Vorschau zeigte auch das Ende des Vorabzugangs. Die inaktive Testkundin und der alte Restposten erschienen nicht im Testpostausgang. Ein neuer Prüfprozess meldete null zusätzliche Einträge. |
| Vorhandene Daten | Nach der Prisma-Migration stimmten alle bisherigen Werte in den zwölf Fachtabellen mit der Sicherung überein. Integritäts- und Fremdschlüsselprüfungen waren fehlerfrei. |

### Manueller Test mit einer Kopie der Entwicklungsdatenbank

Der Prüfprozess erzeugte für Charge #5 automatisch eine Benachrichtigung. Der Testpostausgang zeigte sie mit der korrekten Empfängerin und Nachricht an.

### Nachprüfung des lokalen Lieferumfangs

| Prüfung | Beobachtung |
|---|---|
| Verkaufbare Ware und Empfängerinnen | Der Regressionstest bestätigte, dass abgelaufene, vollständig reservierte und wegen ungeprüfter Allergene gesperrte Ware keine Vorschau auslöst. Nach der Allergenfreigabe entstanden die passenden Vorschauen für aktive Stammkundinnen. Nachfrist, Verlängerung und verstrichener Vorabzugang wurden weiterhin geprüft. |
| Automatischer Minutenlauf auf einer Datenbankkopie | Ohne geöffnete App-Seite erstellte der laufende Prozess Vorschauen für eine reguläre Charge, eine Vorabcharge und einen neu verfügbaren Restposten. Der Altbestand und die inaktive Testkundin lösten keine Vorschau aus. Parallele Prüfläufe nach einem Neustart erzeugten keine Duplikate. |
| Chromium · Testpostausgang | Ohne Anmeldung war der Bereich gesperrt. Mit Anmeldung waren Empfängerin, Betreff, Inhalt, Anlass und Erstellungszeit sichtbar. Die Seite kennzeichnete die Einträge als lokale Vorschauen. Der Test verwendete synthetische Kontaktdaten und lokalen Betrieb. |
| Gesamtprüfung | Alle 62 automatisierten Tests, Codeprüfung, Typprüfung und Produktionsbuild waren erfolgreich. Die ursprüngliche Datenbank blieb unverändert. |
| Manueller Test auf einer separaten Datenbankkopie | Die Anmeldung leitete in der lokalen Testinstanz zum geschützten Testpostausgang weiter. Die automatisch erzeugte Vorschau war sichtbar. Nach erneutem Laden blieb es bei einem Eintrag. |

## Tests für F-013

Am 11.12.2026 waren alle 49 automatisierten Tests, die Code- und Typprüfung und der Produktionsbuild mit Webpack erfolgreich.

| Prüfung | Beobachtung |
|---|---|
| BR-05 · Bestellhistorie | Der Test prüfte alle vier Kanäle, Zeitgrenzen über den Wechsel zur Sommerzeit, Wiederkäufe, Kundengruppen und gespeicherte Stückpreise. Unbestätigte, unvollständig bezahlte oder gelieferte, stornierte und zurückgesendete Bestellungen wurden ausgeschlossen. |
| Chromium · Auswertung und Bestellhistorie | Die Prüfung mit einer Datenbankkopie bestätigte Kennzahlen, Diagramme, Zeitraum- und Gruppenfilter, leere Ergebnisse, Sortierung in beiden Richtungen, Mobilansicht und den Sprung zur Bestellhistorie. Die Prüfsumme der Entwicklungsdatenbank blieb identisch. |
| Manueller Test · Entwicklungsdatenbank | Die Auswertung ließ sich über „Kundenverhalten“ öffnen. Beim manuellen Test fielen die Next.js-Meldung „Blocking Route“ sowie fehlende Balken und zusammenstehende Produkt- und Kanalbeschriftungen auf. |
| Next.js · Zeitberechnung | Die Seite wartet mit `connection()` auf eine Anfrage, bevor sie den aktuellen Zeitpunkt für die Auswertung ermittelt. Aufruf und Filterwechsel liefen im Turbopack-Entwicklungsmodus ohne Renderingfehler. |
| Turbopack · Diagramme | Die Diagrammstile liegen im globalen Stylesheet und sind auf die Auswertung begrenzt. Chromium bestätigte bei 1280 und 375 Pixeln sichtbare Balken für positive Werte, eine sichtbare Grundlinie bei null sowie Abstand zwischen Beschriftung und Zahl. Die Prüfsumme der Entwicklungsdatenbank blieb identisch. |

## Tests für F-014

Am 11.12.2026 waren alle 51 automatisierten Tests, Codeprüfung, Typprüfung und Produktionsbuild mit Webpack erfolgreich.

| Prüfung | Beobachtung |
|---|---|
| BR-02 und BR-03 · Restpostenrabatt | Die Tests prüften die Übergänge der Rabattstaffel, Cent-Rundung, den Berliner MHD-Tageswechsel und den Ausschluss vollständig reservierter Ware. |
| BR-05 · Kaufhistorie | Die Tests prüften das 365-Tage-Fenster, alle vier Kanäle, den Kauf desselben Produkts, die Priorität aktiver Stammkundinnen und die Ausschlüsse für unbestätigte, unbezahlte, teilweise gelieferte, stornierte und zurückgesendete Bestellungen sowie Wiederverkäufer. |
| Chromium · Angebot und Buchung | Der Browser prüfte den vorgeschlagenen Rabatt von 30 %, die Änderung auf 22,5 %, den bearbeiteten und kopierten Angebotstext, den Sprung in die Bestellhistorie und die Mobilansicht. Die Buchung speicherte drei Stück zum angezeigten Sonderpreis von 10,07 €. Abgelaufene, vollständig reservierte und ausverkaufte Chargen blieben auch beim direkten Aufruf vom Verkauf ausgeschlossen. Die Prüfung lief mit einer separaten Datenbankkopie. |

### Manueller Test mit der Entwicklungsdatenbank

Bei 14 Tagen Restlaufzeit schlug die App für Charge #4 einen Rabatt von 20 % vor und empfahl Emma Test als Kundin. Nach der Änderung auf 30 % zeigte sie den korrekten Sonderpreis von 6,93 € pro Stück. Das Verkaufsformular übernahm Charge, Kundin und Rabatt. Der Angebotstext ließ sich erfolgreich kopieren.

## Nachprüfung der Stornierungslogik für F-009

Am 11.12.2026 geprüft. Die Korrektur betrifft auch die Bestandsanzeige (F-001), Auslieferung (F-004) und Rechnungen (F-006).

| Prüfung | Beobachtung |
|---|---|
| BR-02 und BR-05 · Storno und Bestand | Automatisierte Tests bestätigten, dass Stornos Reservierungen und offenen Bedarf aufheben, neue Bestellungen die freigegebene Ware verwenden können und eine Wiederholung den ursprünglichen Stornozeitpunkt erhält. |
| Lieferung und Rechnung | Parallele Aufrufe über dieselbe App und die Wiederholung bereits gebuchter Vorgänge wurden geprüft. Eine nach dem Storno gestartete Buchung kann weder eine neue Lieferung noch eine neue Rechnung anlegen. Bei vollständig ausgelieferter Bestellung führt die App zum Rücksendungsablauf. |
| Chromium · Storno und Zahlung | Veraltete Liefer- und Rechnungsformulare wurden serverseitig abgewiesen. Nach einer Teillieferung blieben Chargenzuordnung, Rechnung und erste Zahlung erhalten. Der Zahlungseingang zur vorhandenen Rechnung ließ sich bei sichtbarem Stornostatus buchen. Die sechs freien Stück konnten anschließend erneut bestellt und geliefert werden. |
| Gesamtprüfung | Alle 54 automatisierten Tests, Codeprüfung, Typprüfung und Produktionsbuild waren erfolgreich. Für Buchungen wurde eine separate Datenbankkopie verwendet. |

## Nachprüfung der Verwaltungsanmeldung und des öffentlichen Checkouts

| Prüfung | Beobachtung |
|---|---|
| An- und Abmeldung | Chromium prüfte die verdeckte Kontoeinrichtung, die mobile Anmeldung, falsche Zugangsdaten, das Secure-Cookie im Produktionsmodus und die Abmeldung. Danach führten direkte Aufrufe, Rücknavigation und die Übermittlung eines bereits geöffneten internen Formulars wieder zur Anmeldung. |
| Verwaltungsseiten und Buchungen | Alle neun internen Routen einschließlich Unterseiten wurden mit und ohne Sitzung geprüft. Ein Vorabruf ohne Sitzung enthielt keine Kundendaten. Mit Sitzung ließen sich Lieferung, Rechnung und Teilzahlung buchen. |
| F-002, F-003 und F-005 | Ein Gast bestellte ohne Anmeldung zum regulären Preis, obwohl seine E-Mail auch einem Wiederverkäufer gehörte. Der gültige Bestätigungslink funktionierte ohne Anmeldung. Abgelaufene und ungültige Links wurden abgewiesen. |
| Gesamtprüfung | Alle 57 automatisierten Tests, Codeprüfung, Typprüfung und Produktionsbuild waren erfolgreich. Die Migration erhielt auf der Prüfungskopie die vorhandenen Fachdaten. |
| Manueller Test mit der lokalen Entwicklungsdatenbank | Anmeldung und Abmeldung waren erfolgreich. Der Zugriff auf die Verwaltung war ohne Anmeldung gesperrt. Die bisherigen Lagerdaten waren nach der Migration weiterhin vorhanden. |

## Nachprüfung des persönlichen Website-Bestellzugangs

| Prüfung | Beobachtung |
|---|---|
| BR-01 · Bestellübersicht und Zugang | Tests decken einmalige Einlösung, Ablauf, Ersatz, Widerruf, Sitzungsdauer, neue Allergenhinweise und die erneute Bestätigung nach Ablauf der Übersicht ab. |
| BR-02, BR-04 und BR-05 · Buchung | Geprüft wurden Preis und Frist über und unter der Mindestmenge, Preisänderungen nach der Übersicht, Übereinstimmung mit der Rechnung, Treuerabatt, Vorabreservierung und Chargenzuordnung. Paralleles Abschicken erzeugte nur eine Bestellung. |
| Chromium · Desktop und Mobil | Einmallink in der Verwaltung erstellt, auf dem Mobilformat eingelöst und zweimaliges Abschicken geprüft. Der Browserdurchlauf bestätigte den Preiswechsel an der B2B-Mindestmenge, 14 Tage Zahlungsfrist bei gültiger Vereinbarung, Treuerabatt mit Vorabzugang und regulären Gastpreis ohne Vorabreservierung. |
| Gesamtprüfung | Alle 61 automatisierten Tests, Codeprüfung, Typprüfung und Produktionsbuild waren erfolgreich. Die neue Migration wurde auf der Prüfdatenbank und anschließend nach Sicherung auf der lokalen Entwicklungsdatenbank angewendet. |
| Manueller Test · Gastbestellung | Drei Stück zu je 9,90 € wurden vollständig reserviert. Die Zahlungsfrist betrug 48 Stunden. |
| Manueller Test · Wiederverkäuferbestellung | Der persönliche Einmallink führte zum Checkout mit 22 % Rabatt. Für 50 Stück wurden 7,72 € je Stück, 386,00 € insgesamt und 14 Tage Zahlungsfrist angezeigt. Die Bestellung erschien in der richtigen Kundenhistorie. Frühere Bestellungen blieben unverändert. |

## Abschlussprüfung der Oberfläche · 12.12.2026

Die Änderungen betreffen die Darstellung der bestehenden Abläufe F-001 bis F-014. Farben und Schriften bleiben erhalten. Die manuellen Designprüfungen waren erfolgreich.

| Prüfung | Ergebnis |
|---|---|
| Browser und Bildschirmgrößen | Chromium bei 320 × 568, 375 × 812, 390 × 844, 430 × 932, 768 × 1024, 1280 × 800 und 1440 × 900. WebKit bei 375 × 812 und 390 × 844, Firefox bei 1280 × 800. Alle zehn Kombinationen bestanden. Die mobilen Ansichten wurden mit Touch-Eingabe simuliert. |
| Navigation und Bedienung | Anmeldung, Menü per Tastatur und Touch, Schließen mit Escape und nach Seitenwechsel sowie Abmeldung geprüft. Die Verwaltungsseiten einschließlich Testpostausgang, Kundensuche ohne Treffer und öffentlicher Bestellung wurden aufgerufen. |
| Darstellung | Vorher- und Nachher-Aufnahmen bei 375 und 1280 Pixeln. In den geprüften Ansichten keine abgeschnittenen Buttons, Tabellenwerte oder Checkboxen und kein seitlicher Seitenüberlauf. Mobile Karten zeigen Werte mit Beschriftungen. In der Kundenauswertung bleibt die Vergleichstabelle separat scrollbar. |
| Buchungen bei 320 Pixeln | Produkt mit langem Namen und Allergenhinweis angelegt, Charge eingebucht, Kundeneintrag angelegt und gesucht, Instagram- und E-Mail-Anfragen per Link bestätigt, Messeverkauf und Restposten gebucht und Kundenhistorie geöffnet. Keine Nachrichten verschickt. |
| Bestellung und Abrechnung | Fehlende Allergenbestätigung geprüft, Gastbestellung abgeschlossen, in zwei Schritten geliefert, Rechnung erstellt und Teilzahlung verbucht. Die Liefermenge blieb beim Wechsel zwischen Hoch- und Querformat erhalten. Zeitraum und Sortierung in der Kundenauswertung geprüft. |
| Technische Prüfung | Alle 62 automatisierten Tests, Codeprüfung, Typprüfung und Produktionsbuild mit Webpack erfolgreich. Nach dem Wechsel auf eine mit macOS 14 kompatible WebKit-Version bestanden beide Mobilgrößen. Eine Meldung zum Next.js-Diagnosezugriff trat bei der Wiederholung nicht mehr auf. |
| Daten und Abnahme | Browserbuchungen auf separater SQLite-Kopie, automatisierte Tests mit isolierten Testdatenbanken. Die Prüfsumme der ursprünglichen Datenbank blieb gleich. Für die manuelle Abnahme wurde eine frische Kopie ohne die automatischen Testbuchungen verwendet. |
| Manuelle Designprüfung | Alle manuell geprüften Ansichten bestanden. Die kleinste Smartphone-Breite von 320 Pixeln konnte manuell nicht geprüft werden. Der automatisierte Test in Chromium bei 320 × 568 Pixeln war erfolgreich. |

## Klärungsstand am 12.12.2026

### Für die lokale Version umgesetzt

- **F-002, F-003, F-005** — Gäste und bestehende Kundeneinträge sind getrennt. Persönliche Konditionen auf der Website erfordern den Einmallink. Der Instagram-Kundentyp wird bei der Erfassung festgehalten.
- **F-003, F-007** — E-Mail und Instagram werden manuell erfasst. Der 24-Stunden-Link macht die Bestellung bei Bestätigung verbindlich. Eine Messeübergabe aktualisiert den Bestand direkt in der laufenden App.
- **F-001 bis F-003** — Der Prüfstatus unterscheidet ungeprüfte Produkte, geprüfte Produkte ohne relevante Allergene und Produkte mit Hinweis. Ungeprüfte Angaben sperren den verbindlichen Abschluss. Bestätigte Hinweise bleiben gespeichert.
- **F-001, F-004, F-006, F-009** — Stornierte Restmengen geben Reservierungen frei. Vorhandene Rechnungen, Zahlungen und Lieferungen bleiben erhalten. Zurückgesendete Bestellungen zählen nicht für den Treuestatus.

### Vorläufige fachliche Entscheidungen

- **F-005, F-006** — Ohne anwendbare B2B-Vereinbarung gelten im Website-Ablauf 48 Stunden. Fehlt bei anderen Wiederverkäuferbestellungen eine Frist, wird beim Erstellen der Rechnung ein Datum erfasst. Überfällige Restbeträge bleiben buchbar.
- **F-008, F-009** — Beim Restpostenverkauf gilt ausschließlich der Sonderpreis. Den Vorabzugang legt Nina je Charge fest. Der persönliche Kontakt zu Stammkundinnen erfolgt manuell.
- **F-001, F-004** — Neu produzierte Ware kann bei der Lieferung für ältere Fehlmengen genutzt werden. Eine automatische Verteilung auf alle offenen Bedarfe ist fachlich noch nicht festgelegt.

### Weiterhin offen

Offen bleiben insbesondere Erstattungen und Rückbuchungen, automatische Folgen eines Zahlungsverzugs, externe Schnittstellen und Versand, Offlinebetrieb auf Messen, getrennte Bestätigung mehrerer Allergene, Nachproduktionstermine und Vertragskündigungsfristen. Die [Entscheidungshistorie](decisions.md) erläutert die jeweiligen Grenzen.

### Ursprünglicher Fragenkatalog

Die folgende Tabelle bewahrt den damaligen Wortlaut. Welche Fragen inzwischen beantwortet sind, steht im Klärungsstand darüber.

| Betrifft | Vor der Umsetzung zu klären |
|---|---|
| F-002, F-003, F-006 | Was geschieht nach Ablauf der 48-stündigen Zahlungsfrist? Wie werden Stornierungen, Rücksendungen nach Versand und Erstattungen abgewickelt? |
| F-003, F-007 | Wie werden Instagram-DMs und E-Mails technisch eingebunden? Wann werden E-Mail-Bestellungen verbindlich, und wie wird der Messebestand unmittelbar aktualisiert? |
| F-001, F-002, F-003 | Wer prüft Allergenangaben, wie wird die Prüfung dokumentiert und soll sie dauerhaft Voraussetzung für die verbindliche Bestellung sein? Wie werden mehrere relevante Allergene je Produkt und die zugehörigen Bestätigungen dokumentiert? Wie werden Kundinnen informiert, wenn ein korrigierter Hinweis eine bereits bestätigte Bestellung betrifft? |
| F-001, F-004 | Wie werden Produktionsmengen und voraussichtliche Fertigstellungstermine für Nachproduktionen verwaltet? |
| F-005 | Soll bei Instagram dauerhaft der Kundentyp zum Zeitpunkt der Anfrageerfassung gelten? Wie werden Kündigungsfristen für Wiederverkäufervereinbarungen gespeichert und überwacht? Welches Zahlungsziel gilt ohne anwendbare B2B-Vereinbarung? Wie bestätigen Wiederverkäufer ihre Identität vor einer öffentlichen Website-Nutzung? |
