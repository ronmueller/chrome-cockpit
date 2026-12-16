'use strict';
/* Cockpit – Hintergrundskript: Tab-Sets beim Chrome-Start und Radio-Steuerung. */
importScripts('tabsets.js', 'radio-core.js');

chrome.runtime.onStartup.addListener(async () => {
  const { settings } = await chrome.storage.sync.get('settings');
  const mode = settings?.autoOpenTabs || 'off';
  if (mode === 'off') return;
  const sets = await TabSets.load();
  const list = mode === 'both' ? [...sets.privat, ...sets.geschaeft] : sets[mode] || [];
  if (!list.length) return;
  // kurz warten, bis Chrome die letzte Sitzung wiederhergestellt hat
  await new Promise((r) => setTimeout(r, 2500));
  let win = null;
  try { win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }); } catch { /* kein Fenster */ }
  if (!win) {
    const all = await chrome.windows.getAll({ windowTypes: ['normal'] });
    win = all[0];
  }
  if (win) await TabSets.open(list, win.id);
});

/* ---------- Radio ----------
 * Abgespielt wird in einem unsichtbaren Offscreen-Dokument, damit die Musik weiterläuft,
 * wenn das Cockpit geschlossen oder ein Link geöffnet wird. Der Zustand liegt in
 * chrome.storage.session («radio») und wird beim Schliessen von Chrome verworfen.
 */
const OFFSCREEN_URL = 'offscreen.html';

async function hasOffscreen() {
  if (chrome.offscreen.hasDocument) return chrome.offscreen.hasDocument();
  const ctx = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  return ctx.length > 0;
}

async function setRadioState(patch) {
  const { radio } = await chrome.storage.session.get('radio');
  const state = { status: 'stopped', station: '', error: '', ...(radio || {}), ...patch };
  if (state.status !== 'error') state.error = '';
  await chrome.storage.session.set({ radio: state });
  const on = state.status === 'playing' || state.status === 'loading';
  chrome.action.setBadgeText({ text: on ? '♪' : '' });
  chrome.action.setBadgeBackgroundColor({ color: '#0f766e' });
  chrome.action.setTitle({ title: on ? `Cockpit – ${state.station} stoppen` : 'Cockpit – Radio starten' });
  return state;
}

async function radioPlay() {
  const cfg = await radioConfig();
  const st = cfg.stations[cfg.current];
  await setRadioState({ status: 'loading', station: st.name });
  if (await hasOffscreen()) {
    await chrome.runtime.sendMessage({ target: 'offscreen', cmd: 'play', url: st.url, volume: cfg.volume });
  } else {
    const url = `${OFFSCREEN_URL}?url=${encodeURIComponent(st.url)}&vol=${cfg.volume}`;
    await chrome.offscreen.createDocument({ url, reasons: ['AUDIO_PLAYBACK'], justification: 'Radio im Cockpit abspielen' });
  }
}

async function radioStop() {
  if (await hasOffscreen()) await chrome.offscreen.closeDocument();
  await setRadioState({ status: 'stopped' });
}

async function radioToggle() {
  const { radio } = await chrome.storage.session.get('radio');
  if (radio && (radio.status === 'playing' || radio.status === 'loading')) await radioStop();
  else await radioPlay();
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'radio-state') {
    setRadioState({ status: msg.status, error: msg.error || '' });
    return;
  }
  if (msg?.type !== 'radio') return;
  (async () => {
    if (msg.cmd === 'play') await radioPlay();
    else if (msg.cmd === 'stop') await radioStop();
    else if (msg.cmd === 'toggle') await radioToggle();
    else if (msg.cmd === 'volume') {
      if (await hasOffscreen()) await chrome.runtime.sendMessage({ target: 'offscreen', cmd: 'volume', volume: msg.volume });
    }
    sendResponse({ ok: true });
  })().catch((e) => sendResponse({ ok: false, error: e.message }));
  return true;
});

// Klick auf das Cockpit-Symbol in der Chrome-Leiste: Radio starten/stoppen
chrome.action.onClicked.addListener(() => radioToggle());

// Nach einem Neustart des Hintergrundskripts Symbol und Zustand abgleichen
(async () => {
  const { radio } = await chrome.storage.session.get('radio');
  const playing = await hasOffscreen();
  if (!playing && radio && radio.status !== 'stopped' && radio.status !== 'error') await setRadioState({ status: 'stopped' });
  else if (radio) await setRadioState({});
})();
