import { compared, distance, FINE, ITEM_BG, SIG, signature } from './image.js';
/**
 * A second look at what is in a cell, by brightness only. Runes of one kind differ in a thin glyph, and a picture of a window arrives with
 * half the color resolution, so comparing colors (icons.ts) sometimes takes one for another. The light and dark of the glyph stay sharp.
 */
/** Likeness the best icon needs, and how far ahead of the next one it has to be: essences of one tier only differ in color, so this can't tell them apart. */
const ALIKE = 0.95, AHEAD = 0.008;
/** Icons looked at, and the most their average color may be away from the one color comparison found. */
const NEAREST = 24, HUE = 12;
/** Shifts tried, in pixels. */
const SHIFT = 2;
const K = FINE / SIG;
const USED = Array.from({ length: FINE * FINE }, (_, p) => p).filter((p) => compared(Math.floor((p % FINE) / K), Math.floor(p / FINE / K)));
/** The brightness of the compared part, average 0 and length 1. */
function light(fine) {
    const n = USED.length, v = new Float32Array(n); // PoE2 Companion: plain loops, same numbers
    let sum = 0, square = 0;
    for (let i = 0; i < n; i++) {
        const p = USED[i] * 3;
        v[i] = fine[p] * 0.3 + fine[p + 1] * 0.59 + fine[p + 2] * 0.11;
        sum += v[i];
    }
    const mean = sum / n;
    for (let i = 0; i < n; i++)
        square += (v[i] - mean) * (v[i] - mean);
    const size = Math.sqrt(square) || 1;
    for (let i = 0; i < n; i++)
        v[i] = (v[i] - mean) / size;
    return v;
}
/** Average red-green and yellow-blue. */
function hue(fine) {
    let a = 0, b = 0;
    for (const p of USED) {
        const r = fine[p * 3], g = fine[p * 3 + 1];
        a += r - g;
        b += (r + g) / 2 - fine[p * 3 + 2];
    }
    return [a / USED.length, b / USED.length];
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++)
    s += a[i] * b[i]; return s; };
/** nearest: the icon color comparison came up with, right or not; at: where it was found. Returns the icon if one stands out by its shape. */
export function createShapes(icons) {
    const known = new Map();
    const of = (g) => { let k = known.get(g); if (!k)
        known.set(g, k = { light: light(g.fine), hue: hue(g.fine) }); return k; };
    return (img, at, nearest) => {
        const base = signature(img, at.x, at.y, at.w, at.h), [a, b] = of(nearest).hue;
        const list = icons.filter((g) => g.w === nearest.w && g.h === nearest.h).map((g) => ({ g, d: distance(base, g.sig) })).sort((x, y) => x.d - y.d).slice(0, NEAREST).map((x) => ({ g: x.g, ...of(x.g) })).filter((x) => Math.hypot(x.hue[0] - a, x.hue[1] - b) < HUE);
        const cells = [];
        for (let dy = -SHIFT; dy <= SHIFT; dy++)
            for (let dx = -SHIFT; dx <= SHIFT; dx++)
                cells.push(light(signature(img, at.x + dx, at.y + dy, at.w, at.h, FINE)));
        const best = list.map((x) => ({ g: x.g, c: Math.max(...cells.map((c) => dot(c, x.light))) })).sort((x, y) => y.c - x.c);
        return best[0] && best[0].c >= ALIKE && best[0].c - (best[1]?.c ?? 0) >= AHEAD ? best[0].g : null;
    };
}
/**
 * Whether there really is this icon, and not an empty corner of some gear: the game draws the lines of its grid across large items, so a piece of a sword can look like a cell of its own. Thin icons are mostly background, and so is that
 * piece; that alone makes them look alike. The cell has to be much closer to the icon than an empty cell would be, or, in between, have its light and dark in the same places.
 * Measured on 411 orbs, runes and the like in pictures of real tabs (0.09 to 0.64, those above 0.42 with a likeness of 0.75 and up) and on 130 pieces of gear (0.49 and up, with a likeness below 0.69).
 */
const REAL = { plain: 0.42, most: 0.66, alike: 0.72 };
export function createProof(icons, /** The same icons, as this picture shows them. */ seen) {
    const empty = background(icons, seen);
    return (img, at, icon) => {
        if (!empty)
            return true;
        const base = signature(img, at.x, at.y, at.w, at.h), far = distance(base, icon.sig) / Math.max(1, Math.min(distance(empty, icon.sig), distance(empty, base)));
        if (far <= REAL.plain || far > REAL.most)
            return far <= REAL.plain;
        const want = light(icon.fine);
        for (let dy = -SHIFT; dy <= SHIFT; dy++)
            for (let dx = -SHIFT; dx <= SHIFT; dx++)
                if (dot(light(signature(img, at.x + dx, at.y + dy, at.w, at.h, FINE)), want) >= REAL.alike)
                    return true;
        return false;
    };
}
/** A cell with nothing in it, in the colors of the picture: read off an icon where it shows its background. */
function background(icons, seen) {
    for (const [i, g] of icons.entries())
        for (let k = 0; k < SIG * SIG; k++) {
            if (ITEM_BG.some((v, c) => g.sig[k * 3 + c] !== v))
                continue;
            const now = seen[i].sig;
            return Uint8Array.from({ length: SIG * SIG * 3 }, (_, o) => now[k * 3 + o % 3]);
        }
    return null;
}
