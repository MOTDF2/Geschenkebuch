# Geschenkebuch

Private Offline-PWA (iPhone-Homescreen): wer hat wem wann zu welchem Anlass was geschenkt. Ohne Login, ohne Cloud, Daten nur auf dem Gerät.

- **Hosting:** GitHub Pages, `https://motdf2.github.io/Geschenkebuch/`
- **Dateien:** `index.html` (ganze App), `sw.js`, `manifest.json`, `icon-192.png`, `icon-512.png`, `CLAUDE.md`, `tests/app.test.js` (Browsertest mit Playwright)

## Pflicht bei jeder Änderung
1. `CACHE_NAME` in `sw.js` hochzählen (die App zeigt die Version daraus unter «Mehr»).
2. JS-Syntax prüfen, `node tests/app.test.js` ausführen und für neue Abläufe ergänzen.
3. Keine externen Abhängigkeiten (CDN, Schriften).
4. Diese Datei nachführen.
5. Git: Branch → Dateien einzeln `git add` → PR gegen `main` → nach fehlerfreien Tests selbst mergen.

## Datenmodell
IndexedDB `geschenkebuch-db`, Store `kv` (Namen **nie ändern**), Keys:
- `persons`: `{id, name, birthday, note}`; `birthday` = `JJJJ-MM-TT`, `--MM-TT` (Jahr unbekannt) oder `''`
- `occasions`: `{id, name, day, birthday}`; `day` = `MM-TT` oder `''` (Datumsvorschlag); `birthday:true` = Vorschlag aus dem Geburtstag der beschenkten Person
- `gifts`: `{id, date, occasionId, from[], to[], kind, what, amount, note}`; `kind` = money/item/trip/voucher/other; `amount` = CHF-Gesamtbetrag oder `null`
- `ideas` (ab v2): `{id, personId, what, amount, note}`; Geschenkidee für eine Person, `amount` = Preis in CHF oder `null`
- `settings`: `{lastBackup, backupReminderDays}`

Neue Felder immer optional (`create…()` liefert Standardwerte). Schreiben nur über `commit({key: wert})`: speichert zuerst in einer Transaktion, übernimmt danach den Zustand.

**Backup:** JSON `{app:'geschenkebuch', version:1, exportedAt, data:{persons, occasions, gifts, ideas, settings}}`. `ideas` fehlt in Backups aus v1 (dann leer). Import ersetzt alles, überspringt fehlerhafte Einträge, behält `lastBackup` des Geräts.

## Fachregeln
- Eine gemeinsame Personenliste: Jede Person kann schenken und beschenkt werden. Namen sind eindeutig.
- Mehrere Schenkende und Beschenkte pro Geschenk möglich; niemand steht gleichzeitig auf beiden Seiten.
- Summen: «Geschenkt» = Betrag ÷ Anzahl Schenkende, «Erhalten» = Betrag ÷ Anzahl Beschenkte. In den Zeilen steht der Gesamtbetrag, bei geteilten Geschenken darunter der Anteil.
- Bei Art «Geld» ist der Betrag Pflicht, sonst die Beschreibung.
- Personenwahl im Geschenkformular per Dropdown (Wunsch des Nutzers, keine Auswahlfelder/Chips). Weitere Personen über «+ Weitere Person» mit je eigenem Dropdown, letzter Eintrag «+ Neue Person …».
- Geschenkzeilen kompakt auf zwei Zeilen: Datum ohne Jahr (steht in der Gruppe), Notiz nur als 📝.
- Neue Personen und Anlässe aus dem Geschenkformular werden erst mit dem Geschenk gespeichert.
- In Geschenken verwendete Personen und Anlässe lassen sich nicht löschen. Ideen einer gelöschten Person werden mitgelöscht (mit Hinweis).
- «Demnächst»: nächster Geburtstag jeder Person und Anlässe mit festem Datum, 12 Monate voraus; 29.02. gilt in Nicht-Schaltjahren als 28.02.
- Ideen zählen nie in Summen, Listen oder CSV. «Schenken» füllt das Geschenkformular vor; die Idee verschwindet erst, wenn das Geschenk an diese Person gesichert ist.

## Bewusst nicht eingebaut
Fotos, Cloud-Abgleich, «Bedankt»-Haken, Kalender-Export der Geburtstage, Bilanz zwischen zwei Personen (Entscheide des Nutzers vom 26.12.2026).

## iOS
Kopf- und Fusszeile `position:fixed`, Höhe per `measureBars()` als Body-Padding, die Seite scrollt; Sheets folgen `visualViewport`. Kein `100vh`/`innerHeight` für Höhen, kein `black-translucent`, kein `transform` auf Seiten. Eingabefelder mindestens 16 px.

## Offene Punkte
- Verhalten als Homescreen-App auf dem iPhone noch nicht bestätigt.
