/* PoE2 Companion – eigene Datei: das Bild vom Spielfenster holen und zuschneiden (für beide Threads). */
const MOST = 1600;   // höhere Bildschirme werden auf 1440 verkleinert (die Ziffern-Vorlagen stammen von dort)

/** Das Bild zum Tastendruck; „gone“ = nicht mehr da, „black“ = das Spiel läuft im echten Vollbild. */
export async function fetchShot(url, w, h) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('gone');
  const buf = await r.arrayBuffer();
  if (buf.byteLength !== w * h * 4) throw new Error('gone');
  const px = new Uint8Array(buf);
  let most = 0;
  for (let i = 0; i < px.length; i += 4 * 997) most = Math.max(most, px[i], px[i + 1], px[i + 2]);
  if (most < 12) throw new Error('black');
  return buf;
}
/** Ausschnitt des Bildes als RGBA. */
export function part(src, W, H, x, w) {
  const out = new Uint8ClampedArray(w * H * 4), from = new Uint32Array(src), to = new Uint32Array(out.buffer);
  for (let y = 0; y < H; y++) {
    for (let i = 0, s = y * W + x, d = y * w; i < w; i++, s++, d++) { const v = from[s]; to[d] = 0xff000000 | (v & 0xff00) | ((v & 0xff) << 16) | ((v >>> 16) & 0xff); }
  }
  return { width: w, height: H, data: out };
}
export function shrink(p) {
  if (p.height <= MOST) return p;
  const height = 1440, width = Math.round(p.width * height / p.height), full = new OffscreenCanvas(p.width, p.height), ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  full.getContext('2d').putImageData(new ImageData(p.data, p.width, p.height), 0, 0);
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(full, 0, 0, width, height);
  return { width, height, data: ctx.getImageData(0, 0, width, height).data };
}
