/* PoE2 Companion – Preise über dem Spiel: zeichnet die Schilder und schickt das fertige Bild an den Server, der es in einem
   durchsichtigen Fenster zeigt (overlay.py). Kommt nur nach einem Tastendruck; gelesen wird in stashvalue.js. */
(() => {
  const LOOK = { good: '#7df58a', plain: '#ffffff', dim: '#c9c2b4', unsure: '#ffb45e' }, FONT = '"Segoe UI", sans-serif';
  const coins = {};
  /** Einstellungen der Seite „Overlay“ (D.settings.overlay, nur Abweichungen). min: Exalted oder 'div'; size/back: Prozent; stay: Sekunden, 60 = bis zum Klick (länger zeigt overlay.py nichts) */
  const DEFAULTS = { list: true, stash: true, bag: true, ritual: true, sum: true, min: 0, unit: 'auto', size: 100, back: 80, stay: 60, best: true, each: true, panel: 'key', px: null, py: null };
  function opt() {
    const o = { ...DEFAULTS, ...(D?.settings?.overlay || {}) }, num = (v, lo, hi, or) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
    const at = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : null);
    return { ...o, px: at(o.px), py: at(o.py), panel: ['open', 'off'].includes(o.panel) ? o.panel : 'key', size: num(o.size, 70, 160, 100), back: num(o.back, 0, 100, 80), stay: num(o.stay, 3, 60, 60), min: o.min === 'div' ? 'div' : num(o.min, 0, 1e6, 0) };
  }
  /** Symbole der Währungen, vom eigenen Server (Bilder von fremden Seiten dürfte man nicht auslesen). */
  async function loadCoins(art) {
    await Promise.all([['exalted', 'Exalted Orb'], ['divine', 'Divine Orb']].map(async ([k, n]) => {
      if (coins[k] || !art[n]) return;
      try { const r = await fetch(`item-art/${art[n]}.webp`); if (r.ok) coins[k] = await createImageBitmap(await r.blob()); } catch { /* dann „div“/„ex“ als Text */ }
    }));
  }

  /** Ein Schild aus Teilen [{t: Text, c: Farbe, small}, {coin: 'divine'|'exalted'}] ausmessen. */
  function measure(g, tag, H) {
    const size = Math.round((tag.size || 0.0118) * H * opt().size / 100), pad = Math.round(size * 0.34), gap = Math.round(size * 0.22);
    let w = 0;
    const parts = tag.parts.map((p) => {
      const coin = p.coin && coins[p.coin], t = p.coin ? (coin ? '' : p.coin === 'divine' ? 'div' : 'ex') : p.t, s = Math.round(size * (p.small ? 0.82 : 1)), font = `${p.small ? 600 : 700} ${s}px ${FONT}`;
      g.font = font;
      const one = { coin, t, font, c: p.c || LOOK[tag.look] || LOOK.plain, w: coin ? Math.round(size * (tag.big ? 1.5 : 1.15)) : Math.ceil(g.measureText(t).width), x: w };
      w += one.w + gap;
      return one;
    });
    const box = { w: w - gap + 2 * pad, h: Math.round(size * (tag.big ? 1.75 : 1.4)) };
    // beside: links an der Stelle, senkrecht mittig · cell: unten im Feld, mittig · sonst linke obere Ecke
    const x = tag.at === 'cell' ? (tag.x + tag.w / 2) * H - box.w / 2 : tag.x * H, y = tag.at === 'cell' ? (tag.y + tag.h) * H - box.h - 1 : tag.at === 'beside' ? tag.y * H - box.h / 2 : tag.y * H;
    return { ...box, x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)), parts, pad, size, tag };
  }

  let sent = Promise.resolve(true);
  /** Schilder zum Bild `shot` zeigen; [] = ausblenden. → false, wenn der Spieler sie schon weggeklickt hat */
  function show(shot, tags) {
    const { url, body } = paint(shot, tags);
    sent = sent.then(async () => { try { return !!(await (await fetch(url, { method: 'PUT', body })).json()).ok; } catch { return false; } });
    return sent;
  }
  /** Schilder auf ein Bild zeichnen → {canvas, x, y} (auch für die Vorschau, overlaypage.js) */
  function render(shot, tags) {
    const probe = new OffscreenCanvas(8, 8).getContext('2d'), all = tags.map((t) => measure(probe, t, shot.h));
    for (const b of all) if (b.x + b.w > shot.w) b.x = Math.max(0, shot.w - b.w);
    const x0 = Math.min(...all.map((b) => b.x)), y0 = Math.min(...all.map((b) => b.y)), w = Math.max(...all.map((b) => b.x + b.w)) - x0, h = Math.max(...all.map((b) => b.y + b.h)) - y0;
    const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    const back = opt().back / 100;
    g.textBaseline = 'middle'; g.lineJoin = 'round'; g.imageSmoothingQuality = 'high';
    for (const b of all) {
      const x = b.x - x0, y = b.y - y0, mid = y + b.h / 2;
      g.fillStyle = `rgba(12, 10, 8, ${back})`;
      g.beginPath(); g.roundRect(x, y, b.w, b.h, Math.round(b.h * 0.24)); g.fill();
      if (b.tag.look === 'good') { g.strokeStyle = 'rgba(125, 245, 138, 0.8)'; g.lineWidth = Math.max(1, b.size * 0.08); g.beginPath(); g.roundRect(x + 1, y + 1, b.w - 2, b.h - 2, Math.round(b.h * 0.22)); g.stroke(); }
      for (const p of b.parts) {
        const px = x + b.pad + p.x;
        if (p.coin) { const k = p.w / Math.max(p.coin.width, p.coin.height), cw = p.coin.width * k, ch = p.coin.height * k; g.drawImage(p.coin, px + (p.w - cw) / 2, mid - ch / 2, cw, ch); continue; }
        g.font = p.font;
        if (back < 0.7) { g.strokeStyle = 'rgba(0, 0, 0, 0.9)'; g.lineWidth = b.size * 0.22; g.strokeText(p.t, px, mid + b.size * 0.04); }   // ohne dunklen Grund braucht die Schrift einen Rand
        g.fillStyle = p.c; g.fillText(p.t, px, mid + b.size * 0.04);
      }
    }
    return { canvas: g.canvas, x: x0, y: y0 };
  }
  function paint(shot, tags) {
    const to = (x, y, w, h) => `api/stash/labels?id=${shot.id}&x=${x}&y=${y}&w=${w}&h=${h}`;
    if (!tags.length) return { url: to(0, 0, 0, 0), body: new Uint8Array(0) };
    const { canvas, x, y } = render(shot, tags), { width: w, height: h } = canvas;
    // Windows will Blau-Grün-Rot, schon mit der Deckkraft malgenommen
    const d = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255, r = d[i]; d[i] = d[i + 2] * a; d[i + 1] *= a; d[i + 2] = r * a; }
    return { url: to(x, y, w, h), body: new Uint8Array(d.buffer) };
  }
  window.OVERLAY = { loadCoins, show, paint, render, opt, DEFAULTS };
})();
