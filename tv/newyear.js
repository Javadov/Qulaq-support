// Nyår: en stad vid vattnet, drönare som räknar ner och fyrverkerier i takt med musiken.
// Siluetten är fem städer, en för varje språk i appen: Stockholm, London, Istanbul, Moskva och Baku.
//
// Förhandsvisa: index.html?demo&scene=newyear&at=15 (sekunder kvar till tolvslaget; minus = efter)
'use strict';
window.NewYear = ({ g, level, colorAt, ear, state }) => {
  const TEXT = {
    sv: ['Gott nytt år!', 'kvar till det nya året', (n) => (n === 1 ? 'dag' : 'dagar')],
    en: ['Happy New Year!', 'until the New Year', (n) => (n === 1 ? 'day' : 'days')],
    az: ['Yeni iliniz mübarək!', 'yeni ilə qalıb', () => 'gün'],
    ru: ['С Новым годом!', 'до Нового года', (n) => {
      const a = n % 10, b = n % 100;
      return a === 1 && b !== 11 ? 'день' : a > 1 && a < 5 && (b < 12 || b > 14) ? 'дня' : 'дней';
    }],
    tr: ['Mutlu yıllar!', 'yeni yıla kaldı', () => 'gün'],
  };
  const GOLD = [255, 205, 110], WHITE = [255, 247, 226], TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (l) => l[Math.floor(Math.random() * l.length)];
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const make = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.ceil(w), height: Math.ceil(h) });

  // ---------- Tiden ----------
  // Telefonens klocka och tidszon gäller: alla TV-enheter vet inte var de står.
  let shift = 0, shiftEnds = 0;
  function moment() {
    if (shift && Date.now() > shiftEnds) shift = 0;
    const tz = state.tz * 60000, now = Date.now() + state.skew + shift, d = new Date(now + tz), y = d.getUTCFullYear();
    const party = d.getUTCMonth() === 0 && d.getUTCDate() <= 14, year = party ? y : y + 1;
    return { left: (Date.UTC(year, 0, 1) - tz - now) / 1000, year, local: d };
  }
  /** Spelar upp tolvslaget nu, och går sedan tillbaka till rätt tid. */
  function preview(seconds = 12, length = 75) {
    shift = 0;
    shift = (moment().left - seconds) * 1000;
    shiftEnds = Date.now() + length * 1000;
  }

  // ---------- Ljuspunkter ----------
  const glows = new Map();
  function glow(c) {
    const key = c.join();
    let s = glows.get(key);
    if (!s) {
      if (glows.size > 40) glows.clear();
      s = make(64, 64);
      const x = s.getContext('2d'), f = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      f.addColorStop(0, 'rgba(255,255,255,1)');
      f.addColorStop(0.14, rgba(mix(c, [255, 255, 255], 0.6), 0.95));
      f.addColorStop(0.3, rgba(c, 0.38));
      f.addColorStop(1, rgba(c, 0));
      x.fillStyle = f;
      x.fillRect(0, 0, 64, 64);
      glows.set(key, s);
    }
    return s;
  }
  const spot = (c, x, y, r) => g.drawImage(glow(c), x - r, y - r, r * 2, r * 2);

  // ---------- Staden ----------
  let key = '', sky, city, mirror, m2, W, H, hz, clockAt, towers, lamps;
  function build(w, h) {
    if (key === w + 'x' + h) return;
    key = w + 'x' + h;
    W = w; H = h; hz = Math.round(h * 0.765);
    shapes.clear();
    dots.forEach((d) => { d.x = d.x0 = d.x1 = rnd(0, w); d.y = d.y0 = d.y1 = hz; });
    wanted = '';
    sky = make(w, h);
    let c = sky.getContext('2d');
    let f = c.createLinearGradient(0, 0, 0, hz);
    [[0, '#04061a'], [0.45, '#0d1238'], [0.75, '#2a1d52'], [0.92, '#5a2f5c'], [1, '#8a4a55']].forEach(([a, b]) => f.addColorStop(a, b));
    c.fillStyle = f;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 190; i++) {
      const y = Math.pow(Math.random(), 1.4) * hz * 0.8, s = rnd(0.6, 1.9) * h / 720;
      c.fillStyle = `rgba(255,250,235,${(rnd(0.25, 0.95) * (1 - y / hz)).toFixed(2)})`;
      c.fillRect(rnd(0, w), y, s, s);
    }
    city = make(w, h);
    c = city.getContext('2d');
    // Husen längst bort, sedan de närmre. Samma stad varje gång.
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const [tone, low, high, lit] of [['#2a2350', 0.05, 0.125, 0.16], ['#15153a', 0.03, 0.085, 0.34]]) {
      for (let x = -10; x < w;) {
        const bw = h * (0.03 + r() * 0.05), bh = h * (low + r() * (high - low));
        c.fillStyle = tone;
        c.fillRect(x, hz - bh, bw + 1, bh);
        if (r() < 0.3) c.fillRect(x + bw * 0.45, hz - bh - h * 0.02, h * 0.003, h * 0.02);
        const s = h * 0.0042, gap = h * 0.0115;
        for (let yy = hz - bh + gap; yy < hz - gap; yy += gap) for (let xx = x + gap * 0.6; xx < x + bw - gap * 0.6; xx += gap) {
          if (r() > lit) continue;
          c.fillStyle = `rgba(255,${190 + Math.round(r() * 45)},${110 + Math.round(r() * 70)},${(0.35 + r() * 0.6).toFixed(2)})`;
          c.fillRect(xx, yy, s, s * 1.3);
        }
        x += bw;
      }
    }
    landmarks(c);
    // Kajen med lyktor
    c.fillStyle = '#090a1c';
    c.fillRect(0, hz - h * 0.008, w, h * 0.014);
    lamps = [];
    for (let x = w * 0.02; x < w; x += w * 0.04) lamps.push(x);
    c.globalCompositeOperation = 'lighter';
    lamps.forEach((x) => c.drawImage(glow([255, 176, 84]), x - h * 0.017, hz - h * 0.027, h * 0.034, h * 0.034));
    mirror = make(w / 4, hz / 4);
    m2 = mirror.getContext('2d');
  }

  function landmarks(c) {
    const u = H, b = hz;
    /** Fasadbelyst nerifrån, mörkare uppåt. */
    const lit = (top, tone, dark = '#2a1c3c') => {
      const f = c.createLinearGradient(0, b, 0, b - top * u);
      f.addColorStop(0, tone);
      f.addColorStop(1, dark);
      return f;
    };
    const box = (x, y, w, h) => c.fillRect(x, b - (y + h) * u, w * u, h * u);
    const tri = (x, y, w, h) => { c.beginPath(); c.moveTo(x, b - y * u); c.lineTo(x + w * u / 2, b - (y + h) * u); c.lineTo(x + w * u, b - y * u); c.fill(); };
    const windows = (x, y, w, h, nx, ny, a = 0.9) => {
      c.fillStyle = `rgba(255,214,140,${a})`;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const ww = (w / nx) * 0.42 * u;
        c.fillRect(x + ((i + 0.5) * w * u) / nx - ww / 2, b - (y + ((j + 0.8) * h) / ny) * u, ww, ((h / ny) * 0.52) * u);
      }
    };

    // Stockholm: Stadshuset med tre kronor
    let x = W * 0.125;
    c.fillStyle = lit(0.09, '#a8573a');
    box(x + 0.05 * u, 0, 0.21, 0.07);
    c.fillStyle = '#3d6b62';
    c.beginPath(); c.moveTo(x + 0.045 * u, b - 0.07 * u); c.lineTo(x + 0.065 * u, b - 0.088 * u); c.lineTo(x + 0.245 * u, b - 0.088 * u); c.lineTo(x + 0.265 * u, b - 0.07 * u); c.fill();
    windows(x + 0.06 * u, 0.008, 0.19, 0.05, 11, 2);
    c.fillStyle = lit(0.24, '#c06a45', '#5e2f3c');
    c.beginPath(); c.moveTo(x, b); c.lineTo(x + 0.005 * u, b - 0.2 * u); c.lineTo(x + 0.047 * u, b - 0.2 * u); c.lineTo(x + 0.052 * u, b); c.fill();
    windows(x + 0.011 * u, 0.15, 0.03, 0.04, 3, 2, 0.75);
    c.fillStyle = '#4d8375';
    box(x + 0.012 * u, 0.2, 0.028, 0.008);
    for (let i = 0; i < 4; i++) box(x + (0.013 + i * 0.0077) * u, 0.208, 0.003, 0.02);
    c.beginPath(); c.moveTo(x + 0.009 * u, b - 0.228 * u); c.quadraticCurveTo(x + 0.026 * u, b - 0.258 * u, x + 0.043 * u, b - 0.228 * u); c.fill();
    box(x + 0.0247 * u, 0.24, 0.0026, 0.03);
    c.fillStyle = '#ffd77a';
    for (const [dx, dy] of [[0, 0.275], [-0.008, 0.265], [0.008, 0.265]]) { c.beginPath(); c.arc(x + (0.026 + dx) * u, b - dy * u, 0.0036 * u, 0, TAU); c.fill(); }

    // London: klocktornet, som visar rätt tid
    x = W * 0.318;
    c.fillStyle = lit(0.08, '#b9823f');
    box(x + 0.04 * u, 0, 0.17, 0.05);
    for (let i = 0; i < 9; i++) tri(x + (0.045 + i * 0.018) * u, 0.05, 0.008, 0.016);
    windows(x + 0.048 * u, 0.006, 0.155, 0.036, 14, 2, 0.8);
    c.fillStyle = lit(0.26, '#d29a4c', '#8a5a3a');
    box(x, 0, 0.044, 0.165);
    box(x - 0.003 * u, 0.158, 0.05, 0.048);
    c.fillStyle = 'rgba(60,30,30,.4)';
    for (let i = 0; i < 4; i++) box(x + (0.007 + i * 0.009) * u, 0.01, 0.003, 0.14);
    c.fillStyle = '#35545a';
    tri(x - 0.003 * u, 0.206, 0.05, 0.03);
    c.fillStyle = '#ffd98a';
    box(x + 0.014 * u, 0.222, 0.016, 0.009);
    c.fillStyle = '#35545a';
    tri(x + 0.01 * u, 0.231, 0.024, 0.036);
    clockAt = { x: x + 0.022 * u, y: b - 0.182 * u, r: 0.0195 * u };

    // Istanbul: moskén med minareterna
    x = W * 0.5;
    c.fillStyle = lit(0.12, '#c79a62', '#56446a');
    box(x - 0.085 * u, 0, 0.17, 0.038);
    const dome = (dx, y, rr) => { c.beginPath(); c.arc(x + dx * u, b - y * u, rr * u, Math.PI, 0); c.fill(); };
    dome(0, 0.054, 0.046); box(x - 0.046 * u, 0.036, 0.092, 0.019);
    dome(-0.058, 0.037, 0.024); dome(0.058, 0.037, 0.024);
    box(x - 0.0012 * u, 0.098, 0.0024, 0.014);
    windows(x - 0.08 * u, 0.005, 0.16, 0.026, 13, 1, 0.9);
    windows(x - 0.042 * u, 0.04, 0.084, 0.013, 10, 1, 0.8);
    for (const dx of [-0.112, -0.09, 0.09, 0.112]) {
      const t = Math.abs(dx) > 0.1 ? 0.105 : 0.125;
      c.fillStyle = lit(0.16, '#dcb47c', '#7c6485');
      box(x + (dx - 0.0032) * u, 0, 0.0064, t);
      box(x + (dx - 0.0055) * u, t * 0.66, 0.011, 0.004);
      box(x + (dx - 0.0055) * u, t * 0.9, 0.011, 0.004);
      tri(x + (dx - 0.004) * u, t, 0.008, 0.024);
    }

    // Moskva: lökkupolerna
    x = W * 0.655;
    const onion = (dx, base, w, y, c1, c2) => {
      c.fillStyle = lit(0.17, '#b5503f', '#7a3346');
      box(x + (dx - w * 0.36) * u, 0, w * 0.72, y);
      c.fillStyle = '#e9cf9e';
      box(x + (dx - w * 0.4) * u, y - 0.006, w * 0.8, 0.004);
      windows(x + (dx - w * 0.28) * u, base, w * 0.56, y * 0.4, 2, 2, 0.85);
      const X = x + dx * u, Y = b - y * u, R = w * 0.5 * u;
      const f = c.createLinearGradient(X - R, 0, X + R, 0);
      f.addColorStop(0, c2); f.addColorStop(0.35, c1); f.addColorStop(1, c2);
      c.fillStyle = f;
      c.beginPath(); c.moveTo(X - R * 0.62, Y);
      c.bezierCurveTo(X - R * 1.5, Y - R * 1.0, X - R * 0.55, Y - R * 1.75, X, Y - R * 2.7);
      c.bezierCurveTo(X + R * 0.55, Y - R * 1.75, X + R * 1.5, Y - R * 1.0, X + R * 0.62, Y);
      c.fill();
      c.fillStyle = '#ffd77a';
      c.fillRect(X - u * 0.001, Y - R * 2.7 - u * 0.012, u * 0.002, u * 0.013);
      c.fillRect(X - u * 0.004, Y - R * 2.7 - u * 0.008, u * 0.008, u * 0.002);
    };
    onion(-0.062, 0.02, 0.034, 0.066, '#4fa37e', '#1f4d4a');
    onion(0.062, 0.02, 0.034, 0.07, '#4f86c9', '#23396e');
    onion(-0.034, 0.03, 0.038, 0.094, '#e08a3c', '#7d3a2c');
    onion(0.034, 0.03, 0.038, 0.09, '#c94f6a', '#5e2348');
    c.fillStyle = lit(0.2, '#c25a43', '#8a3b45');
    box(x - 0.017 * u, 0, 0.034, 0.115);
    tri(x - 0.019 * u, 0.115, 0.038, 0.062);
    windows(x - 0.013 * u, 0.03, 0.026, 0.07, 2, 3, 0.85);
    onion(0, 0.12, 0.018, 0.166, '#ffd77a', '#a86a2c');

    // Baku: Flame Towers. Lågorna ritas varje bild, i takt med musiken.
    x = W * 0.84;
    towers = [[-0.055, 0.215, 0.05, 1], [0.0, 0.255, 0.054, -1], [0.058, 0.195, 0.048, -1]].map(([dx, t, w, lean]) => {
      const p = new Path2D(), X = x + dx * u, ww = w * u, hh = t * u;
      p.moveTo(X - ww * 0.42, b);
      p.bezierCurveTo(X - ww * 0.75, b - hh * 0.38, X - ww * 0.38, b - hh * 0.72, X + lean * ww * 0.3, b - hh);
      p.bezierCurveTo(X + ww * (lean > 0 ? 0.62 : 0.34), b - hh * 0.66, X + ww * 0.75, b - hh * 0.36, X + ww * 0.42, b);
      p.closePath();
      c.fillStyle = '#1b1c40';
      c.fill(p);
      return { p, x: X, w: ww, h: hh };
    });
  }

  function flames() {
    const c = colorAt(0.1), hot = [255, 214, 120], warm = mix(c, [255, 96, 30], 0.35);
    towers.forEach((t, n) => {
      g.save();
      g.clip(t.p);
      const rows = 20, rh = t.h / rows, reach = 0.5 + level[n] * 0.75;
      for (let i = 0; i < rows; i++) {
        const y = i / rows, v = clamp((reach - y) * 1.6 + 0.25) * (0.72 + 0.28 * Math.sin(time * 5 + i * 0.9 + n * 2));
        g.fillStyle = rgba(mix(hot, warm, Math.min(1, y * 1.5)), (0.14 + 0.82 * v).toFixed(3));
        const s = Math.sin(time * 2.6 + i * 0.55 + n) * t.w * 0.1;
        g.fillRect(t.x - t.w + s, hz - (i + 1) * rh, t.w * 2, rh * 0.72);
      }
      g.restore();
    });
  }

  function clockFace(local) {
    const { x, y, r } = clockAt, h = local.getUTCHours() % 12, m = local.getUTCMinutes(), s = local.getUTCSeconds();
    g.drawImage(glow([255, 224, 150]), x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8);
    g.fillStyle = '#fff3d2';
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.strokeStyle = '#3a2a20';
    g.lineCap = 'round';
    for (const [a, len, wide] of [[(h + m / 60) / 12, 0.55, 0.17], [(m + s / 60) / 60, 0.85, 0.11]]) {
      g.lineWidth = r * wide;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a * TAU) * r * len, y - Math.cos(a * TAU) * r * len); g.stroke();
    }
  }

  // ---------- Drönarna ----------
  const N = 380, shapes = new Map();
  const dots = Array.from({ length: N }, (_, i) => ({ x: 0, y: 0, x0: 0, y0: 0, x1: 0, y1: 0, t0: 0, dur: 1, swirl: 0, i, c: 0 }));
  let wanted = '', spacing = 9, near = 9, accent = WHITE;
  /** Gör om en form till jämnt fördelade punkter runt (0, 0). */
  function points(name, size) {
    const k = name + '|' + size;
    if (shapes.has(k)) return shapes.get(k);
    const w = Math.ceil(W * 0.62), h = Math.ceil(size * 1.25), s = make(w, h), c = s.getContext('2d', { willReadFrequently: true });
    c.translate(w / 2, h / 2);
    c.fillStyle = c.strokeStyle = '#ff0000';
    c.lineCap = c.lineJoin = 'round';
    if (name === 'ear') {
      const q = size / 730;
      c.scale(q, q);
      c.translate(-560, -528);
      c.lineWidth = 74;
      c.stroke(ear[0]);
      c.fillStyle = '#ffff00';
      c.fill(ear[1]);
    } else if (name === 'heart') {
      const q = size / 2;
      c.beginPath();
      for (let a = 0; a <= TAU + 0.05; a += 0.05) {
        c.lineTo((q * 16 * Math.sin(a) ** 3) / 16, (-q * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))) / 16);
      }
      c.fill();
    } else if (name === 'star') {
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU - Math.PI / 2, q = size * (i % 2 ? 0.22 : 0.54);
        c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
      }
      c.fill();
    } else if (name === 'glass') {
      // Två glas som skålar
      for (const side of [-1, 1]) {
        c.save();
        c.translate(side * size * 0.3, 0);
        c.rotate(side * 0.24);
        c.lineWidth = size * 0.035;
        c.beginPath();
        c.moveTo(size * 0.13, -size * 0.46); c.lineTo(-size * 0.13, -size * 0.46); c.lineTo(-size * 0.11, -size * 0.02);
        c.quadraticCurveTo(0, size * 0.15, size * 0.11, -size * 0.02); c.lineTo(size * 0.13, -size * 0.46);
        c.moveTo(0, size * 0.08); c.lineTo(0, size * 0.42);
        c.moveTo(-size * 0.12, size * 0.43); c.lineTo(size * 0.12, size * 0.43);
        c.stroke();
        c.fillStyle = '#ffff00';
        c.fillRect(-size * 0.07, -size * 0.2, size * 0.14, size * 0.19);
        c.restore();
      }
    } else {
      c.font = `700 ${size * 1.32}px Jakarta, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      c.fillText(name, 0, size * 0.475);
    }
    const px = c.getImageData(0, 0, w, h).data;
    let area = 0;
    for (let i = 3; i < px.length; i += 16) if (px[i] > 128) area += 4;
    let out = [];
    for (let step = Math.sqrt(area / N) * 0.97; step > 1; step *= 1.03) {
      out = [];
      let row = 0;
      for (let y = step / 2; y < h; y += step * 0.9, row++) for (let x = (row % 2) * step * 0.5 + step / 4; x < w; x += step) {
        const i = (Math.floor(y) * w + Math.floor(x)) * 4;
        if (px[i + 3] > 128) out.push([x - w / 2, y - h / 2, px[i + 1] > 128 ? 1 : 0]);
      }
      out.step = step;
      if (out.length <= N) break;
    }
    if (shapes.size > 90) shapes.clear();
    shapes.set(k, out);
    return out;
  }
  function form(name, size, dur, swirl) {
    const k = name + '|' + Math.round(size);
    if (wanted === k) return;
    wanted = k;
    const all = points(name, Math.round(size)), to = all.slice().sort((a, b) => a[0] + a[1] * 0.2 - b[0] - b[1] * 0.2);
    if (!to.length) return;
    // Små former får mindre punkter, så att de inte flyter ihop.
    spacing = all.step;
    accent = name === 'ear' ? [255, 112, 44] : [255, 226, 170];
    const from = dots.slice().sort((a, b) => a.x + a.y * 0.2 - b.x - b.y * 0.2);
    from.forEach((d, i) => {
      const p = to[Math.floor((i * to.length) / N)];
      Object.assign(d, { x0: d.x, y0: d.y, x1: W / 2 + p[0], y1: H * 0.225 + p[1], c: p[2], t0: time + Math.random() * dur * 0.35, dur: dur * rnd(0.7, 1), swirl: swirl * rnd(-1, 1) });
    });
  }
  function drones(size) {
    near += (Math.min(H * size, spacing * 1.05) - near) * 0.12;
    const tint = [glow([255, 172, 48]), glow(accent)], r = near, sx = Math.sin(time * 0.31) * H * 0.004, sy = Math.sin(time * 0.43) * H * 0.004;
    g.globalCompositeOperation = 'lighter';
    for (const d of dots) {
      const t = clamp((time - d.t0) / d.dur), e = t * t * (3 - 2 * t), arc = Math.sin(Math.PI * e) * d.swirl;
      d.x = d.x0 + (d.x1 - d.x0) * e + arc * H * 0.12;
      d.y = d.y0 + (d.y1 - d.y0) * e - Math.abs(arc) * H * 0.1;
      g.globalAlpha = 0.8 + 0.2 * Math.sin(time * 3 + d.i * 1.7);
      const q = r * (d.c ? 1.1 : 1) * (1 + level[0] * 0.25);
      g.drawImage(tint[d.c], d.x + sx - q, d.y + sy - q, q * 2, q * 2);
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }

  // ---------- Fyrverkerier ----------
  let bursts = [], rockets = [], jets = [], time = 0, calm = 0, slow = 0.3, quality = 1, nextLook = 0;
  const palette = () => pick([GOLD, colorAt(Math.random()), colorAt(Math.random()), colorAt(Math.random()), [255, 84, 130], [96, 150, 255], [90, 226, 160], [190, 120, 255]]);
  function burst(x, y, size, type, dim = 1) {
    const kind = type || pick(['ball', 'ball', 'double', 'ring', 'willow', 'willow', 'palm', 'ear', 'heart']);
    const n = Math.round({ ball: 130, double: 150, ring: 64, willow: 110, palm: 30, ear: 130, heart: 110 }[kind] * quality), parts = [];
    if (kind === 'ear' || kind === 'heart') {
      const p = points(kind, Math.round(H * 0.2));
      for (let i = 0; i < n; i++) {
        const q = p[Math.floor((i * p.length) / n)];
        parts.push([(q[0] / H) * 5, (q[1] / H) * 5, q[2]]);
      }
    } else {
      const tilt = rnd(0.25, 0.5), turn = rnd(-0.5, 0.5);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU;
        if (kind === 'ring') {
          const b = (i / n) * TAU, rx = Math.cos(b), ry = Math.sin(b) * tilt;
          parts.push([rx * Math.cos(turn) - ry * Math.sin(turn), rx * Math.sin(turn) + ry * Math.cos(turn), 0]);
          continue;
        }
        // Jämnt över ett klot sett framifrån.
        const z = rnd(-1, 1), q = Math.sqrt(1 - z * z) * rnd(0.88, 1.04), inner = kind === 'double' && i % 3 === 0;
        parts.push([Math.cos(a) * q * (inner ? 0.45 : 1), Math.sin(a) * q * (inner ? 0.45 : 1), inner ? 1 : 0]);
      }
    }
    const long = kind === 'willow' || kind === 'palm', c = long ? GOLD : palette();
    bursts.push({
      x, y, parts, size: size * H, t: 0, dim, long, shape: kind === 'ear' || kind === 'heart',
      life: long ? 3.4 : kind === 'ear' || kind === 'heart' ? 2.6 : 2.1, fall: long ? 0.042 : 0.022,
      wide: kind === 'palm' ? 1.8 : 1, colors: [c, kind === 'ear' ? [255, 138, 60] : c === GOLD ? WHITE : GOLD],
    });
  }
  function rocket(big, dim) {
    const side = Math.random() < 0.5, middle = big && Math.random() < 0.25;
    const x = W * (middle ? rnd(0.35, 0.65) : side ? rnd(0.07, 0.29) : rnd(0.71, 0.93));
    rockets.push({ x0: x + rnd(-0.05, 0.05) * W, x, y: H * rnd(0.1, 0.36), t: 0, dur: rnd(0.75, 1.05), size: rnd(0.16, big ? 0.3 : 0.24), dim: middle ? 0.35 : dim });
  }
  const at = (b, p, t) => {
    const e = (1 - Math.exp(-3 * t)) * b.size;
    return [b.x + p[0] * e, b.y + p[1] * e + b.fall * H * t * t];
  };
  function fireworks(dt) {
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    rockets = rockets.filter((r) => {
      r.t += dt / r.dur;
      if (r.t >= 1) { burst(r.x, r.y, r.size, null, r.dim); return false; }
      const p = (t) => [r.x0 + (r.x - r.x0) * t, hz + (r.y - hz) * (1 - (1 - t) ** 2)];
      const [x, y] = p(r.t), [x0, y0] = p(Math.max(0, r.t - 0.13));
      g.strokeStyle = rgba(GOLD, 0.3);
      g.lineWidth = H * 0.005;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.stroke();
      spot(GOLD, x, y, H * 0.013);
      return true;
    });
    bursts = bursts.filter((b) => {
      b.t += dt;
      const e = b.t / b.life;
      if (e >= 1) return false;
      const fade = Math.pow(1 - e, 1.25) * b.dim, tail = (b.long ? 0.5 : b.shape ? 0.03 : 0.17) * Math.min(1, b.t * 5 + 0.2);
      // Himlen lyser upp mjukt runt smällen, aldrig som en blixt.
      g.globalAlpha = 0.34 * fade * Math.min(1, b.t * 7);
      spot(b.colors[0], b.x, b.y, b.size * 2.1);
      g.globalAlpha = 1;
      for (let k = 0; k < 2; k++) {
        g.beginPath();
        let any = false;
        for (const p of b.parts) {
          // Mot slutet gnistrar de och slocknar en efter en.
          if (p[2] !== k || (e > 0.5 && Math.random() < (e - 0.5) * 1.3)) continue;
          const [x0, y0] = at(b, p, Math.max(0, b.t - tail)), [x, y] = at(b, p, b.t);
          g.moveTo(x0, y0);
          g.lineTo(x, y);
          any = true;
        }
        if (!any) continue;
        g.strokeStyle = rgba(b.colors[k], (0.38 * fade).toFixed(3));
        g.lineWidth = H * 0.01 * b.wide;
        g.stroke();
        g.strokeStyle = rgba(mix(b.colors[k], [255, 255, 255], 0.5 * (1 - e) ** 3), Math.min(1, fade * 1.35).toFixed(3));
        g.lineWidth = H * 0.0038 * b.wide;
        g.stroke();
      }
      return true;
    });
    // Fontäner från kajen, precis på slaget.
    jets = jets.filter((j) => {
      j.t += dt;
      if (j.t > 1.25) return false;
      g.beginPath();
      for (const [vx, vy] of j.parts) {
        const y = (t) => hz - (vy * t - 0.34 * t * t) * H, x = (t) => j.x + vx * t * H, t0 = Math.max(0, j.t - 0.07);
        if (y(j.t) > hz) continue;
        g.moveTo(x(t0), y(t0));
        g.lineTo(x(j.t), y(j.t));
      }
      g.strokeStyle = rgba(j.c, (0.85 * (1 - j.t / 1.25)).toFixed(3));
      g.lineWidth = H * 0.0032;
      g.stroke();
      return true;
    });
    g.globalCompositeOperation = 'source-over';
  }
  function jet(x, power) {
    jets.push({ x, t: 0, c: Math.random() < 0.6 ? GOLD : colorAt(x / W), parts: Array.from({ length: Math.round(18 * quality) }, () => [rnd(-0.055, 0.055), power * rnd(0.55, 1)]) });
  }

  // ---------- Lyktor, snö och konfetti ----------
  // Håller sig vid sidorna, så att siffrorna i mitten syns.
  const aside = () => (Math.random() < 0.5 ? rnd(0.01, 0.27) : rnd(0.73, 0.99));
  const lanterns = Array.from({ length: 18 }, (_, i) => ({ x: aside(), y: (i * 0.377 + Math.random() * 0.1) % 1, z: 0.45 + ((i * 0.271) % 1) * 0.75, p: i * 1.9 }));
  const paper = make(48, 60);
  {
    const c = paper.getContext('2d'), f = c.createLinearGradient(0, 0, 0, 60);
    f.addColorStop(0, '#b8481c'); f.addColorStop(0.55, '#ff9a3c'); f.addColorStop(1, '#fff0b0');
    c.fillStyle = f;
    c.beginPath(); c.moveTo(12, 56); c.quadraticCurveTo(-2, 18, 13, 6); c.quadraticCurveTo(24, 0, 35, 6); c.quadraticCurveTo(50, 18, 36, 56); c.closePath(); c.fill();
  }
  function lights(dt) {
    for (const l of lanterns) {
      l.y -= dt * 0.017 * l.z;
      if (l.y < -0.12) { l.y = 1; l.x = aside(); }
      const y = hz * l.y, x = (l.x + Math.sin(time * 0.16 + l.p) * 0.018) * W, s = H * 0.03 * l.z, a = clamp((1 - l.y) * 9) * (0.55 + 0.35 * l.z);
      g.globalAlpha = a * (0.42 + 0.08 * Math.sin(time * 4 + l.p));
      spot([255, 140, 50], x, y, s * 2.1);
      g.globalAlpha = a;
      g.drawImage(paper, x - s * 0.4, y - s * 0.5, s * 0.8, s);
    }
    g.globalAlpha = 1;
  }
  const flakes = Array.from({ length: 70 }, (_, i) => ({ x: Math.random(), y: Math.random(), z: 0.4 + ((i * 0.37) % 1) * 0.9 }));
  function snow(dt) {
    g.lineCap = 'round';
    for (const near of [0, 1]) {
      g.beginPath();
      for (const f of flakes) {
        if ((f.z > 0.85) !== !!near) continue;
        f.y += dt * 0.05 * f.z;
        if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
        const x = (f.x + Math.sin(time * 0.5 + f.z * 40) * 0.012) * W, y = f.y * H;
        g.moveTo(x, y);
        g.lineTo(x + 0.1, y);
      }
      g.strokeStyle = near ? 'rgba(255,255,255,.62)' : 'rgba(225,230,255,.36)';
      g.lineWidth = H * (near ? 0.0052 : 0.0032);
      g.stroke();
    }
  }
  const confetti = Array.from({ length: 110 }, (_, i) => ({ x: Math.random(), y: Math.random(), z: rnd(0.6, 1.3), p: i * 2.4 }));
  function rain(since) {
    const a = clamp(since * 0.7) * clamp((60 - since) / 12);
    if (a <= 0) return;
    const cs = [GOLD, WHITE, colorAt(0.2), colorAt(0.7)];
    confetti.forEach((f, i) => {
      if (i > 110 * quality) return;
      const y = (f.y + since * 0.075 * f.z) % 1.1 - 0.05;
      if (since * 0.075 * f.z < f.y * 0.6) return; // de första har inte hunnit ner än
      const s = H * 0.011 * f.z, turn = time * 2.6 * f.z + f.p, x = (f.x + Math.sin(time * 0.8 + f.p) * 0.02) * W;
      g.setTransform(Math.cos(turn), Math.sin(turn * 0.6) * 0.5, -0.4, 0.9, x, y * H);
      g.fillStyle = rgba(cs[i % 4], (a * (0.6 + 0.4 * Math.abs(Math.cos(turn)))).toFixed(3));
      g.fillRect(-s / 2, -s * 0.3, s, s * 0.6);
    });
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------- Vattnet ----------
  function water() {
    m2.drawImage(g.canvas, 0, 0, W, hz, 0, 0, mirror.width, mirror.height);
    const rows = 26, depth = H - hz;
    for (let i = 0; i < rows; i++) {
      const a = i / rows, b = (i + 1) / rows, y0 = hz + depth * a, dh = depth / rows + 1;
      const sy = mirror.height * (1 - b * 0.98), s = Math.sin(time * 1.5 + i * 0.95) * (0.5 + a * 7) * H / 720 + Math.sin(time * 0.7 + i * 2.1) * a * 4;
      g.drawImage(mirror, 0, sy, mirror.width, Math.max(1, (mirror.height * 0.98) / rows), s - 9, y0, W + 18, dh);
    }
    const f = water.f && water.k === key ? water.f : (water.f = g.createLinearGradient(0, hz, 0, H));
    if (water.k !== key) {
      water.k = key;
      f.addColorStop(0, 'rgba(5,7,26,.3)');
      f.addColorStop(0.5, 'rgba(5,7,26,.58)');
      f.addColorStop(1, 'rgba(4,5,20,.86)');
    }
    g.fillStyle = f;
    g.fillRect(0, hz, W, depth);
    // Lyktornas gator i vattnet
    g.strokeStyle = 'rgba(255,190,110,.2)';
    g.lineWidth = H * 0.003;
    g.beginPath();
    lamps.forEach((x, n) => {
      for (let i = 0; i < 5; i++) {
        const y = hz + H * (0.014 + i * 0.013), l = H * (0.011 - i * 0.0012), s = Math.sin(time * 1.7 + n * 1.3 + i * 1.8) * H * 0.004;
        g.moveTo(x - l + s, y);
        g.lineTo(x + l + s, y);
      }
    });
    g.stroke();
  }

  // ---------- Texten ----------
  function write(text, y, size, alpha, fixed, color) {
    if (alpha <= 0) return;
    const px = H * size, x = W / 2 + Math.sin(time * 0.05) * W * 0.006;
    g.save();
    g.globalAlpha = alpha;
    g.font = `700 ${px}px Jakarta, sans-serif`;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.shadowColor = 'rgba(4,5,22,.85)';
    g.shadowBlur = px * 0.35;
    g.fillStyle = color || '#fff6e0';
    if (fixed) {
      // Siffrorna står still när de räknar.
      const adv = [...text].map((c) => (c === ':' ? 0.32 : 0.66) * px);
      let at = x - adv.reduce((a, b) => a + b, 0) / 2;
      [...text].forEach((c, i) => { g.fillText(c, at + adv[i] / 2, y * H - (c === ':' ? px * 0.05 : 0)); at += adv[i]; });
    } else g.fillText(text, x, y * H, W * 0.9);
    g.restore();
  }

  // ---------- Allt tillsammans ----------
  const CYCLE = ['year', 'ear', 'glass', 'year', 'heart', 'star'];
  let before = null;
  function draw(w, h, dt, playing, fps) {
    build(w, h);
    time += dt;
    // Orkar enheten inte blir gnistorna färre, men rörelsen lika mjuk.
    if (time > nextLook) {
      nextLook = time + 5;
      if (fps && fps < 22) quality = Math.max(0.4, quality * 0.8);
    }
    const { left, year, local } = moment(), since = -left, text = TEXT[state.lang] || TEXT.en;
    const party = since >= 0, finale = party && since < 170, hush = left > 0 && left < 11, most = Math.round((finale ? 9 : 4) * quality) || 2;

    // Tolvslaget
    if (before !== null && before > 0 && party && since < 5) {
      for (const [x, y, t] of [[0.17, 0.24, 'ball'], [0.83, 0.24, 'ball'], [0.27, 0.12, 'willow'], [0.73, 0.12, 'willow'], [0.5, 0.26, 'double']]) burst(x * W, y * H, 0.27, t, x === 0.5 ? 0.6 : 1);
      for (let x = 0.06; x < 1; x += 0.08) jet(x * W, 0.62);
      finaleShots = 0;
    }
    before = left;

    // Takten: basen skickar upp raketer och fontäner.
    slow += (level[0] - slow) * Math.min(1, dt * 1.6);
    calm -= dt;
    const beat = level[0] > slow * 1.22 && level[0] > 0.16;
    if (!hush && calm <= 0 && (beat || calm < (finale ? -0.35 : playing ? -2.6 : -7))) {
      calm = finale ? 0.3 : 0.62;
      if (bursts.length + rockets.length < most) rocket(finale, 1);
      if (finale && bursts.length + rockets.length < most) rocket(true, 1);
      if (beat && jets.length < 8) {
        const x = pick([0.06, 0.24, 0.42, 0.58, 0.76, 0.94]);
        jet(x * W, rnd(0.34, 0.46) + level[0] * 0.12);
        jet((1 - x) * W, rnd(0.34, 0.46) + level[0] * 0.12);
      }
    }
    if (finale && since > [3, 9, 16, 24][finaleShots]) {
      const t = ['ear', 'heart', 'ear', 'heart'][finaleShots++];
      burst(W * 0.17, H * 0.23, 0.2, t);
      burst(W * 0.83, H * 0.23, 0.2, t);
    }

    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.drawImage(sky, 0, 0);
    lights(dt);
    fireworks(dt);
    g.drawImage(city, 0, 0);
    flames();
    clockFace(local);

    // Drönarna
    const second = Math.ceil(left);
    // Utan årtal och text, för bilden i appen.
    if (state.plain) form('ear', H * 0.34, 1, 0);
    else if (party) form(finale || Math.floor(since / 14) % 2 === 0 ? String(year) : CYCLE[1 + (Math.floor(since / 28) % 5)].replace('year', 'ear'), H * 0.25, since < 3 ? 0.9 : 2.6, since < 3 ? 1.4 : 0.8);
    else if (left <= 60) form(String(second), H * (left <= 10 ? 0.29 : 0.22), left <= 10 ? 0.32 : 0.42, 0.1);
    else form(CYCLE[Math.floor(time / 13) % CYCLE.length].replace('year', String(year)), H * 0.22, 2.6, 0.9);
    if (left > 0 && left <= 10) {
      const p = second - left;
      g.strokeStyle = rgba(GOLD, (0.5 * (1 - p) ** 2).toFixed(3));
      g.lineWidth = H * 0.005;
      g.beginPath(); g.arc(W / 2, H * 0.225, H * (0.18 + p * 0.16), 0, TAU); g.stroke();
    }
    drones(party && finale ? 0.0145 : 0.013);

    // Ett varmt sken som klingar av, ingen blixt.
    if (party && since < 2.5) {
      g.fillStyle = rgba([255, 214, 140], (0.42 * Math.min(1, since * 4 + 0.3) * (1 - since / 2.5) ** 2).toFixed(3));
      g.fillRect(0, 0, W, hz);
    }
    water();
    if (party) rain(since);
    if (state.plain) { /* bara bilden */ } else if (party) {
      write(text[0], 0.455, 0.088, clamp((since - 0.8) * 0.8), false, '#ffe3a1');
    } else {
      const s = Math.max(0, second), days = Math.floor(s / 86400), two = (n) => String(n).padStart(2, '0');
      if (days) write(`${days} ${text[2](days)}`, 0.425, 0.078, 1);
      else if (left > 60) write(`${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`, 0.425, 0.082, 1, true);
      if (left > 10) write(text[1], left > 60 ? 0.489 : 0.42, 0.028, 0.85);
    }
    snow(dt);
  }
  let finaleShots = 4;
  return { draw, preview };
};
