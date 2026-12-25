/**
 * Icon signatures: an item icon (or a stash cell) shrunk to a small RGB square. Icons and cells are reduced in exactly the same way.
 * Adapted from portlek's MIT-licensed work (THIRD-PARTY-NOTICES.md).
 */
/** Signature side length in pixels. */
export const SIG = 16;
/** Side length the bundled icons are stored at: fine enough to clip an icon's
 *  bright values the way an HDR capture does before averaging it down to a
 *  signature (see hdr.ts). */
export const FINE = 2 * SIG;
/** The navy background PoE draws behind an item in the stash. Icons are
 *  composited onto it, since their transparent parts show it in game. */
export const ITEM_BG = [2, 2, 29];
/** Area-averaged RGB signature of the `w` x `h` box at (`x`, `y`) of `img`,
 *  `n` x `n` pixels. Transparent pixels are blended onto `ITEM_BG`. */
export function signature(img, x = 0, y = 0, w = img.width, h = img.height, n = SIG) {
    const out = new Uint8Array(n * n * 3);
    const sx = w / n;
    const sy = h / n;
    const { data, width, height } = img; // PoE2 Companion: same numbers, fewer steps
    for (let j = 0; j < n; j++) {
        const y0 = y + j * sy;
        const y1 = y0 + sy;
        for (let i = 0; i < n; i++) {
            const x0 = x + i * sx;
            const x1 = x0 + sx;
            let r = 0;
            let g = 0;
            let b = 0;
            let wsum = 0;
            for (let py = Math.floor(y0); py < Math.ceil(y1); py++) {
                if (py < 0 || py >= height)
                    continue;
                const wy = Math.min(py + 1, y1) - Math.max(py, y0);
                for (let px = Math.floor(x0); px < Math.ceil(x1); px++) {
                    if (px < 0 || px >= width)
                        continue;
                    const wgt = wy * (Math.min(px + 1, x1) - Math.max(px, x0));
                    if (wgt <= 0)
                        continue;
                    const o = (py * width + px) * 4;
                    wsum += wgt;
                    if (data[o + 3] === 255) {
                        r += wgt * data[o];
                        g += wgt * data[o + 1];
                        b += wgt * data[o + 2];
                        continue;
                    }
                    const a = data[o + 3] / 255;
                    r += wgt * (data[o] * a + ITEM_BG[0] * (1 - a));
                    g += wgt * (data[o + 1] * a + ITEM_BG[1] * (1 - a));
                    b += wgt * (data[o + 2] * a + ITEM_BG[2] * (1 - a));
                }
            }
            const o = (j * n + i) * 3;
            if (wsum > 0) {
                out[o] = Math.round(r / wsum);
                out[o + 1] = Math.round(g / wsum);
                out[o + 2] = Math.round(b / wsum);
            }
        }
    }
    return out;
}
/** A signature from the `FINE` x `FINE` picture of an icon, each value first
 *  taken through `lut` when given. */
export function coarse(fine, lut) {
    const out = new Uint8Array(SIG * SIG * 3);
    const k = FINE / SIG;
    for (let j = 0; j < SIG; j++) {
        for (let i = 0; i < SIG; i++) {
            for (let ch = 0; ch < 3; ch++) {
                let sum = 0;
                for (let y = 0; y < k; y++) {
                    for (let x = 0; x < k; x++) {
                        const v = fine[((j * k + y) * FINE + i * k + x) * 3 + ch];
                        sum += lut ? lut[v] : v;
                    }
                }
                out[(j * SIG + i) * 3 + ch] = Math.round(sum / (k * k));
            }
        }
    }
    return out;
}
/** Whether signature pixel (`i`, `j`) is compared. The stack size is printed
 *  in the top-left corner of a cell, over the icon, and the tier mark of
 *  Greater and Perfect currency (II, III) in the bottom-right one: both
 *  corners are skipped. */
export function compared(i, j) {
    return !(j < SIG * 0.4 && i < SIG * 0.7) && !(j >= SIG * 0.68 && i >= SIG * 0.68);
}
/** The compared pixels. */
const USED = Array.from({ length: SIG * SIG }, (_, k) => k).filter((k) => compared(k % SIG, Math.floor(k / SIG)));
/** Weight of colour (hue) differences against brightness differences. Many
 *  exchange items share a shape and differ only in colour (essences, runes),
 *  so colour counts double. */
const CHROMA = 2;
/** Difference of pixel `k` of two signatures, in an opponent colour space:
 *  brightness, red-green and yellow-blue. */
function opponent(a, b, k) {
    const o = k * 3;
    return [
        (a[o] + a[o + 1] + a[o + 2] - b[o] - b[o + 1] - b[o + 2]) / 3,
        a[o] - a[o + 1] - (b[o] - b[o + 1]),
        (a[o] + a[o + 1]) / 2 - a[o + 2] - ((b[o] + b[o + 1]) / 2 - b[o + 2]),
    ];
}
function pixelDiff(a, b, k) {
    const [dy, d1, d2] = opponent(a, b, k);
    return dy * dy + CHROMA * (d1 * d1 + d2 * d2);
}
/** Where `s` lies between icons `a` and `b`: 0 at `a`, 1 at `b`, 0.5 as near
 *  to one as to the other. What sets `s` apart from both alike (a glow the
 *  game adds, the tint of a gold-framed slot) does not count, which a ratio
 *  of distances would drown in it. */
export function between(s, a, b) {
    let num = 0;
    let den = 0;
    for (let k = 0; k < SIG * SIG; k++) {
        if (!compared(k % SIG, Math.floor(k / SIG)))
            continue;
        const p = opponent(s, a, k);
        const q = opponent(b, a, k);
        num += p[0] * q[0] + CHROMA * (p[1] * q[1] + p[2] * q[2]);
        den += q[0] * q[0] + CHROMA * (q[1] * q[1] + q[2] * q[2]);
    }
    return den > 0 ? num / den : 0.5;
}
/** Root-mean-square difference over the compared pixels (0 = equal), or
 *  over only the pixels `mask` holds. */
export function distance(a, b, mask) {
    let sum = 0;
    let n = 0;
    for (let i = 0; i < USED.length; i++) { // PoE2 Companion: pixelDiff written out, this runs millions of times
        const k = USED[i];
        if (mask && !mask[k])
            continue;
        const o = k * 3, ar = a[o], ag = a[o + 1], ab = a[o + 2], br = b[o], bg = b[o + 1], bb = b[o + 2];
        const dy = (ar + ag + ab - br - bg - bb) / 3, d1 = ar - ag - (br - bg), d2 = (ar + ag) / 2 - ab - ((br + bg) / 2 - bb);
        sum += dy * dy + CHROMA * (d1 * d1 + d2 * d2);
        n++;
    }
    return n ? Math.sqrt(sum / n) : 0;
}
/** The compared pixels where icons `a` and `b` differ most: the top `share`
 *  of them. Runes, soul cores and essences of one family share most of their
 *  picture and differ in a small glyph or tint; this is where. */
export function differences(a, b, share) {
    const diffs = [];
    for (let k = 0; k < SIG * SIG; k++)
        diffs.push(compared(k % SIG, Math.floor(k / SIG)) ? pixelDiff(a, b, k) : -1);
    const ranked = diffs.filter((d) => d >= 0).sort((x, y) => y - x);
    const cut = ranked[Math.floor(ranked.length * share)];
    return diffs.map((d) => d > 0 && d >= cut);
}
