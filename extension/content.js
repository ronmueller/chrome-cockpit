'use strict';
/*
 * Inhaltliche Analyse für das Aufräumen.
 * Jede Gruppe bekommt ein Inhaltsprofil aus Themen (TOPICS), Begriffen in den
 * Linktiteln und Websites. Ähnliche Profile → Vorschlag zum Zusammenführen;
 * Links, deren Thema in ihrer Gruppe fremd ist, aber eine andere Gruppe prägt
 * → Vorschlag zum Verschieben. Privat und Geschäft werden nie verglichen.
 * Nutzt Hilfsfunktionen aus newtab.js und topicScores() aus structure.js.
 */

const STOPWORDS = new Set(('und oder der die das den dem des ein eine einer eines mit von für fur auf aus bei nach über unter zum zur '
  + 'im in an am ist sind wie was wer the and for with from your you are how what this that into über home login anmelden '
  + 'seite page startseite website online neue neu alle mein meine dein deine www http https html index ch com de org net '
  + 'app apps uber about help hilfe info news blog').split(' '));

const topicMemo = new Map();
/** Thema eines Links (id) oder null. */
function linkTopic(n) {
  const key = n.id + '|' + n.title + '|' + n.url;
  if (topicMemo.has(key)) return topicMemo.get(key);
  let best = null;
  if (typeof topicScores === 'function') {
    for (const [id, v] of topicScores({ node: n })) if (!best || v.sc > best.sc) best = { id, sc: v.sc };
  }
  const t = best && best.sc >= 1.5 ? best.id : null;
  topicMemo.set(key, t);
  return t;
}
const topicName = (id) => (typeof TOPICS !== 'undefined' && TOPICS.find((t) => t.id === id)?.name) || id;

function siteOf(url) {
  const host = hostOf(url);
  const parts = host.split('.');
  return parts.length > 2 && !/^\d+$/.test(parts[parts.length - 1]) ? parts.slice(-2).join('.') : host;
}

function titleWords(title) {
  return (title || '').toLowerCase().split(/[^a-z0-9äöüéèàç]+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

/** Rohprofil einer Gruppe: Merkmal → Gewicht. */
function rawProfile(links) {
  const p = new Map();
  const add = (k, w) => p.set(k, (p.get(k) || 0) + w);
  for (const l of links) {
    const t = linkTopic(l);
    if (t) add('t:' + t, 3);
    const s = siteOf(l.url);
    if (s) add('s:' + s, 1.5);
    for (const w of new Set(titleWords(l.title))) add('w:' + w, 1);
  }
  return p;
}

/** TF-IDF-Profile für alle Gruppen eines Bereichs. */
function areaProfiles(infos) {
  const raw = infos.map((F) => rawProfile(F.links));
  const df = new Map();
  for (const p of raw) for (const k of p.keys()) df.set(k, (df.get(k) || 0) + 1);
  const N = infos.length;
  return raw.map((p) => {
    const v = new Map();
    let norm = 0;
    for (const [k, w] of p) {
      const x = w * Math.log(1 + N / df.get(k));
      v.set(k, x);
      norm += x * x;
    }
    return { v, norm: Math.sqrt(norm) || 1 };
  });
}

function cosine(a, b) {
  let dot = 0;
  const shared = [];
  for (const [k, x] of a.v) {
    const y = b.v.get(k);
    if (y) { dot += x * y; shared.push([k, x * y]); }
  }
  shared.sort((p, q) => q[1] - p[1]);
  return { sim: dot / (a.norm * b.norm), shared: shared.map(([k]) => k) };
}

function describeShared(keys) {
  const topics = keys.filter((k) => k.startsWith('t:')).map((k) => topicName(k.slice(2)));
  const words = keys.filter((k) => k.startsWith('w:')).map((k) => k.slice(2)).slice(0, 4);
  const sites = keys.filter((k) => k.startsWith('s:')).map((k) => k.slice(2)).slice(0, 3);
  const parts = [];
  if (topics.length) parts.push('Thema ' + topics.slice(0, 2).join(', '));
  if (words.length) parts.push('Begriffe: ' + words.join(', '));
  if (sites.length) parts.push('Websites: ' + sites.join(', '));
  return parts.join(' · ');
}

/**
 * Inhaltlich ähnliche Gruppen (innerhalb eines Bereichs).
 * Ruft offer(src, tgt, score, reason) für jedes passende Paar auf.
 */
function contentMergeOffers(folders, offer) {
  const byArea = new Map();
  for (const F of folders) {
    if (F.links.length < 2) continue;
    const a = areaOfNode(F.f.id) || 'none';
    if (!byArea.has(a)) byArea.set(a, []);
    byArea.get(a).push(F);
  }
  for (const list of byArea.values()) {
    if (list.length < 2) continue;
    const prof = areaProfiles(list);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const A = list[i];
        const B = list[j];
        if (isInside(A.f.id, B.f.id) || isInside(B.f.id, A.f.id)) continue;
        const { sim, shared } = cosine(prof[i], prof[j]);
        const sharedTopic = shared.some((k) => k.startsWith('t:'));
        if (sim < 0.42 || (!sharedTopic && shared.length < 3)) continue;
        const [src, tgt] = A.links.length <= B.links.length ? [A, B] : [B, A];
        offer(src, tgt, 30 + sim * 40, `Ähnlicher Inhalt (${Math.round(sim * 100)} %): ${describeShared(shared)}`);
      }
    }
  }
}

/** Links, die inhaltlich besser in eine andere Gruppe desselben Bereichs passen. */
function computeContentMoves() {
  const tips = [];
  for (const a of AREAS) {
    const rootId = settings.folders[a.key];
    const root = rootId && byId.get(rootId);
    if (!root) continue;
    const groups = [...allNodes(root)].filter((n) => !n.url);
    const stats = new Map(); // ordnerId -> {n, topics: Map}
    for (const g of groups) {
      const links = g.children.filter((c) => c.url);
      const topics = new Map();
      for (const l of links) { const t = linkTopic(l); if (t) topics.set(t, (topics.get(t) || 0) + 1); }
      stats.set(g.id, { n: links.length, topics });
    }
    const share = (gid, t) => { const s = stats.get(gid); return s && s.n ? (s.topics.get(t) || 0) / s.n : 0; };
    for (const g of groups) {
      for (const l of g.children.filter((c) => c.url)) {
        const t = linkTopic(l);
        if (!t) continue;
        if (g.id !== root.id && share(g.id, t) > 0.25) continue; // passt zur eigenen Gruppe
        let best = null;
        for (const h of groups) {
          if (h.id === g.id || h.id === root.id) continue;
          const s = stats.get(h.id);
          if (s.n < 3) continue;
          const sh = share(h.id, t);
          if (sh >= 0.5 && (!best || sh > best.sh || (sh === best.sh && s.n > best.n))) best = { h, sh, n: s.n };
        }
        if (!best) continue;
        const key = `move:${l.id}:${best.h.id}`;
        if (ignored.tips.includes(key)) continue;
        tips.push({
          key, area: a.key, cat: 'move',
          what: `«${l.title}» nach «${best.h.title}» verschieben`,
          detail: `Inhalt: ${topicName(t)} – «${best.h.title}» besteht zu ${Math.round(best.sh * 100)} % aus ${topicName(t)}-Links`
            + (g.id === root.id ? '.' : `, «${g.title}» kaum.`),
          apply: (undo) => opMove(l.id, best.h.id, null, undo),
        });
      }
    }
  }
  return tips;
}
