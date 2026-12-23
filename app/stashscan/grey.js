import { FINE, signature } from './image.js';
/**
 * Items in the Favours window of a Ritual that you don't have enough Tribute for. The game draws them grey and dim, with a thin frame around
 * the cell and a seal in its bottom right corner. By color they look like some other dark icon, so only the pattern of light and dark counts.
 */
/** The pixels of a fine signature that show the item: not the frame, the seal or the stack size. */
const INSIDE = [];
for (let j = 2; j < FINE - 2; j++)
    for (let i = 2; i < FINE - 2; i++)
        if (!(j < FINE * 0.4 && i < FINE * 0.4) && !(j >= FINE * 0.6 && i >= FINE * 0.6))
            INSIDE.push(j * FINE + i);
/**
 * How alike the two patterns have to be (1 is the same), how close to it others may be that are then named too, and how many of those at
 * most. Measured: the right icon lies at 0.88 in a blurred picture from the web and above 0.9 otherwise, a ring or a jewel that no icon is
 * for at 0.83 at most.
 */
const ALIKE = 0.85, APART = 0.04, MOST = 4;
/** A greyed item has less than half the contrast of its icon, any other item has all of it. */
const DIM = 0.7;
/** Shifts tried, as a part of the cell. */
const SHIFT = 0.06;
function pattern(s) {
    const v = Float64Array.from(INSIDE, (k) => 0.3 * s[k * 3] + 0.59 * s[k * 3 + 1] + 0.11 * s[k * 3 + 2]), mean = v.reduce((a, b) => a + b, 0) / v.length;
    let sum = 0;
    for (let i = 0; i < v.length; i++) {
        v[i] -= mean;
        sum += v[i] ** 2;
    }
    const size = Math.sqrt(sum) || 1;
    return { v: v.map((x) => x / size), size };
}
/** No color in it but the navy behind the item, nothing bright, and not empty. */
function isGrey(s) {
    let colored = 0, most = 0, least = 255;
    for (const k of INSIDE) {
        const r = s[k * 3], g = s[k * 3 + 1], b = s[k * 3 + 2];
        if (Math.abs(r - g) > 10 || r - b > 8 || b - r > 36)
            colored++;
        most = Math.max(most, g);
        least = Math.min(least, g);
    }
    return colored <= INSIDE.length * 0.04 && most < 170 && most - least > 20;
}
/** Looks at one cell again if there's no color in it. null: there is, or the item isn't greyed out, so what its colors say is right. */
export function createGreyed(icons) {
    let known = null;
    return (img, at, byColor) => {
        if (!isGrey(signature(img, at.x, at.y, at.w, at.h, FINE)))
            return null;
        known ??= icons.filter((g) => g.w === 1 && g.h === 1).map((g) => ({ g, p: pattern(g.fine) }));
        const seen = known.map(({ g }) => ({ g, like: -1, dim: 1, x: at.x, y: at.y }));
        const most = Math.ceil(at.w * SHIFT);
        for (let dy = -most; dy <= most; dy++)
            for (let dx = -most; dx <= most; dx++) {
                const s = pattern(signature(img, at.x + dx, at.y + dy, at.w, at.h, FINE));
                known.forEach(({ p }, n) => { let like = 0; for (let i = 0; i < p.v.length; i++)
                    like += p.v[i] * s.v[i]; if (like > seen[n].like)
                    seen[n] = { g: seen[n].g, like, dim: like * s.size / p.size, x: at.x + dx, y: at.y + dy }; });
            }
        // An item that is grey by itself: its colors are right if the pattern agrees
        const own = byColor && seen.find((s) => s.g.names.some((n) => byColor.names.includes(n)));
        if (own && own.like >= ALIKE && own.dim >= DIM)
            return null;
        const best = seen.sort((a, b) => b.like - a.like), top = best[0];
        if (!top || top.like < ALIKE || top.dim >= DIM)
            return { group: null, at };
        const same = best.filter((b) => top.like - b.like < APART);
        return { group: same.length > MOST ? null : { ...top.g, names: same.flatMap((b) => b.g.names) }, at: { ...at, x: top.x, y: top.y } };
    };
}
