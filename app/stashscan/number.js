/**
 * A second reader for the stack sizes. It lays the shape of every digit over the corner of a cell and measures how alike the two are,
 * whatever the brightness, so it keeps working at resolutions where the strokes are thin and grey and count.ts sees no digits at all.
 * An amount is only trusted when both readers agree or this one is very clear.
 */
/** Likeness a digit needs: the clearest one of the number, and its neighbors. */
const CLEAREST = 0.62, NEIGHBOR = 0.6;
/** PoE2 Companion: enough for a neighbor when the other reader is sure of the same digit there (a bright icon touching a digit, like the hair of the Exalted Orb). */
const AGREED = 0.4;
/** Where the clearest digit can be, in cells from the top left corner. */
const RIGHT = 0.2, DOWN = 0.12;
/** The upright stroke of a 4 looks like a 1: with less than this between them it is a 1. */
const ONE_OR_FOUR = 0.08;
/** The margin around the stroke in the shapes. */
const MARGIN = 2;
const SCALES = [0.94, 1, 1.06];
/** PoE2 Companion: a spot this even has no digit. */
const EVEN = 60;
/** PoE2 Companion: the largest rectangle that lies inside a shape, weighed by its faintest pixel. */
function core(m, w, h) {
    let best = { x: 0, y: 0, w: 0, h: 0, least: 0 }, most = 0;
    for (let y0 = 0; y0 < h; y0++)
        for (let x0 = 0; x0 < w; x0++) {
            const column = new Float32Array(w).fill(1);
            for (let y1 = y0; y1 < h; y1++)
                for (let x1 = x0, least = 1; x1 < w; x1++) {
                    column[x1] = Math.min(column[x1], m[y1 * w + x1]);
                    least = Math.min(least, column[x1]);
                    if (!least)
                        break;
                    const size = least * (x1 - x0 + 1) * (y1 - y0 + 1);
                    if (size > most) {
                        most = size;
                        best = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, least };
                    }
                }
        }
    return best;
}
const made = new Map();
/** The shapes at the size they have in cells of this side. */
export function shapesFor(set, cell) {
    if (!made.has(cell))
        made.set(cell, makeShapes(set, cell)); // PoE2 Companion: there is only one set of digits
    return made.get(cell);
}
function makeShapes(set, cell) {
    const k = cell / (69 / 1440) / set.height;
    return set.templates.flatMap((t) => SCALES.map((s) => {
        const w = Math.max(4, Math.round(t.w * k * s)), h = Math.max(6, Math.round(t.h * k * s)), v = new Float32Array(w * h), m = new Float32Array(w * h), z = new Float32Array(w * h);
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const x0 = x * t.w / w, x1 = (x + 1) * t.w / w, y0 = y * t.h / h, y1 = (y + 1) * t.h / h;
                let ink = 0, ring = 0, n = 0;
                for (let j = Math.floor(y0); j < Math.min(t.h, Math.ceil(y1)); j++)
                    for (let i = Math.floor(x0); i < Math.min(t.w, Math.ceil(x1)); i++) {
                        const part = (Math.min(i + 1, x1) - Math.max(i, x0)) * (Math.min(j + 1, y1) - Math.max(j, y0));
                        ink += part * t.ink[j * t.w + i];
                        ring += part * t.ring[j * t.w + i];
                        n += part;
                    }
                v[y * w + x] = ink / n;
                m[y * w + x] = Math.min(1, (ink + ring) / n);
            }
        const sum = m.reduce((a, b) => a + b, 0), mean = m.reduce((a, b, i) => a + b * v[i], 0) / sum;
        let spread = 0;
        for (let i = 0; i < v.length; i++) {
            const d = v[i] - mean;
            z[i] = m[i] * d;
            spread += m[i] * d * d;
        }
        // PoE2 Companion: only the used pixels, side by side (same numbers, faster)
        const used = [...m.keys()].filter((i) => m[i]);
        return { digit: t.digit, w, h, pad: MARGIN * k * s, m: Float64Array.from(used, (i) => m[i]), z: Float64Array.from(used, (i) => z[i]), used, core: core(m, w, h), at: new Int32Array(0), atW: 0, sum, spread };
    }));
}
/** The best place of every digit, the most alike first. */
function ranked(best) {
    const all = [...best.values()].sort((a, b) => b.s - a.s), first = all[0], one = all.find((x) => x.t.digit === 1);
    return first?.t.digit === 4 && one && first.s - one.s < ONE_OR_FOUR ? [one, ...all.filter((x) => x !== one)] : all;
}
/* PoE2 Companion: the innermost sums stand on their own, not inside readAmount: created anew with every call there, Chromium gave up optimizing
   them after the first picture, and every further one took ten times as long. */
/** How much the brightness in a rectangle varies in total. */
function varies(sum1, sum2, R, x, y, w, h) {
    const a = y * R + x, b = a + w, c = a + h * R, d = c + w, s = sum1[d] - sum1[b] - sum1[c] + sum1[a];
    return sum2[d] - sum2[b] - sum2[c] + sum2[a] - s * s / (w * h);
}
/** Where the used pixels of a digit are in a strip of this width. */
function placed(t, W) {
    t.at = Int32Array.from(t.used, (i) => Math.floor(i / t.w) * W + i % t.w);
    t.atW = W;
}
function along(z, g, at, from) {
    let c = 0;
    for (let q = 0; q < at.length; q++)
        c += z[q] * g[from + at[q]];
    return c;
}
function spreadOf(m, g, at, from, sum) {
    let s = 0, ss = 0;
    for (let q = 0; q < at.length; q++) {
        const v = g[from + at[q]], mv = m[q] * v;
        s += mv;
        ss += mv * v;
    }
    return ss - s * s / sum;
}
/** How much the strip g looks like the digit t at x, y. least: up to this likeness the answer doesn't matter. */
function likeness(t, g, W, H, sum1, sum2, x, y, least) {
    if (x < 0 || y < 0 || x + t.w > W || y + t.h > H)
        return 0;
    if (varies(sum1, sum2, W + 1, x, y, t.w, t.h) < t.sum * EVEN * 0.999)
        return 0;
    if (t.atW !== W)
        placed(t, W);
    const from = y * W + x, c = along(t.z, g, t.at, from);
    if (c <= 0)
        return 0;
    const k = t.core, lowest = Math.max(t.sum * EVEN, k.least * varies(sum1, sum2, W + 1, x + k.x, y + k.y, k.w, k.h)) * 0.999;
    if (c <= least * Math.sqrt(lowest * t.spread))
        return 0;
    const spread = spreadOf(t.m, g, t.at, from, t.sum);
    return spread > t.sum * EVEN ? c / Math.sqrt(spread * t.spread) : 0; // a nearly flat spot has no digit
}
/** agree: the amount the other reader is sure of, or ''. floor (PoE2 Companion): everything up to this brightness counts as black. */
export function readAmount(img, box, cell, shapes, agree = '', floor = 0) {
    // In the slots with a golden frame the number starts further in
    const ex = Math.max(0, box.w - cell), ey = Math.max(0, box.h - cell), EDGE = 3;
    const W = Math.round(cell * 0.95 + ex), H = Math.round(cell * 0.5 + ey), g = new Float64Array(W * H);
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            const X = box.x - EDGE + x, Y = box.y - EDGE + y;
            if (X < 0 || Y < 0 || X >= img.width || Y >= img.height)
                continue;
            const o = (Y * img.width + X) * 4;
            g[y * W + x] = Math.max(0, Math.min(img.data[o], img.data[o + 1], img.data[o + 2]) - floor);
        }
    // PoE2 Companion: sums over any rectangle in one step, to leave out early what can't be a digit (or not a better one)
    const R = W + 1, sum1 = new Float64Array(R * (H + 1)), sum2 = new Float64Array(R * (H + 1));
    for (let y = 0; y < H; y++)
        for (let x = 0, a = 0, b = 0; x < W; x++) {
            const v = g[y * W + x], o = (y + 1) * R + x + 1;
            a += v;
            b += v * v;
            sum1[o] = sum1[o - R] + a;
            sum2[o] = sum2[o - R] + b;
        }
    /** least: up to this likeness the answer doesn't matter. */
    const alike = (t, x, y, least) => likeness(t, g, W, H, sum1, sum2, x, y, least);
    /** widest: the first search, of which only the best digit counts, and a 1 close behind a 4. */
    const find = (from, to, ya, yb, widest = false) => {
        const best = new Map();
        let top = 0;
        for (const t of shapes)
            for (let y = ya, xa = from(t), xb = to(t); y <= yb; y++)
                for (let x = xa; x <= xb; x++) {
                    const old = best.get(t.digit)?.s ?? 0, s = alike(t, x, y, widest ? Math.max(old, CLEAREST - ONE_OR_FOUR - 0.01, top - ONE_OR_FOUR - 0.01) : old);
                    if (s > old) {
                        best.set(t.digit, { s, t, x, y });
                        top = Math.max(top, s);
                    }
                }
        return ranked(best);
    };
    const pad = Math.round(shapes[0].pad), step = Math.max(1, Math.round(cell * 0.06)), none = { count: 1, low: 0, gap: 1, four: false, from: 0 };
    const first = find(() => Math.max(0, EDGE - pad - 1), () => Math.round(EDGE + RIGHT * cell + ex), Math.max(0, Math.round(EDGE - 0.02 * cell) - pad), Math.round(EDGE + DOWN * cell + ey), true);
    if (!first.length || first[0].s < CLEAREST)
        return none;
    // From the clearest digit to both sides, so a faint first digit isn't left out
    const run = [first];
    for (let n = 0; n < 4; n++) {
        const at = run[0][0], c = find((t) => at.x + 2 * pad - t.w - step, (t) => at.x + 2 * pad - t.w + 1, at.y - 1, at.y + 1);
        if (!c.length || c[0].s < NEIGHBOR)
            break;
        run.unshift(c);
    }
    for (let n = 0; n < 4; n++) {
        const at = run.at(-1)[0], x = at.x + at.t.w - 2 * pad, c = find(() => x - 1, () => x + step, at.y - 1, at.y + 1);
        const same = c.length && agree.startsWith(run.map((r) => r[0].t.digit).join('') + c[0].t.digit);
        if (!c.length || c[0].s < (same ? AGREED : NEIGHBOR))
            break;
        run.push(c);
    }
    // PoE2 Companion: the first search covers a wide strip, so its second best can be the digit next door (the 4 of a 14 in a wide golden frame).
    // Only what fits in the same place makes a digit uncertain.
    const own = first[0], around = find((t) => Math.min(own.x, own.x + own.t.w - t.w) - 1, (t) => Math.max(own.x, own.x + own.t.w - t.w) + 1, own.y - 1, own.y + 1);
    run[run.indexOf(first)] = [own, ...around.filter((c) => c.t.digit !== own.t.digit).sort((a, b) => b.s - a.s)];
    while (run.length && run[0][0].t.digit === 0)
        run.shift();
    if (!run.length)
        return none;
    return { from: (run[0][0].x + pad - EDGE - ex) / cell, count: Number(run.map((c) => c[0].t.digit).join('')), low: Math.min(...run.map((c) => c[0].s)), gap: Math.min(...run.map((c) => c[0].s - (c[1]?.s ?? 0))), four: run.some((c) => c[0].t.digit === 1 && c[1]?.t.digit === 4 && c[1].s > c[0].s) };
}
