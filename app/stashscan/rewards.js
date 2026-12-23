const SLIPS = { i: '1', l: '1', I: '1', '|': '1', t: '1', o: '0', O: '0', b: '6', G: '6', S: '5', s: '5', Z: '2', z: '2', A: '4' };
const digits = (t) => Number(t.replace(/./g, (c) => SLIPS[c] ?? c));
const plain = (t) => t.replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
/** Number of letters to change; gives up once it passes the limit. */
export function distance(a, b, limit = Infinity) {
    if (Math.abs(a.length - b.length) > limit)
        return limit + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const row = [i];
        let min = i;
        for (let j = 1; j <= b.length; j++) {
            const v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            row.push(v);
            if (v < min)
                min = v;
        }
        if (min > limit)
            return limit + 1;
        prev = row;
    }
    return prev[b.length];
}
/** "(Level 19)", in a Turkish game "(Seviye 19)". */
const LEVEL = /\(?\s*(?:l[ec]ve[l1i|]|sev[iı1l|]y?e)\s*\W?(mn|[mn]|[0-9ilIoObGSsZz|]{1,2})\W*$/i;
/** 11 runs together into an m or an n. */
const levelIn = (t) => (/^[mn]/i.test(t) ? 11 : digits(t));
/** What the game writes in front of a skill, also in a Turkish game. */
const GEM = ['skill', 'support', 'level', 'beceri', 'yetenek', 'destek', 'seviye', 'seviyesi'];
/**
 * The game writes "Skill Level 20: Grim Pillars", "Skill: Grim Pillars" and "Support: Scouring Flame", while the list of rewards has
 * "Grim Pillars (Level 20)", "Grim Pillars" and "Scouring Flame". Returns the second form; null if it isn't a skill, '' if its level couldn't be read.
 */
export function gemIn(text) {
    for (const m of text.matchAll(/[:;.,]\s*(?=.{4,}$)/g)) {
        const before = text.slice(0, m.index).trim().split(/\s+/).slice(-3), near = (w, to) => distance(plain(w), to, 2) <= (to.length > 5 ? 2 : 1);
        if (!before.some((w) => GEM.some((g) => near(w, g))))
            continue;
        const name = text.slice(m.index + m[0].length), last = before[before.length - 1], level = /^[0-9ilIoObGSsZz|]{1,2}$/.test(last) ? digits(last) : null;
        if (level === null && before.some((w) => ['level', 'seviye', 'seviyesi'].some((g) => near(w, g))))
            return '';
        return level === null ? name : `${name.replace(/\W+$/, '')} (Level ${level})`;
    }
    return null;
}
/** Is there a word in it at all? Otherwise it was only a pattern in the picture. */
export const wordy = (readings) => readings.some((r) => /[a-z]{4}/.test(plain(r)));
/** Is a second look at this row worth it? sure: how certain the reader was, 0 to 100. */
export const unsure = (text, sure) => sure < 85 || (/l[ec]ve[l1i|]|sev[iı]ye/i.test(text) && !/(?:ve[l1i|]|ye)\s*\d\d(?:\)?\W*$|:)/i.test(text));
/**
 * Finds the known name closest to the text; if two names are about equally close it doesn't guess. names: all possible names.
 * called: what the game calls a thing in its own language, if that isn't English; the result is always the English name.
 */
export function createMatcher(names, known = [], called = (n) => [n]) {
    const list = [...new Set(names)].flatMap((n) => { const bare = n.replace(/ \(Level \d+\)$/, ''), level = Number(/ \(Level (\d+)\)$/.exec(n)?.[1]) || null; return [...new Set(called(bare).map(plain))].map((base) => ({ n, base, level })); });
    const bases = new Map();
    for (const x of list)
        bases.set(x.base, [...(bases.get(x.base) ?? []), x]);
    const given = new Set(known.map((k) => k.n)), bare = (n) => n.replace(/ \(Level \d+\)$/, '');
    /** Another language can call two things the same: then the one this list can give counts. null: it can't be told. */
    const meant = (b) => {
        const all = bases.get(b), of = [...new Set(all.map((x) => bare(x.n)))], can = of.length > 1 ? of.filter((n) => all.some((x) => bare(x.n) === n && given.has(x.n))) : of;
        return can.length === 1 ? all.filter((x) => bare(x.n) === can[0]) : null;
    };
    const stacks = new Map();
    for (const k of known)
        stacks.set(k.n, [...new Set([...(stacks.get(k.n) ?? []), k.q])]);
    /** whole: the text as it was read. Without it, a short scrap at the start (a count that couldn't be read) is left out. */
    const find = (raw, whole) => {
        const text = (whole ? raw : raw.replace(/^\W*\S{1,3}\s+(?=\S{3})/, '')).replace(/[‘’ʼ`´]/g, "'").replace(/\s+/g, ' ').trim(), m = /^\W*([0-9ilItoObGSsZzA|]{1,3})\s?[xX×%]\s*(.+)$/.exec(text);
        const n = m ? digits(m[1]) : NaN, lv = LEVEL.exec(m ? m[2] : text), level = lv ? levelIn(lv[1]) : null, words = plain((m ? m[2] : text).replace(LEVEL, ''));
        if (words.length < 4)
            return null;
        let best = null, d1 = Infinity, d2 = Infinity;
        const twin = (a, b) => a !== null && bare(bases.get(a)[0].n) === bare(bases.get(b)[0].n); // two spellings of one name don't compete
        for (const b of bases.keys()) {
            const most = Math.ceil(b.length * 0.28), d = words === b ? 0 : distance(words, b, Math.min(d2, most));
            if (d > most)
                continue; // too far from this one to compete: a name of three letters would be "2 away" from anything
            if (d < d1) {
                if (!twin(best, b))
                    d2 = d1;
                d1 = d;
                best = b;
            }
            else if (d < d2 && !twin(best, b))
                d2 = d;
        }
        if (best === null || (d1 > 0 && d2 - d1 < 1))
            return null;
        const same = meant(best);
        if (!same)
            return null;
        const sure = level === 1 && !same.some((x) => x.level === 1) ? 11 : level; // the second 1 of 11 is often lost
        const hit = same.find((x) => x.level === sure) ?? same.find((x) => x.level === null) ?? (same.length === 1 ? same[0] : null);
        if (!hit)
            return null;
        const can = stacks.get(hit.n) ?? [], stack = Number.isInteger(n) && n > 0 && n <= 100 ? n : can.length === 1 ? can[0] : null;
        return { stack, name: hit.n };
    };
    /** readings: what was read for one row, the surest first. */
    return (readings) => {
        const all = (typeof readings === 'string' ? [readings] : readings).map((r) => gemIn(r) ?? r), usual = (x) => !!x?.stack && !!stacks.get(x.name)?.includes(x.stack);
        let some = null, counted = null;
        for (const whole of [true, false]) {
            for (const r of all) {
                const x = find(r, whole);
                if (usual(x))
                    return x;
                if (x?.stack)
                    counted ??= x;
                some ??= x;
            } // an amount the game gives counts more than one read at first sight
            if (counted)
                return counted;
        }
        // Signs from an icon in front of the count ("[5] 3x Name"): what comes after them is read, if the game gives that many of it
        for (const r of all) {
            const m = /.*[^0-9a-z](\d{1,2}\s?[xX×]\s.+)$/i.exec(r), x = m && find(m[1], true);
            if (usual(x))
                return x;
        }
        return some;
    };
}
