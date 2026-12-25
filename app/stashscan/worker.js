/* Liest ein Bild vom Spielfenster: welche Items liegen im offenen Stash-Tab und im Inventar, und wie viele.
   Läuft in einem eigenen Thread, damit die Oberfläche nicht hängt. Das Bild bleibt auf dem PC (kommt vom eigenen Server).
   Nachrichten: {icons: [[Adresse, [Namen]]]} → {icons, total} … {ready} · {read: Adresse, w, h, early} → {result} oder {error};
   mit early kommt vorher {early}: dasselbe, aber noch ohne das Inventar */
import { iconOf, mergeSame, readStash } from './scan.js';
import { BAG } from './taken.js';
import { ITEM_BG } from './image.js';
import { panelRect, stashRight } from './cells.js';
import { fetchShot, part, shrink } from './picture.js';

const AT_ONCE = 8;
const seen = new Map();           // Bild-Adresse → verkleinertes Item-Bild
let icons = null;

async function iconPicture(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  const bmp = await createImageBitmap(await r.blob()), { width, height } = bmp;
  const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = `rgb(${ITEM_BG.join()})`; ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bmp, 0, 0); bmp.close();
  return { width, height, data: ctx.getImageData(0, 0, width, height).data };
}

async function loadIcons(list) {
  const todo = list.filter(([url]) => !seen.has(url)), total = todo.length;
  let done = 0;
  const next = async () => {
    for (let one; (one = todo.pop());) {
      try { seen.set(one[0], iconOf(await iconPicture(one[0]), [])); } catch { /* fehlt eins, werden die anderen trotzdem erkannt */ }
      if (++done % 10 === 0) postMessage({ icons: done, total });
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, next));
  const have = list.filter(([url]) => seen.has(url)).map(([url, names]) => ({ ...seen.get(url), names }));
  if (!have.length || have.length < list.length * 0.9) throw new Error('icons');
  icons = mergeSame(have);
}

/** Ausschnitt zum Anzeigen (in Bildhöhen); kommt als Bild zurück. */
function crop(p, x0, y0, x1, y1) {
  const H = p.height, x = Math.max(0, Math.floor(x0 * H)), y = Math.max(0, Math.floor(y0 * H)), w = Math.min(p.width, Math.ceil(x1 * H)) - x, h = Math.min(H, Math.ceil(y1 * H)) - y;
  if (w < 8 || h < 8) return null;
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d').putImageData(new ImageData(p.data, p.width, H), -x, -y, x, y, w, h);
  return { bmp: c.transferToImageBitmap(), x: x / H, y: y / H, w: w / H, h: h / H };
}
/** Rand um alle Fundstellen. */
function around(spots, pad) {
  return [Math.min(...spots.map((s) => s.x)) - pad, Math.min(...spots.map((s) => s.y)) - pad, Math.max(...spots.map((s) => s.x + s.w)) + pad, Math.max(...spots.map((s) => s.y + s.h)) + pad];
}

/** Fenster eines Rituals statt eines Stash-Tabs? Dort ist grau, was man sich nicht leisten kann, und der Rest hat orange Ecken. */
const favours = (tab) => tab.some((i) => i.grey) || (tab.length > 1 && tab.filter((i) => i.corner).length > tab.length / 2);

async function read({ read: url, w, h, early }) {
  const buf = await fetchShot(url, w, h), t = performance.now();
  const bagX = Math.max(0, 2 * Math.ceil((w - BAG.wide * h) / 2));
  const left = shrink(part(buf, w, h, 0, Math.min(h, bagX || w))), right = shrink(part(buf, w, h, bagX, w - bagX)), off = w / h - right.width / right.height;
  const send = (got, last) => {
    const tab = got.items.filter((i) => !i.bag), bag = got.items.filter((i) => i.bag), pad = got.cell * 0.4, pics = {};
    const all = [...tab, ...got.other.filter((o) => !o.bag)];
    if (all.length) {
      // immer die ganze Stash-Fläche mit den Reitern oben, damit gespeicherte Tabs aussehen wie im Spiel
      const area = panelRect(left.width, left.height), H = left.height, [, , x1, y1] = around(all, pad);
      pics.tab = crop(left, 0, area.y / H, Math.max(x1, stashRight(left.width, H) / H), Math.max(y1, (area.y + area.h) / H));
    }
    if (bag.length) {
      pics.bag = crop(right, ...around([...bag, ...got.other.filter((o) => o.bag)].map((s) => ({ ...s, x: s.x - off })), pad));
      if (pics.bag) pics.bag.x += off;
    }
    postMessage({ [last ? 'result' : 'early']: { ...got, favours: favours(tab), pics, ms: Math.round(performance.now() - t) } }, Object.values(pics).filter(Boolean).map((p) => p.bmp));
  };
  send(readStash(left, icons, { picture: right, x: off }, early ? (got) => send(got, false) : null), true);
}

let chain = Promise.resolve();   // eins nach dem anderen
onmessage = ({ data }) => {
  chain = chain.then(async () => {
    try {
      if (data.icons) { await loadIcons(data.icons); postMessage({ ready: icons.length }); } else await read(data);
    } catch (e) { postMessage({ error: e.message, id: data.id }); }
  });
};
