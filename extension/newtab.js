'use strict';
/*
 * Cockpit – Neue-Tab-Seite auf Basis der Chrome-Lesezeichen.
 * Alle Änderungen gehen direkt über chrome.bookmarks in die Lesezeichen
 * und werden von Chrome über das Google-Konto synchronisiert.
 */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : String(kid));
  }
  return el;
}

/* ---------- Konfiguration ---------- */

const AREAS = [
  { key: 'privat', label: 'Privat', names: ['privat', 'private', 'persönlich'] },
  { key: 'geschaeft', label: 'Geschäft', names: ['geschäft', 'geschaeft', 'business', 'arbeit', 'work', 'büro'] },
];
const areaLabel = (key) => AREAS.find((a) => a.key === key)?.label ?? key;

const DEFAULTS = {
  folders: { privat: null, geschaeft: null },
  area: 'privat',
  startArea: 'last',
  newTab: false,
  autoOpenTabs: 'off',
  design: 'studio',
  layout: 'liste',
};
let settings = structuredClone(DEFAULTS);
let ignored = { dupes: [], tips: [] }; // lokal, nicht synchronisiert nötig

let editMode = false;
let collapsed = {};         // id -> true/false (zugeklappt), lokal gespeichert
const saveCollapsed = () => chrome.storage.local.set({ collapsed });
let savedCols = {};         // 'bereich:spaltenzahl' -> { gruppenId: spalte }
let saveColsTimer;
const saveCols = () => { clearTimeout(saveColsTimer); saveColsTimer = setTimeout(() => chrome.storage.local.set({ cols: savedCols }), 300); };
let tree = null;            // Wurzel des Lesezeichenbaums
let byId = new Map();       // id -> Knoten
let parentOf = new Map();   // id -> Elternknoten
let usage = null;           // Map normUrl -> {visits, last}, falls Verlauf erlaubt

const collator = new Intl.Collator('de', { sensitivity: 'base', numeric: true });

async function loadSettings() {
  const s = await chrome.storage.sync.get('settings');
  settings = { ...structuredClone(DEFAULTS), ...(s.settings || {}) };
  settings.folders = { ...DEFAULTS.folders, ...(settings.folders || {}) };
  const l = await chrome.storage.local.get('ignored');
  ignored = { dupes: [], tips: [], ...(l.ignored || {}) };
  if (settings.startArea !== 'last') settings.area = settings.startArea;
  if (((s.settings || {}).v || 1) < 3) { settings.layout = 'liste'; settings.v = 3; saveSettings(); }
  if (((s.settings || {}).v || 1) < 4) {
    if (!['studio', 'studio-dark', 'klar'].includes(settings.design)) settings.design = 'studio';
    delete settings.theme;
    settings.v = 4;
    saveSettings();
  }
  collapsed = (await chrome.storage.local.get('collapsed')).collapsed || {};
  savedCols = (await chrome.storage.local.get('cols')).cols || {};
}
const saveSettings = () => chrome.storage.sync.set({ settings });
const saveIgnored = () => chrome.storage.local.set({ ignored });

function applyTheme() {
  const r = document.documentElement;
  r.classList.remove('theme-dark', 'theme-light');
  const designs = ['studio', 'studio-dark', 'klar'];
  const d = designs.includes(settings.design) ? settings.design : 'studio';
  for (const x of designs) document.body.classList.toggle('design-' + x, x === d);
}

const GROUP_COLORS = ['#ff6b6b', '#ff922b', '#fcc419', '#51cf66', '#20c997', '#22b8cf', '#339af0', '#5c7cfa', '#845ef7', '#cc5de8', '#f06595', '#94d82d'];
function groupColor(key) {
  let x = 7;
  for (const ch of key) x = (x * 33 + ch.charCodeAt(0)) >>> 0;
  return GROUP_COLORS[x % GROUP_COLORS.length];
}
const ICON_COLORS = ['#ff8a65', '#f6b93b', '#2fb344', '#0ca5a5', '#3c8dff', '#8c7ae6', '#e84393', '#20bf6b', '#fa8231', '#5f6fe8'];
function iconColor(key) {
  let x = 0;
  for (const ch of key) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return ICON_COLORS[x % ICON_COLORS.length];
}

/* ---------- Hilfsfunktionen ---------- */

function favicon(url) {
  const u = new URL(chrome.runtime.getURL('/_favicon/'));
  u.searchParams.set('pageUrl', url);
  u.searchParams.set('size', '64');
  return u.toString();
}

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; }
}

/** Normalisierte Adresse für die Duplikatsuche. */
function normUrl(url) {
  try {
    const u = new URL(url.trim());
    if (!/^https?:$/.test(u.protocol)) return url.trim().toLowerCase();
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    let path = u.pathname.replace(/\/(index|default)\.(html?|php|aspx?)$/i, '/').replace(/\/+$/, '');
    const params = [...u.searchParams.entries()]
      .filter(([k]) => !/^(utm_|fbclid$|gclid$|mc_cid$|mc_eid$|ref$|ref_src$)/i.test(k))
      .sort(([a], [b]) => a.localeCompare(b));
    const q = params.length ? '?' + new URLSearchParams(params).toString() : '';
    const hash = u.hash.startsWith('#/') || u.hash.startsWith('#!') ? u.hash : '';
    const port = u.port && !['80', '443'].includes(u.port) ? ':' + u.port : '';
    return host + port + path + q + hash;
  } catch {
    return url.trim().toLowerCase();
  }
}

function indexTree(root) {
  byId = new Map();
  parentOf = new Map();
  (function walk(n, p) {
    byId.set(n.id, n);
    if (p) parentOf.set(n.id, p);
    for (const c of n.children || []) walk(c, n);
  })(root, null);
}

function pathOf(id) {
  const parts = [];
  let n = byId.get(id);
  while (n && n.id !== tree.id) {
    parts.unshift(n.title || '(ohne Namen)');
    n = parentOf.get(n.id);
  }
  return parts;
}

function isInside(id, ancestorId) {
  let n = byId.get(id);
  while (n) {
    if (n.id === ancestorId) return true;
    n = parentOf.get(n.id);
  }
  return false;
}

function areaOfNode(id) {
  for (const a of AREAS) {
    const f = settings.folders[a.key];
    if (f && isInside(id, f)) return a.key;
  }
  return null;
}

/** Lesezeichenleiste – bevorzugt die synchronisierte (Konto-)Leiste. */
function bookmarksBar() {
  const kids = tree.children || [];
  return kids.find((n) => n.folderType === 'bookmarks-bar' && n.syncing)
    || kids.find((n) => n.folderType === 'bookmarks-bar')
    || kids[0];
}

function* allNodes(n = tree) {
  yield n;
  for (const c of n.children || []) yield* allNodes(c);
}

function normalizeInputUrl(s) {
  s = s.trim();
  if (!s) return s;
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
  return 'https://' + s;
}

/* ---------- Änderungen mit Rückgängig ---------- */

const undoStack = [];
let busy = 0;

async function act(label, fn, { toastIt = true } = {}) {
  const undo = [];
  busy++;
  try {
    await fn(undo);
  } catch (e) {
    console.error(e);
    showToast('Fehler: ' + e.message, false);
  } finally {
    busy--;
  }
  if (undo.length) {
    undoStack.push({ label, undo });
    if (undoStack.length > 50) undoStack.shift();
    if (toastIt) showToast(label, true);
  }
  await refresh();
}

async function undoLast() {
  const a = undoStack.pop();
  if (!a) return;
  busy++;
  try {
    for (const f of a.undo.slice().reverse()) {
      try { await f(); } catch (e) { console.warn('Rückgängig teilweise fehlgeschlagen', e); }
    }
  } finally { busy--; }
  showToast('Rückgängig: ' + a.label, false);
  await refresh();
}

const get1 = async (id) => (await chrome.bookmarks.get(resolveId(id)))[0];

// Wiederhergestellte Lesezeichen bekommen neue IDs – alte IDs darauf umleiten
const idRemap = new Map();
function resolveId(id) {
  let cur = id;
  for (let i = 0; i < 20 && idRemap.has(cur); i++) cur = idRemap.get(cur);
  return cur;
}

async function opMove(id, parentId, index, undo) {
  const old = await get1(id);
  await chrome.bookmarks.move(id, index == null ? { parentId } : { parentId, index });
  undo.push(async () => {
    const cur = await get1(id);
    const pid = resolveId(old.parentId);
    let i = old.index;
    if (cur.parentId === pid && cur.index < old.index) i++;
    const siblings = await chrome.bookmarks.getChildren(pid);
    await chrome.bookmarks.move(cur.id, { parentId: pid, index: Math.min(i, siblings.length) });
  });
}

async function opUpdate(id, changes, undo) {
  const old = await get1(id);
  await chrome.bookmarks.update(id, changes);
  const back = {};
  if ('title' in changes) back.title = old.title;
  if ('url' in changes) back.url = old.url;
  undo.push(() => chrome.bookmarks.update(resolveId(id), back));
}

async function recreate(n, parentId, index) {
  let p = resolveId(parentId);
  try { await get1(p); } catch { p = bookmarksBar().id; index = undefined; }
  const siblings = await chrome.bookmarks.getChildren(p);
  const props = { parentId: p, title: n.title };
  if (index != null) props.index = Math.min(index, siblings.length);
  if (n.url) props.url = n.url;
  const c = await chrome.bookmarks.create(props);
  idRemap.set(n.id, c.id);
  for (const ch of n.children || []) await recreate(ch, c.id);
  return c;
}

async function opRemove(id, undo) {
  const [sub] = await chrome.bookmarks.getSubTree(id);
  if (sub.url) await chrome.bookmarks.remove(id);
  else await chrome.bookmarks.removeTree(id);
  undo.push(() => recreate(sub, sub.parentId, sub.index));
}

async function opCreate(props, undo) {
  const c = await chrome.bookmarks.create(props);
  undo.push(() => (c.url ? chrome.bookmarks.remove(resolveId(c.id)) : chrome.bookmarks.removeTree(resolveId(c.id))));
  return c;
}

/** Kinder eines Ordners in die gegebene Reihenfolge bringen. */
async function opReorder(parentId, ids, undo) {
  const before = (await chrome.bookmarks.getChildren(parentId)).map((c) => c.id);
  for (let i = 0; i < ids.length; i++) {
    await chrome.bookmarks.move(ids[i], { parentId, index: i });
  }
  undo.push(async () => {
    for (let i = 0; i < before.length; i++) {
      try { await chrome.bookmarks.move(resolveId(before[i]), { parentId: resolveId(parentId), index: i }); } catch { /* gelöscht */ }
    }
  });
}

/* ---------- Toast ---------- */

let toastTimer;
function showToast(text, withUndo) {
  const t = $('#toast');
  $('#toast-text').textContent = text;
  $('#toast-undo').hidden = !withUndo;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, withUndo ? 7000 : 3000);
}

/* ---------- Ordner der Bereiche ---------- */

async function resolveAreaFolders() {
  let changed = false;
  for (const a of AREAS) {
    const id = settings.folders[a.key];
    if (id && byId.has(id) && !byId.get(id).url) continue;
    // Ordner mit passendem Namen suchen, bevorzugt in der Lesezeichenleiste
    const bar = bookmarksBar();
    const candidates = [];
    for (const n of allNodes()) {
      if (n.url || n.id === tree.id) continue;
      if (a.names.includes((n.title || '').trim().toLowerCase())) candidates.push(n);
    }
    candidates.sort((x, y) => (parentOf.get(y.id) === bar) - (parentOf.get(x.id) === bar));
    const found = candidates[0]?.id ?? null;
    if (found !== settings.folders[a.key]) { settings.folders[a.key] = found; changed = true; }
  }
  if (changed) await saveSettings();
}

async function createAreaFolder(key) {
  const bar = bookmarksBar();
  await act(`Ordner «${areaLabel(key)}» angelegt`, async (undo) => {
    const c = await opCreate({ parentId: bar.id, title: areaLabel(key) }, undo);
    settings.folders[key] = c.id;
    await saveSettings();
  });
}

/* ---------- Darstellung ---------- */

let renderPending = false;
let renderTimer;
function scheduleRefresh() {
  if (busy) return;
  clearTimeout(renderTimer);
  renderTimer = setTimeout(refresh, 80);
}

async function refresh() {
  // Nicht neu zeichnen, während jemand gerade einen Namen tippt
  const active = document.activeElement;
  if (active && active.classList?.contains('rename')) {
    renderPending = true;
    return;
  }
  renderPending = false;
  tree = (await chrome.bookmarks.getTree())[0];
  indexTree(tree);
  await resolveAreaFolders();
  render();
}

function render() {
  // Beim Neuaufbau ist das Board kurz leer: Höhe und Scroll-Position festhalten,
  // sonst setzt der Browser die Seite nach oben und alles springt.
  const boardEl = $('#board');
  const keepY = window.scrollY;
  boardEl.style.minHeight = boardEl.offsetHeight + 'px';
  document.body.dataset.area = settings.area;
  document.body.classList.toggle('editing', editMode);
  // Kachelansicht nur zum Anschauen; im Bearbeitungsmodus immer Liste (einfacher zu ziehen/umbenennen)
  document.body.classList.toggle('layout-tiles', settings.layout === 'kacheln' && !editMode);
  $('#btn-edit').setAttribute('aria-pressed', String(editMode));
  $('#btn-edit').textContent = editMode ? 'Fertig' : 'Bearbeiten';
  for (const b of $$('.areas button')) b.setAttribute('aria-selected', String(b.dataset.area === settings.area));

  const board = $('#board');
  board.replaceChildren();
  const folderId = settings.folders[settings.area];
  const root = folderId && byId.get(folderId);
  if (!root) {
    board.append(renderSetup(settings.area));
  } else {
    const loose = root.children.filter((n) => n.url);
    const groups = root.children.filter((n) => !n.url);
    if (loose.length || editMode || !groups.length) board.append(renderCard(root, true));
    for (const g of groups) board.append(renderCard(g, false));
    if (editMode) {
      board.append(h('button', { type: 'button', class: 'add-group', onclick: () => addGroup(root.id) }, '+ Neue Gruppe'));
    }
  }
  applyFilter();
  layoutBoard();
  boardEl.style.minHeight = '';
  if (Math.abs(window.scrollY - keepY) > 1) window.scrollTo(0, keepY);
  updateCollapseButton();
  if (typeof updatePinBadge === 'function') updatePinBadge();
  updateTidy();
  if (typeof renderProfessional === 'function') renderProfessional();
}

function renderSetup(key) {
  const label = areaLabel(key);
  return h('div', { class: 'setup' },
    h('h2', {}, `Noch kein Ordner für «${label}»`),
    h('p', {}, `Die Startseite zeigt die Lesezeichen aus einem Ordner. Leg einen neuen Ordner «${label}» in der Lesezeichenleiste an oder wähle einen bestehenden. Unterordner werden zu Gruppen.`),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'primary', onclick: () => createAreaFolder(key) }, `Ordner «${label}» anlegen`),
      h('button', { type: 'button', class: 'secondary', onclick: openSettings }, 'Bestehenden Ordner wählen'),
    ),
    h('p', { class: 'note' }, 'Tipp: Unter «Aufräumen» kannst du danach bestehende Lesezeichen mit einem Klick einsortieren.'),
  );
}

function renderCard(folder, isLoose) {
  const items = isLoose ? folder.children.filter((n) => n.url) : folder.children;
  const linkCount = isLoose ? items.length : [...allNodes(folder)].filter((n) => n.url).length;
  const topic = !isLoose && typeof groupTopic === 'function' ? groupTopic(folder) : null;
  const gcolor = isLoose ? 'var(--accent)' : groupColor(folder.title || folder.id);
  const card = h('section', { class: 'card' + (isLoose ? ' loose' : ''), dataset: { id: folder.id }, style: `--g:${gcolor}` });

  const head = h('div', { class: 'card-head' });
  if (!isLoose) {
    const handle = h('span', { class: 'handle', title: 'Gruppe verschieben', draggable: editMode ? 'true' : null }, '⋮⋮');
    handle.addEventListener('dragstart', (e) => startDrag(e, 'group', folder.id, card));
    handle.addEventListener('dragend', endDrag);
    head.append(handle);
  }
  if (!editMode) {
    // Gruppen jederzeit am Titel ziehbar (auch «Allgemein» – dort nur Spaltenwechsel)
    head.draggable = true;
    head.title = 'Ziehen, um die Gruppe zu verschieben';
    head.addEventListener('dragstart', (e) => startDrag(e, 'group', folder.id, card));
    head.addEventListener('dragend', endDrag);
  }
  if (editMode && !isLoose) {
    head.append(renameInput(folder));
  } else {
    head.append(h('h2', { title: 'Klicken zum Auf-/Zuklappen', onclick: () => {
      collapsed[folder.id] = !card.classList.contains('collapsed'); card.classList.toggle('collapsed'); saveCollapsed(); updateCollapseButton();
    } }, h('span', { class: 'gicon' }, isLoose ? '⭐' : (topic?.icon || '📁')), isLoose ? 'Allgemein' : (folder.title || '(ohne Namen)'), h('span', { class: 'chev' }, '▾')));
  }
  if (collapsed[folder.id] && !editMode) card.classList.add('collapsed');
  head.append(h('span', { class: 'count' }, linkCount));
  if (!isLoose) {
    head.append(h('button', { type: 'button', class: 'mini', title: 'Gruppe auflösen – Inhalt eine Ebene höher',
      onclick: () => act(`Gruppe «${folder.title}» aufgelöst`, (undo) => opMerge(folder.id, folder.parentId, undo)) }, '⤴'));
    head.append(h('button', { type: 'button', class: 'mini del', title: 'Gruppe löschen', onclick: () => deleteNode(folder.id) }, '×'));
  }
  card.append(head);

  card.append(renderList(folder, items));
  card.append(h('button', { type: 'button', class: 'add-link', onclick: () => openLinkDialog(null, folder.id) }, '+ Link hinzufügen'));

  {
    card.addEventListener('dragover', (e) => groupDragOver(e, card));
    card.addEventListener('dragleave', () => card.classList.remove('drop-before', 'drop-after'));
    card.addEventListener('drop', (e) => groupDrop(e, card));
  }
  return card;
}

function renderList(folder, items) {
  const ul = h('ul', { class: 'links', dataset: { parent: folder.id } });
  for (const n of items) ul.append(n.url ? renderLink(n) : renderSub(n));
  if (!items.length) ul.append(h('li', { class: 'empty' }, editMode ? 'Leer – Links hierher ziehen' : 'Keine Links'));
  ul.addEventListener('dragover', (e) => listDragOver(e, ul));
  ul.addEventListener('drop', (e) => listDrop(e, ul));
  return ul;
}

function renderSub(folder) {
  const li = h('li', { class: 'sub', dataset: { id: folder.id, index: folder.index } });
  const title = h('div', { class: 'sub-title' });
  const handle = h('span', { class: 'handle', draggable: editMode ? 'true' : null }, '⋮⋮');
  handle.addEventListener('dragstart', (e) => startDrag(e, 'link', folder.id, li));
  handle.addEventListener('dragend', endDrag);
  const count = [...allNodes(folder)].filter((n) => n.url).length;
  // Untergruppen starten zugeklappt – aufklappen entscheidet der Benutzer (wird gemerkt)
  const isCollapsed = folder.id in collapsed ? collapsed[folder.id] : true;
  li.classList.toggle('collapsed', isCollapsed);
  const toggle = () => { collapsed[folder.id] = !li.classList.contains('collapsed'); li.classList.toggle('collapsed'); saveCollapsed(); };
  title.append(handle,
    h('button', { type: 'button', class: 'chev', 'aria-label': 'Auf-/zuklappen', onclick: toggle }, '▾'),
    editMode ? renameInput(folder) : h('span', { class: 'sub-name', onclick: toggle }, folder.title || '(ohne Namen)'),
    h('span', { class: 'sub-count' }, count));
  title.append(h('button', { type: 'button', class: 'mini', title: 'Untergruppe auflösen – Links eine Ebene höher',
    onclick: () => act(`Untergruppe «${folder.title}» aufgelöst`, (undo) => opMerge(folder.id, folder.parentId, undo)) }, '⤴'));
  title.append(h('button', { type: 'button', class: 'mini del', title: 'Ordner löschen', onclick: () => deleteNode(folder.id) }, '×'));
  li.append(title, renderList(folder, folder.children));
  return li;
}

function renderLink(n) {
  const li = h('li', { class: 'link', dataset: { id: n.id, index: n.index, search: (n.title + ' ' + n.url).toLowerCase() } });
  const handle = h('span', { class: 'handle', title: 'Ziehen zum Verschieben', draggable: editMode ? 'true' : null }, '⋮⋮');
  handle.addEventListener('dragstart', (e) => startDrag(e, 'link', n.id, li));
  handle.addEventListener('dragend', endDrag);
  li.append(handle);

  const a = editMode
    ? h('div', { class: 'linkbox', title: n.url })
    : h('a', { href: n.url, title: n.url, target: settings.newTab ? '_blank' : null, rel: 'noopener' });
  a.append(
    h('span', { class: 'ico', style: `--c:${iconColor(hostOf(n.url) || n.url)}` },
      h('img', { src: favicon(n.url), alt: '', loading: 'lazy' })),
    editMode ? renameInput(n) : h('span', { class: 'title' }, n.title || hostOf(n.url) || n.url));
  li.append(a,
    h('button', { type: 'button', class: 'mini favorite-toggle', title: 'Favorit umschalten', 'aria-label': 'Favorit umschalten', 'aria-pressed': String(typeof isFavorite === 'function' && isFavorite(n)), onclick: () => toggleFavorite(n) }, typeof isFavorite === 'function' && isFavorite(n) ? '★' : '☆'),
    h('button', { type: 'button', class: 'mini', title: 'Zu den angepinnten Tabs hinzufügen', onclick: () => addLinkToPins(n) }, '📌'),
    h('button', { type: 'button', class: 'mini', title: 'Adresse / Gruppe ändern', onclick: () => openLinkDialog(n.id) }, '✎'),
    h('button', { type: 'button', class: 'mini del', title: 'Löschen', onclick: () => deleteNode(n.id) }, '×'));
  return li;
}

function renameInput(node) {
  const input = h('input', { class: 'rename', value: node.title, 'aria-label': 'Name', spellcheck: 'false' });
  const commit = async () => {
    const v = input.value.trim();
    if (!v) { input.value = node.title; return; }
    if (v !== node.title) {
      const old = node.title;
      node.title = v;
      await act(`«${old}» umbenannt`, (undo) => opUpdate(node.id, { title: v }, undo));
    } else if (renderPending) {
      refresh();
    }
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
    if (e.key === 'Escape') { input.value = node.title; input.blur(); }
  });
  input.addEventListener('blur', commit);
  input.addEventListener('mousedown', (e) => e.stopPropagation());
  return input;
}

/* ---------- Drag & Drop ---------- */

let drag = null; // {type, id, el}
const marker = h('li', { class: 'drop-marker' });

function startDrag(e, type, id, el) {
  if (!editMode && type !== 'group') { e.preventDefault(); return; }
  if (e.target.closest?.('input, button')) { e.preventDefault(); return; }
  drag = { type, id, el };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', id);
  try { e.dataTransfer.setDragImage(el, 12, 12); } catch { /* egal */ }
  requestAnimationFrame(() => el.classList.add('dragging'));
  e.stopPropagation();
}

function endDrag() {
  drag?.el.classList.remove('dragging');
  drag = null;
  marker.remove();
  for (const c of $$('.col.drop-end')) c.classList.remove('drop-end');
  for (const el of $$('.empty[hidden]')) el.hidden = false;
  for (const c of $$('.card')) c.classList.remove('drop-before', 'drop-after');
}

function listDragOver(e, ul) {
  if (drag?.type !== 'link') return;
  e.preventDefault();
  e.stopPropagation();
  e.dataTransfer.dropEffect = 'move';
  const items = [...ul.children].filter((li) => (li.matches('.link, .sub')) && li !== drag.el);
  const before = items.find((li) => {
    const r = li.getBoundingClientRect();
    return e.clientY < r.top + Math.min(r.height, 32) / 2;
  });
  ul.querySelector(':scope > .empty')?.setAttribute('hidden', '');
  if (before) ul.insertBefore(marker, before); else ul.append(marker);
}

async function listDrop(e, ul) {
  if (drag?.type !== 'link') return;
  e.preventDefault();
  e.stopPropagation();
  const parentId = ul.dataset.parent;
  const next = marker.nextElementSibling;
  const index = next && next.dataset.index != null ? Number(next.dataset.index) : byId.get(parentId).children.length;
  const id = drag.id;
  endDrag();
  if (isInside(parentId, id)) return; // Ordner nicht in sich selbst
  const node = byId.get(id);
  if (node.parentId === parentId && (index === node.index || index === node.index + 1)) return;
  await act(`«${node.title}» verschoben`, (undo) => opMove(id, parentId, index, undo), { toastIt: node.parentId !== parentId });
}

function groupDragOver(e, card) {
  if (drag?.type !== 'group' || card.dataset.id === drag.id) return;
  e.preventDefault();
  e.stopPropagation();
  for (const c of $$('.col.drop-end')) c.classList.remove('drop-end');
  const r = card.getBoundingClientRect();
  const after = e.clientY > r.top + r.height / 2;
  for (const c of $$('.card')) if (c !== card) c.classList.remove('drop-before', 'drop-after');
  card.classList.toggle('drop-after', after);
  card.classList.toggle('drop-before', !after);
}

async function groupDrop(e, card) {
  if (drag?.type !== 'group' || card.dataset.id === drag.id) return;
  e.preventDefault();
  e.stopPropagation();
  const col = Number(card.closest('.col')?.dataset.col ?? 0);
  await dropGroup(col, card, card.classList.contains('drop-after'));
}

/** Gruppe in Spalte «col» vor/nach «refCard» (oder ans Spaltenende) setzen. */
async function dropGroup(col, refCard, after) {
  const id = drag?.id;
  endDrag();
  if (!id) return;
  const rootId = settings.folders[settings.area];
  colAssign.set(id, col);
  savedCols[settings.area + ':' + colCount] = Object.fromEntries(colAssign);
  saveCols();
  if (id === rootId) { layoutBoard(); return; }   // «Allgemein» nur Spalte wechseln
  let index;
  if (refCard) {
    const ref = byId.get(refCard.dataset.id);
    index = ref.id === rootId ? 0 : ref.index + (after ? 1 : 0);
  } else {
    const inCol = [...$$(`.col[data-col="${col}"] > .card`)].map((c) => c.dataset.id).filter((x) => x !== id && x !== rootId);
    const last = inCol.length ? byId.get(inCol[inCol.length - 1]) : null;
    index = last ? last.index + 1 : byId.get(rootId).children.length;
  }
  const node = byId.get(id);
  if (node.parentId === rootId && (index === node.index || index === node.index + 1)) { layoutBoard(); return; }
  await act('Gruppe verschoben', (undo) => opMove(id, rootId, index, undo), { toastIt: false });
}

/** Alle Gruppen des Bereichs zu- bzw. aufklappen. */
function toggleAll() {
  const cards = $$('#board .card');
  const anyOpen = cards.some((c) => !c.classList.contains('collapsed'));
  for (const c of cards) {
    collapsed[c.dataset.id] = anyOpen;
    c.classList.toggle('collapsed', anyOpen);
  }
  saveCollapsed();
  updateCollapseButton();
}
function updateCollapseButton() {
  const b = $('#btn-collapse');
  if (!b) return;
  const cards = $$('#board .card');
  const anyOpen = cards.some((c) => !c.classList.contains('collapsed'));
  b.title = anyOpen ? 'Alle Gruppen zuklappen (Taste C)' : 'Alle Gruppen aufklappen (Taste C)';
  b.setAttribute('aria-label', b.title);
  b.classList.toggle('all-closed', !anyOpen);
}

/* ---------- Aktionen ---------- */

async function deleteNode(id) {
  const n = byId.get(id);
  const what = n.url ? `«${n.title}» gelöscht` : `Gruppe «${n.title}» gelöscht`;
  await act(what, (undo) => opRemove(id, undo));
}

async function addGroup(parentId) {
  await act('Gruppe angelegt', async (undo) => {
    await opCreate({ parentId, title: 'Neue Gruppe' }, undo);
  }, { toastIt: false });
  // Namen gleich zum Bearbeiten markieren
  const inputs = $$('.card .card-head .rename');
  const last = inputs[inputs.length - 1];
  last?.focus();
  last?.select();
}

function folderOptions(select, selectedId, { onlyArea = null, withNew = null } = {}) {
  select.replaceChildren();
  const rootIds = new Set([tree.id]);
  for (const n of allNodes()) {
    if (n.url || rootIds.has(n.id)) continue;
    if (onlyArea && !isInside(n.id, onlyArea)) continue;
    let label = pathOf(n.id).join(' › ');
    if (onlyArea) label = pathOf(n.id).slice(pathOf(onlyArea).length - 1).join(' › ');
    select.append(h('option', { value: n.id, selected: n.id === selectedId ? true : null }, label));
  }
  if (withNew) {
    select.prepend(h('option', { value: '' }, '– kein Ordner –'));
    select.append(h('option', { value: '__new' }, withNew));
    select.value = selectedId && byId.has(selectedId) ? selectedId : '';
  }
}

function openLinkDialog(id, parentId) {
  const dlg = $('#dlg-link');
  const f = $('#form-link');
  const n = id ? byId.get(id) : null;
  $('#dlg-link-title').textContent = n ? 'Link bearbeiten' : 'Link hinzufügen';
  f.title.value = n?.title ?? '';
  f.url.value = n?.url ?? '';
  const areaFolder = settings.folders[settings.area];
  folderOptions(f.parent, n?.parentId ?? parentId, { onlyArea: areaFolder });
  dlg.returnValue = '';
  dlg.showModal();
  (n ? f.title : f.url).focus();
  dlg.onclose = async () => {
    if (dlg.returnValue !== 'ok') return;
    const title = f.title.value.trim();
    const url = normalizeInputUrl(f.url.value);
    const target = f.parent.value;
    if (!url) return;
    if (n) {
      await act(`«${title}» gespeichert`, async (undo) => {
        const changes = {};
        if (title !== n.title) changes.title = title;
        if (url !== n.url) changes.url = url;
        if (Object.keys(changes).length) await opUpdate(n.id, changes, undo);
        if (target !== n.parentId) await opMove(n.id, target, null, undo);
      });
    } else {
      await act(`«${title || hostOf(url)}» hinzugefügt`, (undo) =>
        opCreate({ parentId: target, title: title || hostOf(url), url }, undo));
    }
  };
}

/* ---------- Suche / Filter ---------- */

/**
 * Gruppen auf Spalten verteilen (neue Gruppen in die kürzeste Spalte).
 * Bereits platzierte Gruppen bleiben in ihrer Spalte – beim Auf-/Zuklappen
 * springt also nichts herum. Neu verteilt wird nur bei anderer Spaltenzahl
 * oder beim Wechsel des Bereichs.
 */
let colAssign = new Map();
let colCount = 0;
let colArea = null;
function layoutBoard() {
  const board = $('#board');
  const items = [...board.querySelectorAll(':scope > .card, :scope > .add-group, :scope > .col > .card, :scope > .col > .add-group')];
  if (!items.length) return;
  const cs = getComputedStyle(board);
  const width = board.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const gap = 16;
  const min = document.body.classList.contains('layout-tiles') ? 330 : 260;
  const n = Math.max(1, Math.min(items.length, Math.floor((width + gap) / (min + gap))));
  const layoutKey = settings.area + ':' + n;
  if (n !== colCount || colArea !== settings.area) {
    colAssign = new Map(Object.entries(savedCols[layoutKey] || {}));
    colCount = n; colArea = settings.area;
  }
  const cols = Array.from({ length: n }, (_, ci) => {
    const col = h('div', { class: 'col', dataset: { col: ci } });
    col.addEventListener('dragover', (e) => {
      if (drag?.type !== 'group') return;
      e.preventDefault();
      if (e.target === col) { for (const c of $$('.card')) c.classList.remove('drop-before', 'drop-after'); col.classList.add('drop-end'); }
    });
    col.addEventListener('dragleave', (e) => { if (e.target === col) col.classList.remove('drop-end'); });
    col.addEventListener('drop', (e) => {
      if (drag?.type !== 'group' || e.target !== col) return;
      e.preventDefault();
      dropGroup(ci, null, false);
    });
    return col;
  });
  board.replaceChildren(...cols);
  const heights = new Array(n).fill(0);
  for (const it of items) {
    const key = it.dataset.id || 'add-group';
    let i = colAssign.get(key);
    if (i == null || i >= n) {
      i = heights.indexOf(Math.min(...heights));
      colAssign.set(key, i);
    }
    cols[i].append(it);
    heights[i] += it.offsetHeight + gap;
  }
  savedCols[layoutKey] = Object.fromEntries(colAssign);
  saveCols();
}
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(layoutBoard, 120); });

function applyFilter() {
  const q = $('#search').value.trim().toLowerCase();
  let visible = 0;
  for (const li of $$('#board .link')) {
    const show = !q || li.dataset.search.includes(q);
    li.hidden = !show;
    if (show) visible++;
  }
  for (const sub of $$('#board .sub')) {
    sub.hidden = !!q && !sub.querySelector('.link:not([hidden])');
  }
  for (const card of $$('#board .card')) {
    card.hidden = !!q && !card.querySelector('.link:not([hidden])');
  }
  const hint = $('#search-hint');
  hint.hidden = true;
  if (q) {
    const other = AREAS.find((a) => a.key !== settings.area);
    const f = settings.folders[other.key];
    const hits = f && byId.get(f) ? [...allNodes(byId.get(f))].filter((n) => n.url && (n.title + ' ' + n.url).toLowerCase().includes(q)).length : 0;
    hint.replaceChildren();
    if (!visible) hint.append('Keine Links gefunden. Enter sucht im Web. ');
    if (hits) {
      hint.append(h('button', { type: 'button', onclick: () => switchArea(other.key) }, `${hits} Treffer in «${other.label}»`));
    }
    hint.hidden = !hint.childNodes.length;
  }
  document.body.classList.toggle('filtering', !!q);
  return visible;
}

function onSearchSubmit(e) {
  e.preventDefault();
  const q = $('#search').value.trim();
  if (!q) return;
  const visible = $$('#board .link:not([hidden]) > a');
  let url;
  if (visible.length === 1) url = visible[0].href;
  else if (/^\S+\.\S{2,}$/.test(q) && !q.includes(' ')) url = normalizeInputUrl(q);
  else url = 'https://www.google.com/search?q=' + encodeURIComponent(q);
  location.href = url;
}

function switchArea(key) {
  settings.area = key;
  saveSettings();
  render();
}

/* ---------- Aufräumen: Vorschläge (Gruppieren, Namen, Sortierung, Nutzung) ---------- */

function prettyDomain(host) {
  const parts = host.split('.');
  const main = parts.length > 2 && parts[parts.length - 2].length <= 3 ? parts[parts.length - 3] : parts[parts.length - 2] || host;
  return main.charAt(0).toUpperCase() + main.slice(1);
}

function shorterTitle(n) {
  const t = (n.title || '').trim();
  const host = hostOf(n.url);
  if (!t || t === n.url || /^https?:\/\//i.test(t)) return host ? prettyDomain(host) : null;
  const parts = t.split(/\s+[-|–—·:»]\s+/).map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const site = prettyDomain(host).toLowerCase();
  const cand = parts.find((p) => !p.toLowerCase().includes(site)) || parts[0];
  if (cand.length < 3 || cand.length >= t.length) return null;
  return cand;
}

function computeTips() {
  const tips = [];
  for (const a of AREAS) {
    const rootId = settings.folders[a.key];
    const root = rootId && byId.get(rootId);
    if (!root) continue;
    const groups = root.children.filter((n) => !n.url);
    const loose = root.children.filter((n) => n.url);

    // 1. Lose Links in eine passende Gruppe verschieben
    const domainGroups = new Map(); // host -> Set(groupId)
    for (const g of groups) {
      for (const n of allNodes(g)) {
        if (!n.url) continue;
        const host = hostOf(n.url);
        if (!domainGroups.has(host)) domainGroups.set(host, new Set());
        domainGroups.get(host).add(g.id);
      }
    }
    for (const n of loose) {
      const gs = domainGroups.get(hostOf(n.url));
      if (gs && gs.size === 1) {
        const g = byId.get([...gs][0]);
        tips.push({
          key: `move:${n.id}:${g.id}`, area: a.key, cat: 'move',
          what: `«${n.title}» nach «${g.title}» verschieben`,
          detail: `In «${g.title}» liegen bereits Links von ${hostOf(n.url)}.`,
          apply: (undo) => opMove(n.id, g.id, null, undo),
        });
      }
    }

    // 1b. Name des Links enthält den Namen einer Gruppe (z.B. «Feuerwehr Musterhausen» → Feuerwehr)
    const suggested = new Set(tips.filter((t) => t.cat === 'move').map((t) => t.key.split(':')[1]));
    for (const n of loose) {
      if (suggested.has(n.id)) continue;
      const words = normTitle(n.title).split(' ');
      const hits = groups.filter((g) => {
        const gw = normTitle(g.title).split(' ').filter((w) => w.length >= 3);
        return gw.length && gw.every((w) => words.some((x) => x === w || (w.length >= 5 && x.startsWith(w))));
      });
      if (hits.length === 1) {
        const g = hits[0];
        tips.push({
          key: `move:${n.id}:${g.id}`, area: a.key, cat: 'move',
          what: `«${n.title}» nach «${g.title}» verschieben`,
          detail: `Der Name passt zur Gruppe «${g.title}».`,
          apply: (undo) => opMove(n.id, g.id, null, undo),
        });
      }
    }

    // 2. Neue Gruppe für mehrere lose Links derselben Website
    const byHost = new Map();
    for (const n of loose) {
      const host = hostOf(n.url);
      if (!host || domainGroups.has(host)) continue;
      if (!byHost.has(host)) byHost.set(host, []);
      byHost.get(host).push(n);
    }
    for (const [host, list] of byHost) {
      if (list.length < 3) continue;
      const name = prettyDomain(host);
      tips.push({
        key: `group:${root.id}:${host}`, area: a.key, cat: 'move',
        what: `Neue Gruppe «${name}» mit ${list.length} Links`,
        detail: list.map((n) => n.title).join(', '),
        apply: async (undo) => {
          const g = await opCreate({ parentId: root.id, title: name }, undo);
          for (const n of list) await opMove(n.id, g.id, null, undo);
        },
      });
    }

    // 3. Ordner alphabetisch sortieren, leere Ordner, lange Namen
    for (const f of allNodes(root)) {
      if (f.url) continue;
      const links = f.children.filter((n) => n.url);
      const folders = f.children.filter((n) => !n.url);
      const label = f.id === root.id ? `${a.label} › Allgemein` : f.title;

      if (f.id !== root.id && !f.children.length) {
        tips.push({
          key: `empty:${f.id}`, area: a.key, cat: 'empty',
          what: `Leere Gruppe «${f.title}» löschen`,
          detail: pathOf(f.id).join(' › '),
          apply: (undo) => opRemove(f.id, undo),
        });
      }

      if (links.length >= 3) {
        const sorted = [...links].sort((x, y) => collator.compare(x.title, y.title));
        if (sorted.some((n, i) => n.id !== links[i].id)) {
          const order = [...folders, ...sorted]; // Unterordner bleiben vorne
          tips.push({
            key: `sort:${f.id}`, area: a.key, cat: 'sort',
            what: `«${label}» alphabetisch sortieren`,
            detail: sorted.slice(0, 6).map((n) => n.title).join(' · ') + (sorted.length > 6 ? ' …' : ''),
            apply: (undo) => opReorder(f.id, order.map((n) => n.id), undo),
          });
        }
        if (usage) {
          const score = (n) => usage.get(normUrl(n.url))?.visits ?? 0;
          const byUse = [...links].sort((x, y) => score(y) - score(x) || x.index - y.index);
          const top = byUse[0];
          if (score(top) > 0 && links.indexOf(top) > 2) {
            tips.push({
              key: `usage:${f.id}`, area: a.key, cat: 'sort',
              what: `«${label}» nach Nutzung sortieren`,
              detail: 'Meistbesucht zuerst: ' + byUse.slice(0, 4).map((n) => n.title).join(' · ') + ' …',
              apply: (undo) => opReorder(f.id, [...folders, ...byUse].map((n) => n.id), undo),
            });
          }
        }
      }

      for (const n of links) {
        const s = shorterTitle(n);
        if (s && s !== n.title) {
          tips.push({
            key: `title:${n.id}:${s}`, area: a.key, cat: 'title',
            what: `«${s}»`,
            detail: `statt «${n.title}»`,
            apply: (undo) => opUpdate(n.id, { title: s }, undo),
          });
        }
      }
    }

    // 4. Lange nicht besucht (nur mit Verlauf)
    if (usage) {
      for (const n of allNodes(root)) {
        if (!n.url || !/^https?:/.test(n.url)) continue;
        if (usage.has(normUrl(n.url))) continue;
        tips.push({
          key: `unused:${n.id}`, area: a.key, cat: 'unused',
          what: n.title || n.url,
          detail: pathOf(n.id).slice(1).join(' › ') + ' · ' + hostOf(n.url),
          applyLabel: 'Löschen',
          apply: (undo) => opRemove(n.id, undo),
        });
      }
    }
  }
  return tips.filter((t) => !ignored.tips.includes(t.key));
}

/** Lesezeichen ausserhalb von Privat/Geschäft (oberste Ebene). */
function findUnassigned() {
  const areaIds = Object.values(settings.folders).filter(Boolean);
  if (!areaIds.length) return [];
  const result = [];
  for (const top of tree.children || []) {
    if (top.folderType === 'managed') continue;
    for (const n of top.children || []) {
      if (areaIds.includes(n.id)) continue;
      if (areaIds.some((id) => isInside(id, n.id))) continue; // enthält einen Bereichsordner
      result.push(n);
    }
  }
  return result;
}

/* ---------- Aufräumen: Duplikate, ähnliche Links, Zusammenführen ---------- */

function pageKey(url) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '').toLowerCase()
      + u.pathname.replace(/\/(index|default)\.(html?|php|aspx?)$/i, '/').replace(/\/+$/, '');
  } catch { return url; }
}
const normTitle = (t) => (t || '').toLowerCase().replace(/[^a-z0-9äöüéèà]+/g, ' ').trim();

function findDuplicates() {
  const exact = new Map();
  // Privat und Geschäft werden nie miteinander verglichen
  const scope = (n) => (areaOfNode(n.id) || 'none') + '|';
  for (const n of allNodes()) {
    if (!n.url) continue;
    const k = scope(n) + normUrl(n.url);
    if (!exact.has(k)) exact.set(k, []);
    exact.get(k).push(n);
  }
  const plain = (k) => k.slice(k.indexOf('|') + 1);
  const dupes = [...exact]
    .filter(([k, l]) => l.length > 1 && !ignored.dupes.includes(k) && !ignored.dupes.includes(plain(k)))
    .map(([key, list]) => ({ key, list }));

  // Ähnlich: gleiche Seite (Host + Pfad), aber andere Parameter oder Anker
  const pages = new Map();
  for (const [, l] of exact) {
    const pk = scope(l[0]) + pageKey(l[0].url);
    if (!pages.has(pk)) pages.set(pk, []);
    pages.get(pk).push(...l);
  }
  const similar = [];
  for (const [pk, list] of pages) {
    const distinct = new Set(list.map((n) => normUrl(n.url)));
    if (distinct.size < 2 || ignored.dupes.includes('sim:' + pk)) continue;
    const hasBase = list.some((n) => { try { const u = new URL(n.url); return !u.search && !u.hash; } catch { return false; } });
    const sameTitle = new Set(list.map((n) => normTitle(n.title))).size < list.length;
    if (hasBase || sameTitle) similar.push({ key: 'sim:' + pk, list });
  }
  return { dupes, similar };
}

/** Zeichen markieren, die in der Vergleichsadresse fehlen (LCS-Diff). */
function diffMarks(a, b) {
  a = a.slice(0, 400); b = b.slice(0, 400);
  const n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  }
  const keep = new Array(n).fill(false);
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { keep[i] = true; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  return keep;
}

/** Adresse mit markierten Unterschieden gegenüber den anderen Einträgen. */
function urlWithDiff(url, others) {
  const ref = others.find((o) => o !== url);
  if (!ref) return h('span', { class: 'url' }, url, h('span', { class: 'same' }, '  identisch'));
  const keep = diffMarks(url, ref);
  const el = h('span', { class: 'url' });
  let buf = '', inMark = false;
  const flush = () => { if (!buf) return; el.append(inMark ? h('mark', {}, buf) : buf); buf = ''; };
  for (let k = 0; k < url.length; k++) {
    const mark = k < keep.length ? !keep[k] : true;
    if (mark !== inMark) { flush(); inMark = mark; }
    buf += url[k];
  }
  flush();
  if (!el.querySelector('mark')) el.append(h('span', { class: 'same' }, '  (kürzere Variante)'));
  return el;
}

function dupeReason(list) {
  const urls = list.map((n) => n.url);
  if (new Set(urls).size === 1) return 'Identische Adresse';
  return 'Gleiche Seite – unterscheidet sich nur in http/https, www, Schrägstrich oder Tracking-Anhang';
}

const fmtDate = (ms) => (ms ? new Date(ms).toLocaleDateString('de-CH') : '–');

function entryRow(n, list, { keepLabel = 'Diesen behalten' } = {}) {
  const others = list.filter((x) => x.id !== n.id);
  const u = usage?.get(normUrl(n.url));
  const area = areaOfNode(n.id);
  return h('div', { class: 'entry' },
    h('div', { class: 'entry-top' },
      h('span', { class: 'ico', style: `--c:${iconColor(hostOf(n.url))}` }, h('img', { src: favicon(n.url), alt: '' })),
      h('div', { class: 'entry-title' }, n.title || '(ohne Namen)', area ? h('span', { class: 'area-tag' }, areaLabel(area)) : null),
      h('a', { class: 'mini show', href: n.url, target: '_blank', rel: 'noopener', title: 'In neuem Tab öffnen' }, '↗'),
      h('button', { type: 'button', class: 'mini del show', title: 'Nur diesen Eintrag löschen',
        onclick: () => act(`«${n.title}» gelöscht`, (undo) => opRemove(n.id, undo)) }, '×')),
    urlWithDiff(n.url, others.map((x) => x.url)),
    h('div', { class: 'entry-meta' },
      h('span', {}, '📁 ', pathOf(n.id).slice(1, -1).join(' › ') || pathOf(n.id)[0] || '–'),
      h('span', {}, 'hinzugefügt ' + fmtDate(n.dateAdded)),
      usage ? h('span', {}, u ? `${u.visits}× besucht, zuletzt ${fmtDate(u.last)}` : 'in 90 Tagen nicht besucht') : null),
    h('button', { type: 'button', class: 'keep',
      onclick: () => act(`${others.length} Einträge gelöscht, «${n.title}» behalten`, async (undo) => {
        for (const o of others) await opRemove(o.id, undo);
      }) }, keepLabel));
}

/* ----- Gruppen zusammenführen ----- */

const stem = (s) => normTitle(s).replace(/\s+/g, '').replace(/(en|n|e|s)$/, '');

function folderInfo(f) {
  const links = [...allNodes(f)].filter((n) => n.url);
  return { f, links, hosts: new Set(links.map((n) => hostOf(n.url)).filter(Boolean)), stem: stem(f.title) };
}

function computeMerges() {
  const system = new Set([tree.id, ...(tree.children || []).map((c) => c.id)]);
  const areaIds = new Set(Object.values(settings.folders).filter(Boolean));
  const folders = [...allNodes()].filter((n) => !n.url && !system.has(n.id) && !areaIds.has(n.id)).map(folderInfo);
  const best = new Map(); // quellId -> Vorschlag
  const offer = (src, tgt, score, reason) => {
    const key = `merge:${src.f.id}:${tgt.f.id}`;
    if (ignored.tips.includes(key)) return;
    const cur = best.get(src.f.id);
    if (!cur || cur.score < score) best.set(src.f.id, { key, src, tgt, score, reason });
  };

  for (let i = 0; i < folders.length; i++) {
    for (let j = i + 1; j < folders.length; j++) {
      const A = folders[i];
      const B = folders[j];
      if (isInside(A.f.id, B.f.id) || isInside(B.f.id, A.f.id)) continue;
      if ((areaOfNode(A.f.id) || 'none') !== (areaOfNode(B.f.id) || 'none')) continue; // Privat ≠ Geschäft
      // kleinere Gruppe wird in die grössere verschoben
      const [src, tgt] = A.links.length <= B.links.length ? [A, B] : [B, A];
      const shared = [...src.hosts].filter((x) => tgt.hosts.has(x));
      const union = new Set([...src.hosts, ...tgt.hosts]).size || 1;
      if (src.stem && src.stem.length >= 3 && src.stem === tgt.stem) {
        offer(src, tgt, 100, 'Gleicher Gruppenname');
      } else if (src.stem.length >= 4 && tgt.stem.length >= 4 && (src.stem.includes(tgt.stem) || tgt.stem.includes(src.stem))) {
        offer(src, tgt, 60, 'Ähnlicher Gruppenname');
      }
      if (shared.length >= 2 && shared.length / union >= 0.34) {
        offer(src, tgt, 50 + shared.length, `Gleiche Websites: ${shared.slice(0, 4).join(', ')}${shared.length > 4 ? ' …' : ''}`);
      } else if (src.links.length && src.links.length <= 2 && src.hosts.size && [...src.hosts].every((x) => tgt.hosts.has(x))) {
        offer(src, tgt, 40, `Kleine Gruppe – ${[...src.hosts].join(', ')} kommt auch in «${tgt.f.title}» vor`);
      }
    }
  }
  if (typeof contentMergeOffers === 'function') contentMergeOffers(folders, offer);
  const merges = [...best.values()].sort((a, b) => b.score - a.score);

  // Gruppen mit nur einem Link auflösen
  for (const F of folders) {
    if (F.f.children.length !== 1 || !F.f.children[0].url) continue;
    const parent = parentOf.get(F.f.id);
    if (!parent || system.has(parent.id) || best.has(F.f.id)) continue;
    const key = `flatten:${F.f.id}`;
    if (ignored.tips.includes(key)) continue;
    merges.push({ key, src: F, tgt: folderInfo(parent), score: 10, reason: 'Gruppe mit nur einem Link', flatten: true });
  }
  return merges;
}

async function opMerge(srcId, tgtId, undo) {
  const kids = await chrome.bookmarks.getChildren(srcId);
  for (const k of kids) await opMove(k.id, tgtId, null, undo);
  await opRemove(srcId, undo);
}

function groupPreview(F) {
  const names = F.links.slice(0, 8).map((n) => n.title || hostOf(n.url));
  const area = areaOfNode(F.f.id);
  return h('div', { class: 'group-box' },
    h('div', { class: 'gb-title' }, F.f.title || '(ohne Namen)', h('span', { class: 'count' }, ` ${F.links.length}`),
      area ? h('span', { class: 'area-tag' }, areaLabel(area)) : null),
    h('div', { class: 'gb-path' }, pathOf(F.f.id).slice(0, -1).join(' › ')),
    h('div', { class: 'gb-links' }, names.join(' · ') + (F.links.length > 8 ? ' …' : '')));
}

/* ----- Panel ----- */

let tidyCache = { dupes: [], similar: [], merges: [], tips: [], unassigned: [] };

/**
 * Zählung für den Knopf «Aufräumen» und die Kachel «Cockpit Health» (beide gleich):
 * relevant = Duplikate, ähnliche Links, Zusammenführen, Links zuordnen;
 * optional = Namen kürzen, sortieren, leere Gruppen, Nutzung, nicht zugeordnet.
 */
function tidyCounts() {
  const t = tidyCache;
  const relevant = t.dupes.length + t.similar.length + t.merges.length + t.tips.filter((x) => x.cat === 'move').length;
  const optional = t.tips.filter((x) => x.cat !== 'move').length + t.unassigned.length;
  return { relevant, optional };
}

function updateTidy() {
  const { dupes, similar } = findDuplicates();
  const tips = computeTips();
  if (typeof computeContentMoves === 'function') {
    const known = new Set(tips.map((t) => t.key));
    const movedLinks = new Set(tips.filter((t) => t.cat === 'move').map((t) => t.key.split(':')[1]));
    for (const t of computeContentMoves()) if (!known.has(t.key) && !movedLinks.has(t.key.split(':')[1])) tips.push(t);
  }
  tidyCache = { dupes, similar, merges: computeMerges(), tips, unassigned: findUnassigned() };
  const { relevant } = tidyCounts();
  const badge = $('#tidy-count');
  badge.textContent = relevant > 999 ? '999+' : relevant;
  badge.hidden = !relevant;
  if (!$('#tidy').hidden) renderTidy();
  if (typeof renderHealth === 'function') renderHealth();
}

function renderTidy() {
  const body = $('#tidy-body');
  const openState = new Map($$('details', body).map((d) => [d.dataset.sec, d.open]));
  const scroll = body.scrollTop;
  body.replaceChildren();
  const { dupes, similar, merges, tips, unassigned } = tidyCache;
  const cat = (c) => tips.filter((t) => t.cat === c);

  const section = (key, title, items, intro, openDefault, bulk) => {
    const d = h('details', { dataset: { sec: key } },
      h('summary', {}, title, items.length ? h('span', { class: 'badge' }, items.length) : h('span', { class: 'done' }, '✓')),
      intro ? h('p', { class: 'intro' }, intro) : null,
      bulk && items.length > 1 ? h('div', { class: 'bulk' }, bulk) : null,
      items.length ? items : h('div', { class: 'ok' }, 'Nichts zu tun ✓'));
    d.open = openState.has(key) ? openState.get(key) : openDefault && items.length > 0;
    return d;
  };
  const ignoreBtn = (key, list = 'tips') => h('button', { type: 'button', class: 'secondary',
    onclick: () => { ignored[list].push(key); saveIgnored(); updateTidy(); } }, 'Ignorieren');

  if (typeof structureEntry === 'function') body.append(structureEntry());

  // Doppelte
  body.append(section('dupes', 'Doppelte Einträge', dupes.map(({ key, list }) => h('div', { class: 'tip' },
    h('div', { class: 'what' }, `${list.length}× ${hostOf(list[0].url) || list[0].url}`),
    h('div', { class: 'detail' }, dupeReason(list) + '. Abweichungen sind markiert.'),
    ...list.map((n) => entryRow(n, list)),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'secondary',
      onclick: () => { ignored.dupes.push(key); saveIgnored(); updateTidy(); } }, 'Absichtlich doppelt')))),
  'Gleiche Adressen, auch mit/ohne www, https oder Tracking-Anhang. Wähle bei einem Eintrag «Diesen behalten» – die anderen werden gelöscht.', true));

  // Ähnliche
  body.append(section('similar', 'Ähnliche Links (gleiche Seite)', similar.map(({ key, list }) => h('div', { class: 'tip' },
    h('div', { class: 'what' }, `${list.length}× ${pageKey(list[0].url)}`),
    h('div', { class: 'detail' }, 'Gleiche Seite, aber andere Parameter oder Anker. Oft genügt einer.'),
    ...list.map((n) => entryRow(n, list)),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'secondary',
      onclick: () => { ignored.dupes.push(key); saveIgnored(); updateTidy(); } }, 'Alle behalten')))),
  'Die markierte Stelle zeigt, worin sich die Adressen unterscheiden.', false));

  // Zusammenführen
  body.append(section('merge', 'Gruppen zusammenführen', merges.map((m) => h('div', { class: 'tip' },
    h('div', { class: 'what' }, m.flatten ? `Gruppe «${m.src.f.title}» auflösen` : `«${m.src.f.title}» und «${m.tgt.f.title}» zusammenführen`),
    h('div', { class: 'detail' }, m.reason),
    m.flatten
      ? h('div', { class: 'merge-pair' }, groupPreview(m.src), h('div', { class: 'arrow' }, '→'),
        h('div', { class: 'group-box' }, h('div', { class: 'gb-title' }, m.tgt.f.id === settings.folders[areaOfNode(m.tgt.f.id)] ? 'Allgemein' : m.tgt.f.title),
          h('div', { class: 'gb-path' }, pathOf(m.tgt.f.id).join(' › '))))
      : h('div', { class: 'merge-pair' }, groupPreview(m.src), h('div', { class: 'arrow' }, '→'), groupPreview(m.tgt)),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'primary',
        onclick: () => act(`«${m.src.f.title}» in «${m.tgt.f.title}» zusammengeführt`, (undo) => opMerge(m.src.f.id, m.tgt.f.id, undo)) },
        m.flatten ? 'Link verschieben, Gruppe löschen' : `Alles nach «${m.tgt.f.title}»`),
      m.flatten ? null : h('button', { type: 'button', class: 'secondary',
        onclick: () => act(`«${m.tgt.f.title}» in «${m.src.f.title}» zusammengeführt`, (undo) => opMerge(m.tgt.f.id, m.src.f.id, undo)) },
        `Alles nach «${m.src.f.title}»`),
      m.flatten ? null : h('button', { type: 'button', class: 'secondary', title: 'Gruppe bleibt erhalten und wird eine Ebene tiefer einsortiert',
        onclick: () => act(`«${m.src.f.title}» unter «${m.tgt.f.title}» eingeordnet`, (undo) => opMove(m.src.f.id, m.tgt.f.id, null, undo)) },
        `Als Untergruppe von «${m.tgt.f.title}»`),
      ignoreBtn(m.key)))),
  'Gruppen mit gleichem oder ähnlichem Namen, ähnlichem Inhalt (Themen, Begriffe, Websites) oder mit nur einem Link – immer nur innerhalb von Privat bzw. Geschäft. Zusammenführen verschiebt die Links und löscht die leere Gruppe; «Als Untergruppe» behält die Gruppe.', true));

  const tipEl = (t) => h('div', { class: 'tip compact' },
    h('div', { class: 'what' }, t.what, h('span', { class: 'area-tag' }, areaLabel(t.area))),
    t.detail ? h('div', { class: 'detail' }, t.detail) : null,
    h('div', { class: 'row' },
      h('button', { type: 'button', class: t.cat === 'unused' ? 'secondary' : 'primary',
        onclick: () => act(t.cat === 'title' ? `Umbenannt in ${t.what}` : t.what, (undo) => t.apply(undo)) }, t.applyLabel || 'Übernehmen'),
      ignoreBtn(t.key)));
  const bulkBtn = (label, list) => h('button', { type: 'button', class: 'secondary',
    onclick: () => act(`${list.length} Vorschläge übernommen`, async (undo) => { for (const t of list) await t.apply(undo); }) }, label);

  body.append(section('move', 'Links einer Gruppe zuordnen', cat('move').map(tipEl),
    'Links, deren Website, Name oder Inhalt besser zu einer anderen Gruppe passt, oder mehrere lose Links derselben Website.', true,
    bulkBtn('Alle übernehmen', cat('move'))));
  body.append(section('title', 'Kürzere Namen', cat('title').map(tipEl),
    'Seitentitel mit angehängtem Website-Namen oder Adressen als Name.', false, bulkBtn('Alle umbenennen', cat('title'))));
  body.append(section('sort', 'Alphabetisch sortieren', cat('sort').map(tipEl),
    'Gefällt dir deine eigene Reihenfolge, wähle «Ignorieren».', false, bulkBtn('Alle sortieren', cat('sort'))));
  body.append(section('empty', 'Leere Gruppen', cat('empty').map(tipEl), null, false, bulkBtn('Alle löschen', cat('empty'))));

  // Nutzung
  if (!usage) {
    body.append(h('details', { dataset: { sec: 'unused' } }, h('summary', {}, 'Nutzung einbeziehen'),
      h('p', { class: 'intro' }, 'Mit Zugriff auf den Verlauf schlägt die Startseite eine Sortierung nach Häufigkeit vor, zeigt bei Duplikaten, welcher Link wirklich benutzt wird, und listet Links, die du lange nicht geöffnet hast. Die Daten bleiben lokal.'),
      h('button', { type: 'button', class: 'secondary perm', onclick: enableUsage }, 'Verlauf einbeziehen')));
  } else {
    body.append(section('unused', 'In den letzten 90 Tagen nicht besucht', cat('unused').map(tipEl),
      'Chrome speichert den Verlauf etwa 90 Tage. Kandidaten zum Ausmisten.', false));
  }

  // Nicht zugeordnet
  body.append(section('unassigned', 'Nicht zugeordnet', unassigned.map((n) => h('div', { class: 'dupe-item' },
    n.url ? h('img', { src: favicon(n.url), alt: '' }) : h('span', { style: 'width:16px;text-align:center' }, '📁'),
    h('div', { class: 'info' },
      h('div', { class: 't' }, n.title || n.url || '(ohne Namen)'),
      h('div', { class: 'p' }, pathOf(n.id).slice(0, -1).join(' › ') + (n.url ? '' : ` · ${[...allNodes(n)].filter((x) => x.url).length} Links`))),
    ...AREAS.filter((a) => settings.folders[a.key]).map((a) => h('button', { type: 'button', class: 'secondary', style: 'font-size:12px;padding:3px 9px',
      onclick: () => act(`«${n.title}» nach ${a.label} verschoben`, (undo) => opMove(n.id, settings.folders[a.key], null, undo)) }, '→ ' + a.label)))),
  'Lesezeichen und Ordner ausserhalb von Privat und Geschäft (oberste Ebene).', false));

  body.scrollTop = scroll;
}

async function loadUsage() {
  const has = await chrome.permissions.contains({ permissions: ['history'] });
  if (!has) { usage = null; return; }
  const items = await chrome.history.search({ text: '', startTime: 0, maxResults: 100000 });
  usage = new Map();
  for (const it of items) {
    const k = normUrl(it.url);
    const prev = usage.get(k);
    usage.set(k, { visits: (prev?.visits || 0) + (it.visitCount || 0), last: Math.max(prev?.last || 0, it.lastVisitTime || 0) });
  }
}

async function enableUsage() {
  const ok = await chrome.permissions.request({ permissions: ['history'] });
  if (!ok) return;
  await loadUsage();
  updateTidy();
  if (typeof renderProfessional === 'function') renderProfessional();
}

function openTidy() {
  $('#tidy').hidden = false;
  if ($('#pins')) $('#pins').hidden = true;
  renderTidy();
}

/* ---------- Einstellungen & Export ---------- */

function openSettings() {
  const dlg = $('#dlg-settings');
  const f = $('#form-settings');
  folderOptions(f['folder-privat'], settings.folders.privat, { withNew: '+ Neuer Ordner «Privat» in der Lesezeichenleiste' });
  folderOptions(f['folder-geschaeft'], settings.folders.geschaeft, { withNew: '+ Neuer Ordner «Geschäft» in der Lesezeichenleiste' });
  f.startArea.value = settings.startArea;
  f.newTab.value = String(settings.newTab);
  f.design.value = settings.design;
  f.layout.value = settings.layout;
  dlg.returnValue = '';
  dlg.showModal();
  dlg.onclose = async () => {
    if (dlg.returnValue !== 'ok') return;
    settings.startArea = f.startArea.value;
    settings.newTab = f.newTab.value === 'true';
    settings.design = f.design.value;
    settings.layout = f.layout.value;
    applyTheme();
    const p = f['folder-privat'].value;
    const g = f['folder-geschaeft'].value;
    if (p && p !== '__new' && p === g) { showToast('Privat und Geschäft brauchen verschiedene Ordner.', false); return; }
    for (const [key, val] of [['privat', p], ['geschaeft', g]]) {
      if (val === '__new') await createAreaFolder(key);
      else settings.folders[key] = val || null;
    }
    await saveSettings();
    await refresh();
  };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function exportHtml() {
  const lines = ['<!DOCTYPE NETSCAPE-Bookmark-file-1>', '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">', '<TITLE>Bookmarks</TITLE>', '<H1>Bookmarks</H1>', '<DL><p>'];
  const walk = (n, depth) => {
    const pad = '    '.repeat(depth);
    const date = Math.floor((n.dateAdded || Date.now()) / 1000);
    if (n.url) {
      lines.push(`${pad}<DT><A HREF="${escapeHtml(n.url)}" ADD_DATE="${date}">${escapeHtml(n.title)}</A>`);
    } else {
      const bar = n.folderType === 'bookmarks-bar' ? ' PERSONAL_TOOLBAR_FOLDER="true"' : '';
      lines.push(`${pad}<DT><H3 ADD_DATE="${date}"${bar}>${escapeHtml(n.title)}</H3>`, `${pad}<DL><p>`);
      for (const c of n.children || []) walk(c, depth + 1);
      lines.push(`${pad}</DL><p>`);
    }
  };
  for (const c of tree.children || []) walk(c, 1);
  lines.push('</DL><p>');
  const blob = new Blob([lines.join('\n')], { type: 'text/html' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `lesezeichen-${new Date().toISOString().slice(0, 10)}.html` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------- Uhr ---------- */

function tick() {
  const now = new Date();
  $('#time').textContent = now.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
  const hr = now.getHours();
  const greet = hr < 5 ? 'Gute Nacht' : hr < 11 ? 'Guten Morgen' : hr < 17 ? 'Guten Tag' : hr < 22 ? 'Guten Abend' : 'Gute Nacht';
  $('#greet').textContent = greet;
  $('#date').textContent = now.toLocaleDateString('de-CH', { weekday: 'short', day: 'numeric', month: 'long' });
}

/* ---------- Start ---------- */

function bindUi() {
  for (const b of $$('.areas button')) b.addEventListener('click', () => switchArea(b.dataset.area));
  $('#btn-edit').addEventListener('click', () => { editMode = !editMode; render(); });
  $('#btn-collapse').addEventListener('click', toggleAll);
  $('#btn-tidy').addEventListener('click', () => ($('#tidy').hidden ? openTidy() : ($('#tidy').hidden = true)));
  $('#tidy-close').addEventListener('click', () => { $('#tidy').hidden = true; });
  $('#btn-settings').addEventListener('click', openSettings);
  $('#btn-export').addEventListener('click', exportHtml);
  $('#toast-undo').addEventListener('click', () => { $('#toast').hidden = true; undoLast(); });
  $('#search').addEventListener('input', applyFilter);
  $('#search-form').addEventListener('submit', onSearchSubmit);
  for (const d of $$('dialog')) {
    for (const b of $$('[data-close]', d)) b.addEventListener('click', () => d.close('cancel'));
    d.addEventListener('submit', (e) => { e.preventDefault(); d.close('ok'); });
  }
  document.addEventListener('focusout', () => { setTimeout(() => { if (renderPending) refresh(); }, 0); });

  document.addEventListener('keydown', (e) => {
    const typing = e.target.closest('input, textarea, select, [contenteditable]') || $('dialog[open]');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); undoLast(); return; }
    if (e.key === 'Escape') {
      if ($('#command-dialog')?.open) return;
      if (!$('#tidy').hidden) { $('#tidy').hidden = true; return; }
      if ($('#pins') && !$('#pins').hidden) { $('#pins').hidden = true; return; }
      if (e.target === $('#search')) { $('#search').value = ''; applyFilter(); $('#search').blur(); return; }
      if (editMode && !typing) { editMode = false; render(); }
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); $('#search').focus(); }
    else if (e.key === 'e' || e.key === 'E') { editMode = !editMode; render(); }
    else if (e.key === 'c' || e.key === 'C') toggleAll();
    else if (e.key === '1') switchArea('privat');
    else if (e.key === '2') switchArea('geschaeft');
  });

  // Änderungen von anderen Geräten / aus dem Lesezeichen-Manager live übernehmen
  for (const ev of ['onCreated', 'onRemoved', 'onChanged', 'onMoved', 'onChildrenReordered', 'onImportEnded']) {
    chrome.bookmarks[ev]?.addListener(scheduleRefresh);
  }
}

(async function main() {
  bindUi();
  tick();
  setInterval(tick, 10_000);
  await loadSettings();
  applyTheme();
  await loadUsage().catch(() => {});
  await refresh();
})();
