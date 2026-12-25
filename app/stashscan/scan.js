import { CELL, findItems, NAVY, panelRect } from './cells.js';
import { calibrate, hdrColors, sameColors, trueColors } from './colors.js';
import { readCountByTemplates } from './count.js';
import { DIGITS } from './digit-shapes.js';
import { createGreyed } from './grey.js';
import { CLOSE, FAR, HDR, identify } from './icons.js';
import { coarse, distance, FINE, signature } from './image.js';
import { readAmount, shapesFor } from './number.js';
import { createProof, createShapes } from './shape.js';
import { TemplateReader } from './shapes.js';
import { byTier, byTierCovered, tierBars, tierMarks } from './tier.js';
import { BAG } from './taken.js';
/** Pixels per cell in the item pictures, and the empty margin around some of them. */
const CELL_PX = 104, MARGIN_PX = 4;
/** Icons closer than this are the same picture. */
const SAME = 4;
/** A quick first look at two icons: the same picture never differs more than this in total. */
const NEAR_SUM = 2 * SAME * 16 * 16 * 3;
/** Brightness levels tried for the white of digits and tier marks: thin strokes are grey on small screens. */
const LEVELS = [1, 0.8, 0.65, 0.5];
/** Never stacks, so there is no number in the cell. Everything else shows one even for a single piece. */
const SINGLE = /\bKey$|\bLogbook\b|^Uncut |\bWombgift$/;
/** The background of an item, but not the thin lines between the cells of the Favours window. */
const NO_LINES = { ...NAVY, rg: 9 };
/** The Favours window offers these one at a time. */
const ONE = /^Omen of |^An Audience with /;
/** The Favours window puts an orange ornament into the top left and the bottom right corner of what the player can afford. It can cover the start of
 *  the number and a part of the tier mark. Its corners in cells, the share of orange that shows it (other: in the opposite corner, since an icon can be orange in one of them), and where a number starts at the latest; a 4 without its left half looks like a 1. */
const ORNAMENT = { side: 0.18, share: 0.45, other: 0.25, start: 0.175, one: 0.13 };
/** The cells of the inventory, in picture heights: always 12 by 5 and in the same place, counted from the right edge of the game. Measured in pictures of the game. */
export const GRID = { right: 0.6, top: 0.5475, step: 0.0487, across: 12, down: 5 };
/** A cell with nothing in it is one dark color. This many of them mean that the inventory is open, even if no item in it shows its background. */
const FLAT = 16, FREE = 12;
/** PoE2 Companion: a digit that is less alike but far ahead of all others is clear too (the glow around the purple runes blurs the outline).
 *  In 3000 rebuilt stacks this added no wrong amount. Two digits or more that fit side by side need less (bright essences behind them):
 *  180 more in 2400 stacks, one of them wrong. */
const ALONE = { low: 0.75, gap: 0.2, two: { low: 0.65, gap: 0.13 } };
/** PoE2 Companion: still unsure? Look again with everything darker than this part of white as black, so the glow behind the digits is gone.
 *  The same amount has to come out. In 1440 rebuilt stacks this added about 150 amounts, none of them wrong. */
const FLOORS = [0.4, 0.5, 0.6, 0.67];
/** PoE2 Companion: the Essence tab has smaller cells but draws its numbers as large as everywhere else. So the shapes are also tried at the size
 *  they have in a normal cell, and the size that fits the whole tab better counts. */
const digitSizes = (cell, H) => { const usual = CELL * H; return Math.abs(cell / usual - 1) < 0.04 ? [cell] : [cell, usual]; };
export function iconOf(pic, names) {
    const margin = (n) => n > CELL_PX && (n - MARGIN_PX) % CELL_PX === 0, cells = (n) => Math.max(1, Math.round(n / CELL_PX));
    const fine = margin(pic.width) && margin(pic.height) ? signature(pic, 1, 1, pic.width - 3, pic.height - 3, FINE) : signature(pic, 0, 0, pic.width, pic.height, FINE);
    return { names, w: cells(pic.width), h: cells(pic.height), fine, sig: coarse(fine) };
}
/** Different files that look the same become one icon: nothing can tell them apart. */
export function mergeSame(icons) {
    const out = [], sums = [], sumOf = (s) => s.reduce((a, b) => a + b, 0);
    for (const g of icons) {
        const sum = sumOf(g.sig), same = out.find((m, i) => m.w === g.w && m.h === g.h && Math.abs(sums[i] - sum) < NEAR_SUM && distance(m.sig, g.sig) < SAME);
        if (same)
            same.names = [...same.names, ...g.names].sort();
        else {
            out.push({ ...g });
            sums.push(sum);
        }
    }
    return out;
}
/** early: gets the tab as soon as it is read, so its prices don't wait for the inventory. */
export function readStash(img, icons, bag, early) {
    const area = panelRect(img.width, img.height), left = calibrate(img, icons), cal = left.cells.items.length ? left : calibrate(img, icons, { ...area, w: img.width }), tab = readCells(cal, icons, { ...area, w: img.width - area.x });
    // Dark blue spots of the game's world, with no window in front of them
    const open = tab.items.length > 0 || cal === left, first = open ? { ...tab, note: cal.note } : { items: [], other: [], cell: 0, note: cal.note };
    if (!bag)
        return first;
    if (first.items.length)
        early?.(first);
    const { picture, x } = bag, H = picture.height, y = Math.round(BAG.top * H), grid = { x: 0, y, w: picture.width, h: Math.round(BAG.bottom * H) - y };
    const found = tab.items.length ? readGrid(sameColors(cal, picture, grid), icons) : readAlone(picture, icons, grid);
    if (!found.items.length)
        return first; // closed, or only gear in it
    const there = (s) => ({ ...s, x: s.x + x, bag: true });
    return { ...first, items: [...first.items, ...found.items.map(there)], other: [...first.other, ...found.other.map(there)], cell: first.cell || found.cell };
}
const NOTHING = { items: [], other: [], cell: 0 };
/** Looks at single cells of a picture whose colors are known, and keeps what it finds. */
function createLooks(cal, icons, cell) {
    const H = cal.img.height, out = [];
    const reader = new TemplateReader(DIGITS, H), sizes = digitSizes(cell, H).map((c) => shapesFor(DIGITS, c)), byShape = createShapes(cal.icons), real = createProof(icons, cal.icons), greyed = createGreyed(icons), /** The digits are as tall as their shapes. */ native = Math.abs(H / DIGITS.height - 1) < 0.02;
    let shapes = sizes[0];
    /** All numbers of a tab have the same size: the one that is more like the digits in these cells. */
    const fit = (boxes) => {
        if (sizes.length < 2)
            return;
        const like = sizes.map((s) => boxes.reduce((n, b) => n + readAmount(cal.img, b, cell, s).low, 0));
        shapes = sizes[like.indexOf(Math.max(...like))];
    };
    const amount = (box, names) => {
        let a = { count: 1, sure: false }, seen = false;
        const all = new Set(), at = (k) => { const r = readCountByTemplates(cal.img, box, reader, cal.white * k); if (r.found.glyphs.length)
            all.add(r.count); return r; };
        let next = 0;
        while (next < LEVELS.length && !a.sure) {
            const r = at(LEVELS[next++]);
            if (!r.found.glyphs.length || (seen && !r.sure))
                continue;
            seen = true;
            a = r;
        }
        // PoE2 Companion: what this reader sees at any brightness, only looked at when it matters
        const anywhere = (n) => { while (!all.has(n) && next < LEVELS.length)
            at(LEVELS[next++]); return all.has(n); };
        const b = readAmount(cal.img, box, cell, shapes, a.sure ? String(a.count) : '');
        if (!seen && !b.low)
            return { count: 1, sure: names.every((n) => SINGLE.test(n)), none: true };
        const cut = b.from > (String(b.count).startsWith('1') ? ORNAMENT.one : ORNAMENT.start) && ornate(box, 0);
        // several digits that are not very clear: the same amount has to be there without the glow (a bright spot next to the number can look like a 1)
        const steady = (n) => FLOORS.slice(-2).every((k) => { const r = readAmount(cal.img, box, cell, shapes, '', cal.white * k); return r.low && r.count === n; });
        const plain = (r) => r.low >= 0.85 && r.gap >= 0.1 || r.low >= ALONE.low && r.gap >= ALONE.gap || r.count >= 10 && r.low >= ALONE.two.low && r.gap >= ALONE.two.gap && steady(r.count);
        const again = () => {
            const more = FLOORS.map((k) => readAmount(cal.img, box, cell, shapes, '', cal.white * k)), like = more.filter((r) => r.low && r.count === b.count);
            return like.some(plain) || (b.count >= 10 && b.gap >= 0.1 && like.length === more.length && like.every((r) => r.gap >= 0.1));
        };
        const clear = (!seen || b.count >= a.count) && (plain(b) || (b.low > 0 && again())), same = seen && b.low > 0 && (native || !b.four) && (a.count === b.count || (b.low >= 0.7 && anywhere(b.count)));
        if (clear || same)
            return { count: b.count, sure: !cut };
        return { count: b.low >= 0.7 || b.count > a.count * 5 || !seen ? b.count : a.count, sure: false };
    };
    /** The share of orange in this corner of the cell. 0: top left, 1: bottom right */
    const orange = (box, corner) => {
        const n = Math.max(3, Math.round(cell * ORNAMENT.side)), x0 = corner ? box.x + box.w - n : box.x, y0 = corner ? box.y + box.h - n : box.y, { data, width, height } = cal.img;
        let some = 0;
        for (let y = Math.max(0, y0); y < Math.min(height, y0 + n); y++)
            for (let x = Math.max(0, x0); x < Math.min(width, x0 + n); x++) {
                const o = (y * width + x) * 4, r = data[o];
                if (r > 50 && r > data[o + 2] * 1.5 && r > data[o + 1] * 1.2)
                    some++;
            }
        return some / (n * n);
    };
    /** Is there an ornament over this corner? */
    const ornate = (box, corner) => orange(box, corner) > ORNAMENT.share && orange(box, corner ? 0 : 1) > ORNAMENT.other;
    const bars = (at) => Math.max(...LEVELS.map((k) => tierBars(cal.img, at, cal.white * k)));
    const marks = (at) => { for (const k of LEVELS) {
        const n = tierMarks(cal.img, at, cal.white * k);
        if (n)
            return n;
    } return 0; };
    const look = (box, side = cell, /** Items in the inventory are never greyed out. */ favours = true, exact = false) => {
        const { group, nearest, at, best, apart } = identify(cal.picture, box, side, cal.icons, exact), like = byShape(cal.picture, at, nearest) ?? group, byColor = like && real(cal.picture, at, like) ? like : null;
        const grey = favours && box.w < cell * 1.5 && box.h < cell * 1.5 ? greyed(cal.img, at, byColor) : null;
        return { box, at, loose: best > (cal.icons[0]?.gain ? HDR.near : CLOSE.distance) && apart < FAR.apart, group: byColor, ...grey, grey: !!grey?.group };
    };
    const put = (f) => { const { group, at, box, grey } = f, names = group.names.length > 1 && !grey && ornate(box, 1) ? byTierCovered(group.names, bars(at)) : byTier(group.names, group.names.length > 1 && !grey ? marks(at) : 0); out.push({ x: box.x / H, y: box.y / H, w: box.w / H, h: box.h / H, names, ...(grey ? { grey: 1 } : ornate(box, 0) || ornate(box, 1) ? { corner: 1 } : {}), ...(grey ? { count: 1, sure: names.every((n) => ONE.test(n) || SINGLE.test(n)) } : count(box, group.names)) }); };
    const count = (box, names) => { const a = amount(box, names); return { count: a.count, sure: a.sure }; };
    const taken = (b) => out.some((o) => Math.abs(o.x * H - b.x) < cell * 0.7 && Math.abs(o.y * H - b.y) < cell * 0.7);
    /** The boxes that don't have a known item in them. */
    const others = (boxes) => boxes.filter((b) => !out.some((o) => { const x = (o.x + o.w / 2) * H, y = (o.y + o.h / 2) * H; return x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h; })).map((b) => ({ x: b.x / H, y: b.y / H, w: b.w / H, h: b.h / H }));
    /** Stacks show their number even for a single piece. A piece of gear that looks a little like one has none. */
    const doubtful = (f) => f.loose && !!f.group && !f.group.names.every((n) => SINGLE.test(n)) && !!amount(f.box, f.group.names).none;
    return { out, look, put, taken, others, doubtful, fit };
}
/** The items in one window. whole: where to look for items that hide the lines between them. */
function readCells(cal, icons, whole) {
    const H = cal.img.height, { items, cell } = cal.cells;
    if (!items.length)
        return NOTHING;
    const { out, look, put, taken, others, fit } = createLooks(cal, icons, cell);
    const found = items.map((b) => look(b)), good = found.filter((f) => f.group).map((f) => f.box);
    fit(good);
    // An icon that leaves little of the background free can put its box half a cell off: try the rows and columns of the cells around it
    const near = (v, all) => [v, ...new Set(all.filter((x) => x !== v && Math.abs(x - v) < cell * 0.6))], free = (b) => !good.some((g) => Math.abs(g.x - b.x) < cell * 0.7 && Math.abs(g.y - b.y) < cell * 0.7);
    const unknown = [];
    for (const f of found) {
        let { group, at, box, grey } = f;
        if (!group && box.w < cell * 1.5 && box.h < cell * 1.5)
            search: for (const y of near(box.y, good.map((g) => g.y)))
                for (const x of near(box.x, good.map((g) => g.x))) {
                    const again = { x, y, w: cell, h: cell }, r = free(again) && (x !== box.x || y !== box.y) ? look(again) : null;
                    if (r?.group) {
                        ({ group, at, box, grey } = r);
                        good.push(box);
                        break search;
                    }
                }
        if (group)
            put({ group, at, box, grey });
        else
            unknown.push(box);
    }
    // The Favours window draws the lines of its grid on top of the items, hardly brighter than what's behind them, so neighbors can look like
    // one wide item; and it may stand further right than a stash. Whatever is found this way only counts if it's a known item.
    for (const box of findItems(cal.img, whole, NO_LINES).items) {
        if (Math.abs(box.w - cell) > cell * 0.2 || Math.abs(box.h - cell) > cell * 0.2 || taken(box))
            continue;
        const f = look(box);
        if (f.group)
            put({ ...f, group: f.group });
    }
    // On small screens the line between two neighbors can blur away, and they look like one wide item: try its cells one by one. The blur also makes
    // a single cell look a pixel or two smaller than it is, and side by side they show their real size.
    for (const b of unknown) {
        const across = Math.round(b.w / cell), down = Math.round(b.h / cell);
        if (across * down < 2)
            continue;
        const side = Math.max(cell, Math.round(b.w / across), Math.round(b.h / down));
        for (let k = 0; k < across * down; k++) {
            const box = { x: Math.round(b.x + (k % across) * b.w / across), y: Math.round(b.y + Math.floor(k / across) * b.h / down), w: side, h: side }, f = taken(box) ? null : look(box, side);
            if (f?.group)
                put({ ...f, group: f.group });
        }
    }
    return { items: out, other: others(unknown), cell: cell / H };
}
export const middle = (v) => v.sort((a, b) => a - b)[v.length >> 1] ?? 0;
/**
 * The items in the open inventory. An icon can hide so much of the background that its box is off or missing, above all with only a few of them
 * between gear. The cells of the inventory never move, so each one is looked at where it has to be.
 */
function readGrid(cal, icons) {
    const H = cal.img.height, W = cal.img.width, side = Math.round(CELL * H), step = GRID.step * H, x0 = W - GRID.right * H, y0 = GRID.top * H, boxes = cal.cells.items;
    const single = boxes.filter((b) => Math.abs(b.w - side) <= 3 && Math.abs(b.h - side) <= 3), off = (v, from) => { const n = (v - from) / step; return (n - Math.round(n)) * step; };
    let dx = middle(single.map((b) => off(b.x, x0))), dy = middle(single.map((b) => off(b.y, y0)));
    const cells = Array.from({ length: GRID.across * GRID.down }, (_, k) => ({ x: x0 + (k % GRID.across) * step, y: y0 + Math.floor(k / GRID.across) * step })), at = (c) => ({ x: Math.round(c.x + dx), y: Math.round(c.y + dy), w: side, h: side });
    const full = cells.filter((c) => { const b = at(c), s = signature(cal.picture, b.x, b.y, side, side); return Math.max(...s) - Math.min(...s) > FLAT; });
    if (!boxes.length && cells.length - full.length < FREE)
        return NOTHING;
    const { out, look, put, others, doubtful } = createLooks(cal, icons, side);
    for (const b of boxes)
        if (b.w > side * 1.5 || b.h > side * 1.5) {
            const f = look(b, side, false);
            if (f.group)
                put({ ...f, group: f.group });
        }
    const large = [...out], inLarge = (b) => large.some((o) => { const x = (b.x + b.w / 2) / H, y = (b.y + b.h / 2) / H; return x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h; });
    const looked = full.filter((c) => !inLarge(at(c))).map((c) => ({ c, f: look(at(c), side, false) })), found = looked.filter(({ f }) => f.group);
    // The icons show to the pixel where the cells are, and the amounts are read from there
    const fix = { x: middle(found.map(({ f }) => f.at.x - f.box.x)), y: middle(found.map(({ f }) => f.at.y - f.box.y)) };
    dx += fix.x;
    dy += fix.y;
    // Now that the place is known to the pixel, the icons that were nearly recognised get a closer look
    if (found.length)
        for (const { c, f } of looked)
            if (!f.group) {
                const again = look(at(c), side, false, true);
                if (again.group)
                    found.push({ c, f: again });
            }
    for (const { c, f } of found) {
        const now = { ...f, box: at(c), group: f.group };
        if (!doubtful(now))
            put(now);
    }
    return { items: out, other: others(boxes), cell: side / H };
}
/** The inventory without a stash next to it that shows how this screen draws its colors. */
function readAlone(img, icons, area) {
    const plain = trueColors(img, icons, findItems(img, area));
    if (plain)
        return readGrid(plain, icons);
    let best = NOTHING;
    for (const cal of hdrColors(img, icons, area)) {
        const r = readGrid(cal, icons);
        if (r.items.length > best.items.length)
            best = r;
        if (r.items.length > r.other.length * 4)
            break; // nearly all of them, so this is how bright the screen is
    }
    return best.items.length ? best : readGrid(calibrate(img, icons, area, false), icons);
}
