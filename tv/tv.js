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

  const SCENES = [
    'cover', 'wall', 'cassette', 'speaker', 'photo', //
    'equalizer', 'ring', 'waves', 'led', 'vu', 'stars', 'disco', 'newyear',
  ];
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

  let shown = {};
  let scene = { scene: 'cover', speaker: 'tower', front: 'walnut', color: 'orange', photo: '', lang: 'en', tz: -new Date().getTimezoneOffset(), skew: 0 };
  try { Object.assign(scene, JSON.parse(store.get('scene') || '{}')); } catch (_) { /* trasigt */ }
  let photo = { id: store.get('photoId') || '', data: store.get('photo') || '' };

  /** Hämtar en bild och försöker igen om nätet hackar. Klar även om den aldrig kommer. */
  function load(img, url) {
    return new Promise((done) => {
      let tries = 0;
      img.onload = () => done(true);
      img.onerror = () => {
        if (img.wanted !== url || ++tries > 4) return done(false);
        setTimeout(() => { if (img.wanted === url) { img.removeAttribute('src'); img.src = url; } }, 400 * tries);
      };
      img.wanted = url;
      img.src = url;
    });
  }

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
  let real = false, frames = 0, fps = 0;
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
    real = !!analyser && playing;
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

  // ---------- Logga ----------
  const aura = $('#aura').getContext('2d'), rings = document.querySelectorAll('#cover .mark i');
  function drawCover() {
    // Fyra stora ljus som vandrar sakta kring varandra i närliggande färger.
    aura.globalCompositeOperation = 'source-over';
    aura.fillStyle = '#0b0a0d';
    aura.fillRect(0, 0, 64, 36);
    aura.globalCompositeOperation = 'lighter';
    const c = colorAt(0.1), tint = [c, mix(c, [205, 40, 95], 0.55), mix(c, [120, 60, 200], 0.5), mix(c, [255, 190, 120], 0.4)];
    for (let i = 0; i < 4; i++) {
      const a = clock * (0.07 + i * 0.023) + i * 1.9;
      const x = 32 + Math.cos(a) * (20 + i * 3), y = 18 + Math.sin(a * 1.3) * 11, r = 21 + i * 2 + level[0] * 5;
      const f = aura.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, rgba(tint[i], (i === 1 ? 0.2 : 0.4) + level[0] * 0.12));
      f.addColorStop(1, rgba(tint[i], 0));
      aura.fillStyle = f;
      aura.fillRect(0, 0, 64, 36);
    }
    // Ljudringar som breder ut sig från örat.
    rings.forEach((el, i) => {
      const t = (clock * 0.22 + i * 0.5) % 1;
      el.style.transform = `scale(${(0.72 + t * 0.95).toFixed(3)})`;
      el.style.opacity = ((1 - t) * Math.min(1, t * 6) * (0.08 + level[0] * 0.6)).toFixed(3);
    });
    if (rainbow()) setColor(colorAt(0));
  }
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

  // ---------- Hela TV:n som högtalare eller kassettspelare ----------
  let frontBuilt = '', reels = [], halos = [], turned = 0;
  function buildFront() {
    const deck = body.dataset.scene === 'cassette';
    const id = deck ? 'deck' : Array.isArray(window.FRONTS[scene.front]) ? scene.front : 'walnut';
    const key = id + innerWidth + 'x' + innerHeight;
    if (frontBuilt === key) return;
    frontBuilt = key;
    built = '';
    const root = $('#front');
    root.textContent = '';
    moving = [];
    reels = [];
    halos = [];
    const waiting = [];
    // Fyller hela skärmen, även om den inte är exakt 16:9.
    const w = Math.max(innerWidth, (innerHeight * 16) / 9);
    root.style.width = w + 'px';
    root.style.height = (w * 9) / 16 + 'px';
    const put = (el, p) => {
      if (p) Object.assign(el.style, { left: p.x * 100 + '%', top: p.y * 100 + '%', width: p.w * 100 + '%', height: p.h * 100 + '%' });
      root.appendChild(el);
      return el;
    };
    const img = (name, p) => {
      const el = new Image();
      waiting.push(load(el, `fronts/${name}.webp`));
      if (!p) el.className = 'whole';
      return put(el, p);
    };
    const div = (cls, p) => {
      const el = document.createElement('div');
      el.className = cls;
      return put(el, p);
    };
    if (deck) {
      const d = window.FRONTS.deck;
      img('deck');
      div('band', d.band);
      // Örat till vänster om fönstret och namnet till höger, tryckt på bandet.
      const side = (d.hub.x - d.band.x), ear = div('print', { x: d.band.x, y: d.band.y, w: side, h: d.band.h });
      ear.appendChild($('#brand svg').cloneNode(true));
      const word = div('print', { x: d.hub.x + d.hub.w, y: d.band.y, w: d.band.x + d.band.w - d.hub.x - d.hub.w, h: d.band.h });
      word.appendChild($('#brand span').cloneNode(true));
      img('hub', d.hub);
      reels = d.reels.map((p) => img('reel', p));
      const label = div('label', { x: 0.138, y: 0.15, w: 0.724, h: 0.125 });
      label.innerHTML = '<img alt=""><div class="title"></div><div class="sub"></div>';
      img('glass');
    } else {
      img(id + '-0');
      window.FRONTS[id].forEach((p, i) => moving.push({ img: img(`${id}-${i + 1}`, p), p }));
      if (id === 'club') {
        halos = [228, 732].map((x) => div('ring', { x: (x - 187) / 960, y: (270 - 187) / 540, w: 374 / 960, h: 374 / 540 }));
      }
      const solo = id === 'solo', now = div('now');
      Object.assign(now.style, {
        left: solo ? '88.33%' : '50%', top: solo ? '67.5%' : id === 'cloth' ? '66%' : '63%', width: solo ? '17%' : '11.5%',
        color: { white: '#55524c', cloth: '#6a4a20' }[id] || 'rgba(240,235,226,.82)',
      });
    }
    label();
    // Tona in först när alla bilder är hämtade, så att den inte byggs upp bit för bit.
    root.classList.remove('ready');
    Promise.all(waiting).then(() => { if (frontBuilt === key) root.classList.add('ready'); });
  }
  function label() {
    const now = $('#front .now'), l = $('#front .label');
    if (now) now.textContent = shown.title || '';
    if (l) {
      l.querySelector('.title').textContent = shown.title || 'Qulaq';
      l.querySelector('.sub').textContent = shown.sub || '';
      logo(l.querySelector('img'), shown.image);
    }
  }
  function drawFront(dt) {
    moveCones();
    // Rullarna drar igång och stannar mjukt.
    drawFront.speed = (drawFront.speed || 0) + ((playing ? 1 : 0) - (drawFront.speed || 0)) * Math.min(1, dt * 3);
    turned = (turned + dt * 95 * drawFront.speed) % 360;
    reels.forEach((el, i) => { el.style.transform = `rotate(${(-turned * (i ? 1.35 : 1)).toFixed(2)}deg)`; });
    halos.forEach((el) => { el.style.opacity = (0.1 + level[0] * 0.9).toFixed(3); });
    if (rainbow()) setColor(colorAt(0));
  }
  function moveCones() {
    for (const { img, p } of moving) {
      const x = level[p.band];
      img.style.transform = `scale(${(1 + p.gain * x * 1.2).toFixed(4)})`;
      if (p.dim < 1) img.style.opacity = (p.dim + (1 - p.dim) * x).toFixed(3);
    }
  }

  // ---------- Ring ----------
  const EAR = [
    new Path2D('M319 515A250 250 0 1 1 781 567C736 652 661 687 631 777C606 852 541 877 481 847M433 496A135 135 0 1 1 647 553'),
    new Path2D('M514 450a46 46 0 1 0 92 0a46 46 0 1 0 -92 0'),
  ];
  function drawRing(w, h) {
    g.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h * 0.44, R = h * 0.2 * (1 + level[0] * 0.1), n = BANDS * 2, c = colorAt(0);
    const glow = g.createRadialGradient(cx, cy, R * 0.5, cx, cy, h * 0.62);
    glow.addColorStop(0, rgba(c, 0.16 + level[0] * 0.3));
    glow.addColorStop(1, rgba(c, 0));
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
    g.lineCap = 'round';
    g.lineWidth = h * 0.008;
    for (let i = 0; i < n; i++) {
      // Speglad, så att vänster och höger hör ihop. Basen är nedtill.
      const b = i < BANDS ? i : n - 1 - i, a = Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2;
      const r0 = R * 1.12, r1 = r0 + h * (0.008 + bands[b] * 0.17);
      g.strokeStyle = rgba(colorAt(b / BANDS), 0.55 + bands[b] * 0.45);
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      g.stroke();
    }
    const k = (R * 1.15) / 730;
    g.save();
    g.translate(cx - 560 * k, cy - 528 * k);
    g.scale(k, k);
    g.strokeStyle = '#f7f3ec';
    g.lineWidth = 74;
    g.stroke(EAR[0]);
    g.fillStyle = '#d9693a';
    g.fill(EAR[1]);
    g.restore();
  }

  // ---------- Vågor ----------
  function drawWaves(w, h) {
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 7; k++) {
      const c = colorAt(k / 7), l = level[k % 3], amp = h * (0.035 + l * 0.34) * (1 - k * 0.05), y0 = h * 0.46;
      const y = (x) => {
        const t = x / w, env = Math.pow(Math.sin(Math.PI * t), 1.5);
        return y0 + env * amp * (Math.sin(t * (6 + k * 1.3) + clock * (0.9 + k * 0.17) + k)
          + 0.5 * Math.sin(t * (13 - k) - clock * (1.4 - k * 0.1) + k * 2));
      };
      const f = g.createLinearGradient(0, y0 - amp * 1.5, 0, y0 + h * 0.4);
      f.addColorStop(0, rgba(c, 0.07));
      f.addColorStop(0.5, rgba(c, 0.022));
      f.addColorStop(1, rgba(c, 0));
      g.beginPath();
      g.moveTo(0, y(0));
      for (let x = w / 64; x <= w + 1; x += w / 64) g.lineTo(x, y(x));
      g.strokeStyle = rgba(c, 0.75);
      g.lineWidth = Math.max(1.5, h * 0.0035);
      g.stroke();
      g.lineTo(w, h * 0.9);
      g.lineTo(0, h * 0.9);
      g.fillStyle = f;
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }

  // ---------- LED-staplar, som på en gammal förstärkare ----------
  const tops = new Float32Array(20);
  function drawLed(w, h, dt) {
    g.fillStyle = '#0a0a0b';
    g.fillRect(0, 0, w, h);
    const n = 20, rows = 20, left = w * 0.05, step = (w - left * 2) / n, bw = step * 0.8, top = h * 0.07, sh = (h * 0.7) / rows;
    for (let i = 0; i < n; i++) {
      const v = Math.max(bands[i * 2], bands[i * 2 + 1]);
      tops[i] = Math.max(v, tops[i] - dt * 0.35);
      const lit = Math.round(v * rows), peak = Math.round(tops[i] * rows) - 1;
      for (let r = 0; r < rows; r++) {
        // Regnbåge ger klassiskt grönt, gult och rött.
        const c = rainbow() ? (r > 16 ? [255, 64, 52] : r > 12 ? [255, 200, 50] : [70, 226, 110]) : r > 16 ? [255, 250, 240] : colorAt(0);
        const on = r < lit || (r === peak && peak > 0);
        g.fillStyle = rgba(c, on ? 0.95 : 0.09);
        g.fillRect(left + i * step + (step - bw) / 2, top + (rows - 1 - r) * sh, bw, sh * 0.68);
      }
    }
  }

  // ---------- VU-mätare ----------
  const needles = [{ a: 0, v: 0 }, { a: 0, v: 0 }];
  let face = null, faceKey = '';
  const VU = [[-20, 0], [-10, 0.24], [-7, 0.36], [-5, 0.46], [-3, 0.58], [-1, 0.71], [0, 0.78], [1, 0.85], [2, 0.92], [3, 1]];
  const vuAngle = (v) => (-0.5 + v) * 1.55 - Math.PI / 2;
  function drawVu(w, h, dt) {
    const mw = w * 0.42, mh = mw * 0.62, y = h * 0.13, key = w + 'x' + h + scene.color, warm = mix(colorAt(0), [255, 246, 224], 0.72);
    if (faceKey !== key || rainbow()) {
      // Tavlan ritas en gång och återanvänds.
      faceKey = key;
      face = face || document.createElement('canvas');
      face.width = Math.ceil(mw);
      face.height = Math.ceil(mh);
      vuFace(face.getContext('2d'), mw, mh, warm);
    }
    g.fillStyle = '#121110';
    g.fillRect(0, 0, w, h);
    needles.forEach((nd, i) => {
      const x = w * (i ? 0.53 : 0.05), jitter = Math.sin(clock * 7 + i * 2.4) * 0.05;
      const target = playing ? Math.min(1.04, 0.12 + level[0] * 0.75 + level[1] * 0.55 + jitter * level[1] * 3) : 0;
      // Nålen har tyngd: den svänger lite förbi, som en riktig.
      nd.v += ((target - nd.a) * 90 - nd.v * 13) * dt;
      nd.a = Math.max(-0.03, Math.min(1.07, nd.a + nd.v * dt));
      g.save();
      g.shadowColor = rgba(warm, 0.35);
      g.shadowBlur = h * 0.05;
      g.drawImage(face, x, y);
      g.restore();
      g.save();
      g.beginPath();
      g.rect(x + mw * 0.03, y + mh * 0.05, mw * 0.94, mh * 0.79);
      g.clip();
      const px = x + mw / 2, py = y + mh * 1.02, a = vuAngle(nd.a), len = mh * 0.86;
      for (const [o, color] of [[mh * 0.018, 'rgba(60,30,10,.25)'], [0, '#17120d']]) {
        g.strokeStyle = color;
        g.lineWidth = mh * 0.011;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(px + o, py + o);
        g.lineTo(px + o + Math.cos(a) * len, py + o + Math.sin(a) * len);
        g.stroke();
      }
      g.restore();
    });
  }
  function vuFace(c, w, h, warm) {
    const round = (x, y, ww, hh, r) => {
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + ww, y, x + ww, y + hh, r);
      c.arcTo(x + ww, y + hh, x, y + hh, r);
      c.arcTo(x, y + hh, x, y, r);
      c.arcTo(x, y, x + ww, y, r);
      c.closePath();
    };
    const line = (stops, y0, y1) => {
      const f = c.createLinearGradient(0, y0, 0, y1);
      stops.forEach((s, i) => f.addColorStop(i / (stops.length - 1), s));
      return f;
    };
    c.clearRect(0, 0, w, h);
    round(0, 0, w, h, h * 0.06);
    c.fillStyle = line(['#4a4744', '#1d1b1a', '#2c2a28'], 0, h);
    c.fill();
    round(w * 0.03, h * 0.05, w * 0.94, h * 0.79, h * 0.03);
    const lamp = c.createRadialGradient(w / 2, h * 0.95, 0, w / 2, h * 0.6, w * 0.62);
    lamp.addColorStop(0, rgba(mix(warm, [255, 255, 255], 0.35), 1));
    lamp.addColorStop(0.6, rgba(warm, 1));
    lamp.addColorStop(1, rgba(mix(warm, [90, 50, 20], 0.45), 1));
    c.fillStyle = lamp;
    c.fill();
    const px = w / 2, py = h * 1.02, R = h * 0.74, ink = '#2a2019', red = '#c2301f';
    c.lineWidth = h * 0.012;
    c.strokeStyle = ink;
    c.beginPath(); c.arc(px, py, R, vuAngle(0), vuAngle(0.78)); c.stroke();
    c.strokeStyle = red;
    c.lineWidth = h * 0.028;
    c.beginPath(); c.arc(px, py, R + h * 0.008, vuAngle(0.78), vuAngle(1)); c.stroke();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${h * 0.058}px Jakarta, sans-serif`;
    for (const [db, v] of VU) {
      const a = vuAngle(v), cos = Math.cos(a), sin = Math.sin(a);
      c.strokeStyle = c.fillStyle = db > 0 ? red : ink;
      c.lineWidth = h * 0.01;
      c.beginPath(); c.moveTo(px + cos * R, py + sin * R); c.lineTo(px + cos * (R + h * 0.05), py + sin * (R + h * 0.05)); c.stroke();
      c.fillText(Math.abs(db), px + cos * (R + h * 0.1), py + sin * (R + h * 0.1));
    }
    c.fillStyle = ink;
    c.font = `700 ${h * 0.12}px Jakarta, sans-serif`;
    c.fillText('VU', px, h * 0.52);
    c.font = `700 ${h * 0.05}px Jakarta, sans-serif`;
    c.fillText('Q U L A Q', px, h * 0.64);
    // Skugga från ramen, och örat nedtill.
    round(w * 0.03, h * 0.05, w * 0.94, h * 0.79, h * 0.03);
    c.strokeStyle = 'rgba(0,0,0,.45)';
    c.lineWidth = h * 0.012;
    c.stroke();
    const k = (h * 0.1) / 730;
    c.save();
    c.translate(px - 560 * k, h * 0.92 - 528 * k);
    c.scale(k, k);
    c.lineCap = 'round';
    c.lineWidth = 74;
    c.strokeStyle = '#d8d2c6';
    c.stroke(EAR[0]);
    c.fillStyle = '#d9693a';
    c.fill(EAR[1]);
    c.restore();
  }

  // ---------- Stjärnor ----------
  const stars = Array.from({ length: 170 }, (_, i) => ({ a: i * 2.39996, r: 0.12 + ((i * 0.7548) % 1) * 0.9, z: (i * 0.5698) % 1, c: (i * 0.382) % 1 }));
  function drawStars(w, h, dt) {
    g.fillStyle = '#07070b';
    g.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h * 0.46, c = colorAt(0.5), speed = playing ? 0.07 + level[0] * 0.4 : 0.02;
    const f = g.createRadialGradient(cx, cy, 0, cx, cy, w * 0.62);
    f.addColorStop(0, rgba(c, 0.12 + level[0] * 0.38));
    f.addColorStop(0.3, rgba(mix(c, [70, 40, 160], 0.6), 0.1 + level[1] * 0.16));
    f.addColorStop(0.65, rgba(mix(c, [70, 40, 160], 0.6), 0.03 + level[1] * 0.04));
    f.addColorStop(1, rgba(c, 0));
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
    g.lineCap = 'round';
    for (const s of stars) {
      s.z -= dt * speed;
      if (s.z < 0.03) s.z += 0.97;
      const at = (z) => [cx + (Math.cos(s.a + clock * 0.03) * s.r * w * 0.16) / z, cy + (Math.sin(s.a + clock * 0.03) * s.r * w * 0.16) / z];
      const [x, y] = at(s.z);
      if (x < 0 || y < 0 || x > w || y > h) { s.z = 1; continue; }
      const [x0, y0] = at(s.z + 0.012 + speed * 0.07);
      g.strokeStyle = rgba(mix(colorAt(s.c), [255, 255, 255], 0.55), Math.min(1, (1 - s.z) * 1.5));
      g.lineWidth = h * 0.0065 * (1.05 - s.z);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x, y);
      g.stroke();
    }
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

  // ---------- Nyår ----------
  let newYear = null;
  const drawNewYear = (w, h, dt) => {
    newYear = newYear || window.NewYear({ g, level, colorAt, ear: EAR, state: scene });
    newYear.draw(w, h, dt, playing, fps);
  };

  // ---------- Högtalare ----------
  let moving = [], built = '';
  function buildSpeaker() {
    const id = window.SPEAKERS[scene.speaker] ? scene.speaker : 'tower';
    const key = id + innerWidth + 'x' + innerHeight;
    if (built === key) return;
    built = key;
    frontBuilt = '';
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
        load(img, `speakers/${id}-${i}.webp`);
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
    moveCones();
    $('#stage .light').style.opacity = (0.22 + level[0] * 0.6).toFixed(3);
    if (rainbow()) setColor(colorAt(0));
  }

  // ---------- Visa ----------
  const DRAW = {
    equalizer: drawEqualizer, ring: drawRing, waves: drawWaves, led: drawLed, vu: drawVu, stars: drawStars, disco: drawDisco,
    newyear: drawNewYear,
  };
  function setColor(c) {
    const root = document.documentElement.style;
    root.setProperty('--c', c.join(', '));
    // Trycket på kassetten: mörkt på ljusa band, ljust på mörka.
    root.setProperty('--ink', c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 > 142 ? '#2b2620' : '#fbf7ee');
  }

  function apply() {
    if (!SCENES.includes(scene.scene)) scene.scene = 'cover';
    // Bilden har inte kommit än (eller är borttagen): visa loggan så länge.
    const ready = scene.scene !== 'photo' || (photo.data && photo.id === scene.photo);
    body.dataset.scene = ready ? scene.scene : 'cover';
    body.classList.toggle('drawn', !!DRAW[body.dataset.scene]);
    $('#photo').style.backgroundImage = photo.data ? `url("${photo.data}")` : '';
    setColor(colorAt(0));
    resize();
  }
  function resize() {
    // 720 rader räcker för mjuka former och orkas av alla enheter.
    const k = Math.min(1, 720 / innerHeight);
    canvas.width = Math.round(innerWidth * k);
    canvas.height = Math.round(innerHeight * k);
    const now = body.dataset.scene;
    if (now === 'speaker') buildSpeaker();
    if (now === 'wall' || now === 'cassette') buildFront();
  }
  addEventListener('resize', resize);

  function logo(img, url) {
    img.style.display = 'none';
    img.wanted = url;
    if (url) load(img, url).then((ok) => { if (ok && img.wanted === url) img.style.display = ''; });
    else img.removeAttribute('src');
  }
  function show(now) {
    const before = shown;
    shown = now;
    if (now.title !== before.title || now.sub !== before.sub) {
      for (const at of ['#info', '#cover']) {
        $(at + ' .title').textContent = now.title;
        $(at + ' .sub').textContent = now.sub;
      }
    }
    if (now.image !== before.image) logo($('#info img'), now.image);
    if (now.title !== before.title || now.sub !== before.sub || now.image !== before.image) label();
    body.classList.toggle('idle', !now.title);
    $('#progress').style.display = now.duration ? 'block' : 'none';
    if (now.duration) $('#progress i').style.transform = `scaleX(${Math.min(1, now.time / now.duration)})`;
  }

  let last = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    const dt = (t - last) / 1000;
    if (dt < 0.03) return; // ungefär 30 bilder i sekunden
    last = t;
    const step = Math.min(dt, 0.1), s = body.dataset.scene;
    clock += step * (playing ? 1 : 0.25);
    frames++;
    if (s === 'photo') return;
    measure(step);
    if (DRAW[s]) DRAW[s](canvas.width, canvas.height, step);
    else if (s === 'cover') drawCover();
    else if (s === 'speaker') drawSpeaker();
    else drawFront(step);
  }

  setInterval(() => { fps = frames / 5; frames = 0; }, 5000);

  // Texten flyttar sig lite då och då, så att den inte bränner fast på OLED-skärmar.
  setInterval(() => {
    const a = Math.random() * 7;
    for (const id of ['#info', '#brand']) $(id).style.transform = `translate(${Math.cos(a).toFixed(2)}vw, ${Math.sin(a).toFixed(2)}vh)`;
  }, 45000);

  // ---------- Från telefonen ----------
  let incoming = null, info = '';
  function receive(m, reply) {
    if (!m || typeof m !== 'object') return;
    if (m.type === 'SCENE') {
      for (const k of ['scene', 'speaker', 'front', 'color', 'photo']) if (typeof m[k] === 'string') scene[k] = m[k];
      if (typeof m.lang === 'string') scene.lang = m.lang;
      if (Number.isFinite(m.tz)) scene.tz = m.tz;
      if (Number.isFinite(m.now)) scene.skew = m.now - Date.now();
      store.set('scene', JSON.stringify(scene));
      if (scene.scene === 'photo' && scene.photo && scene.photo !== photo.id) reply({ type: 'NEED_PHOTO', id: scene.photo });
      apply();
    } else if (m.type === 'MIDNIGHT') {
      if (body.dataset.scene === 'newyear' && newYear) newYear.preview();
    } else if (m.type === 'DIAG') {
      // För felsökning: hur många bilder i sekunden, och om ljudet går att läsa på riktigt.
      reply({ type: 'DIAG', scene: body.dataset.scene, fps, real, peak, cors: audio.crossOrigin, size: innerWidth + 'x' + innerHeight, ua: navigator.userAgent });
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
  show({ title: '', sub: '', image: '', duration: 0, time: 0 });
  requestAnimationFrame(frame);

  if (demo) {
    for (const k of ['scene', 'speaker', 'front', 'color']) if (query.get(k)) scene[k] = query.get(k);
    if (query.get('lang')) scene.lang = query.get('lang');
    scene.plain = query.has('plain');
    playing = !query.has('paused');
    apply();
    show({ title: query.get('title') || 'P3', sub: 'Robyn – Dancing On My Own', image: query.get('image') || '', duration: 0, time: 0 });
    window.qulaqDemo = { receive, state: () => ({ scene, photo: photo.id, shown: body.dataset.scene }) };
    if (query.has('at')) { drawNewYear(canvas.width, canvas.height, 0); newYear.preview(+query.get('at'), 600); }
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
