/* 240+ — regarder YouTube et Twitch en consommant très peu de données. */
(() => {
'use strict';

/* ---------- Réglages et qualités ---------- */
const QUAL = {
  ultra:   { name: 'Ultra',   yt: '144p', ytKey: 'tiny',   tw: '160p', blur: 2.2, mo: '≈ 75 Mo/h',
             desc: 'Le moins de données : réseau très faible, étranger. Twitch : 160p, environ 145 Mo/h.' },
  eco:     { name: 'Éco',     yt: '240p', ytKey: 'small',  tw: '360p', blur: 1.6, mo: '≈ 145 Mo/h',
             desc: 'Le bon compromis sur un téléphone. Twitch : 360p, environ 340 Mo/h.' },
  confort: { name: 'Confort', yt: '360p', ytKey: 'medium', tw: '480p', blur: 1.1, mo: '≈ 280 Mo/h',
             desc: 'Plus net : texte à l\'écran, sport. Twitch : 480p, environ 675 Mo/h.' },
};
// Débits moyens estimés (Mbit/s, vidéo + son) pour estimer la data quand on ne peut pas la mesurer.
const YT_MBPS = { tiny: 0.17, small: 0.32, medium: 0.62, large: 1.1, hd720: 2.2, hd1080: 4, highres: 8 };
const YT_LABEL = { tiny: '144p', small: '240p', medium: '360p', large: '480p', hd720: '720p', hd1080: '1080p', highres: '1440p+' };
const TW_MBPS = { 160: 0.32, 360: 0.75, 480: 1.5, 720: 3, 1080: 6 };
const SPEEDS = [1, 1.25, 1.5, 2];
const MB = 1e6;

const qs = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const DEF = { q: 'eco', sharp: 0.7, limit: 2000, alertAt: 0.8, server: '', delay: 180, autoAd: false,
              month: '', used: 0, alerted: false, recent: [] };
let st = { ...DEF };
try { st = { ...DEF, ...JSON.parse(localStorage.getItem('p240') || '{}') }; } catch (e) { /* stockage indisponible */ }
const monthNow = new Date().toISOString().slice(0, 7);
if (st.month !== monthNow) { st.month = monthNow; st.used = 0; st.alerted = false; }
let saveTimer = 0;
function save(now) {
  clearTimeout(saveTimer);
  const w = () => { try { localStorage.setItem('p240', JSON.stringify(st)); } catch (e) { /* ignore */ } };
  if (now) w(); else saveTimer = setTimeout(w, 3000);
}

/* ---------- Format ---------- */
const fmtBytes = (b) => b >= 1000 * MB ? (b / 1000 / MB).toFixed(1).replace('.', ',') + ' Go' : Math.round(b / MB) + ' Mo';
const fmtLimit = (mo) => mo ? (mo >= 1000 ? (mo / 1000 + '').replace('.', ',') + ' Go' : mo + ' Mo') : 'illimité';
const fmtDur = (s) => { s = Math.max(0, Math.round(s)); const m = Math.floor(s / 60); return m ? m + ' min ' + String(s % 60).padStart(2, '0') : s + ' s'; };
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Data ---------- */
let session = 0;
function addBytes(b) {
  if (!(b > 0)) return;
  st.used += b; session += b; save();
  renderData();
  const lim = st.limit * MB;
  if (lim && !st.alerted && st.used >= lim * st.alertAt) { st.alerted = true; save(true); openSheet(); }
}
function renderData() {
  const lim = st.limit * MB;
  const chip = $('dataChip');
  chip.textContent = fmtBytes(st.used) + (lim ? ' / ' + fmtLimit(st.limit) : ' ce mois');
  chip.classList.toggle('hot', !!lim && st.used >= lim * st.alertAt);
  $('usedBig').textContent = fmtBytes(st.used);
  $('usedOf').textContent = lim ? 'sur ' + fmtLimit(st.limit) + ' ce mois' : 'ce mois';
  $('usedBar').style.width = lim ? Math.min(100, st.used / lim * 100) + '%' : '0';
  $('usedBar').classList.toggle('hot', !!lim && st.used >= lim * st.alertAt);
  $('alertMark').style.left = (st.alertAt * 100) + '%';
  $('alertMark').hidden = !lim;
  const left = Math.max(0, lim - st.used);
  $('usedHint').textContent = lim
    ? `Il te reste ${fmtBytes(left)} : environ ${hoursLeft(left, 'ultra')} en Ultra ou ${hoursLeft(left, 'eco')} en Éco sur YouTube.`
    : 'Choisis ta limite pour être alerté avant de la dépasser.';
  $('sessionTxt').textContent = session ? `Cette vidéo : environ ${fmtBytes(session)} consommés.` : '';
}
const hoursLeft = (bytes, q) => {
  const h = bytes / (YT_MBPS[QUAL[q].ytKey] * MB / 8 * 3600);
  return h >= 10 ? Math.round(h) + ' h' : h.toFixed(1).replace('.', ',') + ' h';
};

/* ---------- Alerte ---------- */
function openSheet() {
  const lim = st.limit * MB;
  $('sheetTitle').textContent = `Tu as utilisé ${Math.round(st.used / lim * 100)} % de tes données`;
  $('sheetTxt').textContent = `${fmtBytes(st.used)} sur ${fmtLimit(st.limit)} ce mois. Il te reste environ ${hoursLeft(Math.max(0, lim - st.used), 'ultra')} de vidéo en Ultra.`;
  $('sheetBar').style.width = Math.min(100, st.used / lim * 100) + '%';
  $('sheet').hidden = $('sheetBg').hidden = false;
}
function closeSheet() { $('sheet').hidden = $('sheetBg').hidden = true; }
$('sheetOk').onclick = closeSheet;
$('sheetBg').onclick = closeSheet;
$('sheetUltra').onclick = () => { closeSheet(); setQuality('ultra'); if (cur) open(cur.raw, true); };

/* ---------- Qualité ---------- */
function renderQualities() {
  $('qualityList').innerHTML = Object.entries(QUAL).map(([id, q]) => `
    <button class="opt" role="radio" aria-checked="${st.q === id}" data-q="${id}">
      <span class="dot"></span>
      <span style="flex:1"><span class="mo">${q.mo}</span><b>${q.name} · ${q.yt}</b><small>${q.desc}</small></span>
    </button>`).join('');
}
function setQuality(q) { st.q = q; save(true); renderQualities(); applySharp(); }
$('qualityList').addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) setQuality(b.dataset.q); });

/* ---------- Filtre de netteté ---------- */
let srcH = 0; // hauteur réelle de la vidéo reçue (144, 160, 240, 360…), si connue
const SRC_W = (h) => Math.round(h * 16 / 9);
let upscaler = null; // agrandisseur WebGL (Twitch en différé)
function applySharp() {
  const s = +st.sharp;
  if (upscaler) { $('frame').classList.remove('sharp'); upscaler.setStrength(s); upscaler.draw(); return; }
  const w = $('frame').clientWidth || 360;
  const h = srcH || parseInt((cur && cur.src === 'tw') ? QUAL[st.q].tw : QUAL[st.q].yt, 10) || 240;
  const factor = w / SRC_W(h);                         // ex. 720 px d'écran / 284 px de vidéo = ×2,5
  const set = (id, attrs) => { const el = $(id); for (const k in attrs) el.setAttribute(k, attrs[k]); };
  $('frame').classList.toggle('sharp', s > 0);
  const a1 = s * (2.4 + Math.min(1.6, factor * 0.5));  // plus la vidéo est agrandie, plus on renforce
  const a2 = s * 1.15;
  set('fBlur1', { stdDeviation: Math.min(4, Math.max(0.7, factor * 0.75)).toFixed(2) });
  set('fMix1', { k2: (1 + a1).toFixed(3), k3: (-a1).toFixed(3) });
  set('fMix2', { k2: (1 + a2).toFixed(3), k3: (-a2).toFixed(3) });
  const r = Math.max(1, factor * 0.6).toFixed(1);
  set('fErode', { radius: r }); set('fDilate', { radius: r });
  const slope = 1 + 0.085 * s;
  for (const id of ['fR', 'fG', 'fB']) set(id, { slope: slope.toFixed(3), intercept: (-(slope - 1) / 2).toFixed(3) });
}
$('sharpness').addEventListener('input', (e) => { st.sharp = +e.target.value; save(); applySharp(); });
const frameRO = new ResizeObserver(() => { if (upscaler) upscaler.draw(); else applySharp(); }); frameRO.observe($('frame'));

/* ---------- Liens ---------- */
function parseLink(text) {
  let m = String(text || '').match(/https?:\/\/[^\s<>"]+/);
  let raw = m ? m[0] : String(text || '').trim();
  if (!m && /(youtu|twitch)/i.test(raw)) raw = 'https://' + raw;
  let u; try { u = new URL(raw); } catch (e) { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  const parts = u.pathname.split('/').filter(Boolean);
  const idOk = (id) => /^[\w-]{11}$/.test(id || '');
  const start = parseInt((u.searchParams.get('t') || u.searchParams.get('start') || '0').replace(/s$/, ''), 10) || 0;
  if (host === 'youtu.be' && idOk(parts[0])) return { src: 'yt', id: parts[0], start, raw };
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const v = u.searchParams.get('v');
    if (idOk(v)) return { src: 'yt', id: v, start, raw };
    if (['live', 'shorts', 'embed', 'v'].includes(parts[0]) && idOk(parts[1])) return { src: 'yt', id: parts[1], start, raw };
  }
  if (host === 'twitch.tv') {
    if (parts[0] === 'videos' && /^\d+$/.test(parts[1] || '')) return { src: 'tw', video: parts[1], raw };
    if (parts[0] && /^[A-Za-z0-9_]{2,25}$/.test(parts[0]) && !['directory', 'settings', 'search', 'p'].includes(parts[0])) return { src: 'tw', channel: parts[0].toLowerCase(), raw };
  }
  return null;
}

/* ---------- Récents ---------- */
function remember(link, label) {
  st.recent = [{ raw: link.raw, src: link.src, label }, ...st.recent.filter((r) => r.raw !== link.raw)].slice(0, 8);
  save(true); renderRecent();
}
function renderRecent() {
  $('recentTitle').hidden = !st.recent.length;
  $('recent').innerHTML = st.recent.map((r, i) =>
    `<li><span class="src">${r.src === 'yt' ? 'YouTube' : 'Twitch'}</span><button data-i="${i}">${esc(r.label)}</button></li>`).join('');
}
$('recent').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) open(st.recent[+b.dataset.i].raw); });

/* ---------- Vues ---------- */
function show(v) {
  for (const id of ['v-home', 'v-player', 'v-data']) $(id).hidden = id !== 'v-' + v;
  if (v !== 'player') stopPlayer();
  window.scrollTo(0, 0);
}
$('homeBtn').onclick = () => show('home');
$('dataChip').onclick = () => show('data');
window.addEventListener('popstate', () => { if (!$('v-player').hidden) show('home'); });

/* ---------- Lecteurs ---------- */
let cur = null, player = null, hls = null, ticker = 0, statusTimer = 0, speed = 1, inAd = false;

function loadScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s);
  });
}
function freshSlot() {
  $('frame').classList.remove('gl');
  $('frame').innerHTML = '<div id="playerSlot"></div><span class="sharpen" aria-hidden="true"></span><button class="fs-exit" aria-label="Quitter le plein écran">✕</button>';
  return $('playerSlot');
}
function badge(list) { $('badges').innerHTML = list.map(([t, acc]) => `<span class="badge${acc ? ' acc' : ''}">${esc(t)}</span>`).join(''); }
function stopPlayer() {
  if (fsEl() || $('frame').classList.contains('pseudo-fs')) exitFs();
  clearInterval(ticker); clearInterval(statusTimer);
  if (hls) { hls.destroy(); hls = null; }
  if (upscaler) { upscaler.destroy(); upscaler = null; }
  try { player && player.destroy && player.destroy(); } catch (e) { /* ignore */ }
  player = null; cur = null; inAd = false;
  freshSlot();
  for (const id of ['ytTip', 'qWarn', 'adBar', 'reserveBox', 'prepBox', 'speedRow']) $(id).hidden = true;
}

function open(text, replace) {
  const link = parseLink(text);
  if (!link) {
    $('linkErr').textContent = 'Lien non reconnu. Exemples : youtu.be/…, youtube.com/watch?v=…, twitch.tv/nom_de_chaine';
    $('linkErr').hidden = false; return;
  }
  $('linkErr').hidden = true;
  stopPlayer();
  show('player');
  if (!replace) history.pushState({ p: 1 }, '', location.pathname);
  cur = link; session = 0; speed = 1; srcH = 0; renderData(); applySharp();
  if (link.src === 'yt') return openYouTube(link);
  if (link.channel && st.server) return openRelay(link);
  return openTwitch(link);
}

/* YouTube : lecteur officiel intégré. La qualité se choisit dans ⚙ (YouTube l'impose). */
async function openYouTube(link) {
  const q = QUAL[st.q];
  badge([[q.name + ' · ' + q.yt, true], ['YouTube']]);
  $('ytTipQ').textContent = q.yt; $('ytTip').hidden = false;
  renderSpeeds((r) => player && player.setPlaybackRate && player.setPlaybackRate(r));
  try {
    if (!window.YT || !window.YT.Player) {
      const ready = new Promise((r) => { const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { prev && prev(); r(); }; });
      await loadScript('https://www.youtube.com/iframe_api'); await ready;
    }
  } catch (e) { return fail('Impossible de charger le lecteur YouTube. Vérifie ta connexion.'); }
  if (cur !== link) return;
  remember(link, 'Vidéo ' + link.id);
  player = new YT.Player(freshSlot(), {
    videoId: link.id, host: 'https://www.youtube-nocookie.com',
    playerVars: { playsinline: 1, rel: 0, fs: 0, start: link.start || 0 }, // plein écran géré par 240+ pour garder le filtre
    events: {
      onReady: (e) => {
        try { e.target.setPlaybackQuality(q.ytKey); } catch (x) { /* ignoré par YouTube */ }
        const t = e.target.getVideoData && e.target.getVideoData().title;
        if (t) remember(link, t);
      },
      onError: (e) => fail(e.data === 101 || e.data === 150
        ? 'Cette vidéo ne peut pas être lue en dehors de YouTube (choix de la chaîne).'
        : 'YouTube n\'a pas pu lire cette vidéo.', link.raw),
    },
  });
  ticker = setInterval(() => {
    if (!player || !player.getPlayerState || player.getPlayerState() !== 1) return;
    let key = ''; try { key = player.getPlaybackQuality(); } catch (e) { /* ignore */ }
    const known = YT_MBPS[key] ? key : q.ytKey;
    const hh = parseInt(YT_LABEL[known], 10); if (hh && hh !== srcH) { srcH = hh; applySharp(); }
    addBytes(YT_MBPS[known] * MB / 8 * (player.getPlaybackRate ? player.getPlaybackRate() : 1));
    const warn = YT_MBPS[key] && YT_MBPS[key] > YT_MBPS[q.ytKey] * 1.2;
    $('qWarn').hidden = !warn;
    if (warn) $('qWarn').textContent = `Le lecteur est en ${YT_LABEL[key]} : ça consomme environ ${Math.round(YT_MBPS[key] / YT_MBPS[q.ytKey])} fois plus. Touche ⚙ → Qualité → ${q.yt}.`;
    badge([[q.name + ' · ' + q.yt, true], ['YouTube'], ...(YT_LABEL[key] ? [['Lecteur : ' + YT_LABEL[key]]] : [])]);
  }, 1000);
}

/* Twitch en direct : lecteur officiel, qualité imposée automatiquement. */
async function openTwitch(link) {
  const q = QUAL[st.q];
  badge([[q.name + ' · ' + q.tw, true], ['Twitch' + (link.video ? ' · rediffusion' : ' · direct')]]);
  try { await loadScript('https://player.twitch.tv/js/embed/v1.js'); } catch (e) { return fail('Impossible de charger le lecteur Twitch.'); }
  if (cur !== link) return;
  remember(link, link.channel || 'Vidéo ' + link.video);
  const opts = { width: '100%', height: '100%', parent: [location.hostname], autoplay: true, muted: false, allowfullscreen: false };
  if (link.channel) opts.channel = link.channel; else opts.video = 'v' + link.video;
  player = new Twitch.Player(freshSlot(), opts);
  const want = parseInt(q.tw, 10);
  const pick = () => {
    const list = (player.getQualities && player.getQualities()) || [];
    const ok = list.filter((x) => parseInt(x.name, 10) > 0);
    if (!ok.length) return false;
    ok.sort((a, b) => Math.abs(parseInt(a.name, 10) - want) - Math.abs(parseInt(b.name, 10) - want));
    player.setQuality(ok[0].group);
    return true;
  };
  let picked = false, lastForce = 0;
  player.addEventListener(Twitch.Player.READY, () => { picked = pick(); });
  player.addEventListener(Twitch.Player.PLAYING, () => { picked = pick(); });
  ticker = setInterval(() => {
    if (!player || !player.isPaused || player.isPaused()) return;
    if (!picked) picked = pick();
    const g = String(player.getQuality ? player.getQuality() : '');
    const p = parseInt(g, 10);
    if (p && p !== srcH) { srcH = p; applySharp(); }
    // Twitch a changé de qualité tout seul (pub, réseau…) : on remet celle choisie, toutes les 8 s au plus
    if ((p && p !== want || g === 'auto') && Date.now() - lastForce > 8000) { lastForce = Date.now(); pick(); }
    const mbps = TW_MBPS[p] || (g === 'chunked' ? 6 : TW_MBPS[want]);
    addBytes(mbps * MB / 8);
    if (p) badge([[q.name + ' · ' + q.tw, true], ['Twitch' + (link.video ? ' · rediffusion' : ' · direct')], ['Lecteur : ' + p + 'p']]);
  }, 1000);
}

/* Twitch en différé via un serveur 240+ : réserve d'avance + pubs accélérables. */
function relayBase() { return st.server.replace(/\/+$/, ''); }
const RELAY_Q = { ultra: ['hq360', '360p'], eco: ['hq480', '480p'], confort: ['hq720', '720p'] };
function openRelay(link) {
  const [rq, rlabel] = RELAY_Q[st.q];
  const delay = +(qs.get('testdelay') || st.delay);
  const base = `${relayBase()}/twitch/${encodeURIComponent(link.channel)}`;
  srcH = parseInt(rlabel, 10);
  badge([[QUAL[st.q].name + ' · ' + rlabel + ' optimisé', true], ['Twitch · différé ' + fmtDur(delay)], ['Agrandissement HD']]);
  remember(link, link.channel);
  $('prepBox').hidden = false;
  let started = false;
  const start = (buffered) => {
    if (started || cur !== link) return; started = true;
    clearInterval(statusTimer); $('prepBox').hidden = true;
    startHls(link, `${base}/index.m3u8?q=${rq}`, Math.max(4, Math.min(delay, buffered - 2)), delay);
  };
  $('startNow').onclick = () => start(lastBuffered);
  let lastBuffered = 0;
  const poll = async () => {
    try {
      const r = await fetch(`${base}/status?q=${rq}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(await r.text());
      const s = await r.json();
      if (cur !== link) return;
      lastBuffered = s.buffered;
      $('prepTxt').textContent = fmtDur(s.buffered) + ' / ' + fmtDur(delay);
      $('prepBar').style.width = Math.min(100, s.buffered / delay * 100) + '%';
      if (s.state === 'offline') { clearInterval(statusTimer); fail('Cette chaîne n\'est pas en live en ce moment.'); }
      else if (s.buffered >= delay) start(s.buffered);
    } catch (e) {
      $('prepTxt').textContent = 'serveur injoignable…';
    }
  };
  poll(); statusTimer = setInterval(poll, 2000);
}

function startHls(link, src, latency, delay) {
  if (!window.Hls) {
    loadScript('vendor/hls.light.min.js').then(() => startHls(link, src, latency, delay)).catch(() => fail('Lecteur indisponible.'));
    return;
  }
  const slot = freshSlot();
  const video = document.createElement('video');
  video.setAttribute('controlsList', 'nofullscreen'); video.disablePictureInPicture = true; video.playsInline = true; video.autoplay = true; video.crossOrigin = 'anonymous';
  slot.replaceWith(video); video.id = 'playerSlot';
  if (!Hls.isSupported()) return fail('Ce navigateur ne sait pas lire ce flux.');
  // Agrandissement HD : la vidéo est recalculée sur un canvas posé par-dessus
  const startUpscaler = () => {
    if (!window.Upscale240) return;
    const canvas = document.createElement('canvas'); canvas.className = 'upscaled';
    video.after(canvas);
    try { upscaler = Upscale240.create(canvas, video, { strength: +st.sharp }); } catch (e) { upscaler = null; }
    if (!upscaler) { canvas.remove(); video.controls = true; applySharp(); return; }
    $('frame').classList.add('gl'); applySharp();
    const ctl = document.createElement('div'); ctl.className = 'gl-ctl';
    ctl.innerHTML = '<button data-a="play" aria-label="Lecture / pause"></button><button data-a="mute" aria-label="Son"></button>';
    canvas.after(ctl);
    const ICON = { play: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>',
      pause: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
      sound: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 010 6M19 6a8 8 0 010 12"/></svg>',
      muted: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>' };
    const sync = () => { ctl.children[0].innerHTML = video.paused ? ICON.play : ICON.pause; ctl.children[1].innerHTML = video.muted ? ICON.muted : ICON.sound; };
    ctl.onclick = (e) => { const b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'play') (video.paused ? video.play() : video.pause()); else video.muted = !video.muted; sync(); };
    canvas.onclick = () => { video.paused ? video.play() : video.pause(); };
    for (const ev of ['play', 'pause', 'volumechange']) video.addEventListener(ev, sync);
    sync();
  };
  if (window.Upscale240) startUpscaler(); else loadScript('upscale.js').then(startUpscaler).catch(() => { video.controls = true; });
  const retry = { maxNumRetry: 1000, retryDelayMs: 1000, maxRetryDelayMs: 8000 };
  const pol = (ms) => ({ default: { maxTimeToFirstByteMs: ms, maxLoadTimeMs: ms * 3, timeoutRetry: retry, errorRetry: retry } });
  hls = new Hls({
    liveSyncDuration: latency,
    liveMaxLatencyDuration: delay * 2 + 120,
    maxBufferLength: delay + 60, maxMaxBufferLength: 960, maxBufferSize: 300 * MB,
    backBufferLength: 30, lowLatencyMode: false,
    manifestLoadPolicy: pol(10000), playlistLoadPolicy: pol(10000), fragLoadPolicy: pol(15000),
  });
  hls.on(Hls.Events.FRAG_LOADED, (e, d) => addBytes(d.frag && d.frag.stats ? d.frag.stats.loaded : 0));
  hls.on(Hls.Events.FRAG_CHANGED, (e, d) => setAd(!!(d.frag && d.frag.title && d.frag.title !== 'live'), video));
  hls.on(Hls.Events.ERROR, (e, d) => {
    if (!d.fatal) return;
    if (d.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
    else setTimeout(() => hls && hls.startLoad(), 3000);
  });
  hls.loadSource(src); hls.attachMedia(video);
  video.play().catch(() => { /* lecture lancée au toucher */ });
  $('reserveBox').hidden = false;
  renderSpeeds((r) => { video.playbackRate = inAd && $('adFast').dataset.on === '1' ? 4 : r; });
  $('adFast').onclick = () => {
    const on = $('adFast').dataset.on !== '1';
    $('adFast').dataset.on = on ? '1' : '0';
    $('adFast').textContent = on ? 'Vitesse normale' : 'Accélérer ×4';
    video.playbackRate = on ? 4 : speed;
  };
  ticker = setInterval(() => {
    const b = video.buffered; let ahead = 0;
    for (let i = 0; i < b.length; i++) if (b.start(i) <= video.currentTime + 0.5 && b.end(i) > video.currentTime) ahead = b.end(i) - video.currentTime;
    const lat = hls && hls.latency ? hls.latency : 0;
    $('reserveTxt').textContent = fmtDur(ahead) + ' en stock';
    $('reserveBar').style.width = Math.min(100, ahead / delay * 100) + '%';
    $('reserveHint').textContent = `Un tunnel jusqu'à ${fmtDur(ahead)} passe sans coupure. Retard sur le direct : ${fmtDur(lat)}.`;
  }, 1000);
}

function setAd(ad, video) {
  if (ad === inAd) return;
  inAd = ad;
  $('adBar').hidden = !ad;
  const fast = ad && st.autoAd;
  $('adFast').dataset.on = fast ? '1' : '0';
  $('adFast').textContent = fast ? 'Vitesse normale' : 'Accélérer ×4';
  video.playbackRate = fast ? 4 : speed;
}

function renderSpeeds(onPick) {
  $('speedRow').hidden = false;
  const draw = () => { $('speedSeg').innerHTML = SPEEDS.map((r) => `<button role="radio" aria-checked="${r === speed}" data-r="${r}">×${String(r).replace('.', ',')}</button>`).join(''); };
  draw();
  $('speedSeg').onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b) return; speed = +b.dataset.r; draw(); onPick(speed); };
}

function fail(msg, raw) {
  clearInterval(ticker);
  const slot = $('frame');
  slot.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:16px;color:#fff;text-align:center;font-size:15px">${esc(msg)}${raw ? `<a href="${esc(raw)}" style="color:#9fb0ff" rel="noopener">Ouvrir dans l'appli d'origine</a>` : ''}</div>`;
}


/* ---------- Plein écran (garde le filtre de netteté, passe en paysage) ---------- */
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
async function enterFs() {
  const f = $('frame');
  const req = f.requestFullscreen || f.webkitRequestFullscreen;
  if (req) {
    try { await req.call(f, { navigationUI: 'hide' }); } catch (e) { f.classList.add('pseudo-fs'); }
  } else f.classList.add('pseudo-fs'); // iPhone : pas de plein écran pour une page, on remplit l'écran
  try { await screen.orientation.lock('landscape'); } catch (e) { /* pas supporté : tourne le téléphone */ }
  applySharp();
}
async function exitFs() {
  $('frame').classList.remove('pseudo-fs');
  try { if (fsEl()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { /* ignore */ }
  try { screen.orientation.unlock(); } catch (e) { /* ignore */ }
  applySharp();
}
$('fsBtn').onclick = enterFs;
$('frame').addEventListener('click', (e) => { if (e.target.closest('.fs-exit')) exitFs(); });
document.addEventListener('fullscreenchange', () => { if (!fsEl()) { try { screen.orientation.unlock(); } catch (e) { /* ignore */ } } applySharp(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('frame').classList.contains('pseudo-fs')) exitFs(); });

/* ---------- Réglages ---------- */
function initSettings() {
  $('limit').innerHTML = [500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 0].map((v) => `<option value="${v}">${fmtLimit(v)}</option>`).join('');
  $('limit').value = String(st.limit);
  $('alertAt').value = String(st.alertAt);
  $('server').value = st.server;
  $('delay').value = String(st.delay);
  $('autoAd').checked = !!st.autoAd;
  $('sharpness').value = String(st.sharp);
  $('limit').onchange = (e) => { st.limit = +e.target.value; st.alerted = st.limit ? st.used >= st.limit * MB * st.alertAt : false; save(true); renderData(); };
  $('alertAt').onchange = (e) => { st.alertAt = +e.target.value; st.alerted = st.used >= st.limit * MB * st.alertAt; save(true); renderData(); };
  $('server').onchange = (e) => { st.server = e.target.value.trim(); save(true); };
  $('delay').onchange = (e) => { st.delay = +e.target.value; save(true); };
  $('autoAd').onchange = (e) => { st.autoAd = e.target.checked; save(true); };
  $('resetData').onclick = () => { st.used = 0; st.alerted = false; save(true); renderData(); };
}

$('linkForm').addEventListener('submit', (e) => { e.preventDefault(); open($('link').value); });

/* ---------- Démarrage ---------- */
initSettings(); renderQualities(); renderRecent(); renderData(); applySharp();
if (qs.has('server')) { st.server = qs.get('server'); $('server').value = st.server; save(true); }
const shared = qs.get('url') || qs.get('text') || qs.get('title') || qs.get('v');
if (shared) { history.replaceState(null, '', location.pathname); open(shared, true); history.pushState({ p: 1 }, '', location.pathname); }
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
window.p240 = { parseLink, state: () => st }; // pour les tests
})();
