'use strict';
/* Cockpit – Mini-Player in der Seitenleiste. Steuert das Radio über das Hintergrundskript. */

const radioEl = {
  box: $('#radio'), play: $('#radio-play'), name: $('#radio-name'), status: $('#radio-status'),
  vol: $('#radio-vol'), station: $('#radio-station'), manage: $('#radio-manage'),
};
let radioState = { status: 'stopped', station: '', error: '' };

const STATUS_TEXT = { stopped: 'Bereit', loading: 'Verbinde …', playing: 'Läuft', error: 'Fehler' };

async function saveRadioConfig(cfg) {
  settings.radio = { stations: cfg.stations, current: cfg.current, volume: cfg.volume };
  await saveSettings();
}

async function renderRadio() {
  const cfg = await radioConfig();
  const st = cfg.stations[cfg.current];
  const on = radioState.status === 'playing' || radioState.status === 'loading';
  radioEl.box.dataset.status = radioState.status;
  radioEl.name.textContent = on && radioState.station ? radioState.station : st.name;
  radioEl.status.textContent = radioState.status === 'error'
    ? (radioState.error || 'Stream nicht erreichbar') : STATUS_TEXT[radioState.status] || 'Bereit';
  radioEl.play.setAttribute('aria-label', on ? 'Radio stoppen' : 'Radio abspielen');
  radioEl.play.title = on ? 'Stoppen' : 'Abspielen';
  radioEl.vol.value = cfg.volume;
  radioEl.station.replaceChildren(
    ...cfg.stations.map((s, i) => h('option', { value: i, selected: i === cfg.current ? true : null }, s.name)));
  radioEl.station.hidden = cfg.stations.length < 2;
}

const radioSend = (cmd, extra = {}) => chrome.runtime.sendMessage({ type: 'radio', cmd, ...extra });

radioEl.play.addEventListener('click', () => {
  const on = radioState.status === 'playing' || radioState.status === 'loading';
  radioSend(on ? 'stop' : 'play');
});

let volTimer;
radioEl.vol.addEventListener('input', () => {
  const volume = Number(radioEl.vol.value);
  radioSend('volume', { volume });
  clearTimeout(volTimer);
  volTimer = setTimeout(async () => { const cfg = await radioConfig(); cfg.volume = volume; saveRadioConfig(cfg); }, 400);
});

radioEl.station.addEventListener('change', async () => {
  const cfg = await radioConfig();
  cfg.current = Number(radioEl.station.value);
  await saveRadioConfig(cfg);
  if (radioState.status === 'playing' || radioState.status === 'loading') radioSend('play');
  renderRadio();
});

/* Sender verwalten: hinzufügen, umbenennen, entfernen */
function openRadioManager() {
  let dlg = $('#dlg-radio');
  if (!dlg) { dlg = h('dialog', { id: 'dlg-radio' }); document.body.append(dlg); }
  const draw = async () => {
    const cfg = await radioConfig();
    const nameIn = h('input', { placeholder: 'Name, z.B. Radio 24' });
    const urlIn = h('input', { placeholder: 'Stream-Adresse (MP3/AAC), https://…' });
    dlg.replaceChildren(
      h('h2', {}, 'Radiosender'),
      h('div', { class: 'radio-list' }, ...cfg.stations.map((s, i) => h('div', { class: 'radio-row' },
        h('input', { value: s.name, 'aria-label': 'Name', onchange: async (e) => { cfg.stations[i].name = e.target.value.trim() || s.name; await saveRadioConfig(cfg); renderRadio(); } }),
        h('div', { class: 'radio-url', title: s.url }, s.url),
        h('button', { type: 'button', class: 'mini del show', title: 'Entfernen', disabled: cfg.stations.length < 2 ? true : null,
          onclick: async () => { cfg.stations.splice(i, 1); if (cfg.current >= cfg.stations.length) cfg.current = 0; await saveRadioConfig(cfg); draw(); renderRadio(); } }, '×')))),
      h('p', { class: 'note' }, 'Weiteren Sender hinzufügen – die Stream-Adresse steht meist auf der Website des Senders («Webradio», «Stream-URL»).'),
      h('div', { class: 'radio-add' }, nameIn, urlIn,
        h('button', { type: 'button', class: 'secondary', onclick: async () => {
          const url = normalizeInputUrl(urlIn.value);
          if (!url) return;
          cfg.stations.push({ name: nameIn.value.trim() || hostOf(url), url });
          await saveRadioConfig(cfg); draw(); renderRadio();
        } }, 'Hinzufügen')),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: () => dlg.close() }, 'Fertig')));
  };
  draw();
  if (!dlg.open) dlg.showModal();
}
radioEl.manage.addEventListener('click', openRadioManager);

chrome.storage.onChanged.addListener((ch, area) => {
  if (area === 'session' && ch.radio) { radioState = { ...radioState, ...(ch.radio.newValue || {}) }; renderRadio(); }
  if (area === 'sync' && ch.settings) renderRadio();
});

(async () => {
  const { radio } = await chrome.storage.session.get('radio');
  if (radio) radioState = { ...radioState, ...radio };
  renderRadio();
})();
