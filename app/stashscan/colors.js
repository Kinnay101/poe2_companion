/**
 * Undoes a frame's colour shift. HDR, a raised brightness or gamma, a limited
 * RGB range or a colour profile change every colour the game draws: the item
 * background leaves the range cells.ts looks for, and icons, stack sizes and
 * tier marks drift away from what the rest expects. Such a
 * shift keeps the order of values in each channel, so it is a monotone curve
 * per channel, and it can be read off the frame itself: the stash cells hold
 * known icons. Each cell is matched to the icons in a way the shift does not
 * change (allowing a per-channel scale and offset), the cell's values are
 * paired with the matched icon's, and a curve from frame values to icon
 * values is fitted to the pairs. The frame is mapped through it, and the rest
 * works on that.
 * Adapted from portlek's MIT-licensed work (THIRD-PARTY-NOTICES.md).
 */
import { findItems, isItemBg, NAVY, NAVY_AT, navyCandidates, navyCentre, panelRect } from './cells.js';
import { gainCandidates, iconsThroughGain, undoGain } from './hdr.js';
import { identify } from './icons.js';
import { compared, SIG, signature } from './image.js';
/** Pixels of a signature that are compared (the stack size and tier mark
 *  corners are left out). */
const PIXELS = [];
for (let j = 0; j < SIG; j++)
    for (let i = 0; i < SIG; i++)
        if (compared(i, j))
            PIXELS.push(j * SIG + i);
/** A cell matches an icon when, after the best per-channel scale and offset,
 *  its signature is at most this far from the icon's (RMS per value). */
const MATCH = 14;
/** Scales allowed per channel in a match. HDR through an 8-bit capture
 *  stretches the dark values up to about 3 times (the navy (5, 6, 28) as
 *  (24, 27, 75)). */
const SCALE = { min: 0.65, max: 3 };
/** Shifts tried, in frame px, to line a matched cell up with its icon. */
const SHIFT = 3;
/** Cells needed to fit a curve. */
const MIN_CELLS = 3;
/** A frame value bin counts in the fit with at least this many pairs. */
const MIN_PAIRS = 3;
/** RMS difference of signature `s` from icon `t` after the best per-channel
 *  scale and offset, on the pixels where `s` is not clipped (see CLIPPED);
 *  Infinity when fewer than half of them are left in a channel. */
export function shiftedDistance(s, t) {
    let sum = 0;
    let n = 0;
    for (let ch = 0; ch < 3; ch++) {
        const ks = PIXELS.filter((k) => s[k * 3 + ch] < CLIPPED);
        if (ks.length < PIXELS.length / 2)
            return Infinity;
        let mt = 0;
        let ms = 0;
        for (const k of ks) {
            mt += t[k * 3 + ch];
            ms += s[k * 3 + ch];
        }
        mt /= ks.length;
        ms /= ks.length;
        let st = 0;
        let tt = 0;
        for (const k of ks) {
            const d = t[k * 3 + ch] - mt;
            st += d * (s[k * 3 + ch] - ms);
            tt += d * d;
        }
        const a = tt > 1 ? Math.min(SCALE.max, Math.max(SCALE.min, st / tt)) : 1;
        for (const k of ks) {
            const e = s[k * 3 + ch] - ms - a * (t[k * 3 + ch] - mt);
            sum += e * e;
        }
        n += ks.length;
    }
    return Math.sqrt(sum / n);
}
/** Frame values from this up may be clipped. HDR shown through an 8-bit
 *  capture can clip everything brighter than its white (an in-game paper
 *  white above the desktop's): such values are left out of the fit, which
 *  then puts white above 255 and maps 255 to where clipping starts. */
const CLIPPED = 250;
/** Exponents tried for a channel's curve. */
const GAMMA = { min: 0.5, max: 2, step: 0.01 };
export function fitChannel(pairs, anchors = []) {
    const bins = Array.from({ length: 256 }, () => []);
    for (const [v, r] of pairs)
        bins[r].push(v);
    const pts = [];
    for (let r = 0; r < 256; r++) {
        if (bins[r].length < MIN_PAIRS)
            continue;
        const sorted = bins[r].sort((a, b) => a - b);
        const y = sorted[sorted.length >> 1];
        // Clipped: the value only says the true one is at least this.
        if (y >= CLIPPED)
            continue;
        pts.push({ x: r / 255, y, w: Math.sqrt(sorted.length) });
    }
    const total = pts.reduce((sum, p) => sum + p.w, 0);
    for (const a of anchors)
        if (a.frame < CLIPPED)
            pts.push({ x: a.ref / 255, y: a.frame, w: total || 1 });
    let best = { err: Infinity, c: 0, k: 255, g: 1 };
    for (let g = GAMMA.min; g <= GAMMA.max + 1e-9; g += GAMMA.step) {
        // Weighted least squares for y = c + k * x^g.
        let sw = 0;
        let sx = 0;
        let sy = 0;
        let sxx = 0;
        let sxy = 0;
        for (const p of pts) {
            const x = p.x ** g;
            sw += p.w;
            sx += p.w * x;
            sy += p.w * p.y;
            sxx += p.w * x * x;
            sxy += p.w * x * p.y;
        }
        const det = sw * sxx - sx * sx;
        if (det <= 0)
            continue;
        const k = (sw * sxy - sx * sy) / det;
        const c = (sy - k * sx) / sw;
        if (k <= 0)
            continue;
        let err = 0;
        for (const p of pts)
            err += p.w * (c + k * p.x ** g - p.y) ** 2;
        if (err < best.err)
            best = { err, c, k, g };
    }
    const out = new Uint8Array(256);
    const forward = new Uint8Array(256);
    for (let v = 0; v < 256; v++) {
        const t = Math.max(0, Math.min(1, (v - best.c) / best.k));
        out[v] = Math.round(255 * t ** (1 / best.g));
        forward[v] = Math.max(0, Math.min(255, Math.round(best.c + best.k * (v / 255) ** best.g)));
    }
    const clipped = best.c + best.k > 255 + CLIP_MARGIN;
    // With the white above 255, the top values are clipped: what shows as 255
    // was that bright or brighter, anywhere up to 255. Ramp the top to the
    // middle of that: the white of the stack sizes, which count.ts looks for,
    // must not end up at the bottom of it. Icons are clipped and mapped the
    // same way (iconsAsSeen), but their signatures average the icon before
    // clipping it: a top far above the values below it would split them.
    const top = out[CLIPPED - 1];
    const mid = (top + 255) / 2;
    for (let v = CLIPPED; v < 256; v++)
        out[v] = Math.max(out[v], Math.round(top + ((mid - top) * (v - CLIPPED + 1)) / (256 - CLIPPED)));
    return { back: out, forward, clipped };
}
/** A fitted white this far above 255 counts as clipped. */
const CLIP_MARGIN = 8;
/** The curve from `img`'s values to the icons', fitted on the 1x1 cells of
 *  `cells` that match an icon. */
export function fitCurve(img, cells, icons) {
    const singles = icons.filter((g) => g.w === 1 && g.h === 1);
    const { cell } = cells;
    const pairs = [[], [], []];
    const used = [];
    let matched = 0;
    for (const box of cells.items) {
        if (Math.round(box.w / cell) > 1 || Math.round(box.h / cell) > 1)
            continue;
        const x = Math.round(box.x + (box.w - cell) / 2);
        const y = Math.round(box.y + (box.h - cell) / 2);
        const sig = signature(img, x, y, cell, cell);
        // Lookalikes (runes or essences of one family) would give about the same
        // pairs: the nearest icon will do, without a margin over the runner-up.
        let icon = singles[0];
        let best = Infinity;
        for (const g of singles) {
            const d = shiftedDistance(sig, g.sig);
            if (d < best) {
                best = d;
                icon = g;
            }
        }
        let at = sig;
        for (let dy = -SHIFT; dy <= SHIFT; dy++) {
            for (let dx = -SHIFT; dx <= SHIFT; dx++) {
                if (!dx && !dy)
                    continue;
                const s = signature(img, x + dx, y + dy, cell, cell);
                const d = shiftedDistance(s, icon.sig);
                if (d < best) {
                    best = d;
                    at = s;
                }
            }
        }
        if (best > MATCH)
            continue;
        matched++;
        for (const k of PIXELS)
            for (let ch = 0; ch < 3; ch++)
                pairs[ch].push([at[k * 3 + ch], icon.sig[k * 3 + ch]]);
        used.push(box);
    }
    // The ends of the curve: the navy behind the icons, and the white of the
    // stack sizes.
    const anchors = [[], [], []];
    const navy = meanNavy(img, used, cells.navy);
    const white = stackWhite(img, used);
    for (let ch = 0; ch < 3; ch++) {
        if (navy)
            anchors[ch].push({ ref: GAME_NAVY[ch], frame: navy[ch] });
        if (white)
            anchors[ch].push({ ref: GAME_WHITE, frame: white[ch] });
    }
    const fits = [0, 1, 2].map((ch) => fitChannel(pairs[ch], anchors[ch]));
    return {
        curve: fits.map((f) => f.back),
        forward: fits.map((f) => (f.clipped ? f.forward : null)),
        matched,
    };
}
/**
 * The icons as they show in a frame mapped back through `fit`'s curve. Where
 * the frame clips, what was brighter than the clip shows as the clip, in the
 * cells and so in the icons: each icon value is taken to the frame and back.
 * Icons of an unclipped frame are returned as they are.
 */
export function iconsAsSeen(icons, fit) {
    if (!fit.forward.some(Boolean))
        return icons;
    const luts = [0, 1, 2].map((ch) => {
        const fwd = fit.forward[ch];
        return fwd ? Uint8Array.from({ length: 256 }, (_, v) => fit.curve[ch][fwd[v]]) : null;
    });
    return icons.map((g) => {
        const sig = new Uint8Array(g.sig.length);
        for (let o = 0; o < sig.length; o++) {
            const lut = luts[o % 3];
            sig[o] = lut ? lut[g.sig[o]] : g.sig[o];
        }
        return { ...g, sig, clipped: true };
    });
}
/** The item background's mean colour with default display settings. */
const GAME_NAVY = [5, 6, 28];
/** The stack sizes' white with default display settings. */
const GAME_WHITE = 254;
/** The stack size corner of a cell (fractions of the cell; see count.ts). */
const CORNER = { w: 0.85, h: 0.45 };
/** Mean colour of the item background (on `navy`) in `boxes`. */
function meanNavy(img, boxes, navy) {
    const sum = [0, 0, 0];
    let n = 0;
    for (const box of boxes) {
        for (let y = box.y; y < box.y + box.h; y++) {
            for (let x = box.x; x < box.x + box.w; x++) {
                const o = (y * img.width + x) * 4;
                if (!isItemBg(img.data[o], img.data[o + 1], img.data[o + 2], navy))
                    continue;
                n++;
                for (let ch = 0; ch < 3; ch++)
                    sum[ch] += img.data[o + ch];
            }
        }
    }
    return n ? sum.map((v) => v / n) : null;
}
/** The white of the stack sizes in `boxes`: per cell, the brightest grey pixel
 *  in the corner the size is printed in; of those, the upper quartile (some
 *  cells show no size). Null when it is not a light grey. */
function stackWhite(img, boxes) {
    const tops = [];
    for (const box of boxes) {
        let top = null;
        for (let y = box.y; y < box.y + box.h * CORNER.h; y++) {
            for (let x = box.x; x < box.x + box.w * CORNER.w; x++) {
                const o = (y * img.width + x) * 4;
                const p = [img.data[o], img.data[o + 1], img.data[o + 2]];
                if (Math.max(...p) - Math.min(...p) > 12)
                    continue;
                if (!top || Math.min(...p) > Math.min(...top))
                    top = p;
            }
        }
        if (top)
            tops.push(top);
    }
    if (tops.length < MIN_CELLS)
        return null;
    tops.sort((a, b) => Math.min(...a) - Math.min(...b));
    const white = tops[Math.floor(tops.length * 0.75)];
    return Math.min(...white) >= 128 ? white : null;
}
export function applyCurve(img, curve) {
    const data = new Uint8ClampedArray(img.data.length);
    for (let o = 0; o < data.length; o += 4) {
        data[o] = curve[0][img.data[o]];
        data[o + 1] = curve[1][img.data[o + 1]];
        data[o + 2] = curve[2][img.data[o + 2]];
        data[o + 3] = img.data[o + 3];
    }
    return { width: img.width, height: img.height, data };
}
/** Cells of `cells` whose icon is recognised in `img`. */
function recognised(img, cells, icons) {
    return cells.items.filter((box) => identify(img, box, cells.cell, icons).group).length;
}
/** A frame whose item background is centred this close to the default
 *  navy's (in max(r, g) and in blue) has its colours as the game draws them. */
const TRUE_NAVY = 5;
/** A mapped frame that recognises this share of its cells ends the search. */
const TRUSTED = 0.8;
/** `img` as an HDR frame of this gain (see hdr.ts). */
function hdrOf(img, icons, area, gain) {
    const back = undoGain(gain), mapped = applyCurve(img, [back, back, back]);
    return { img: mapped, picture: img, cells: findItems(mapped, area), curve: [back, back, back], icons: iconsThroughGain(icons, gain), note: `HDR, ${gain.toFixed(2)} times as bright`, white: back[255] };
}
/** The ways the inventory could show its colors in HDR, likeliest first, one by one. */
export function* hdrColors(img, icons, area) {
    for (const gain of gainCandidates(img, area, { x: 0, y: 0, w: img.width, h: img.height }))
        yield hdrOf(img, icons, area, gain);
}
/** The frame shows its colors as the game draws them; null if it doesn't. */
export function trueColors(img, icons, plain) {
    const centre = navyCentre(img, plain.items);
    return centre && Math.abs(centre.rg - NAVY_AT.rg) <= TRUE_NAVY && Math.abs(centre.b - NAVY_AT.b) <= TRUE_NAVY ? { img, picture: img, cells: plain, curve: null, icons, note: '', white: 255 } : null;
}
/** `img` read as an HDR frame (see hdr.ts), by the gain that recognises most
 *  of its cells; null when none recognises any. */
function calibrateHdr(img, icons, area) {
    let best = null;
    for (const gain of gainCandidates(img, area)) {
        const cal = hdrOf(img, icons, area, gain), n = recognised(img, cal.cells, cal.icons);
        if (!n || (best && n <= best.n))
            continue;
        best = { ...cal, note: `${cal.note}: ${n}/${cal.cells.items.length} recognised`, n };
        if (n >= TRUSTED * cal.cells.items.length)
            break;
    }
    return best;
}
/** Another part of the frame `cal` was made on, read with the same colours. */
export function sameColors(cal, img, area) {
    if (!cal.curve)
        return { ...cal, img, picture: img, cells: findItems(img, area) };
    const mapped = applyCurve(img, cal.curve), picture = cal.img === cal.picture ? mapped : img;
    const [again, first] = [findItems(mapped, area), findItems(img, area, cal.cells.navy)].map((cells) => ({ cells, n: recognised(picture, cells, cal.icons) }));
    return { ...cal, img: mapped, picture, cells: first.n > again.n ? first.cells : again.cells };
}
/**
 * The frame to read and its cells, with the frame's colour shift undone when
 * it has one. A frame whose cells, found on the default item background, show
 * the default navy is taken as it is, at no extra cost. Otherwise a curve is
 * fitted (on those cells, or failing that on the cells of the most common
 * navy-like shade that hold icons), and the mapped frame is read
 * when it is recognised clearly better: on a frame without a shift the fit is
 * only about the identity, since icons in game differ a little from the trade
 * site's pictures. The cells to read in the mapped frame are found again in
 * it, or are the cells the fit was made on, whichever is recognised better: a
 * curve a few values off at the dark end can join neighbouring cells on the
 * default background.
 */
export function calibrate(img, icons, area = panelRect(img.width, img.height), /** false: HDR was already tried. */ hdrToo = true) {
    const plain = findItems(img, area);
    const asIs = trueColors(img, icons, plain);
    if (asIs)
        return asIs;
    const hdr = hdrToo ? calibrateHdr(img, icons, area) : null;
    if (hdr && hdr.n >= TRUSTED * hdr.cells.items.length)
        return hdr;
    const before = plain.items.length ? recognised(img, plain, icons) : 0;
    const kept = (note) => ({ img, picture: img, cells: plain, curve: null, icons, note: `${note}; recognised ${before}/${plain.items.length} as is`, white: 255 });
    // The cells on the default background, then those of the navy-like shades
    // the panel shows, most common first. Each gives a curve when enough of its
    // cells hold icons; the mapped frame recognised best is kept, and one that
    // recognises most of its cells ends the search.
    let best = null;
    // What each item background tried gave, for the log when nothing fits.
    const tried = [];
    for (const navy of [...(plain.items.length ? [NAVY] : []), ...navyCandidates(img, area)]) {
        const cells = navy === NAVY ? plain : findItems(img, area, navy);
        const fit = fitCurve(img, cells, icons);
        const { curve, matched } = fit;
        tried.push(`${navy === NAVY ? 'default' : `rg≤${navy.rg} b ${navy.b0}-${navy.b1}`}: ${matched}/${cells.items.length} cells matched`);
        if (matched < MIN_CELLS)
            continue;
        const fixed = applyCurve(img, curve);
        const seen = iconsAsSeen(icons, fit);
        // The cells found again in the mapped frame, or the cells the fit was
        // made on, whichever are recognised better.
        const options = [findItems(fixed, area), cells].map((c) => ({ cells: c, n: recognised(fixed, c, seen) }));
        const top = options[1].n > options[0].n ? options[1] : options[0];
        // A curve that recognises nothing (a few cells fitted badly) is no answer.
        if (!top.n || (best && top.n <= best.n))
            continue;
        const shown = [0, 32, 64, 128, 192, 255].map((v) => `${v}→${curve.map((c) => c[v]).join('/')}`).join(' ');
        const on = navy === NAVY ? '' : `, item background ${JSON.stringify(navy)}`;
        const clip = fit.forward.some(Boolean) ? `, clipped from ${fit.forward.map((f, ch) => (f ? curve[ch][255] : '-')).join('/')}` : '';
        const note = `colour fit on ${matched} cells${on}: ${shown}${clip}; ${top.n}/${top.cells.items.length} recognised mapped (tried ${tried.join('; ')})`;
        best = { img: fixed, cells: top.cells, curve, icons: seen, n: top.n, note };
        if (top.n >= TRUSTED * top.cells.items.length)
            break;
    }
    if (hdr && hdr.n > Math.max(before, best?.n ?? 0))
        return hdr;
    if (!best)
        return kept(`no colour fit (${tried.length ? tried.join('; ') : 'no item background candidates'})`);
    if (best.n <= before + Math.max(1, 0.1 * before))
        return kept(best.note);
    return { img: best.img, picture: best.img, cells: best.cells, curve: best.curve, icons: best.icons, note: best.note, white: Math.min(255, ...best.curve.map((c) => c[255])) };
}
