# Testanleitung für die lokale Hochschulversion

Für eine Vorführung genügt der [Schnellstart](../README.md#schnellstart-für-die-prüfung). Alle Namen und Kontaktdaten sind fiktiv. Externe Nachrichten sind für die Prüfung nicht erforderlich. Wählen Sie **einen** der beiden Wege.

- **Demo auf Port 3100** mit vorbereiteten Daten und sofort prüfbaren Zeitfällen. Folgen Sie dem Demorundgang direkt unten.
- **Reguläre App auf Port 3000** mit leerer Datenbank. Der [manuelle Aufbau](#manueller-aufbau) erklärt, wie dieselben Funktionen ohne vorbereitete Historie geprüft werden können. Die Sollwerte der beiden Wege unterscheiden sich.

## Demorundgang

Öffnen Sie die [Demo](http://127.0.0.1:3100/anmelden) mit der angezeigten Demo-Passphrase. Bleiben Sie auf diesem Rechner und verwenden Sie für Kundenlinks ein privates Fenster. Schließen Sie nach einer persönlichen Bestellung alle privaten Fenster, damit die Kundensitzung endet. Notieren Sie die Nummer von Gabis Bestellung.

**Ausgangslage** — Bei jedem Start werden die Daten relativ zum aktuellen Datum in Berlin erzeugt. Die Demo beginnt mit fünf Produkten, sieben Chargen, fünf Kundeneinträgen, 23 Bestellungen einschließlich Anfragen, 19 Rechnungen, 18 Zahlungen und drei lokalen Vorschauen. Anna Demo hat unter anderem eine Teilzahlung, eine offene Rechnung, ein Storno und eine Rücksendung. Beim Rosenöl stehen nur 2 Stück bei einem Mindestbestand von 4 zur Verfügung.

| Ablauf | Aktion in der Demo | Erwartetes Ergebnis |
|---|---|---|
| F-001 | Unter **Produktion & Bestand** „Kamillenmilch“ zu 8,50 € mit Mindestbestand 3 und geprüft ohne relevante Allergene speichern. Eine Charge mit 12 Stück, Herstellung gestern und MHD heute + 100 Tage ohne Vorabzugang einbuchen. | 12 Stück frei. Der laufende Prüfprozess kann eine weitere Nachricht für Emma erzeugen. |
| F-002 | Im privaten Fenster [Website-Bestellung](http://127.0.0.1:3100/bestellen) öffnen. Als Gabi Demo mit `gabi@example.invalid` 3 Lavendelseifen wählen. Erst ohne, dann mit Allergenbestätigung prüfen und abschicken. | Der Hinweis ist erforderlich. Gesamt 29,70 €, davon 3 Stück reserviert. |
| F-003 | In **Kunden & Instagram** Mia Beispiel suchen, auswählen und den Handle `mia_demo_01` speichern. Für 1 Lavendelseife einen Bestätigungslink erzeugen. Privat öffnen, Hinweis und Bestellung bestätigen. | Erst die Bestätigung reserviert 1 weiteres Stück. Die Bestellung erscheint in Mias Historie. |
| F-004 | Bei **Auslieferung** Gabis Bestellung auswählen. Zuerst 1, dann 2 Stück liefern. | Im Verlauf stammen insgesamt 2 Stück aus der früher ablaufenden und 1 aus der später ablaufenden Charge. |
| F-005 | **Grüne Ecke Demo** auswählen. Im Konditionsverlauf stehen 20 % und 30 Tage sowie aktuell 22 % und 14 Tage. **Bestellzugang erstellen**, privat öffnen und einlösen. 9 Pflegecremes prüfen. Über **Bestellung bearbeiten** 1 Lavendelseife ergänzen, Hinweis bestätigen, erneut prüfen und abschicken. | Erst 90,00 € bei 48 Stunden, dann 77,92 € bei 14 Tagen. Die frühere Shampoo-Bestellung über 103,20 € bleibt erhalten. |
| F-006 | Unter **Rechnungen** für Gabis Bestellung eine Rechnung erstellen. Heute per Überweisung zunächst 10,00 €, anschließend 19,70 € buchen. | Erst teilweise bezahlt, dann bezahlt. Beide Eingänge bleiben sichtbar. |
| F-007 | In **E-Mail & Messe** für Mia 1 Pflegecreme per E-Mail erfassen, den kopierten Link privat bestätigen. Anschließend für Mia auf **Messe** wechseln, jeweils 1 Creme bestellt und übergeben buchen. | Die E-Mail-Bestellung ist reserviert. Die Messeübergabe erscheint sofort als Lieferung. |
| F-008 | Unter **Produktion & Bestand** die Pflegecreme-Charge mit 10 Tagen Restlaufzeit öffnen. 1 Stück für Mia zum vorgeschlagenen Rabatt von 20 % verkaufen und MHD-Kenntnis bestätigen. | Der Preis beträgt 8,00 €. Vorherige Messeübergaben können den Chargenbestand bereits reduziert haben. |
| F-009 | **Stammkundinnen** öffnen. Danach im Messeformular abwechselnd Emma Test und Mia Beispiel wählen, ohne zu buchen. | Emma hat 6 qualifizierte Bestellungen, Mia 5 und Lea Muster 4. Für Emma kostet die Creme 9,00 €. Nur Emma hat bereits Zugriff auf 5 Ringelblumenbalsame. |
| F-010 | Bei **Pflegecreme → Produkt bearbeiten** den Vorschlag prüfen, übernehmen und speichern. | 45 Stück aus den letzten 90 abgeschlossenen Tagen ergeben aufgerundet 7 Stück Mindestbestand. Heutige Buchungen ändern diesen Wert nicht. |
| F-011 | **Kunden & Instagram → Abgelaufene Anfragen** öffnen. Bei Anna Demo **Kontakt vorbereiten** wählen, Text ändern und kopieren. | Je eine abgelaufene Instagram- und E-Mail-Anfrage sind sofort vorhanden. Kein Versand, keine Reservierung. |
| F-012 | **Stammkundinnen → Testpostausgang** öffnen. Betreff, Empfängerin und Text prüfen. Nach dem nächsten Minutenlauf die Seite neu laden. | Emma hat bereits Vorschauen zu neuer Charge, Restposten und Vorabzugang. Die Kamillenmilch aus F-001 kommt beim nächsten Lauf hinzu. |
| F-013 | **Kundenverhalten** öffnen, 365 Tage wählen, **Anzeigen**, nach Wert sortieren und Emma anklicken. | Emmas Historie zeigt sechs abgeschlossene Käufe über insgesamt 180,00 €. |
| F-014 | Bei den Restposten das Angebot für Pflegecreme öffnen. Emma auswählen, Rabatt von 20 auf 30 % ändern, Angebotstext kopieren und 1 Stück im vorausgefüllten Verkauf mit MHD-Bestätigung buchen. | Emma wird priorisiert. Der Sonderpreis beträgt 7,00 € ohne zusätzlichen Treuerabatt. |

**Optionale Nachprüfung** — Nach dem Rundgang unter **Stammkundinnen** Emma öffnen, eine der sechs bereits bezahlten Bestellungen aus der Historie (z. B. Bestellung #1) als zurückgesendet kennzeichnen und **Ausschluss speichern**. Die Nachfrist wird sofort sichtbar. Der neue Restpostenverkauf ohne Zahlung zählt noch nicht und eignet sich dafür nicht. Mit Begründung „Fiktiver Kulanzfall“ bis heute + 45 Tage verlängern. Bei **Grüne Ecke Demo** können Sie außerdem eine weitere Vereinbarung ab heute mit Mindestmenge 10, 25 % und 10 Tagen speichern. Kontrollieren Sie, dass die abgeschickte Bestellung aus F-005 ihren ursprünglichen Preis behält.

Für einen unveränderten Ausgangsstand die Demo mit `Ctrl+C` stoppen und `npm run demo` erneut starten. Für den Rundgang sind weder Änderungen der Systemzeit noch Eingriffe in die Datenbank nötig.

## Manueller Aufbau

Beginnen Sie mit der [Erstinstallation](../README.md#erstinstallation) in einem frischen Projektordner. Die folgenden Werte gelten nur für die reguläre App ohne vorbereitete Demodaten.

Führen Sie F-001 bis F-009 in dieser Reihenfolge durch. F-010 und F-011 sind damit bereits vorbereitet. Fahren Sie direkt mit F-012 bis F-014 fort. Für F-010 am nächsten Berliner Kalendertag zurückkehren, für F-011 mindestens 24 Stunden nach Erstellung des Links. Den Server können Sie während der Wartezeit stoppen. Verwenden Sie beim Neustart dieselbe Datenbank.

Ohne Wartezeit prüft `npm test` die zeitabhängigen Regeln mit vorgegebenen Testzeitpunkten. Die Testdaten erscheinen nicht in der Oberfläche. Die Systemuhr und die Datenbankdatei müssen Sie nicht verändern.

## Testfälle auf einen Blick

| Produktion und Verkauf | Kunden und Abrechnung |
|---|---|
| [F-001 Produkte und Chargen](#f-001) | [F-002 Website-Bestellung](#f-002) |
| [F-004 Auslieferung](#f-004) | [F-003 Instagram und Kundenpflege](#f-003) |
| [F-007 E-Mail und Messe](#f-007) | [F-005 Wiederverkäufer](#f-005) |
| [F-008 Restposten](#f-008) | [F-006 Rechnung und Teilzahlung](#f-006) |
| [F-010 Mindestbestand](#f-010) | [F-009 Stammkundinnenstatus](#f-009) |
| [F-012 Testpostausgang](#f-012) | [F-011 Abgelaufene Anfragen](#f-011) |
| [F-014 Verkaufsangebote](#f-014) | [F-013 Kundenverhalten](#f-013) |

## Vorbereitung

- Verwenden Sie für die Verwaltung das normale Browserfenster. Öffnen Sie Kundenlinks und Gastbestellungen in einem privaten Fenster auf demselben Rechner. Schließen Sie nach jedem persönlichen Einkauf alle privaten Fenster, damit keine Kundensitzung übernommen wird.
- Verwenden Sie das aktuelle Datum in Berlin als „heute“. Alle Datumsabstände sind Kalendertage. Notieren Sie die angezeigten Bestell- und Chargennummern. Die App vergibt sie selbst.
- Felder für nicht benötigte Produkte leer lassen. Versenden Sie keine Nachrichten und öffnen Sie keine externen Profile. Bei längeren Pausen erneut anmelden.
- Für eine kurze Vorführung bilden [F-001](#f-001), [F-002](#f-002), [F-004](#f-004) und [F-006](#f-006) einen vollständigen Ablauf vom Lager bis zur Zahlung.

## F-001

### Produktion einbuchen und Bestand prüfen · BR-02, BR-03

**Start** mit leerer Datenbank unter **Produktion & Bestand**. Legen Sie die Produkte einzeln mit **Produkt speichern** an.

| Produkt | Preis in € | Mindestbestand | Prüfstatus und Hinweis |
|---|---:|---:|---|
| Lavendelseife | 9,90 | 5 | Geprüft – mit Allergenhinweis, Text „Testhinweis Linalool“ |
| Pflegecreme | 10,00 | 3 | Geprüft – keine relevanten Allergene |
| Testöl | 5,00 | 4 | Geprüft – keine relevanten Allergene |

Buchen Sie unter **Charge einbuchen** jede Tabellenzeile separat. Herstellungsdatum ist heute, Vorabzugang bleibt leer. MHD bedeutet Mindesthaltbarkeitsdatum.

| Produkt | Menge | MHD |
|---|---:|---|
| Lavendelseife | 40 | heute + 120 Tage |
| Lavendelseife | 2 | heute + 60 Tage |
| Pflegecreme | 30 | heute + 120 Tage |
| Testöl | 2 | heute + 90 Tage |

**Erwartung** — 42 Seifen, 30 Cremes und 2 Öle sind frei. Beim Testöl erscheint die Mindestbestandswarnung. Die zweite Seifencharge läuft zuerst ab. Öffnen Sie **Produkt bearbeiten** und prüfen Sie den gespeicherten Hinweis.

## F-002

### Website-Bestellung abschicken · BR-01, BR-02

1. Öffnen Sie die [Website-Bestellung](http://localhost:3000/bestellen) als Gast. Geben Sie „Gabi Demo“ und `gabi@example.invalid` ein.
2. Wählen Sie 3 Lavendelseifen. Versuchen Sie **Bestellung prüfen** ohne Allergenbestätigung. Bestätigen Sie dann den Hinweis und prüfen Sie erneut.
3. Kontrollieren Sie den Preis und wählen Sie **Bestellung abschicken**. Notieren Sie die Nummer für F-004 und F-006.

**Erwartung** — Ohne Bestätigung ist kein Abschluss möglich. Die Bestellung kostet 29,70 €. Erst beim Abschicken werden 3 Stück reserviert. Es bleiben 39 frei. Die Zahlungsfrist beträgt 48 Stunden ab Bestätigung.

**Zusatzfall für Fehlmengen** — Bestellen Sie als Gast in einer weiteren Bestellung 5 Testöle. 2 werden reserviert, 3 bleiben als offener Bedarf sichtbar. Öffnen Sie bei dieser Bestellung **Auslieferung → Stornierung → Restmenge stornieren**. Danach sind 2 Öle wieder frei und der offene Bedarf entfällt. Die Seifenbestellung bleibt bestehen.

## F-003

### Kundendaten und Instagram-Bestätigung · BR-01, BR-02

1. Unter **Kunden & Instagram** einen Privatkunden „Mia Beispiel“ mit `mia@example.invalid` anlegen. **Kundendaten speichern**, nach „Mia“ suchen und den Treffer auswählen. Den Instagram-Handle `mia_demo_01` ergänzen und speichern.
2. Für Mia unter **Instagram-Anfrage erfassen** 1 Lavendelseife wählen. **Bestätigungslink erstellen** und den Link kopieren. Vor dem Öffnen in einem weiteren Tab den Bestand prüfen.
3. Den Link im privaten Fenster öffnen, Allergenhinweis bestätigen und **Bestellung verbindlich bestätigen**. Seite neu laden und Mias Bestellhistorie prüfen.

**Erwartung** — Der Link gilt 24 Stunden. Bis zur Bestätigung bleiben 39 Seifen frei, danach 38. Die Bestätigung startet die 48-Stunden-Frist. Ein erneuter Aufruf erzeugt keine zweite Reservierung.

## F-004

### Teil- und Volllieferung · BR-02, BR-03

1. Unter **Auslieferung** die Seifenbestellung von Gabi aus F-002 öffnen. Bei der Liefermenge 1 eintragen und **Lieferung buchen**.
2. Im Lieferverlauf Chargennummer und Menge prüfen. Anschließend die übrigen 2 Stück buchen.

**Erwartung** — Nach der ersten Buchung fehlen noch 2 Stück. Insgesamt stammen 2 Stück aus der Charge mit 60 Tagen und 1 Stück aus der Charge mit 120 Tagen Restlaufzeit. Das früheste MHD entscheidet unabhängig von der Eingabereihenfolge. Die Lieferung ist vollständig. Mias Reservierung bleibt bestehen.

## F-005

### Wiederverkäuferkonditionen · BR-04

1. Unter **Kunden & Instagram** über **Neuen Kundeneintrag anlegen** den Wiederverkäufer „Grüne Ecke Demo“ mit `handel@example.invalid` speichern und auswählen.
2. Unter **Konditionen verwalten** eine Vereinbarung ab gestern eintragen. Mindestmenge 10 Stück, Rabatt 20 %, Zahlungsziel 30 Tage, Enddatum leer. **Vereinbarung speichern**.
3. **Bestellzugang erstellen**, Link privat öffnen und **Bestellzugang öffnen**. 9 Pflegecremes wählen und **Bestellung prüfen**. Über **Bestellung bearbeiten** 1 Lavendelseife hinzufügen, Hinweis bestätigen und erneut prüfen. Erst jetzt abschicken.
4. Eine zweite Vereinbarung ab heute mit Mindestmenge 10, Rabatt 22 % und Zahlungsziel 14 Tage speichern. Mit neuem Zugang denselben Warenkorb prüfen und mit der ersten Bestellung in der Kundenhistorie vergleichen.

| Prüfung | Erwarteter Betrag | Zahlungsfrist |
|---|---:|---|
| 9 Cremes unter Mindestmenge | 90,00 € | 48 Stunden im Website-Ablauf |
| 9 Cremes und 1 Seife bei 20 % | 79,92 € | 30 Tage |
| Gleiche Mengen bei 22 % | 77,92 € | 14 Tage |

**Erwartung** — Die Mindestmenge gilt für den gesamten Warenkorb. Die erste Bestellung behält 79,92 € und ihre ursprüngliche Frist. Die zweite Übersicht müssen Sie nicht abschicken. Eine Gastbestellung mit derselben E-Mail-Adresse erhält keine B2B-Konditionen.

## F-006

### Rechnung und Teilzahlungen · BR-01, BR-04

1. Unter **Rechnungen** Gabis Seifenbestellung aus F-002 auswählen und **Rechnung erstellen**.
2. Als Eingangsdatum heute, als Zahlungsart Überweisung und als Betrag 10,00 € eintragen. **Zahlung buchen**.
3. Weitere 19,70 € buchen. Zum Vergleich die Rechnung zur ersten Handelsbestellung aus F-005 erstellen und die Fälligkeit prüfen.

**Erwartung** — Gabis Rechnung wechselt von offen über teilweise bezahlt mit 19,70 € Rest auf bezahlt. Beide Eingänge bleiben sichtbar. Die Frist läuft ab Bestellung. Die Handelsrechnung übernimmt 30 Tage trotz neuer Vereinbarung.

## F-007

### E-Mail-Anfrage und Messeverkauf · BR-01 bis BR-04

1. Unter **E-Mail & Messe** den Kanal **E-Mail**, Mia und 1 Pflegecreme wählen. **Bestätigungslink erstellen**, kopieren und privat öffnen. Bestellung bestätigen.
2. Erneut **E-Mail & Messe** öffnen. **Messe** und Mia wählen. Bei Pflegecreme jeweils 1 für **Bestellt** und **Übergeben** eintragen. **Messeverkauf buchen**.
3. Für [F-011](#f-011) eine weitere E-Mail-Anfrage über 1 Pflegecreme erstellen. Den Link lokal aufbewahren und **nicht bestätigen**. Uhrzeit notieren.

**Erwartung** — Die erste E-Mail-Bestellung reserviert erst nach der Bestätigung. Beim Messeverkauf ist die Übergabe sofort mit Charge im Lieferverlauf erfasst. Der dritte Vorgang bleibt ohne Reservierung.

## F-008

### Restposten erkennen und verkaufen · BR-02, BR-03

1. Für Pflegecreme zwei neue Chargen mit Herstellung heute und je 5 Stück buchen. MHD der ersten Charge heute + 30 Tage, der zweiten heute + 10 Tage.
2. Unter **Mögliche Restposten** die Charge mit 10 Tagen öffnen. Mia auswählen, 1 Stück und 20 % Rabatt eintragen. Kenntnis des MHD bestätigen und **Restpostenverkauf buchen**.

**Erwartung** — Am Buchungstag erscheint nur die Charge mit 10 Tagen als Restposten. Der Stückpreis beträgt 8,00 €. Die ausgewählte Charge hat noch 4 Stück. Bestehende Reservierungen bleiben gedeckt.

## F-009

### Stammkundinnenstatus und Vorteile · BR-05

1. Unter **Kunden & Instagram** einen neuen privaten Kundeneintrag „Emma Test“ mit `emma@example.invalid` anlegen. Verwenden Sie für alle sechs Vorgänge denselben Eintrag.
2. Wie in F-007 einen Messeverkauf von 1 Pflegecreme an Emma buchen, bestellt und übergeben jeweils 1. Unter **Rechnungen** die Rechnung erstellen und 10,00 € vollständig buchen.
3. Wiederholen, bis **insgesamt sechs einzelne** vollständig gelieferte und bezahlte Bestellungen vorliegen. Unter **Stammkundinnen** nach der vierten, fünften und sechsten Zahlung nachsehen.
4. Für Emma einen siebten regulären Messeverkauf öffnen und den Preis prüfen. Diesen Verkauf nicht buchen. Den Vorabzugang testen Sie in F-012.

**Erwartung** — Bei 4 und 5 erscheint Emma unter **Kurz vor dem Stammkundinnenstatus**, ab 6 unter **Aktiver Status**. Die nächste reguläre Creme kostet mit 10 % Treuerabatt 9,00 €. Sechs Stück in einer Bestellung zählen nur einmal.

**Optional nach F-014** — Emma unter **Stammkundinnen** öffnen. Eine vollständig gelieferte Bestellung als zurückgesendet kennzeichnen und **Ausschluss speichern**. Bei nun 5 anrechenbaren Bestellungen läuft die 30-tägige Nachfrist. Für eine Verlängerung ein Datum 45 Tage ab heute und die Begründung „Fiktiver Kulanzfall“ eintragen. **Verlängerung speichern** und den neuen Endtag prüfen. Dadurch wird keine Rückzahlung gebucht.

## F-010

### Mindestbestand vorschlagen und übernehmen · BR-02

Die Bestellungen aus F-002 und F-003 liefern bereits die Grundlage. Die Berechnung verwendet die **90 abgeschlossenen Berliner Kalendertage** vor heute. Am ersten Tag ist ein fehlender Vorschlag normal.

1. Ab dem Folgetag unter **Produktion & Bestand** bei Lavendelseife **Produkt bearbeiten** öffnen.
2. Zeitraum und Stückzahl prüfen. **Vorschlag übernehmen** wählen, den Feldwert kontrollieren und **Änderungen speichern**. Produkt erneut öffnen.

**Erwartung** — Bei genau 5 bestellten Seifen aus F-002, F-003 und F-005 ergibt sich aufgerundet 1 Stück aus 5 × 14 ÷ 90. Der Vorschlag befüllt zuerst nur das Feld. Erst das Speichern ändert den Mindestbestand. Weitere Bestellungen können die Berechnung verändern.

## F-011

### Abgelaufene Anfrage erneut aufgreifen · BR-01

1. Mindestens 24 Stunden nach F-007 den unbestätigten Link öffnen. Unter **Kunden & Instagram → Abgelaufene Anfragen** Mias Anfrage suchen.
2. **Kontakt vorbereiten** öffnen, Betreff und Nachricht bearbeiten, **Nachricht kopieren** prüfen. Ein geöffneter E-Mail-Entwurf kann ohne Versand geschlossen werden.
3. Über **E-Mail & Messe** eine neue Anfrage für Mia erstellen und ausschließlich den neuen Link bestätigen.

**Erwartung** — Der alte Link bleibt ungültig. Weder der Entwurf noch die neue Anfrage reserviert Ware. Erst die neue Bestätigung reserviert 1 Creme.

## F-012

### Automatische Nachrichtenvorschauen · BR-03, BR-05

**Voraussetzung** ist Emmas aktiver Status aus F-009. Öffnen Sie im Projektordner ein zweites Terminal mit derselben Datenbank wie die App.

1. Starten Sie `npm run notifications:watch`. Warten Sie den ersten Prüflauf ab. Bereits vorhandene Restposten dienen als Ausgangsbestand.
2. Legen Sie „Testbalsam“ für 6,00 € mit Mindestbestand 1 und geprüft ohne relevante Allergene an. Buchen Sie 5 Stück mit Herstellung heute und MHD heute + 90 Tage. Stellen Sie den **Beginn des Vorabzugangs** auf etwa fünf Minuten in der Zukunft in Berliner Ortszeit.
3. Buchen Sie zusätzlich 3 frei verfügbare Pflegecremes ohne Vorabtermin mit MHD heute + 20 Tage. Verwenden Sie für eine reguläre Neuankündigung eine weitere frei verfügbare Charge mit MHD heute + 120 Tage.
4. Nach Beginn des Vorabzugangs und dem nächsten Minutenlauf **Stammkundinnen → Testpostausgang** neu laden. Empfängerin, Anlass und Text prüfen. Nach einem weiteren Lauf auf doppelte Einträge prüfen.
5. Unter **E-Mail & Messe** im Messeformular abwechselnd Emma und Mia auswählen. Verfügbarkeit des Testbalsams vergleichen, ohne zu buchen. Den Prüfprozess mit `Ctrl+C` stoppen.

**Erwartung** — Emma erhält lokale Vorschauen für die neuen Anlässe. Im Vorabfenster sind für Emma 5 Balsame verfügbar, für Mia 0. Nach 24 Stunden erfolgt die allgemeine Freigabe. Die App verschickt keine Nachrichten. Für einzelne Prüfungen kann vor und nach den Buchungen jeweils `npm run notifications:watch -- --once` verwendet werden.

## F-013

### Kundenverhalten auswerten · BR-05

1. Unter **Kundenverhalten** 30 Tage und die private Kundengruppe auswählen. **Anzeigen** wählen.
2. Kennzahlen, meistgekaufte Produkte und Verkaufskanäle prüfen. Unter **Käufe je Kunde** zweimal auf dieselbe Spaltenüberschrift klicken. Über Emmas Namen die Bestellhistorie öffnen.
3. Zur Auswertung zurückkehren, 365 Tage und die Wiederverkäufergruppe wählen.

**Erwartung** — Vor dem optionalen Ausschluss aus F-009 erscheinen für Emma 6 Käufe über insgesamt 60,00 €. Die Sortierrichtung wechselt. Unbezahlte oder unvollständig gelieferte Bestellungen wie die Handelsbestellung aus F-005 zählen nicht. Eine leere Wiederverkäuferauswertung ist hier plausibel.

## F-014

### Restpostenrabatt und individuelles Angebot · BR-02, BR-03, BR-05

1. Unter **Produktion & Bestand** die Pflegecreme-Charge aus F-008 mit ursprünglich 10 Tagen Restlaufzeit suchen. Über **Angebot für Charge … vorbereiten** den Vorschlag öffnen.
2. Unter **Individuelles Angebot vorbereiten** Emma auswählen. Den **Angebotsrabatt in Prozent** von 20 auf 30 ändern. Den Text bearbeiten und **Angebotstext kopieren** wählen.
3. Über **Zum vorausgefüllten Restpostenverkauf** Kundin, Charge und Rabatt prüfen. Für 1 Stück die MHD-Kenntnis bestätigen und den Verkauf buchen.

**Erwartung** — Emma wird wegen ihrer abgeschlossenen Käufe desselben Produkts und ihres aktiven Status bevorzugt. Bei 7 bis 14 Tagen Restlaufzeit beträgt der Vorschlag 20 %. Mit 30 % kostet die Creme 7,00 €. Der Treuerabatt wird nicht zusätzlich abgezogen. Erst die Buchung reduziert den Chargenbestand.

## Abschluss

Für die mobile Prüfung das Browserfenster auf Smartphone-Breite verkleinern. Das Menü öffnen, eine Seite wählen und die Navigation mit der Tastatur prüfen. Kontrollieren Sie die lesbaren Chargenkarten, die anklickbaren Allergenhinweise und die erreichbaren Schaltflächen. In der Kundenauswertung lässt sich die breite Tabelle separat verschieben.

Über **Abmelden** die Sitzung beenden und die Verwaltungsseite erneut aufrufen. Sie sollte wieder zur Anmeldung führen. Zum Stoppen der App im ersten Terminal `Ctrl+C` drücken. Für ausstehende Zeitprüfungen die Datenbank aufbewahren. Die [README](../README.md) beschreibt den Neustart und die technischen Prüfungen.
