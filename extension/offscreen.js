'use strict';
/* Cockpit – Abspielseite (Offscreen-Dokument). Meldet ihren Zustand ans Hintergrundskript. */
const audio = document.getElementById('radio');
const report = (status, error) => chrome.runtime.sendMessage({ type: 'radio-state', status, error }).catch(() => {});

function play(url, volume) {
  audio.src = url;
  if (typeof volume === 'number') audio.volume = volume;
  report('loading');
  audio.play().catch((e) => report('error', e.message || 'Wiedergabe nicht möglich'));
}

audio.addEventListener('playing', () => report('playing'));
audio.addEventListener('waiting', () => report('loading'));
audio.addEventListener('error', () => report('error', 'Stream nicht erreichbar'));
audio.addEventListener('stalled', () => report('loading'));

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.target !== 'offscreen') return;
  if (msg.cmd === 'play') play(msg.url, msg.volume);
  else if (msg.cmd === 'volume') audio.volume = msg.volume;
  else if (msg.cmd === 'stop') { audio.pause(); audio.removeAttribute('src'); audio.load(); }
});

// Erster Start: Adresse und Lautstärke kommen über die URL dieser Seite
const q = new URLSearchParams(location.search);
if (q.get('url')) play(q.get('url'), Number(q.get('vol') ?? 0.8));
