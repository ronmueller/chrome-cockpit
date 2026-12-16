# Changelog

## 5.1.0
- Radio in der Seitenleiste: Play/Stopp, Lautstärke, Senderwahl; Virgin Radio voreingestellt.
- Wiedergabe im Hintergrund (Offscreen-Dokument): läuft weiter, wenn das Cockpit
  geschlossen oder ein Link geöffnet wird.
- Klick auf das Cockpit-Symbol in der Chrome-Leiste startet/stoppt das Radio (Badge ♪).
- Senderliste verwalten: hinzufügen, umbenennen, entfernen.
- Neue Berechtigung `offscreen` (ohne Warnung in Chrome).

## 5.0.1
- «Cockpit Health» und der Knopf «Aufräumen» zeigen dieselbe Zahl (`tidyCounts`);
  optionale Vorschläge stehen im Tooltip.
- Themen-Erkennung: Adressen werden auch an Punkten getrennt, allgemeine Wörter
  («store», «shop», «tools» …) zählen halb. Behebt u.a. den falschen Vorschlag,
  «Drohnen» (DJI Store) mit «Einkaufen» zusammenzuführen.
- Hell/Dunkel-Knopf mit deutlichem Mond-/Sonnen-Symbol statt «◐».

## 5.0.0
- Neuer Arbeitsbereich: Seitenleiste mit Bereichen und Verwaltung, Bereichskopf mit
  Übersicht und Kachel «Cockpit Health» (Anzahl Analysehinweise).
- Favoriten mit Stern, je Bereich, synchronisiert (`settings.favorites`).
- «Zuletzt verwendet» nach optionaler Freigabe des Chrome-Verlaufs.
- Befehlspalette (Knopf «Befehle» / `Ctrl+K`) für Lesezeichen und Befehle.
- Umschalter Hell/Dunkel, Kompakt/Standard, Liste/Kacheln.
- Designs umbenannt: «Professional – hell/dunkel», «Swiss Minimal – hell».
- Neue Icons. Keine zusätzlichen Berechtigungen oder externen Bibliotheken.

## 4.2.0
- Aufräumen nach Inhalt: Gruppen mit ähnlichem Inhalt (Themen, Begriffe, Websites)
  werden zum Zusammenführen vorgeschlagen, auch bei verschiedenen Namen – mit Begründung.
- Links, die inhaltlich besser in eine andere Gruppe passen, werden zum Verschieben vorgeschlagen.
- Neue Option «Als Untergruppe von …» statt Zusammenführen.
- Privat und Geschäft werden nie verglichen (Duplikate, ähnliche Links, Zusammenführen).

## 4.1.0
- Neue Designs «Studio» (Standard), «Studio dunkel» und «Klar»: ruhige Grautöne,
  feine Linien, Farbpunkte statt Emojis, dezenter Farbverlauf je Bereich.
- Alte Designs «Aurora», «Bento», «Kacheln» und «Glas» entfernt; gespeicherte
  Einstellungen wechseln automatisch auf «Studio».
- Bearbeiten-Modus: Knöpfe einfarbig und erst beim Überfahren einer Zeile sichtbar.
- Fehler behoben: Die Seite springt beim Verschieben im Bearbeiten-Modus nicht mehr.

## 4.0.1
- Untergruppen starten immer zugeklappt; aufgeklappte bleiben offen (pro Computer gemerkt).

## 4.0.0 – Cockpit
- Neuer Name «Cockpit» (Erweiterung und Tab-Titel).
- Tab-Sets: angepinnte Tabs pro Bereich speichern, mit einem Klick angepinnt öffnen
  (ohne Doppelte), optional automatisch beim Start von Chrome; Sets im Google-Konto.
- 📌-Knopf an Links im Bearbeiten-Modus.
- Neue Berechtigung `tabs`, Hintergrundskript `background.js`.

## 3.1.0
- Gruppen jederzeit am Titel ziehen: vor/nach andere Gruppen oder ans Spaltenende.
- Spalten-Anordnung wird gespeichert.
- Knopf und Taste `C`: alle Gruppen zu-/aufklappen; Zustand bleibt beim Start erhalten.

## 3.0.0
- Spalten bleiben beim Auf-/Zuklappen stabil.
- Gruppenfarben und Themen-Symbole.
- Neue Designs «Aurora» (dunkel) und «Bento» (hell).
- Struktur-Assistent «Nach Thema ordnen» mit Vorschau.
- `⤴` löst Gruppen im Bearbeiten-Modus auf.

## 2.1.0
- Spaltenlayout per JavaScript (kürzeste Spalte), keine leeren Spalten mehr.
- Gruppen und Untergruppen zuklappbar; grosse Untergruppen starten zugeklappt.
- Migration auf «Liste» als Standardansicht korrigiert.

## 2.0.0
- Kompakte Kopfzeile, Liste als Standard, kleinere Kacheln mit zweizeiligen Namen.
- Aufräumen: Unterschiede in Adressen markiert, ähnliche Links, «Diesen behalten».
- Vorschläge zum Zusammenführen von Gruppen; Zuordnung loser Links per Name.
- Rückgängig stellt auch zusammengesetzte Aktionen vollständig wieder her.

## 1.x
- Erste Version: Lesezeichen nach Privat/Geschäft, Bearbeiten, Drag & Drop, Rückgängig,
  Duplikate und Sortiervorschläge, Designs «Kacheln» und «Glas», HTML-Export.
