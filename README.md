# Meine Rezepte

Rezepte fotografieren, Text erkennen lassen, speichern und wiederfinden. Läuft komplett im Browser, ohne Anmeldung.

- Gedruckter Text: [Tesseract.js](https://github.com/naptha/tesseract.js) im Browser, das Foto verlässt das Gerät nicht.
- Handschrift: mit eigenem Gemini-Schlüssel (unter „Gemini einrichten“; Flash-Lite zuerst, schwierige Rezepte automatisch mit 3.8 Flash oder ersatzweise 3.6 Flash) oder über eine beliebige KI per Kopieren und Einfügen.
- Rezepte, Fotos und Schlüssel liegen nur im Browser des Geräts. Die Sicherung ist eine JSON-Datei ohne Schlüssel.

Gelbe Stellen: Was beim Lesen unsicher war, steht im Text zwischen unsichtbaren Zeichen (`parse.js`, „Unsichere Stellen“) und wird neben dem Fotoausschnitt geprüft.

Bei Änderungen an CSS oder JS die Nummer hinter `?v=` in `index.html` erhöhen, sonst mischt der Browser alte und neue Dateien.

Kein Build: Die Dateien werden so ausgeliefert, wie sie hier liegen.

`ocr/worker.min.js` weicht an einer Stelle vom Original (6.0.1) ab: `l.data` wurde zu `l.code`, sonst startet die mitgelieferte deutsche Sprache nicht. Tesseract.js und die Sprachdaten stehen unter Apache 2.0 (`ocr/LICENSE.txt`), die Schrift Gabarito unter der SIL Open Font License.

## Testmodus

`#test` (Einstellungen, Testmodus) liest die Beispielbilder aus `test/` und vergleicht das Ergebnis mit der Abschrift in `test/liste.json`. Nur Bilder mit freier Lizenz aufnehmen.
