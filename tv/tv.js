// Qulaqs sida på TV:n (Google Cast-mottagare). Telefonen skickar vad som ska visas
// på kanalen NS; ljudet laddas som vanligt genom Casts egna kommandon.
//
// Förhandsvisa i en webbläsare: index.html?demo&scene=speaker&speaker=tower&color=blue
'use strict';
(() => {
  const NS = 'urn:x-cast:se.elvin.qulaq.scene';
  const query = new URLSearchParams(location.search);
  const demo = query.has('demo');
  const $ = (s) => document.querySelector(s);
  const body = document.body;
  const canvas = $('#canvas');
  const g = canvas.getContext('2d');
  const audio = $('#player');

  const SCENES = ['cover', 'photo', 'equalizer', 'speaker', 'disco'];
  const COLORS = {
    orange: [255, 138, 60], red: [255, 72, 62], pink: [255, 96, 176], purple: [168, 104, 255],
    blue: [76, 140, 255], cyan: [64, 214, 235], green: [84, 220, 120], white: [255, 244, 226],
  };

  // ---------- Det som sparas på TV:n ----------
  // Så att rätt ambians syns även när Siri startar radion utan att appen är öppen.
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* fullt eller avstängt */ } },
  };

  let scene = { scene: 'cover', speaker: 'tower', color: 'orange', photo: '' };
  try { Object.assign(scene, JSON.parse(store.get('scene') || '{}')); } catch (_) { /* trasigt */ }
  let photo = { id: store.get('photoId') || '', data: store.get('photo') || '' };

  // ---------- Färg ----------
  const rainbow = () => scene.color === 'rainbow';
  function hue(h) {
    const f = (n) => {
      const k = (n + (h / 360) * 6) % 6;
      return Math.round(255 * (1 - 0.72 * Math.max(0, Math.min(k, 4 - k, 1))));
    };
    return [f(5), f(3), f(1)];
  }
  const colorAt = (t) => (rainbow() ? hue((((t * 300 + clock * 12) % 360) + 360) % 360) : COLORS[scene.color] || COLORS.orange);
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  // ---------- Ljudet ----------
  const BANDS = 40;
  const bands = new Float32Array(BANDS);
  const level = [0, 0, 0]; // bas, mellan, diskant
  let analyser = null, spectrum = null, silent = 0, peak = 0.4, playing = false, clock = 0;

  /** Läser strömmen vid sidan av, så att ljudet aldrig påverkas. Går bara om stationen tillåter det. */
  function listen() {
    analyser = null;
    silent = 0;
    try {
      const stream = audio.captureStream();
      if (!stream.getAudioTracks().length) return;
      const ac = (listen.ac = listen.ac || new AudioContext());
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      if (listen.source) listen.source.disconnect();
      listen.source = ac.createMediaStreamSource(stream);
      const a = ac.createAnalyser();
      a.fftSize = 1024;
      a.smoothingTimeConstant = 0.55;
      listen.source.connect(a);
      spectrum = new Uint8Array(a.frequencyBinCount);
      analyser = a;
    } catch (_) { analyser = null; }
  }

  function measure(dt) {
    let target;
    if (analyser && playing) {
      analyser.getByteFrequencyData(spectrum);
      let top = 0;
      const rate = listen.ac.sampleRate / 1024;
      target = (i) => {
        const lo = 45 * Math.pow(300, i / BANDS) / rate, hi = 45 * Math.pow(300, (i + 1) / BANDS) / rate;
        let m = 0;
        for (let b = Math.floor(lo); b <= Math.max(Math.floor(lo), Math.floor(hi)) && b < spectrum.length; b++) m = Math.max(m, spectrum[b]);
        m = (m / 255) * (0.75 + 0.5 * i / BANDS);
        top = Math.max(top, m);
        return Math.pow(Math.min(1, m / peak), 1.8);
      };
      for (let i = 0; i < BANDS; i++) ease(i, target(i), dt);
      peak = Math.max(0.25, top, peak - dt * 0.05);
      // Vissa enheter lämnar bara tystnad: rör staplarna av sig själva i stället.
      silent = top < 0.01 ? silent + dt : 0;
      if (silent > 4) analyser = null;
    } else {
      // Mjuk egen rörelse i lugn takt när ljudet inte går att läsa.
      const beat = (clock * 1.9) % 1, bar = Math.floor(clock * 1.9);
      const kick = Math.exp(-beat * 4.5) * (bar % 4 === 0 ? 1 : 0.78);
      const snare = bar % 2 ? Math.exp(-beat * 6) : 0;
      for (let i = 0; i < BANDS; i++) {
        const x = i / BANDS;
        const wave = 0.5 + 0.5 * Math.sin(clock * (1.3 + x * 2.9) + i * 1.7) * Math.sin(clock * 0.83 + i * 0.61);
        const v = kick * Math.exp(-x * 6) * 0.75 + snare * 0.35 * Math.exp(-Math.pow((x - 0.6) * 4, 2)) + wave * (0.5 - 0.25 * x) + 0.05;
        ease(i, playing ? Math.min(1, v) : 0, dt);
      }
    }
    const mean = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += bands[i]; return s / (b - a); };
    level[0] = mean(0, 10);
    level[1] = mean(12, 26);
    level[2] = mean(27, BANDS);
  }
  function ease(i, v, dt) {
    bands[i] += (v - bands[i]) * Math.min(1, dt * (v > bands[i] ? 22 : 7));
  }

  // ---------- Equalizer ----------
  function drawEqualizer(w, h) {
    g.clearRect(0, 0, w, h);
    const left = w * 0.05, step = (w - left * 2) / BANDS, bw = step * 0.62;
    const floor = h * 0.66, max = h * 0.52, r = Math.min(bw / 2, 8);
    const glow = g.createRadialGradient(w / 2, floor, 0, w / 2, floor, w * 0.55);
    glow.addColorStop(0, rgba(colorAt(0.5), 0.1 + level[0] * 0.2));
    glow.addColorStop(1, rgba(colorAt(0.5), 0));
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < BANDS; i++) {
      const x = left + i * step + (step - bw) / 2, bh = Math.max(bw, bands[i] * max), c = colorAt(i / BANDS);
      g.fillStyle = rgba(c, 0.5 + bands[i] * 0.5);
      bar(x, floor - bh, bw, bh, r);
      g.fillStyle = rgba(c, 0.12);
      bar(x, floor + h * 0.012, bw, bh * 0.28, r);
    }
  }
  function bar(x, y, w, h, r) {
    r = Math.min(r, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.fill();
  }

  // ---------- Disco ----------
  const ROWS = 15;
  function drawDisco(w, h) {
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, w, h);
    const cx = w / 2, R = h * 0.2, cy = h * 0.1 + R, turn = clock * 0.35, power = playing ? 0.35 + level[0] * 0.65 : 0.12;
    g.globalCompositeOperation = 'lighter';
    // Strålar från taket. De sveper långsamt och blinkar aldrig.
    for (let i = 0; i < 6; i++) {
      const x = w * (0.08 + i * 0.168), a = Math.sin(clock * 0.45 + i * 1.3) * 0.5, len = h * 1.15, half = 0.075;
      const c = colorAt(i / 6), s = g.createLinearGradient(x, 0, x + Math.sin(a) * len, Math.cos(a) * len);
      s.addColorStop(0, rgba(c, 0.5 * power));
      s.addColorStop(1, rgba(c, 0));
      g.fillStyle = s;
      g.beginPath();
      g.moveTo(x, -4);
      g.lineTo(x + Math.sin(a - half) * len, Math.cos(a - half) * len);
      g.lineTo(x + Math.sin(a + half) * len, Math.cos(a + half) * len);
      g.fill();
    }
    // Ljusprickar som vandrar runt rummet.
    for (let i = 0; i < 90; i++) {
      const lat = ((Math.sin(i * 12.9898) * 43758.5453) % 1), a = i * 2.4 + turn;
      if (Math.cos(a) < 0) continue;
      const x = cx + Math.sin(a) * w * 0.62, y = h * 0.5 + lat * h * 0.52, s = h * (0.008 + 0.008 * ((i * 0.37) % 1));
      g.fillStyle = rgba(colorAt(i / 90), (0.18 + level[1] * 0.6) * Math.cos(a) * (playing ? 1 : 0.4));
      g.beginPath();
      g.ellipse(x, y, s * (1 + Math.abs(Math.sin(a))), s, 0, 0, 7);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    // Kulan: speglar i rader, med glans där de vänds mot ljuset.
    g.strokeStyle = '#6d675f';
    g.lineWidth = Math.max(1, h * 0.003);
    g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, cy - R); g.stroke();
    g.fillStyle = '#121112';
    g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    for (let r = 0; r < ROWS; r++) {
      const a0 = (r / ROWS - 0.5) * Math.PI, a1 = a0 + (Math.PI / ROWS) * 0.88, mid = (a0 + a1) / 2;
      const n = Math.max(6, Math.round(ROWS * 2 * Math.cos(mid))), st = (2 * Math.PI) / n;
      for (let k = 0; k < n; k++) {
        const b0 = ((k * st + turn) % (2 * Math.PI)) - Math.PI, b1 = b0 + st * 0.88, bm = (b0 + b1) / 2;
        if (Math.cos(b0) < 0 || Math.cos(b1) < 0) continue;
        const nx = Math.cos(mid) * Math.sin(bm), ny = Math.sin(mid), nz = Math.cos(mid) * Math.cos(bm);
        const shine = Math.pow(Math.max(0, nx * -0.42 + ny * -0.55 + nz * 0.72), 5);
        const spark = Math.pow(0.5 + 0.5 * Math.sin(r * 12.9 + k * 78.2 + Math.floor(turn / st) * 3 + clock * 0.9), 7);
        const c = colorAt((k / n + r / ROWS) % 1);
        const base = 26 + 60 * nz, m = Math.min(1, spark * (0.35 + power * 0.65));
        const f = (i) => Math.round(Math.min(255, base * (1 - m) + c[i] * m + shine * 190));
        g.fillStyle = `rgb(${f(0)},${f(1)},${f(2)})`;
        g.beginPath();
        g.moveTo(cx + R * Math.cos(a0) * Math.sin(b0), cy + R * Math.sin(a0));
        g.lineTo(cx + R * Math.cos(a0) * Math.sin(b1), cy + R * Math.sin(a0));
        g.lineTo(cx + R * Math.cos(a1) * Math.sin(b1), cy + R * Math.sin(a1));
        g.lineTo(cx + R * Math.cos(a1) * Math.sin(b0), cy + R * Math.sin(a1));
        g.fill();
      }
    }
  }

  // ---------- Högtalare ----------
  let moving = [], built = '';
  function buildSpeaker() {
    const id = window.SPEAKERS[scene.speaker] ? scene.speaker : 'tower';
    const key = id + innerWidth + 'x' + innerHeight;
    if (built === key) return;
    built = key;
    const m = window.SPEAKERS[id], row = $('#stage .row');
    row.textContent = '';
    moving = [];
    // Ett stereopar när två får plats bredvid varandra.
    const max = innerHeight * 0.8, ratio = m.w / m.h;
    const hgt = Math.min(max, (innerWidth * 0.34) / ratio);
    for (let n = 0; n < 2; n++) {
      const box = document.createElement('div');
      box.className = 'speaker two';
      box.style.width = hgt * ratio + 'px';
      box.style.height = hgt + 'px';
      if (ratio > 0.5) box.style.margin = '0 4vw';
      const add = (i, cls) => {
        const img = new Image();
        img.src = `speakers/${id}-${i}.webp`;
        if (cls) img.className = cls;
        box.appendChild(img);
        return img;
      };
      add(0, 'body');
      m.parts.forEach((p, i) => {
        const img = add(i + 1);
        Object.assign(img.style, { left: p.x * 100 + '%', top: p.y * 100 + '%', width: p.w * 100 + '%', height: p.h * 100 + '%' });
        moving.push({ img, p });
      });
      row.appendChild(box);
    }
  }
  function drawSpeaker() {
    for (const { img, p } of moving) {
      const x = level[p.band];
      img.style.transform = `scale(${(1 + p.gain * x * 1.2).toFixed(4)})`;
      if (p.dim < 1) img.style.opacity = (p.dim + (1 - p.dim) * x).toFixed(3);
    }
    $('#stage .light').style.opacity = (0.22 + level[0] * 0.6).toFixed(3);
    if (rainbow()) setColor(colorAt(0));
  }

  // ---------- Visa ----------
  function setColor(c) { document.documentElement.style.setProperty('--c', c.join(', ')); }

  function apply() {
    if (!SCENES.includes(scene.scene)) scene.scene = 'cover';
    // Bilden har inte kommit än (eller är borttagen): visa loggan så länge.
    const ready = scene.scene !== 'photo' || (photo.data && photo.id === scene.photo);
    body.dataset.scene = ready ? scene.scene : 'cover';
    $('#photo').style.backgroundImage = photo.data ? `url("${photo.data}")` : '';
    setColor(colorAt(0));
    if (scene.scene === 'speaker') buildSpeaker();
    resize();
  }
  function resize() {
    // 720 rader räcker för mjuka former och orkas av alla enheter.
    const k = Math.min(1, 720 / innerHeight);
    canvas.width = Math.round(innerWidth * k);
    canvas.height = Math.round(innerHeight * k);
    if (body.dataset.scene === 'speaker') buildSpeaker();
  }
  addEventListener('resize', resize);

  let shown = {};
  function show(now) {
    if (now.title !== shown.title) {
      $('#info .title').textContent = now.title;
      $('#cover span').textContent = (now.title || '').slice(0, 1).toUpperCase();
    }
    if (now.sub !== shown.sub) $('#info .sub').textContent = now.sub;
    if (now.image !== shown.image) {
      for (const img of [$('#cover img'), $('#info img')]) {
        img.style.display = 'none';
        img.onload = () => { img.style.display = ''; };
        if (now.image) img.src = now.image; else img.removeAttribute('src');
      }
      blurred(now.image);
    }
    body.classList.toggle('idle', !now.title);
    $('#progress').style.display = now.duration ? 'block' : 'none';
    if (now.duration) $('#progress i').style.transform = `scaleX(${Math.min(1, now.time / now.duration)})`;
    shown = now;
  }

  /** Loggan i 12 px, uppförstorad: suddig utan tunga filter. Utan lov att läsa bilden blir det enfärgat. */
  function blurred(url) {
    const back = $('#back');
    back.style.backgroundImage = '';
    if (!url) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 12;
        c.getContext('2d').drawImage(img, 0, 0, 12, 12);
        const big = document.createElement('canvas');
        big.width = big.height = 256;
        const x = big.getContext('2d');
        x.imageSmoothingQuality = 'high';
        x.drawImage(c, 1, 1, 10, 10, 0, 0, 256, 256);
        back.style.backgroundImage = `url(${big.toDataURL('image/jpeg', 0.8)})`;
      } catch (_) { /* får inte läsas */ }
    };
    img.src = url;
  }

  let last = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    const dt = (t - last) / 1000;
    if (dt < 0.03) return; // ungefär 30 bilder i sekunden
    last = t;
    const step = Math.min(dt, 0.1), s = body.dataset.scene;
    clock += step * (playing ? 1 : 0.25);
    if (s === 'cover' || s === 'photo') return;
    measure(step);
    if (s === 'equalizer') drawEqualizer(canvas.width, canvas.height);
    else if (s === 'disco') drawDisco(canvas.width, canvas.height);
    else drawSpeaker();
  }

  // Texten flyttar sig lite då och då, så att den inte bränner fast på OLED-skärmar.
  setInterval(() => {
    const a = Math.random() * 7;
    $('#info').style.transform = `translate(${(Math.cos(a) * 1).toFixed(2)}vw, ${(Math.sin(a) * 1).toFixed(2)}vh)`;
  }, 45000);

  // ---------- Från telefonen ----------
  let incoming = null, info = '';
  function receive(m, reply) {
    if (!m || typeof m !== 'object') return;
    if (m.type === 'SCENE') {
      for (const k of ['scene', 'speaker', 'color', 'photo']) if (typeof m[k] === 'string') scene[k] = m[k];
      store.set('scene', JSON.stringify(scene));
      if (scene.scene === 'photo' && scene.photo && scene.photo !== photo.id) reply({ type: 'NEED_PHOTO', id: scene.photo });
      apply();
    } else if (m.type === 'INFO') {
      info = typeof m.text === 'string' ? m.text : '';
    } else if (m.type === 'PHOTO') {
      // Bilden kommer i bitar, eftersom Cast-meddelanden får vara högst 64 kB.
      if (!incoming || incoming.id !== m.id || m.i === 0) incoming = { id: m.id, parts: [] };
      incoming.parts[m.i] = m.data;
      if (incoming.parts.filter(Boolean).length === m.n) {
        const data = incoming.parts.join('');
        incoming = null;
        if (!/^[A-Za-z0-9+/=]+$/.test(data)) return;
        photo = { id: m.id, data: 'data:image/jpeg;base64,' + data };
        store.set('photo', photo.data);
        store.set('photoId', photo.id);
        apply();
      }
    }
  }

  apply();
  requestAnimationFrame(frame);

  if (demo) {
    for (const k of ['scene', 'speaker', 'color']) if (query.get(k)) scene[k] = query.get(k);
    playing = !query.has('paused');
    apply();
    show({ title: query.get('title') || 'P3', sub: 'Robyn – Dancing On My Own', image: query.get('image') || '', duration: 0, time: 0 });
    window.qulaqDemo = { receive, state: () => ({ scene, photo: photo.id, shown: body.dataset.scene }) };
    return;
  }

  const script = document.createElement('script');
  script.src = 'https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js';
  script.onload = start;
  document.head.appendChild(script);

  /** Får sidan läsa ljudet? Då kan staplarna följa musiken på riktigt. */
  async function readable(url) {
    if (!/^https:/.test(url) || /\.m3u8?(\?|$)/i.test(url)) return false;
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 2000);
    try { return (await fetch(url, { mode: 'cors', signal: stop.signal })).ok; }
    catch (_) { return false; }
    finally { clearTimeout(timer); stop.abort(); }
  }

  function start() {
    const { framework } = cast;
    const context = framework.CastReceiverContext.getInstance();
    const player = context.getPlayerManager();
    player.setMediaElement(audio);
    player.setMessageInterceptor(framework.messages.MessageType.LOAD, async (request) => {
      analyser = null;
      info = '';
      const media = request.media || {};
      if (await readable(media.contentUrl || media.contentId || '')) audio.crossOrigin = 'anonymous';
      else audio.removeAttribute('crossorigin');
      return request;
    });
    audio.addEventListener('playing', listen);
    context.addCustomMessageListener(NS, (e) => receive(e.data, (m) => context.sendCustomMessage(NS, e.senderId, m)));
    setInterval(() => {
      const media = player.getMediaInformation(), state = player.getPlayerState();
      playing = state === framework.messages.PlayerState.PLAYING;
      const meta = (media && media.metadata) || {}, image = meta.images && meta.images[0];
      const long = media && media.streamType === 'BUFFERED' && media.duration > 0;
      show({
        title: meta.title || '', sub: info || meta.subtitle || '', image: (image && image.url) || '',
        duration: long ? media.duration : 0, time: long ? player.getCurrentTimeSec() : 0,
      });
    }, 500);
    const options = new framework.CastReceiverOptions();
    options.customNamespaces = { [NS]: framework.system.MessageType.JSON };
    context.start(options);
  }
})();
