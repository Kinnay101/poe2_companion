/* PoE2 Companion – eigene Datei: liest die Belohnungen eines Remnants in einem eigenen Thread, damit sie nicht auf die Item-Bilder warten.
   Nachricht {id, url, w, h, names, known} → {id, rows} oder {id, error} */
import { fetchShot, part, shrink } from './picture.js';
import { readRewards } from './remnants.js';

onmessage = async ({ data: { id, url, w, h, names, known } }) => {
  try {
    const buf = await fetchShot(url, w, h);
    postMessage({ id, rows: await readRewards(shrink(part(buf, w, h, 0, Math.min(w, h))), names, known) });   // die Liste steht immer links
  } catch (e) { postMessage({ id, error: e.message }); }
};
