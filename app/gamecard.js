/* PoE2 Companion – Bausteine für die Karten über dem Spiel (Kampagnen-Guide in campaignoverlay.js, Preisliste in stashvalue.js):
   Text, Kästchen, Knöpfe und Zeilen auf ein Bild zeichnen. Der Server zeigt das Bild (overlay.py, Card) und meldet Klicks auf die
   Stellen aus canvas.hits [Name, x, y, b, h] zurück (api/guide/wait, todo). */
const GAMECARD = (() => {
  const FONT = '"Segoe UI", sans-serif', C = { gold: '#e8c877', text: '#f2ede2', dim: '#b9b1a1', good: '#8ff09a', warn: '#ffb45e' };
  /** H: Höhe des Spielfensters, size/back: Prozent, wide: Breite in Schriftgrößen */
  function open({ H, size = 100, back = 85, wide = 25 }) {
    const u = Math.max(9, H * 0.0118 * size / 100), W = Math.round(u * wide), pad = Math.round(u * 0.9), inner = W - 2 * pad, g = new OffscreenCanvas(8, 8).getContext('2d'), under = [], ops = [], hits = [];
    const font = (s, w = 400) => `${w} ${Math.round(u * s * 10) / 10}px ${FONT}`;
    const width = (t, s = 1, w = 400) => { g.font = font(s, w); return g.measureText(t).width; };
    const wrap = (t, s, w, max) => {
      const out = [''];
      for (const word of t.split(' ')) { const line = out.at(-1) ? `${out.at(-1)} ${word}` : word; if (width(line, s, w) > max && out.at(-1)) out.push(word); else out[out.length - 1] = line; }
      return out;
    };
    const cut = (t, s, w, max) => { if (width(t, s, w) <= max) return t; let n = t.length; while (n > 1 && width(`${t.slice(0, n)}…`, s, w) > max) n--; return `${t.slice(0, n).trimEnd()}…`; };
    /** Eine Zeile an fester Stelle (y = Mitte) */
    const put = (t, x, y, { s = 1, w = 400, c = C.text } = {}) => ops.push((q) => {
      q.font = font(s, w);
      if (back < 70) { q.strokeStyle = 'rgba(0, 0, 0, 0.85)'; q.lineWidth = u * 0.2; q.strokeText(t, x, y); }
      q.fillStyle = c; q.fillText(t, x, y);
    });
    const p = {
      u, W, pad, inner, y: pad, width, cut, put, C,
      /** Text mit Umbruch, schiebt p.y weiter */
      text(t, { s = 1, w = 400, c = C.text, x = 0, max = inner - x, gap = 0 } = {}) {
        const lh = Math.round(u * s * 1.36);
        for (const line of wrap(t, s, w, max)) { put(line, pad + x, p.y + lh / 2, { s, w, c }); p.y += lh; }
        p.y += Math.round(u * gap);
      },
      lines: (t, s, w, max) => wrap(t, s, w, max).length * Math.round(u * s * 1.36),
      rule() { const y = p.y + Math.round(u * 0.35); ops.push((q) => { q.fillStyle = 'rgba(255, 255, 255, 0.14)'; q.fillRect(pad, y, inner, 1); }); p.y = y + Math.round(u * 0.5); },
      dot(x, y) { ops.push((q) => { q.fillStyle = C.dim; q.beginPath(); q.arc(x, y, u * 0.17, 0, 7); q.fill(); }); },
      box(x, y, w, h, fill, r = 0.4) { under.push((q) => { q.fillStyle = fill; q.beginPath(); q.roundRect(x, y, w, h, u * r); q.fill(); }); },
      check(x, y, z, on) {
        ops.push((q) => {
          q.strokeStyle = on ? C.good : C.gold; q.lineWidth = Math.max(1.2, u * 0.11); q.beginPath(); q.roundRect(x, y, z, z, z * 0.22); q.stroke();
          if (on) { q.beginPath(); q.moveTo(x + z * 0.22, y + z * 0.52); q.lineTo(x + z * 0.43, y + z * 0.74); q.lineTo(x + z * 0.8, y + z * 0.28); q.stroke(); }
        });
      },
      img(pic, x, y, z) { if (pic) ops.push((q) => { const k = z / Math.max(pic.width, pic.height); q.drawImage(pic, x + (z - pic.width * k) / 2, y + (z - pic.height * k) / 2, pic.width * k, pic.height * k); }); },
      hit(id, x, y, w, h) { hits.push([id, x, y, w, h].map((v, i) => (i ? Math.round(v) : v))); },
      /** Griff zum Verschieben (sechs Punkte), rechter Rand bei x → linker Rand */
      grip(x, y) {
        const w = u * 1.1, h = u * 1.7;
        ops.push((q) => { q.fillStyle = C.dim; for (let i = 0; i < 6; i++) { q.beginPath(); q.arc(x - w / 2 + (i % 2 ? 0.24 : -0.24) * u, y + h / 2 + (Math.floor(i / 2) - 1) * u * 0.45, u * 0.13, 0, 7); q.fill(); } });
        p.hit('grip', x - w, y, w + pad * 0.6, h);
        return x - w;
      },
      /** Knopf, anklickbar → Breite. right: x ist der rechte Rand */
      button(t, id, x, y, { on = false, c, s = 0.85, right = false } = {}) {
        const w = Math.round(width(t, s, 600) + u * 1.1), h = Math.round(u * 1.7), at = right ? x - w : x;
        p.box(at, y, w, h, on ? 'rgba(232, 200, 119, 0.26)' : 'rgba(255, 255, 255, 0.09)', 0.35);
        put(t, at + u * 0.55, y + h / 2, { s, w: 600, c: c || (on ? C.gold : C.text) });
        p.hit(id, at, y, w, h);
        return w;
      },
      /** Knöpfe nebeneinander mit Umbruch: [[Name, Text, an?, Farbe?]] */
      row(list) {
        let x = pad; const h = Math.round(u * 1.7), gap = Math.round(u * 0.35);
        for (const [id, t, on, c] of list) { const w = Math.round(width(t, 0.85, 600) + u * 1.1); if (x > pad && x + w > pad + inner) { x = pad; p.y += h + gap; } x += p.button(t, id, x, p.y, { on, c }) + gap; }
        p.y += h + Math.round(u * 0.4);
      },
      /** Vor/Zurück unter einer langen Liste; from/to/all zählen ab 1 */
      pager(from, to, all, up, down) {
        const y = p.y + Math.round(u * 0.3), h = Math.round(u * 1.7);
        put(L(`${from} bis ${to} von ${all}`, `${from} to ${to} of ${all}`), pad, y + h / 2, { s: 0.85, c: C.dim });
        let x = pad + inner;
        if (to < all) x -= p.button(L('Weiter runter', 'Further down'), down, x, y, { right: true }) + u * 0.35;
        if (from > 1) p.button(L('Hoch', 'Up'), up, x, y, { right: true });
        p.y = y + h;
      },
      /** solid: die ganze Karte nimmt Klicks und das Mausrad an, sonst nur die Stellen aus hit() */
      done({ solid = false } = {}) {
        const h = Math.round(p.y + pad * 0.8), canvas = new OffscreenCanvas(W, h), q = canvas.getContext('2d', { willReadFrequently: true });
        q.fillStyle = `rgba(14, 12, 10, ${back / 100})`; q.beginPath(); q.roundRect(0, 0, W, h, u * 0.6); q.fill();
        q.strokeStyle = 'rgba(232, 200, 119, 0.35)'; q.lineWidth = 1; q.beginPath(); q.roundRect(0.5, 0.5, W - 1, h - 1, u * 0.6); q.stroke();
        q.textBaseline = 'middle'; q.lineJoin = 'round'; q.imageSmoothingQuality = 'high';
        [...under, ...ops].forEach((f) => f(q));
        canvas.hits = solid ? [...hits, ['none', 0, 0, W, h]] : hits;
        return canvas;
      },
    };
    return p;
  }
  /** Bild + Klickstellen für den Server: {q: Adress-Teil, body} */
  function pack(c) {
    const { width: w, height: h } = c, d = c.getContext('2d').getImageData(0, 0, w, h).data;
    for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255, r = d[i]; d[i] = d[i + 2] * a; d[i + 1] *= a; d[i + 2] = r * a; }   // Windows will Blau-Grün-Rot, schon mit der Deckkraft malgenommen
    return { q: `w=${w}&h=${h}&hit=${c.hits.map((z) => z.join(':')).join(',')}`, body: new Uint8Array(d.buffer) };
  }
  return { open, pack, C };
})();
