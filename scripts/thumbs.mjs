/* Every YouTube image the home page references, fetched once and recorded.
   Run: node scripts/thumbs.mjs        (refresh tests/thumb-sizes.json)
        node scripts/thumbs.mjs --check (compare the committed snapshot with what the
                                          URLs answer right now; non-zero on any drift)

   The page is written by hand, so nothing stops a thumbnail pointing at a size that
   does not exist for that video - YouTube answers 404 and the card shows an empty box.
   This snapshot is what tests/thumbs-test.js checks the page against, so the test needs
   no network: a referenced URL that is missing from the snapshot, or recorded as
   anything but 200, fails there. The dimensions are read out of the JPEG itself, which
   is what proves a "sddefault" URL really is 640x480 and not a 404 page. */
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SNAP = path.join(root, 'tests/thumb-sizes.json');
const PAGE = path.join(root, 'index.html');
/* YouTube's own size names and what they must measure. */
export const SIZES = { hqdefault: [480, 360], sddefault: [640, 480], maxresdefault: [1280, 720] };

export function refs(html) {
  const out = new Set();
  const re = /https:\/\/(?:img\.youtube\.com|i\.ytimg\.com)\/vi\/[A-Za-z0-9_-]+\/([a-z]+)\.jpg/g;
  let m;
  while ((m = re.exec(html))) out.add(m[0]);
  return [...out].sort();
}

function jpegSize(buf) {
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i++; continue; }
    const mk = buf[i + 1];
    if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) {
      return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
    }
    if (mk === 0xd8 || mk === 0xd9 || (mk >= 0xd0 && mk <= 0xd7)) { i += 2; continue; }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return [0, 0];
}

async function probe(url) {
  const r = await fetch(url, { redirect: 'follow' });
  const buf = r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0);
  const [w, h] = r.ok ? jpegSize(buf) : [0, 0];
  return { url, status: r.status, bytes: buf.length, width: w, height: h };
}

const html = await readFile(PAGE, 'utf8');
const urls = refs(html);
const now = [];
for (const u of urls) now.push(await probe(u));

if (process.argv.includes('--check')) {
  let old = null;
  try { old = JSON.parse(await readFile(SNAP, 'utf8')); } catch (e) { }
  if (!old) { console.error('thumbs: no snapshot at tests/thumb-sizes.json - run without --check'); process.exit(1); }
  const byUrl = Object.fromEntries(old.images.map(i => [i.url, i]));
  const problems = [];
  for (const n of now) {
    const o = byUrl[n.url];
    if (!o) problems.push('not in the snapshot: ' + n.url);
    else if (o.status !== n.status || o.bytes !== n.bytes) problems.push('changed: ' + n.url + ' ' + o.status + '/' + o.bytes + ' -> ' + n.status + '/' + n.bytes);
    else if (n.status !== 200) problems.push('not 200: ' + n.url + ' (' + n.status + ')');
  }
  const gone = old.images.filter(i => !urls.includes(i.url));
  if (gone.length) problems.push(gone.length + ' snapshot URL(s) no longer referenced');
  if (problems.length) { problems.forEach(p => console.error('thumbs: ' + p)); process.exit(1); }
  console.log('thumbs: ok (' + now.length + ' images, all ' + now.filter(n => n.status === 200).length + ' answering 200)');
  process.exit(0);
}

const body = {
  note: 'YouTube images the home page references. Written by scripts/thumbs.mjs; tests/thumbs-test.js checks the page against it without a network.',
  images: now,
};
await writeFile(SNAP, JSON.stringify(body, null, 1) + '\n');
const bad = now.filter(n => n.status !== 200);
console.log('thumbs: wrote ' + now.length + ' images to tests/thumb-sizes.json, ' + (now.length - bad.length) + ' answering 200');
if (bad.length) { bad.forEach(b => console.error('thumbs: ' + b.status + ' ' + b.url)); process.exit(1); }
