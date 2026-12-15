'use strict';
/*
 * Struktur-Assistent: schlägt eine Ordnung nach Themen vor.
 * Nutzt die Hilfsfunktionen aus newtab.js (h, $, byId, act, opMove …).
 * Alles läuft lokal – es werden keine Daten verschickt.
 */

const TOPICS = [
  { id: 'feuerwehr', icon: '🚒', anchor: ['feuerwehr', 'fw', 'blaulicht'], name: 'Feuerwehr & Blaulicht', kw: ['feuerwehr', 'fw', 'gva', 'fks', 'lodur', 'einsatz', 'atemschutz', 'rettung', 'polizei', 'kapo', 'blaulicht', 'tlf', 'hydrant', 'swissfire', 'brandschutz', 'zivilschutz', 'alarm'] },
  { id: 'drohnen', icon: '🛸', anchor: ['drohne', 'drohnen', 'uav'], name: 'Drohnen', kw: ['drohne', 'drohnen', 'dji', 'flighthub', 'uav', 'bazl', 'uas', 'airdata', 'geo-zone', 'geozone'] },
  { id: 'smarthome', icon: '🏠', anchor: ['smart home', 'smarthome', 'netzwerk', 'network', 'local network', 'heimnetz', 'homelab'], name: 'Smart Home & Netzwerk', kw: ['openhab', 'habmin', 'habpanel', 'paper ui', 'homeassistant', 'home assistant', 'unifi', 'cloudkey', 'ubiquiti', 'synology', 'nas', 'reolink', 'sonos', 'router', 'openwrt', 'wlan', 'wifi', 'proxmox', 'raspberry', 'mqtt', 'zigbee', 'fritz', 'netzwerk', 'network', 'lan', 'vpn', 'openvpn', 'softether', 'firewall', 'dmz', 'zoneminder', 'kamera', 'turris', 'portainer', 'docker', 'rauchmelder', 'funkrauchmelder', 'smart home', '192.168', '10.0.', 'local'] },
  { id: 'dev', icon: '💻', anchor: ['programmierung', 'entwicklung', 'development', 'dev', 'coding'], name: 'Programmierung', kw: ['github', 'gitlab', 'stackoverflow', 'stack overflow', 'golang', 'go.dev', 'gopher', 'python', 'javascript', 'typescript', 'npm', 'json', 'api', 'sql', 'rust', 'odbc', 'regex', 'devdocs', 'mdn', 'programming', 'code', 'library', 'rabbitmq', 'amqp', 'perl', 'gtk', 'compiler', 'debugging', 'struct', 'serialization', 'package', 'repository', 'git', 'bulma', 'css', 'html', 'framework', 'sdk', 'flowchart', 'formatter'] },
  { id: 'web', icon: '🌐', anchor: ['webhosting', 'hosting', 'domains', 'web'], name: 'Webhosting & Domains', kw: ['hosting', 'webhosting', 'cloudflare', 'ovh', 'hostpoint', 'cyon', 'infomaniak', 'metanet', 'dns', 'domain', 'ssl', 'webmaster', 'wordpress', 'cpanel', 'plesk', 'kundencenter', 'control panel', 'nic.ch', 'switch.ch', 'website'] },
  { id: 'finanzen', icon: '💰', anchor: ['finanzen', 'banken', 'bank', 'versicherungen', 'versicherung', 'geld'], name: 'Finanzen & Versicherungen', kw: ['bank', 'banking', 'e-banking', 'ebanking', 'ubs', 'raiffeisen', 'postfinance', 'twint', 'steuer', 'steuern', 'versicherung', 'krankenkasse', 'helsana', 'swica', 'mobiliar', 'axa', 'zurich', 'kantonalbank', 'kreditkarte', 'viseca', 'swisscard', 'depot', 'trading', 'börse'] },
  { id: 'einkaufen', icon: '🛒', anchor: ['einkaufen', 'shopping', 'shops'], name: 'Einkaufen', kw: ['galaxus', 'digitec', 'migros', 'coop', 'ricardo', 'tutti', 'amazon', 'aliexpress', 'zalando', 'shop', 'warenkorb', 'store', 'brack', 'interdiscount', 'mediamarkt', 'ikea', 'jumbo', 'hornbach', 'bestellung', 'ebay', 'temu'] },
  { id: 'reisen', icon: '✈️', anchor: ['reisen', 'mobilität', 'ferien', 'reise', 'öv'], name: 'Reisen & Mobilität', kw: ['sbb', 'öv', 'oev', 'oevplus', 'öv plus', 'fahrplan', 'booking', 'airbnb', 'flug', 'swiss.com', 'myswitzerland', 'komoot', 'hotel', 'maps', 'ferien', 'reise', 'reisen', 'bahnhof', 'postauto', 'tcs', 'parkplatz', 'camping', 'wandern', 'skyscanner', 'easyjet'] },
  { id: 'news', icon: '📰', anchor: ['news', 'nachrichten', 'wetter', 'medien'], name: 'News & Wetter', kw: ['nzz', 'srf', 'watson', '20min', '20 minuten', 'tagblatt', 'blick', 'tagesanzeiger', 'tages-anzeiger', 'news', 'zeitung', 'e-paper', 'epaper', 'meteo', 'wetter', 'meteoschweiz', 'heise', 'golem', 'spiegel'] },
  { id: 'unterhaltung', icon: '🎬', anchor: ['unterhaltung', 'musik', 'filme', 'streaming', 'games'], name: 'Unterhaltung & Musik', kw: ['youtube', 'netflix', 'spotify', 'twitch', 'kino', 'game', 'games', 'spiel', 'tippspiel', 'disney', 'prime video', 'musik', 'music', 'podcast', 'event', 'events', 'tickets', 'ticketcorner'] },
  { id: 'hobby', icon: '🎨', anchor: ['hobby', 'hobbys', 'hobbies', 'freizeit'], name: 'Hobby', kw: ['aquarium', 'modellbau', 'fotografie', 'foto', 'garten', 'basteln', 'angeln', 'velo', 'bike', 'grill', 'schiessen', 'schützen', 'sport', 'fitness'] },
  { id: 'kochen', icon: '🍳', anchor: ['kochen', 'rezepte', 'küche'], name: 'Kochen & Rezepte', kw: ['rezept', 'rezepte', 'bettybossi', 'betty bossi', 'fooby', 'chefkoch', 'kochen', 'backen', 'kaffee'] },
  { id: 'ki', icon: '🤖', anchor: ['ki', 'ai', 'künstliche intelligenz'], name: 'KI & Online-Tools', kw: ['ai', 'ki', 'chatgpt', 'claude', 'openai', 'gpt', 'gemini', 'copilot', 'midjourney', 'perplexity', 'converter', 'pdf', 'generator'] },
  { id: 'buero', icon: '💼', anchor: ['büro', 'office', 'kommunikation', 'arbeit'], name: 'Büro & Kommunikation', kw: ['teams', 'outlook', 'office', 'gmail', 'mail', 'e-mail', 'sharepoint', 'onedrive', 'calendar', 'kalender', 'zoom', 'webex', 'slack', 'notion', 'trello', 'jira', 'confluence', 'service desk', 'servicenow', 'gigya', 'workflow', 'file-share', 'dropbox', 'drive'] },
  { id: 'behoerden', icon: '🏛️', anchor: ['behörden', 'verwaltung', 'ämter', 'gemeinde'], name: 'Behörden & Verwaltung', kw: ['admin.ch', 'sg.ch', 'gemeinde', 'stadt', 'ch.ch', 'strassenverkehrsamt', 'kanton', 'ahv', 'easygov', 'post.ch', 'bafu', 'grenzwerte', 'suva'] },
];
const GENERIC = ['privat', 'private', 'geschäft', 'geschaeft', 'business', 'allgemein', 'diverses', 'divers', 'sonstiges', 'sonstige', 'links', 'lesezeichen', 'bookmarks', 'neuer ordner', 'new folder', 'misc', 'other', 'andere', 'weitere', 'import', 'imported'];

// Wörter: auch an Punkten trennen, damit «store.dji.com» die Wörter store, dji, com ergibt
const wordsOf = (s) => (s || '').toLowerCase().split(/[^a-z0-9äöüéèàç+-]+/).filter(Boolean);
// Allgemeine Wörter zählen nur halb, damit z.B. «DJI Store» zu Drohnen gehört und nicht zu Einkaufen
const GENERIC_KW = new Set(['store', 'shop', 'tools', 'tool', 'event', 'events', 'news', 'code', 'library', 'package',
  'api', 'local', 'network', 'netzwerk', 'website', 'drive', 'mail', 'e-mail', 'kamera', 'alarm', 'sport', 'foto',
  'event', 'tickets', 'office', 'workflow', 'generator', 'converter', 'pdf', 'git', 'lan', 'nas']);
const kwWeight = (kw) => (GENERIC_KW.has(kw) ? 0.5 : 1);

function kwHit(kw, text, words) {
  if (kw.length <= 3 && !kw.includes('.')) return words.includes(kw);
  return text.includes(kw);
}

/** Punkte pro Thema für eine Gruppe oder einen Link. */
function topicScores(item) {
  const name = (item.node.title || '').toLowerCase();
  const nameWords = wordsOf(name);
  const links = item.node.url ? [item.node] : [...allNodes(item.node)].filter((n) => n.url);
  const scores = new Map();
  for (const t of TOPICS) {
    let sc = 0;
    let nameHit = 0;
    for (const kw of t.kw) {
      const wt = kwWeight(kw);
      if (kwHit(kw, name, nameWords)) { sc += 3 * wt; nameHit++; }
      for (const l of links) {
        const title = (l.title || '').toLowerCase();
        const url = (l.url || '').toLowerCase();
        if (l !== item.node && kwHit(kw, title, wordsOf(title))) sc += 1 * wt;
        if (kwHit(kw, url, wordsOf(url.replace(/^https?:\/\//, '')))) sc += 1.5 * wt;
      }
    }
    if (sc) scores.set(t.id, { sc: links.length > 1 ? sc / Math.sqrt(links.length) + nameHit * 2 : sc, nameHit });
  }
  return scores;
}

function isContainer(folder, areaKey) {
  const n = (folder.title || '').trim().toLowerCase();
  const subs = folder.children.filter((c) => !c.url).length;
  return subs >= 2 && (GENERIC.includes(n) || n === areaLabel(areaKey).toLowerCase());
}

/** Vorschlag berechnen: Kandidaten + Ziel pro Kandidat. */
function buildProposal(areaKey) {
  const root = byId.get(settings.folders[areaKey]);
  if (!root) return null;
  const items = [];
  const containers = [];
  for (const c of root.children) {
    if (!c.url && isContainer(c, areaKey)) {
      containers.push(c);
      for (const gc of c.children) items.push({ node: gc, from: c });
    } else {
      items.push({ node: c, from: null });
    }
  }
  for (const it of items) {
    it.scores = topicScores(it);
    let best = null;
    for (const [id, v] of it.scores) if (!best || v.sc > best.v.sc) best = { id, v };
    it.topic = best && best.v.sc >= (it.node.url ? 1.5 : 2) ? best.id : null;
    it.nameHit = best?.v.nameHit || 0;
  }
  // Anker: bestehende Gruppe, deren Name zum Thema passt, wird zur Themengruppe
  const anchors = {};
  for (const t of TOPICS) {
    const cands = items.filter((it) => it.topic === t.id && !it.node.url && !it.from
      && t.anchor.includes((it.node.title || '').trim().toLowerCase()));
    cands.sort((a, b) => b.scores.get(t.id).sc - a.scores.get(t.id).sc);
    if (cands[0]) anchors[t.id] = cands[0].node.id;
  }
  // Themen mit nur einem Mitglied und ohne Anker: nichts verschieben
  for (const t of TOPICS) {
    const members = items.filter((it) => it.topic === t.id);
    if (members.length < 2 && !anchors[t.id]) for (const m of members) if (!m.from) m.topic = null;
  }
  for (const it of items) {
    it.choice = it.topic ? (anchors[it.topic] === it.node.id ? 'anchor' : 'topic:' + it.topic) : 'keep';
  }
  return { root, areaKey, items, containers, anchors, names: Object.fromEntries(TOPICS.map((t) => [t.id, t.name])), sortTop: true };
}

/* ---------- Dialog ---------- */

let proposal = null;

function openStructure(areaKey = settings.area) {
  proposal = buildProposal(areaKey);
  let dlg = $('#dlg-struct');
  if (!dlg) {
    dlg = h('dialog', { id: 'dlg-struct', class: 'struct' });
    document.body.append(dlg);
  }
  renderStructure();
  if (!dlg.open) dlg.showModal();
}

function targetLabel(p, choice) {
  if (choice === 'keep') return null;
  if (choice === 'anchor') return null;
  if (choice.startsWith('topic:')) {
    const id = choice.slice(6);
    return p.anchors[id] ? byId.get(p.anchors[id]).title : p.names[id];
  }
  if (choice.startsWith('group:')) return byId.get(choice.slice(6))?.title;
  return null;
}

/** Ergebnis-Struktur für die Vorschau. */
function previewTree(p) {
  const top = new Map(); // label -> {kind, children[]}
  const add = (label, kind, child) => {
    if (!top.has(label)) top.set(label, { kind, children: [] });
    if (child) top.get(label).children.push(child);
  };
  let loose = 0;
  for (const it of p.items) {
    const t = targetLabel(p, it.choice);
    const label = it.node.title || (it.node.url ? hostOf(it.node.url) : '(ohne Namen)');
    const child = { label, url: it.node.url, folder: !it.node.url };
    if (t) {
      const isAnchor = it.choice.startsWith('topic:') && p.anchors[it.choice.slice(6)];
      add(t, isAnchor || it.choice.startsWith('group:') ? 'existing' : 'new', child);
    } else if (it.choice === 'anchor') {
      add(it.node.title, 'existing', null);
    } else if (it.from) {
      add(it.from.title, 'existing', child);
    } else if (it.node.url) {
      loose++;
    } else {
      add(label, 'existing', null);
    }
  }
  const entries = [...top.entries()];
  if (p.sortTop) entries.sort((a, b) => collator.compare(a[0], b[0]));
  return { entries, loose };
}

function renderStructure() {
  const dlg = $('#dlg-struct');
  const p = proposal;
  dlg.replaceChildren();
  if (!p) {
    dlg.append(h('p', {}, 'Für diesen Bereich ist noch kein Ordner gewählt.'), h('button', { class: 'secondary', onclick: () => dlg.close() }, 'Schliessen'));
    return;
  }
  const moving = p.items.filter((it) => it.choice !== 'keep' && it.choice !== 'anchor').length;

  // Auswahl-Optionen
  const groupsTop = p.root.children.filter((c) => !c.url && !p.containers.includes(c));
  const options = (it) => {
    const opts = [h('option', { value: 'keep' }, it.from ? `bleibt in «${it.from.title}»` : 'bleibt, wo es ist')];
    if (it.choice === 'anchor') opts.unshift(h('option', { value: 'anchor' }, 'wird Themengruppe'));
    const og1 = h('optgroup', { label: 'Thema' });
    for (const t of TOPICS) og1.append(h('option', { value: 'topic:' + t.id }, (p.anchors[t.id] ? `${byId.get(p.anchors[t.id]).title}` : p.names[t.id])));
    const og2 = h('optgroup', { label: 'In bestehende Gruppe' });
    for (const g of groupsTop) if (g.id !== it.node.id) og2.append(h('option', { value: 'group:' + g.id }, g.title));
    return [...opts, og1, og2];
  };

  const rows = p.items.map((it) => {
    const n = it.node;
    const count = n.url ? null : [...allNodes(n)].filter((x) => x.url).length;
    const sel = h('select', { onchange: (e) => { it.choice = e.target.value; renderStructure(); } }, options(it));
    sel.value = it.choice;
    const changed = it.choice !== 'keep' && it.choice !== 'anchor';
    return h('div', { class: 'srow' + (changed ? ' changed' : '') },
      n.url
        ? h('span', { class: 'ico', style: `--c:${iconColor(hostOf(n.url))}` }, h('img', { src: favicon(n.url), alt: '' }))
        : h('span', { class: 'ico folder' }, '📁'),
      h('div', { class: 'sname' },
        h('div', { class: 't' }, n.title || hostOf(n.url) || '(ohne Namen)', count != null ? h('span', { class: 'cnt' }, ` ${count}`) : null),
        h('div', { class: 'p' }, it.from ? `aus «${it.from.title}»` : n.url ? hostOf(n.url) : 'Gruppe')),
      sel);
  });

  // Vorschau
  const { entries, loose } = previewTree(p);
  const topicInputs = new Map();
  const preview = h('div', { class: 'spreview' },
    loose ? h('div', { class: 'pv-group' }, h('div', { class: 'pv-title' }, '📄 Allgemein', h('span', { class: 'cnt' }, ` ${loose} Links`))) : null,
    ...entries.map(([label, g]) => {
      const tId = Object.keys(p.names).find((k) => p.names[k] === label && !p.anchors[k]);
      const title = g.kind === 'new' && tId
        ? h('input', { class: 'pv-rename', value: label, title: 'Namen der neuen Gruppe ändern',
          onchange: (e) => { p.names[tId] = e.target.value.trim() || p.names[tId]; renderStructure(); } })
        : h('span', {}, label);
      return h('div', { class: 'pv-group' + (g.kind === 'new' ? ' new' : '') },
        h('div', { class: 'pv-title' }, g.kind === 'new' ? h('span', { class: 'tag' }, 'neu') : '📁 ', title),
        g.children.length ? h('ul', {}, g.children.map((c) => h('li', {}, c.folder ? '📁 ' : '', c.label))) : null);
    }));

  dlg.append(
    h('div', { class: 'shead' },
      h('div', {},
        h('h2', {}, `Nach Thema ordnen – ${areaLabel(p.areaKey)}`),
        h('p', { class: 'note' }, 'Vorschlag anhand von Gruppennamen, Linktiteln und Websites. Jede Zuordnung lässt sich ändern. Bestehende Gruppen werden zu Untergruppen des Themas; Sammelordner wie «' + (p.containers[0]?.title || 'Privat') + '» werden aufgelöst.')),
      h('div', { class: 'areas-mini' }, ...AREAS.map((a) => h('button', { type: 'button', class: a.key === p.areaKey ? 'on' : '', onclick: () => openStructure(a.key) }, a.label)))),
    h('div', { class: 'sbody' },
      h('div', { class: 'slist' },
        h('div', { class: 'scap' }, `Was kommt wohin? (${moving} von ${p.items.length} werden verschoben)`),
        h('div', { class: 'sbulk' },
          h('button', { type: 'button', class: 'secondary', onclick: () => { for (const it of p.items) if (it.choice !== 'anchor') it.choice = 'keep'; renderStructure(); } }, 'Alles lassen'),
          h('button', { type: 'button', class: 'secondary', onclick: () => { proposal = buildProposal(p.areaKey); renderStructure(); } }, 'Vorschlag neu berechnen')),
        ...rows),
      h('div', { class: 'sside' },
        h('div', { class: 'scap' }, 'Vorschau – oberste Ebene danach'),
        preview,
        h('label', { class: 'check' },
          h('input', { type: 'checkbox', checked: p.sortTop ? true : null, onchange: (e) => { p.sortTop = e.target.checked; renderStructure(); } }),
          ' Gruppen danach alphabetisch sortieren'))),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'secondary', onclick: () => dlg.close() }, 'Abbrechen'),
      h('button', { type: 'button', class: 'primary', disabled: moving || p.sortTop ? null : true, onclick: applyStructure },
        moving ? `${moving} Einträge neu ordnen` : 'Übernehmen')));
}

async function applyStructure() {
  const p = proposal;
  $('#dlg-struct').close();
  await act(`Bereich «${areaLabel(p.areaKey)}» neu geordnet`, async (undo) => {
    const targets = {}; // topicId -> folderId
    const targetFor = async (choice) => {
      if (choice.startsWith('group:')) return choice.slice(6);
      const id = choice.slice(6);
      if (p.anchors[id]) return p.anchors[id];
      if (!targets[id]) targets[id] = (await opCreate({ parentId: p.root.id, title: p.names[id] }, undo)).id;
      return targets[id];
    };
    for (const it of p.items) {
      if (it.choice === 'keep' || it.choice === 'anchor') continue;
      const tgt = await targetFor(it.choice);
      if (tgt === it.node.id) continue;
      await opMove(it.node.id, tgt, null, undo);
    }
    // aufgelöste Sammelordner löschen, wenn leer
    for (const c of p.containers) {
      const kids = await chrome.bookmarks.getChildren(c.id).catch(() => null);
      if (kids && !kids.length) await opRemove(c.id, undo);
    }
    if (p.sortTop) {
      const kids = await chrome.bookmarks.getChildren(p.root.id);
      const folders = kids.filter((k) => !k.url).sort((a, b) => collator.compare(a.title, b.title));
      const links = kids.filter((k) => k.url);
      await opReorder(p.root.id, [...folders, ...links].map((k) => k.id), undo);
    }
  });
}

/** Eintrag oben im Aufräumen-Panel. */
function structureEntry() {
  return h('div', { class: 'struct-entry' },
    h('div', {},
      h('div', { class: 'what' }, 'Nach Thema ordnen'),
      h('div', { class: 'detail' }, 'Gruppen und lose Links zu Themen wie «Smart Home & Netzwerk», «Programmierung» oder «Feuerwehr» zusammenfassen – mit Vorschau.')),
    h('button', { type: 'button', class: 'primary', onclick: () => openStructure() }, 'Vorschlag ansehen'));
}

/** Thema einer Gruppe (für Symbol auf der Karte), mit Cache pro Render. */
const topicCache = new Map();
function groupTopic(folder) {
  const key = folder.id + ':' + folder.title + ':' + (folder.children?.length || 0);
  if (topicCache.has(key)) return topicCache.get(key);
  const name = (folder.title || '').trim().toLowerCase();
  let t = TOPICS.find((x) => x.anchor.includes(name)) || null;
  if (!t) {
    let best = null;
    for (const [id, v] of topicScores({ node: folder })) if (!best || v.sc > best.sc) best = { id, sc: v.sc };
    t = best && best.sc >= 2 ? TOPICS.find((x) => x.id === best.id) : null;
  }
  topicCache.set(key, t);
  return t;
}
