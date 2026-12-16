# Architektur

Cockpit ist eine Manifest-V3-Erweiterung ohne Build-Schritt. Die Seite `newtab.html`
ersetzt über `chrome_url_overrides.newtab` die «Neuer Tab»-Seite und lädt die Skripte
in dieser Reihenfolge als klassische Skripte (gemeinsamer globaler Gültigkeitsbereich):

1. `newtab.js` – Kern
2. `structure.js` – Struktur-Assistent und Themen (nutzt Hilfsfunktionen aus `newtab.js`)
3. `content.js` – Inhaltsprofile für das Aufräumen (nutzt `topicScores` aus `structure.js`)
4. `tabsets.js` – Tab-Set-Logik ohne DOM (auch vom Hintergrundskript genutzt)
5. `pinned.js` – Panel «Angepinnte Tabs»
6. `professional.js` – Arbeitsbereich (Kopf, Favoriten, Zuletzt verwendet, Health, Befehlspalette, Umschalter)

`background.js` ist der Service Worker; er lädt `tabsets.js` und `radio-core.js` per
`importScripts`. Auf der Seite folgen nach `professional.js` noch `radio-core.js` und `radio.js`.

## Datenmodell

### Lesezeichen

Die Lesezeichen sind die einzige Quelle für Links und Gruppen – das Cockpit hält keine
eigene Kopie.

```
Lesezeichenleiste
├── Privat            ← settings.folders.privat   (Bereich)
│   ├── <Link>        ← erscheint in «Allgemein»
│   ├── News          ← Gruppe (Karte)
│   │   ├── <Link>
│   │   └── Drohne    ← Untergruppe
│   └── …
└── Geschäft          ← settings.folders.geschaeft (Bereich)
```

Fehlt ein Bereichsordner, sucht `resolveAreaFolders()` einen Ordner mit passendem Namen
(bevorzugt in der Lesezeichenleiste, bei Chrome mit Konto- und lokalen Lesezeichen die
synchronisierte Leiste: `folderType === 'bookmarks-bar' && syncing`).

### chrome.storage

| Schlüssel | Bereich | Inhalt |
|---|---|---|
| `settings` | sync | `folders{privat,geschaeft}`, `area`, `startArea`, `newTab`, `design`, `layout`, `density` (`compact`/`standard`), `favorites{privat,geschaeft}` (Lesezeichen-IDs), `radio{stations,current,volume}`, `autoOpenTabs`, `v` (Migrationsstand) |
| `tabsets` | sync | `{ privat: [{url,title}], geschaeft: [...] }` |
| `collapsed` | local | `{ ordnerId: true/false }` – fehlt ein Eintrag: Gruppen offen, Untergruppen zugeklappt |
| `cols` | local | `{ 'bereich:spaltenzahl': { ordnerId: spaltenIndex } }` |
| `radio` | session | `{ status, station, error }` – Zustand des Radios |
| `ignored` | local | `{ dupes: [schlüssel], tips: [schlüssel] }` |

`settings.v` steuert einmalige Migrationen (v3: Standardansicht «Liste»; v4: alte Designs → «Studio»).

## Wichtige Abläufe

### Darstellung

`refresh()` liest den ganzen Lesezeichenbaum (`chrome.bookmarks.getTree`), baut die
Indizes `byId` und `parentOf` und ruft `render()` auf. Änderungen von aussen (anderes
Gerät, Lesezeichen-Manager) lösen über die `chrome.bookmarks.on*`-Ereignisse ein
verzögertes `refresh()` aus. Tippt man gerade einen Namen, wird das Neuzeichnen bis zum
Verlassen des Feldes aufgeschoben.

### Spaltenlayout (`layoutBoard`)

Die Karten werden per JavaScript auf Spalten verteilt (`.col`-Container):

- Spaltenzahl aus verfügbarer Breite (Mindestbreite 260 px Liste / 330 px Kacheln).
- Karten mit bekannter Spalte (`colAssign`) bleiben dort; neue kommen in die kürzeste Spalte.
- Die Zuordnung wird pro Bereich und Spaltenzahl in `cols` gespeichert.
- Neu verteilt wird nur bei anderer Spaltenzahl oder Bereichswechsel – Auf-/Zuklappen
  und Filtern verschieben keine Karten.
- Gruppen ziehen (`dropGroup`): setzt die Spalte und verschiebt das Lesezeichen so, dass es
  in der Zielspalte vor/nach der Referenzgruppe steht (innerhalb einer Spalte gilt die
  Lesezeichen-Reihenfolge).

### Rückgängig

Jede Änderung läuft über `act(label, fn)`. `fn` erhält eine Liste `undo`, in die die
Operationen ihre Umkehrung legen:

| Operation | Umkehrung |
|---|---|
| `opMove` | zurück an alte Position (Index-Korrektur bei gleichem Ordner) |
| `opUpdate` | alte Werte setzen |
| `opRemove` | Teilbaum vollständig neu anlegen (`recreate`) |
| `opCreate` | wieder löschen |
| `opReorder` | alte Reihenfolge herstellen |

Neu angelegte Lesezeichen erhalten neue IDs. `recreate` trägt deshalb alt → neu in
`idRemap` ein, und alle Umkehrungen lösen IDs über `resolveId()` auf. So funktioniert
auch das Rückgängigmachen zusammengesetzter Aktionen (z.B. Zusammenführen = verschieben +
löschen) vollständig.

### Aufräumen

- **Duplikate:** `normUrl()` normalisiert Adressen (Host ohne `www`, http=https,
  ohne Schrägstrich am Ende und `index.html`, ohne Tracking-Parameter, sortierte Parameter,
  Anker nur bei `#/`-Routen). Gleiche Schlüssel = Duplikat.
- **Ähnliche Links:** gleicher Host + Pfad (`pageKey`), aber verschiedene normalisierte
  Adressen; nur angezeigt, wenn eine Variante ohne Parameter existiert oder Titel gleich sind.
- **Markierte Unterschiede:** `urlWithDiff()` vergleicht zeichenweise mit einer anderen
  Variante (längste gemeinsame Teilfolge) und markiert die abweichenden Zeichen.
- **Bereiche getrennt:** Alle Vergleiche (Duplikate, ähnliche Links, Zusammenführen,
  Verschieben) laufen nur innerhalb von Privat bzw. Geschäft; Schlüssel werden mit
  dem Bereich vorangestellt (`areaOfNode`).
- **Inhaltsprofile (`content.js`):** Pro Gruppe ein TF-IDF-Vektor aus Thema je Link
  (Gewicht 3, aus `topicScores`), Website (1.5) und Begriffen ≥ 4 Zeichen aus den Titeln
  (1, ohne Stoppwörter). Kosinus-Ähnlichkeit ≥ 0.42 und gemeinsames Thema (oder
  ≥ 3 gemeinsame Merkmale) → Vorschlag «Ähnlicher Inhalt» mit Begründung.
- **Links am falschen Ort (`computeContentMoves`):** Hat ein Link ein Thema, das in
  seiner Gruppe ≤ 25 % ausmacht, und prägt dieses Thema eine andere Gruppe (≥ 50 %,
  ≥ 3 Links), wird Verschieben vorgeschlagen.
- **Zusammenführen (`computeMerges`):** Paare von Ordnern (ohne Vorfahren-Beziehung) mit
  gleichem Namensstamm, ähnlichem Namen, ≥ 2 gemeinsamen Websites (Jaccard ≥ 0.34) oder
  kleiner Gruppe, deren Websites in der anderen vorkommen. Pro Quellgruppe nur der beste
  Vorschlag. Dazu: Gruppen mit genau einem Link auflösen.

### Struktur-Assistent (`structure.js`)

1. Kandidaten: alle Kinder des Bereichsordners; Sammelordner (generischer Name oder
   gleich wie der Bereich, ≥ 2 Unterordner) werden aufgeklappt.
2. `topicScores()`: Stichworttreffer im Namen (×3), in Linktiteln (×1) und Adressen
   (×1.5); bei Gruppen normalisiert mit √(Anzahl Links). Kurze Stichworte (≤ 3 Zeichen)
   zählen nur als ganzes Wort; Adressen werden dafür auch an Punkten getrennt
   («store.dji.com» → store, dji, com). Allgemeine Stichworte (`GENERIC_KW`) zählen halb.
3. Anker: eine Gruppe, deren Name in `anchor` des Themas steht, wird zur Themengruppe.
4. Themen mit nur einem Mitglied und ohne Anker werden nicht angelegt.
5. `applyStructure()` legt Themenordner an, verschiebt, löscht leere Sammelordner und
   sortiert optional die oberste Ebene – alles in einem `act()`, also als Ganzes rückgängig.

### Tab-Sets (`tabsets.js`)

`TabSets.open(list, windowId)` geht die Liste der Reihe nach durch:

1. Offenen Tab mit gleicher Adresse suchen (`key` = Host + Pfad + Parameter), sonst einen
   angepinnten Tab derselben Website (Seiten leiten oft um, z.B. Gmail).
2. Gefunden: anpinnen und an Position *i* schieben. Sonst: neu, angepinnt, an Position *i*.

Ein Tab wird nur einmal zugeordnet (`claimed`). Das Hintergrundskript wartet beim
Chrome-Start 2.5 s, damit die Sitzungswiederherstellung zuerst läuft, und öffnet dann je
nach `settings.autoOpenTabs` die Sets.

### Arbeitsbereich (`professional.js`)

`render()` ruft `renderProfessional()` auf: Titel und Zusammenfassung des Bereichs,
Favoriten (`settings.favorites[bereich]`, Lesezeichen-IDs) und «Zuletzt verwendet»
(aus `usage`, nur mit Verlaufsfreigabe). `renderHealth()` nutzt `tidyCounts()` aus
`newtab.js` – dieselbe Zählung wie der Knopf «Aufräumen» (relevant: Duplikate, ähnliche
Links, Zusammenführen, Zuordnen; optional im Tooltip).
Die Befehlspalette sucht in festen Befehlen und allen Lesezeichen beider Bereiche.

### Radio

```
radio.js (Seitenleiste) ──{type:'radio', cmd}──▶ background.js ──createDocument / {target:'offscreen'}──▶ offscreen.js (<audio>)
        ▲                                              │                                                     │
        └──── chrome.storage.session «radio» ◀─────────┴──────────── {type:'radio-state', status} ◀──────────┘
```

- **Abspielen** in einem Offscreen-Dokument (`reasons: ['AUDIO_PLAYBACK']`), damit die
  Musik unabhängig vom Cockpit-Tab läuft. Beim ersten Start kommen Adresse und
  Lautstärke über die URL (`offscreen.html?url=…&vol=…`), danach per Nachricht.
- **Stopp** schliesst das Offscreen-Dokument.
- **Zustand** (`stopped`, `loading`, `playing`, `error`) meldet die Abspielseite über
  `audio`-Ereignisse; der Service Worker schreibt ihn nach `chrome.storage.session`,
  setzt das Badge ♪ am Cockpit-Symbol, und alle offenen Cockpits zeigen ihn an.
- **Klick auf das Cockpit-Symbol** (`chrome.action.onClicked`) schaltet um.
- Sender und Lautstärke: `settings.radio = { stations: [{name, url}], current, volume }`.
  Virgin Radio: `https://stream.streambase.ch/vrock/mp3-192/` (leitet auf den
  Audio-Server von CH Media weiter).

## CSS

`newtab.css` ist in Schichten aufgebaut, spätere Blöcke überschreiben frühere:

1. Basis, Variablen, Kopfzeile, Karten, Dialoge, Panels
2. Kompakte Kopfzeile, Liste/Kacheln (`.layout-tiles`)
3. Spalten per JavaScript, Zuklappen
4. Gruppenfarben (`--g`)
5. Designs `.design-studio` (Standard), `.design-studio-dark`, `.design-klar`
   inkl. Farbverlauf je Bereich (`--tint-1…3`)
6. Struktur-Assistent, Tab-Sets
7. Cockpit 5: Seitenleiste, Arbeitsbereich, Favoriten, Befehlspalette, Dichte (`.density-compact`)

Jedes Design setzt dieselben Variablen (`--head-text`, `--chip-*`, `--search-*`,
`--card-*`, `--ico-base`, `--drop`, `--surface`, `--text`, …). Ein neues Design braucht
nur einen Block `.design-<name> { … }` und einen Eintrag in `applyTheme()` sowie im
Einstellungsdialog.
