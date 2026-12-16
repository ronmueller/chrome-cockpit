# Cockpit

Chrome-Erweiterung, die die «Neuer Tab»-Seite durch ein persönliches Cockpit ersetzt:
deine Chrome-Lesezeichen, getrennt nach **Privat** und **Geschäft**, mit Aufräumhilfe,
Struktur-Assistent und gespeicherten Sets von angepinnten Tabs.

Die Lesezeichen bleiben normale Chrome-Lesezeichen. Jede Änderung im Cockpit geht direkt
über die Chrome-API in die Lesezeichen und wird von Chrome wie gewohnt über das
Google-Konto synchronisiert. Es gibt keinen Server und keine externen Dienste.

![Cockpit 5.0 im Design «Professional – hell»](docs/screenshot-studio.png)

## Inhalt

- [Installation](#installation)
- [Funktionen](#funktionen)
- [Bedienung](#bedienung)
- [Daten, Datenschutz und Berechtigungen](#daten-datenschutz-und-berechtigungen)
- [Projektaufbau](#projektaufbau)
- [Entwicklung](#entwicklung)
- [Weitere Dokumentation](#weitere-dokumentation)
- [Lizenz](#lizenz)

## Installation

1. Repository klonen (`git clone https://github.com/ronmueller/chrome-cockpit.git`) oder als ZIP herunterladen und an einen **festen Ort** legen.
2. In Chrome `chrome://extensions` öffnen und oben rechts den **Entwicklermodus** einschalten.
3. **Entpackte Erweiterung laden** wählen und den Ordner [`extension/`](extension/) angeben.
4. Einen neuen Tab öffnen. Fragt Chrome «Diese Seite behalten?», mit **Behalten** bestätigen.
5. Optional als Startseite: Chrome-Einstellungen → *Beim Start* → *Neuen Tab öffnen*.

**Aktualisieren:** Den Inhalt von `extension/` ersetzen (z.B. mit `git pull`) und in
`chrome://extensions` bei «Cockpit» auf den Pfeil zum Neuladen klicken.

> **Wichtig:** Chrome erkennt eine entpackte Erweiterung über ihren **Ordnerpfad**.
> Wird der Ordner verschoben oder umbenannt, gilt sie als neue Erweiterung: Einstellungen,
> Spalten-Anordnung, Auf-/Zuklapp-Zustand und Tab-Sets sind dann leer.
> Die Lesezeichen selbst bleiben immer erhalten.

## Funktionen

### Arbeitsbereich

- **Seitenleiste** mit den Bereichen Privat/Geschäft und der Verwaltung
  (Tab-Sets, Gruppen ein-/ausklappen, Bearbeiten, Aufräumen, Einstellungen).
- **Kopf des Bereichs** mit Anzahl Lesezeichen und Gruppen sowie der Kachel
  **Cockpit Health**: Anzahl Hinweise aus dem Aufräumen (Duplikate, ähnliche Links,
  Zusammenführen, Zuordnen) – dieselbe Zahl wie am Knopf «Aufräumen». Optionale
  Vorschläge (Namen, Sortierung …) stehen im Tooltip. Ein Klick öffnet das Aufräumen.
- **Favoriten:** Stern ☆ neben einem Lesezeichen (erscheint beim Überfahren) setzt es
  oben in die Favoriten. Favoriten gelten je Bereich und werden synchronisiert.
- **Zuletzt verwendet:** nach optionaler Freigabe des Chrome-Verlaufs die zuletzt
  besuchten Lesezeichen des Bereichs (Auswertung lokal).
- **Befehlspalette** (Knopf «Befehle» oder `Ctrl+K`): Lesezeichen beider Bereiche und
  Befehle suchen; Pfeiltasten und Enter wählen, `Esc` schliesst.
- Umschalter für **Hell/Dunkel** (Mond/Sonne oben rechts), **Kompakt/Standard** und
  **Liste/Kacheln** (über den Lesezeichen).

![Befehlspalette](docs/screenshot-befehle.png)

### Radio

Mini-Player in der Seitenleiste (Abschnitt **Radio**):

- **Play/Stopp**, Lautstärke und Senderwahl. Voreingestellt ist **Virgin Radio**
  (MP3-Stream, 192 kbit/s).
- Die Musik läuft im **Hintergrund** weiter – auch wenn du einen Link öffnest, den Tab
  wechselst oder das Cockpit schliesst. Ein neues Cockpit zeigt den aktuellen Stand.
- **Cockpit-Symbol in der Chrome-Leiste:** ein Klick startet oder stoppt das Radio;
  läuft es, zeigt das Symbol ♪.
- **Sender …** öffnet die Senderliste: weitere Sender mit Name und Stream-Adresse
  hinzufügen, umbenennen oder entfernen (wird im Google-Konto gespeichert).
- Beim Schliessen von Chrome stoppt das Radio.

<img src="docs/screenshot-radio.png" alt="Radio in der Seitenleiste" width="240">

### Lesezeichen nach Bereichen

- Zwei Bereiche: **Privat** und **Geschäft**, je ein Lesezeichenordner.
  Ordner mit diesen Namen werden automatisch gefunden, sonst bietet das Cockpit an, sie
  in der Lesezeichenleiste anzulegen (oder in den Einstellungen einen bestehenden zu wählen).
- Jeder Unterordner wird zu einer **Gruppe** (Karte), tiefere Ordner zu **Untergruppen**.
  Links direkt im Bereichsordner erscheinen in der Gruppe **Allgemein**.
- Gruppen und Untergruppen lassen sich **zuklappen**; der Zustand bleibt beim nächsten
  Start erhalten. Untergruppen starten zugeklappt und bleiben so, bis du sie aufklappst.
- Beim Bearbeiten springt die Seite nicht: Scroll-Position und Höhe bleiben erhalten.
- Jede Gruppe hat eine eigene **Farbe** (Farbpunkt).
- Spaltenlayout: neue Gruppen kommen in die kürzeste Spalte, die Anordnung bleibt danach
  stabil (Auf-/Zuklappen verschiebt nichts) und wird gespeichert.

### Bearbeiten

- **Bearbeiten-Modus** (Knopf oder Taste `E`): Namen direkt im Feld ändern,
  Links per Griff `⋮⋮` ziehen, `✎` für Adresse/Gruppe, `📌` ins Tab-Set, `×` löschen,
  `⤴` löst eine Gruppe auf (Inhalt eine Ebene höher).
- **Gruppen verschieben**: jederzeit am Titel ziehen – vor/nach eine andere Gruppe oder
  ans Ende einer Spalte. Die Reihenfolge wird auch in den Lesezeichen übernommen.
- **Rückgängig**: jede Änderung über den Hinweis unten oder mit `Ctrl+Z`
  (auch mehrstufige Aktionen wie Zusammenführen oder Neuordnen als Ganzes).

### Aufräumen

Panel **Aufräumen** (Zahl am Knopf = offene Duplikate und Gruppier-Vorschläge):

| Abschnitt | Was es findet |
|---|---|
| Nach Thema ordnen | Startet den Struktur-Assistenten (siehe unten) |
| Doppelte Einträge | Gleiche Adressen innerhalb eines Bereichs, auch mit/ohne `www`, `https`, Schrägstrich oder Tracking-Anhang (`utm_…`). Unterschiede in der Adresse sind **gelb markiert**; pro Eintrag Ordner, Datum (und mit Verlauf: Besuche). «Diesen behalten» löscht die anderen. |
| Ähnliche Links | Gleiche Seite (Host + Pfad), aber andere Parameter oder Anker – ebenfalls nur innerhalb eines Bereichs |
| Gruppen zusammenführen | Gleicher/ähnlicher Gruppenname, **ähnlicher Inhalt** (Themen, Begriffe in den Titeln, Websites – auch bei ganz verschiedenen Namen), gleiche Websites, kleine Gruppen, Gruppen mit nur einem Link. Beide Gruppen werden nebeneinander gezeigt; Richtung wählbar oder «Als Untergruppe» einordnen. |
| Links einer Gruppe zuordnen | Links, deren Website, Name oder **Inhalt** besser zu einer anderen Gruppe passt (z.B. ein GitHub-Link in «Freizeit» → «Coding»); mehrere lose Links derselben Website → neue Gruppe |
| Kürzere Namen | z.B. «Posteingang – Gmail» → «Posteingang», Adressen als Name → Website-Name |
| Alphabetisch sortieren | Gruppen, deren Links nicht sortiert sind |
| Leere Gruppen | Ordner ohne Inhalt |
| Nutzung (optional) | Mit Zugriff auf den Verlauf: Sortierung nach Häufigkeit, Links ohne Besuch in 90 Tagen |
| Nicht zugeordnet | Lesezeichen ausserhalb von Privat/Geschäft, mit einem Klick einsortieren |

**Privat und Geschäft werden nie miteinander verglichen** – weder bei Duplikaten noch beim Zusammenführen.
Jeder Vorschlag lässt sich **übernehmen** oder **ignorieren** (wird gemerkt); viele
Abschnitte haben «Alle übernehmen».

### Struktur-Assistent «Nach Thema ordnen»

Schlägt für einen Bereich eine Ordnung nach Themen vor – z.B. *Feuerwehr & Blaulicht*,
*Smart Home & Netzwerk*, *Programmierung*, *Webhosting & Domains*, *Finanzen*,
*Einkaufen*, *Reisen & Mobilität*, *News & Wetter*, *Hobby* …

- Grundlage: Gruppennamen, Linktitel und Websites, abgeglichen mit einer festen
  Stichwortliste ([`extension/structure.js`](extension/structure.js), `TOPICS`). Läuft lokal, ohne KI-Dienst.
  Allgemeine Wörter wie «store», «shop» oder «tools» zählen nur halb (`GENERIC_KW`),
  damit z.B. «DJI Store» zu Drohnen gehört und nicht zu Einkaufen.
- Bestehende Gruppen werden zu **Untergruppen** eines Themas. Passt eine Gruppe bereits
  zum Thema (z.B. «Feuerwehr», «Einkaufen»), wird sie selbst zur Themengruppe.
- Sammelordner (z.B. ein Ordner «Privat» im Bereich Privat) werden aufgelöst.
- Links: jede Zuordnung als Auswahlfeld. Rechts: **Vorschau** der obersten Ebene,
  Namen neuer Themen direkt änderbar. Übernehmen in einem Schritt, vollständig rückgängig machbar.

### Angepinnte Tabs (Tab-Sets)

Knopf **📌 Tabs** oben:

- Pro Bereich ein **Tab-Set**. «Angepinnte Tabs dieses Fensters übernehmen» speichert die
  aktuell angepinnten Tabs; Adressen lassen sich auch von Hand hinzufügen, umbenennen und
  mit ↑ ↓ ordnen.
- **Tabs öffnen** öffnet das Set als angepinnte Tabs in der gespeicherten Reihenfolge.
  Bereits offene Seiten werden nur angepinnt und einsortiert – keine Doppelten.
- Optional **automatisch beim Start von Chrome** (Aus / Privat / Geschäft / Beide).
- Die Sets liegen im Google-Konto – ein **neuer Computer** ist mit einem Klick eingerichtet.

![Panel «Angepinnte Tabs»](docs/screenshot-tabs.png)

### Designs

Einstellungen (⚙) → *Design*, Hell/Dunkel auch direkt über Mond/Sonne in der Kopfzeile:

| Design | Beschreibung |
|---|---|
| **Professional – hell** (Standard) | ruhige Grautöne, Karten mit feinem Rahmen |
| Professional – dunkel | dasselbe in Dunkel |
| Swiss Minimal – hell | ohne Kartenrahmen, nur Überschriften mit Linie |

Jede Gruppe hat einen Farbpunkt. Im Bearbeiten-Modus erscheinen die Knöpfe einer
Zeile erst beim Überfahren mit der Maus.

![Design «Professional – dunkel», kompakt](docs/screenshot-studio-dunkel.png)

### Weitere Einstellungen

Lesezeichenordner pro Bereich, Bereich beim Öffnen (zuletzt gewählt / fest),
Links im selben oder neuen Tab, **Sicherung**: alle Lesezeichen als HTML exportieren
(lässt sich in Chrome über «Lesezeichen importieren» wieder einlesen).

## Bedienung

| Taste | Wirkung |
|---|---|
| `/` | Suche fokussieren (filtert Links; Enter öffnet den einzigen Treffer, eine Adresse oder sucht bei Google) |
| `1` / `2` | Bereich Privat / Geschäft |
| `E` | Bearbeiten-Modus ein/aus |
| `C` | Alle Gruppen zu-/aufklappen |
| `Ctrl+K` | Befehlspalette (sofern Chrome die Tastenkombination an die Seite weitergibt) |
| `Ctrl+Z` | Letzte Änderung rückgängig |
| `Esc` | Panel schliessen, Suche leeren, Bearbeiten beenden |

Die Suche zeigt auch Treffer im jeweils anderen Bereich an.

## Daten, Datenschutz und Berechtigungen

Alles bleibt in Chrome. Es werden keine Daten an Dritte gesendet. Einzige Ausnahme: Wenn du das Radio startest,
lädt Chrome den Audio-Stream direkt vom Sender (z.B. stream.streambase.ch / CH Media).

| Daten | Speicherort | Synchronisiert |
|---|---|---|
| Lesezeichen | Chrome-Lesezeichen | ja (Google-Konto, durch Chrome) |
| Einstellungen (`settings`, inkl. Favoriten) | `chrome.storage.sync` | ja |
| Tab-Sets (`tabsets`) | `chrome.storage.sync` | ja |
| Radiosender, Lautstärke (`settings.radio`) | `chrome.storage.sync` | ja |
| Radio-Zustand (`radio`) | `chrome.storage.session` | nein, endet mit Chrome |
| Auf-/Zuklapp-Zustand (`collapsed`) | `chrome.storage.local` | nein, pro Computer |
| Spalten-Anordnung (`cols`) | `chrome.storage.local` | nein, pro Computer |
| Ignorierte Vorschläge (`ignored`) | `chrome.storage.local` | nein |

| Berechtigung | Wofür |
|---|---|
| `bookmarks` | Lesezeichen lesen und ändern |
| `storage` | Einstellungen und Zustand speichern |
| `favicon` | Website-Icons aus dem Chrome-Cache anzeigen |
| `offscreen` | Radio im Hintergrund abspielen (unsichtbare Abspielseite); Chrome zeigt dafür keine Warnung |
| `tabs` | Tab-Sets: erkennen, welche Seiten schon offen sind, Tabs anpinnen (Chrome zeigt dafür «Browserverlauf lesen» an) |
| `history` *(optional)* | Nur nach Zustimmung im Aufräumen-Panel: Nutzungsstatistik für Sortiervorschläge |

## Projektaufbau

```
cockpit/
├── extension/          # die Chrome-Erweiterung (diesen Ordner in Chrome laden)
│   ├── manifest.json   # Manifest V3
│   ├── newtab.html     # Cockpit-Seite (ersetzt «Neuer Tab»)
│   ├── newtab.css      # Layout und alle Designs
│   ├── newtab.js       # Kern: Darstellung, Bearbeiten, Rückgängig, Suche, Aufräumen, Einstellungen
│   ├── structure.js    # Struktur-Assistent, Themen und Stichworte (TOPICS)
│   ├── content.js      # Inhaltsprofile: ähnliche Gruppen, Links am falschen Ort
│   ├── tabsets.js      # Tab-Sets: speichern/öffnen (Seite und Hintergrundskript)
│   ├── pinned.js       # Panel «Angepinnte Tabs»
│   ├── professional.js # Arbeitsbereich: Favoriten, Zuletzt verwendet, Health, Befehlspalette, Umschalter
│   ├── background.js   # Service Worker: Tab-Sets beim Chrome-Start, Radio-Steuerung
│   ├── radio-core.js   # Radio: Senderliste und Voreinstellungen (Seite und Service Worker)
│   ├── radio.js        # Radio: Mini-Player in der Seitenleiste
│   ├── offscreen.html/.js # Radio: unsichtbare Abspielseite
│   └── icon*.png
├── docs/
│   ├── architektur.md  # Aufbau, Datenmodell, Abläufe
│   └── screenshot-*.png
├── tests/
│   └── smoke.js        # automatischer Test mit Playwright
├── scripts/
│   └── pack.sh         # erstellt dist/cockpit.zip
├── CHANGELOG.md
└── LICENSE
```

Reines HTML/CSS/JavaScript ohne Build-Schritt und ohne Abhängigkeiten.

## Entwicklung

- Code ändern, dann in `chrome://extensions` bei «Cockpit» neu laden und einen neuen Tab öffnen.
- Fehler der Seite: Rechtsklick → *Untersuchen* → Konsole. Fehler des Hintergrundskripts:
  `chrome://extensions` → Cockpit → *Service Worker*.
- **Test:** `node tests/smoke.js` (benötigt Node.js und Playwright mit Chromium:
  `npm i -D playwright && npx playwright install chromium`). Der Test lädt die Erweiterung
  in einem frischen Profil, legt Beispiel-Lesezeichen an und prüft Darstellung,
  Bearbeiten, Duplikate, Zusammenführen mit Rückgängig, Struktur-Assistent und Tab-Sets.
- **Paket:** `scripts/pack.sh` erstellt `dist/cockpit.zip`.
- Neue Themen oder Stichworte für den Struktur-Assistenten: `TOPICS` in
  [`extension/structure.js`](extension/structure.js) ergänzen (`kw` = Stichworte,
  `anchor` = Gruppennamen, die selbst zur Themengruppe werden, `icon` = Symbol).

## Weitere Dokumentation

- [docs/architektur.md](docs/architektur.md) – Aufbau, Datenmodell und wichtige Abläufe
- [CHANGELOG.md](CHANGELOG.md) – Versionen und Änderungen

## Lizenz

[MIT](LICENSE)
