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
/** The shapes at the size they have in cells of this side. */
export function shapesFor(set, cell) {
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
        return { digit: t.digit, w, h, pad: MARGIN * k * s, m, z, sum, spread };
    }));
}
/** The best place of every digit, the most alike first. */
function ranked(best) {
    const all = [...best.values()].sort((a, b) => b.s - a.s), first = all[0], one = all.find((x) => x.t.digit === 1);
    return first?.t.digit === 4 && one && first.s - one.s < ONE_OR_FOUR ? [one, ...all.filter((x) => x !== one)] : all;
}
/** agree: the amount the other reader is sure of, or ''. floor (PoE2 Companion): everything up to this brightness counts as black. */
export function readAmount(img, box, cell, shapes, agree = '', floor = 0) {
    // In the slots with a golden frame the number starts further in
    const ex = Math.max(0, box.w - cell), ey = Math.max(0, box.h - cell), EDGE = 3;
    const W = Math.round(cell * 0.95 + ex), H = Math.round(cell * 0.5 + ey), g = new Float32Array(W * H);
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            const X = box.x - EDGE + x, Y = box.y - EDGE + y;
            if (X < 0 || Y < 0 || X >= img.width || Y >= img.height)
                continue;
            const o = (Y * img.width + X) * 4;
            g[y * W + x] = Math.max(0, Math.min(img.data[o], img.data[o + 1], img.data[o + 2]) - floor);
        }
    const alike = (t, x, y) => {
        if (x < 0 || y < 0 || x + t.w > W || y + t.h > H)
            return 0;
        let s = 0, ss = 0, c = 0;
        for (let j = 0, q = 0; j < t.h; j++)
            for (let i = 0, p = (y + j) * W + x; i < t.w; i++, p++, q++) {
                const m = t.m[q];
                if (m) {
                    const v = g[p];
                    s += m * v;
                    ss += m * v * v;
                    c += t.z[q] * v;
                }
            }
        const spread = ss - s * s / t.sum;
        return spread > t.sum * 60 ? c / Math.sqrt(spread * t.spread) : 0; // a nearly flat spot has no digit
    };
    const find = (from, to, ya, yb) => {
        const best = new Map();
        for (const t of shapes)
            for (let y = ya, xa = from(t), xb = to(t); y <= yb; y++)
                for (let x = xa; x <= xb; x++) {
                    const s = alike(t, x, y);
                    if (s > (best.get(t.digit)?.s ?? 0))
                        best.set(t.digit, { s, t, x, y });
                }
        return ranked(best);
    };
    const pad = Math.round(shapes[0].pad), step = Math.max(1, Math.round(cell * 0.06)), none = { count: 1, low: 0, gap: 1, four: false, from: 0 };
    const first = find(() => Math.max(0, EDGE - pad - 1), () => Math.round(EDGE + RIGHT * cell + ex), Math.max(0, Math.round(EDGE - 0.02 * cell) - pad), Math.round(EDGE + DOWN * cell + ey));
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
