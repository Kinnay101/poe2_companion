const PLATE = 1, INK = 2;
const isPlate = (r, g, b) => r >= 150 && r >= g && g >= b - 4 && r - b >= 8 && r - b <= 70;
const isInk = (r, g, b) => Math.max(r, g, b) < 95;
const lin = (v) => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const srgb = (l) => 255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * Math.min(1, l) ** (1 / 2.4) - 0.055);
/** Is each pixel strip or text. gain: HDR pictures come out bright and some screens give dark ones; this brings the colors back to what the game draws. */
function classify(img, xb, gain) {
    const lo = Uint8Array.from({ length: 256 }, (_, v) => Math.round(srgb(lin(v) / gain))), hi = Uint8Array.from({ length: 256 }, (_, v) => (v === 255 ? 255 : lo[v]));
    const { data, width, height } = img, out = new Uint8Array(width * height);
    for (let y = 0; y < height; y++)
        for (let x = 0; x < xb; x++) {
            const i = y * width + x, r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
            if (gain === 1)
                out[i] = isPlate(r, g, b) ? PLATE : isInk(r, g, b) ? INK : 0;
            else if (isInk(lo[r], lo[g], lo[b]))
                out[i] = INK;
            else if (hi[r] >= 150 && hi[r] >= lo[g] && hi[g] >= lo[b] - 4 && hi[r] - lo[b] >= 8 && lo[r] - hi[b] <= 70)
                out[i] = PLATE;
        }
    return out;
}
const is = (s, x, y, k) => s.kind[y * s.img.width + x] === k;
/** The pieces of strip in a row of pixels, from left to right; small gaps from the edges of letters and icons don't count. */
function runsIn(s, y, xa, xb, gap, min) {
    const all = [];
    let start = -1, last = -1;
    const close = () => { if (start >= 0 && last + 1 - start >= min)
        all.push([start, last + 1]); };
    for (let x = xa; x < xb; x++)
        if (is(s, x, y, PLATE)) {
            if (start < 0 || x - last > gap) {
                close();
                start = x;
            }
            last = x;
        }
    close();
    return all;
}
const median = (xs) => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
const left = (b) => median(b.runs.map((r) => r[0])), right = (b) => median(b.runs.map((r) => r[1]));
/** Left edge of the text: the block of ink at the right end, set apart from the icons by a gap wider than a space. null if there is no text on the right. */
function textStart(s, x0, y0, x1, y1) {
    const H = s.img.height, edge = Math.round((y1 - y0) * 0.15), ink = [];
    for (let x = x0; x < x1; x++) {
        let hit = false;
        for (let y = y0 + edge; y < y1 - edge && !hit; y++)
            hit = is(s, x, y, INK);
        ink.push(hit);
    }
    const split = Math.round(H * 0.022);
    let x = ink.length - 1 - Math.round(H * 0.006);
    while (x >= 0 && !ink[x])
        x--;
    if (x < ink.length - Math.round(H * 0.03))
        return null;
    let at = x, blank = 0;
    for (; x >= 0; x--)
        if (ink[x]) {
            at = x;
            blank = 0;
        }
        else if (++blank > split)
            break;
    return afterIcons(s, x0 + at, y0, x1, y1);
}
/**
 * A long name ("3x Greater Orb of Transmutation") comes so close to the last icon that the gap is hardly wider than a space. Icons are told
 * apart by their height then: they fill the strip from top to bottom, letters only its middle. On tall strips the icons are above the text.
 */
function afterIcons(s, textX, y0, x1, y1) {
    const H = s.img.height, h = y1 - y0, edge = Math.round(h * 0.15), space = Math.max(2, Math.round(H * 0.005));
    if (h > H * 0.05)
        return textX;
    const pieces = []; // words and icons, from left to right
    // The strip itself can seem to start in the middle of an icon, so one icon to the left of it is looked at too
    for (let x = Math.max(0, textX - Math.round(H * 0.05)); x < x1 - Math.round(H * 0.006); x++)
        for (let y = y0 + edge; y < y1 - edge; y++)
            if (is(s, x, y, INK)) {
                const p = pieces[pieces.length - 1];
                if (p && x - p.x1 <= space) {
                    p.x1 = x;
                    p.top = Math.min(p.top, y);
                    p.bottom = Math.max(p.bottom, y);
                }
                else
                    pieces.push({ x0: x, x1: x, top: y, bottom: y });
            }
    let best = null;
    for (let i = pieces.length - 1; i > 0; i--) {
        const last = pieces[i - 1], gap = pieces[i].x0 - last.x1 - 1, wide = gap > H * 0.0095;
        if (best && best.x - pieces[i].x0 > H * 0.045)
            break;
        // On a small screen an icon falls apart into a few pieces. A gap wider than a space ends it, and everything up to one icon to the left counts
        const of = wide ? pieces.slice(0, i).filter((p) => p.x1 >= last.x1 - H * 0.045) : last.x1 - last.x0 >= H * 0.012 ? [last] : [];
        // If there is a much wider gap just before it, this one was only the space after the count
        if (Math.max(...of.map((p) => p.bottom)) - Math.min(...of.map((p) => p.top)) + 1 >= h * 0.53 && (!best || gap > best.gap * 1.5))
            best = { x: pieces[i].x0, gap };
    }
    if (!best)
        return textX;
    const at = pieces.findIndex((p) => p.x0 === best.x);
    return besideFrame(s, pieces[at - 1].x0, (pieces[at + 1] ?? pieces[at]).x1, y0 + edge, y1 - edge) ?? best.x;
}
/** The longest names start right behind the frame of the last icon, closer than two words are, and look like one piece with it. Only the frame reaches down to the last row: the text starts after it. */
function besideFrame(s, x0, x1, ya, yb) {
    const ink = (x) => { for (let y = ya; y < yb; y++)
        if (is(s, x, y, INK))
            return true; return false; };
    let x = x1;
    while (x >= x0 && !is(s, x, yb - 1, INK))
        x--;
    if (x < x0)
        return null;
    while (x < x1 && ink(x))
        x++;
    while (x < x1 && !ink(x))
        x++;
    return x1 - x >= s.img.height * 0.004 ? x : null;
}
/** Top and bottom of the line of text; on tall strips the icons are above the text, so the lowest block is taken. */
function textLine(s, textX, x1, y0, y1) {
    const H = s.img.height, xb = x1 - Math.round(H * 0.006), join = Math.max(2, Math.round(H * 0.005)), min = Math.round(H * 0.008);
    let best = null, start = -1, last = -2 * join;
    const close = () => { if (start >= 0 && last + 1 - start >= min)
        best = [y0 + 2 + start, y0 + 2 + last + 1]; };
    for (let y = y0 + 2; y < y1 - 2; y++) {
        let hit = false;
        for (let x = textX; x < xb && !hit; x++)
            hit = is(s, x, y, INK);
        if (!hit)
            continue;
        const i = y - y0 - 2;
        if (i - last > join + 1) {
            close();
            start = i;
        }
        last = i;
    }
    close();
    return best ?? [y0, y1];
}
function platesAt(img, gain) {
    const H = img.height, xb = Math.min(img.width, H), s = { img, kind: classify(img, xb, gain) }, minRun = Math.round(H * 0.25), gap = Math.max(2, Math.round(H * 0.006));
    const weak = Math.round(H * 0.05), maxMiss = Math.max(2, Math.round(H * 0.0035)), bands = [];
    // Next to the list there can be anything, also bright sand or a light: every piece in a row of pixels is followed on its own, not just the longest.
    // Rows with icons or text in them break the strip up but don't end it, unless there are too many; the dark page between strips does
    let open = [];
    for (let y = 0; y < H; y++) {
        const all = runsIn(s, y, 0, xb, gap, weak), free = all.filter(([a, z]) => z - a >= minRun && z - a < H * 0.65); // the widest strip is a bit over half the height
        open = open.filter((b) => {
            const [xa, xz] = b.runs[b.runs.length - 1], over = (r) => Math.min(r[1], xz) - Math.max(r[0], xa), at = free.findIndex((r) => over(r) >= (xz - xa) / 2);
            if (at >= 0) {
                b.y1 = y + 1;
                b.runs.push(free.splice(at, 1)[0]);
                b.miss = 0;
            }
            else if (!all.some((r) => over(r) >= weak))
                b.miss++;
            return b.miss <= maxMiss && y - b.y1 < H * 0.05;
        });
        for (const r of free)
            if (!open.some((b) => { const [xa, xz] = b.runs[b.runs.length - 1]; return Math.min(r[1], xz) > Math.max(r[0], xa); })) {
                const b = { y0: y, y1: y + 1, runs: [r], miss: 0 };
                open.push(b);
                bands.push(b);
            }
    }
    const minH = H * 0.025, maxH = H * 0.1, joined = [];
    for (const b of bands) { // ornaments can split a tall strip in two: a piece without text on the right joins the one below
        const p = joined[joined.length - 1];
        if (p && b.y0 - p.y1 <= Math.round(H * 0.02) && b.y1 - p.y0 <= maxH && p.y1 - p.y0 >= minH && Math.abs(right(p) - right(b)) <= gap * 2 && textStart(s, left(p), p.y0, right(p), p.y1) === null) {
            p.y1 = b.y1;
            p.runs.push(...b.runs);
        }
        else
            joined.push(b);
    }
    const groups = [];
    for (const b of joined) {
        if (b.y1 - b.y0 < minH || b.y1 - b.y0 > maxH)
            continue;
        const x0 = left(b), x1 = right(b), textX = textStart(s, x0, b.y0, x1, b.y1);
        if (textX === null)
            continue;
        const [textY0, textY1] = textLine(s, textX, x1, b.y0, b.y1), plate = { x0, y0: b.y0, x1, y1: b.y1, textX, textY0, textY1 };
        const g = groups.find((g) => Math.abs(g[0].x1 - x1) <= gap * 2); // rows of the same list line up on the right edge
        if (g)
            g.push(plate);
        else
            groups.push([plate]);
    }
    return groups.sort((a, b) => b.length - a.length)[0] ?? [];
}
/** The brightness levels to try; on a tie the first one wins. */
const GAINS = [1, 0.85, 0.7, 0.55, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4, 5], NEAR = 1.35;
/** If the brightness is far off, the strip merges with the page and its edge passes for text. */
const clear = (p) => p.textY1 - p.textY0 < (p.y1 - p.y0) * 0.8;
/** The strips in one picture aren't all equally bright (they fade at the bottom, the one under the mouse glows): missing rows are filled in from a nearby brightness. */
function fillIn(rows, others, H) {
    if (!rows.length)
        return rows;
    const edge = median(rows.map((r) => r.x1)), textH = median(rows.map((r) => r.textY1 - r.textY0)), slack = H * 0.005;
    const same = others.filter((o) => { const h = o.textY1 - o.textY0; return Math.abs(o.x1 - edge) <= H * 0.012 && h >= textH * 0.7 && h <= textH * 1.5; });
    const kept = rows.filter((r) => same.filter((o) => o.y0 >= r.y0 - slack && o.y1 <= r.y1 + slack).length < 2);
    const cut = (o) => kept.length > 0 && kept.every((r) => o.y0 < r.y0 && Math.abs(o.y1 - o.y0 - (r.y1 - r.y0)) > (r.y1 - r.y0) * 0.15); // a row cut in half at the top of the list
    return [...kept, ...same.filter((o) => kept.every((r) => o.y1 <= r.y0 || o.y0 >= r.y1) && !cut(o))].sort((a, b) => a.y0 - b.y0);
}
/**
 * On a tall strip the icons are above the text, so nothing but the text is on its line. Thin letters can be too pale at the chosen brightness, and
 * the title of the list can join the first strip: of all the looks at that strip, the one with the longest text is taken.
 */
const longest = (row, looks, H) => (row.y1 - row.y0 <= H * 0.05 ? row : looks.filter((o) => clear(o) && o.textX - o.x0 > H * 0.02 && o.y1 - o.y0 > H * 0.05 && Math.abs(o.x1 - row.x1) <= H * 0.025 && o.textY0 < row.textY1 && row.textY0 < o.textY1).reduce((a, o) => (o.x1 - o.textX > (a.x1 - a.textX) * 1.1 ? { ...o, x1: Math.max(o.x1, row.x1) } : a), row));
/** The reward rows, top to bottom. Empty if the list isn't on the screen. */
export function findPlates(img) {
    const found = GAINS.map((gain) => ({ gain, rows: platesAt(img, gain) }));
    let best = found[0], bestN = 0, bestH = 0;
    for (const f of found) {
        const n = f.rows.filter(clear).length, h = f.rows.reduce((t, r) => t + r.y1 - r.y0, 0);
        const same = f.rows.length === best.rows.length && f.rows.every((r, i) => r.y0 < best.rows[i].y1 && best.rows[i].y0 < r.y1);
        if (n > bestN || (n === bestN && (same || !best.rows.length) && h > bestH * 1.15)) {
            best = f;
            bestN = n;
            bestH = h;
        }
    }
    return found.filter((f) => f !== best && Math.max(f.gain / best.gain, best.gain / f.gain) <= NEAR).reduce((rows, f) => fillIn(rows, f.rows, img.height), best.rows).map((r) => longest(r, found.flatMap((f) => f.rows), img.height));
}
/** The text of a row: black on white, about 64 pixels high, grayscale. again: a second look, larger and with softer edges, for a row that was hard to read. */
export function textOf(img, p, again = false) {
    const pad = Math.round(img.height * 0.008), x0 = Math.max(p.x0, p.textX - pad), x1 = p.x1 - Math.round(img.height * 0.004), y0 = Math.max(p.y0, p.textY0 - pad), y1 = Math.min(p.y1, p.textY1 + pad), w = x1 - x0, h = y1 - y0;
    const dark = new Uint8Array(w * h), hist = new Uint32Array(256);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const o = ((y0 + y) * img.width + x0 + x) * 4, v = 255 - Math.max(img.data[o], img.data[o + 1], img.data[o + 2]);
            dark[y * w + x] = v;
            hist[v]++;
        }
    const pct = (q) => { let n = 0; for (let v = 0; v < 256; v++)
        if ((n += hist[v]) >= q * w * h)
            return v; return 255; };
    const lo = again ? pct(0.5) : Math.max(90, pct(0.6) + 8), hi = again ? Math.max(lo + 40, pct(0.998)) : Math.max(lo + 20, Math.min(200, pct(0.985))), page = dark.map((v) => 255 - 255 * Math.min(1, Math.max(0, (v - lo) / (hi - lo))));
    const k = again ? Math.min(4, Math.max(1, 88 / h)) : Math.min(3, Math.max(1, 64 / h));
    if (k <= 1.05)
        return { width: w, height: h, gray: page };
    const W = Math.round(w * k), Hh = Math.round(h * k), out = new Uint8Array(W * Hh);
    for (let y = 0; y < Hh; y++) {
        const sy = Math.max(0, ((y + 0.5) * h) / Hh - 0.5), ya = Math.min(h - 1, Math.floor(sy)), yb = Math.min(h - 1, ya + 1), ty = sy - ya;
        for (let x = 0; x < W; x++) {
            const sx = Math.max(0, ((x + 0.5) * w) / W - 0.5), xa = Math.min(w - 1, Math.floor(sx)), xb = Math.min(w - 1, xa + 1), tx = sx - xa;
            out[y * W + x] = (page[ya * w + xa] * (1 - tx) + page[ya * w + xb] * tx) * (1 - ty) + (page[yb * w + xa] * (1 - tx) + page[yb * w + xb] * tx) * ty;
        }
    }
    return { width: W, height: Hh, gray: out };
}
