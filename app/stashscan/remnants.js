/* PoE2 Companion – eigene Datei: die Belohnungen eines Remnants („Runeshape Combinations“) in einem Bild lesen.
   plates.js findet die hellen Streifen, die Texterkennung von Windows (winocr.py) liest sie, rewards.js sucht den passenden Namen. */
import { findPlates, textOf } from './plates.js';
import { createMatcher, wordy } from './rewards.js';

const MARGIN = 24;
let match = null, key = '';

/** Zeile schwarz auf weiß mit Rand (ohne Rand übersieht Windows den Anfang). */
function page(pic, plate, again) {
  const t = textOf(pic, plate, again), w = t.width + 2 * MARGIN, h = t.height + 2 * MARGIN, out = new Uint8Array(w * h).fill(255);
  for (let y = 0; y < t.height; y++) out.set(t.gray.subarray(y * t.width, (y + 1) * t.width), (y + MARGIN) * w + MARGIN);
  return { w, h, out };
}
async function ocr({ w, h, out }) {
  const r = await fetch(new URL(`../api/stash/text?w=${w}&h=${h}`, import.meta.url), { method: 'PUT', body: out });
  if (r.status === 501) throw new Error('ocr');
  if (!r.ok) throw new Error('text');
  return (await r.json()).text.replace(/\n/g, ' ').trim();
}

/** names: alle möglichen Namen; known: [{n: Name, q: Anzahl}] der Liste. → Zeilen von oben nach unten (Stellen in Bildhöhen), [] = keine Liste offen */
export async function readRewards(pic, names, known) {
  const plates = findPlates(pic), H = pic.height;
  if (!plates.length) return [];
  const k = `${names.length}|${known.length}|${names[0]}`;
  if (k !== key) { match = createMatcher([...known.map((x) => x.n), ...names], known); key = k; }
  const sure = (x) => !!x?.stack && known.some((o) => o.n === x.name && o.q === x.stack);
  const rows = await Promise.all(plates.map(async (p) => {
    const text = [await ocr(page(pic, p, false))];
    if (!sure(match(text))) text.unshift(await ocr(page(pic, p, true)));   // zweiter Blick: größer und weicher
    // „Gloom“ wird auf kleinen Bildschirmen zu „G100111“
    const is = match(text) || match(text.map((t) => t.replace(/^(\W*\S{1,3}\s)?(.*)$/, (_, n = '', name) => n + name.replace(/0/g, 'o').replace(/1/g, 'l'))));
    return { text, is, x0: p.x0 / H, x: p.x1 / H, y: (p.y0 + p.y1) / 2 / H, h: (p.y1 - p.y0) / H };
  }));
  return rows.filter((r) => wordy(r.text));
}
