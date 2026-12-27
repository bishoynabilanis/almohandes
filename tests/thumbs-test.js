/* Do the home page's thumbnails point at a size that exists for that video, and does
   each screen load only the size it can actually show?
   Run: node tests/thumbs-test.js

   The cards are hand-written HTML, so nothing stops one pointing at a size YouTube does
   not have for that video - it answers 404 and the card shows an empty box. The sizes are
   also chosen in CSS by rendered width, so a phone must not download the large frames.

   Offline half: every image the page references must be in tests/thumb-sizes.json - the
   snapshot scripts/thumbs.mjs wrote from the URLs themselves (status, bytes, and the
   dimensions read out of each JPEG) - recorded as 200, and measuring what its size name
   promises (hq 480x360, sd 640x480, max 1280x720).
   Render half: real headless Chrome at 390 and 1280, asking the page which image each
   card actually applies at that width.

   THUMBS_BAD=1..4 must FAIL
     (1 the small layout switched to sddefault, 2 a card with no sddefault declared,
      3 a referenced URL recorded as 404, 4 the wide layout keeping the featured card
      on sddefault). */
'use strict';
var fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
var root = path.join(__dirname, '..'), bad = process.env.THUMBS_BAD, fails = 0, n = 0;
var CHROME = process.env.CHROME || 'google-chrome';
function chk(c, m) { n++; if (!c) { fails++; console.log('FAIL: ' + m); } }

var SIZES = { hqdefault: [480, 360], sddefault: [640, 480], maxresdefault: [1280, 720] };
var html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
var snap = JSON.parse(fs.readFileSync(path.join(root, 'tests/thumb-sizes.json'), 'utf8'));
var images = snap.images.map(function (i) { return Object.assign({}, i); });

if (bad === '1') html = html.replace('.v .th{background-image:var(--hq)}', '.v .th{background-image:var(--sd)}');
if (bad === '2') html = html.replace(/;--sd:url\(https:\/\/img\.youtube\.com\/vi\/[A-Za-z0-9_-]+\/sddefault\.jpg\)/, '');
if (bad === '3' && images[0]) images[0].status = 404;
if (bad === '4') html = html.replace('@media(min-width:480px){.feat .t{background-image:var(--mx,var(--sd))}}', '@media(min-width:480px){.feat .t{background-image:var(--sd)}}');

function refs(h) {
  var out = {}, re = /https:\/\/(?:img\.youtube\.com|i\.ytimg\.com)\/vi\/[A-Za-z0-9_-]+\/([a-z]+)\.jpg/g, m;
  while ((m = re.exec(h))) { out[m[0]] = m[1]; }
  return out;
}
var onPage = refs(html), byUrl = {};
images.forEach(function (i) { byUrl[i.url] = i; });

/* every image the page references is in the snapshot and answers 200, and the snapshot
   lists nothing the page dropped */
Object.keys(onPage).forEach(function (u) {
  var e = byUrl[u];
  chk(!!e, 'referenced image is in the snapshot: ' + u);
  if (e) chk(e.status === 200, 'referenced image answers 200: ' + u + ' (' + e.status + ')');
});
images.forEach(function (i) { chk(!!onPage[i.url], 'snapshot entry is still referenced: ' + i.url); });
/* a size name must match the pixels */
images.forEach(function (i) {
  var m = i.url.match(/\/([a-z]+)\.jpg$/), want = m && SIZES[m[1]];
  chk(!!want, 'known size name: ' + i.url);
  if (want) chk(i.width === want[0] && i.height === want[1], m[1] + ' measures ' + want.join('x') + ': ' + i.url + ' (' + i.width + 'x' + i.height + ')');
});

/* each card declares both sizes for the same video, and the featured card declares its
   two; the CSS picks one by rendered width */
var th = html.match(/<div class="th" role="img"[^>]*>/g) || [];
var ft = html.match(/<div class="t" role="img"[^>]*>/g) || [];
chk(th.length === 12, 'twelve video cards on the home page (found ' + th.length + ')');
chk(ft.length === 1, 'one featured card (found ' + ft.length + ')');
th.forEach(function (d, i) {
  var hq = (d.match(/--hq:url\(https:\/\/img\.youtube\.com\/vi\/([A-Za-z0-9_-]+)\/hqdefault\.jpg\)/) || [])[1];
  var sd = (d.match(/--sd:url\(https:\/\/img\.youtube\.com\/vi\/([A-Za-z0-9_-]+)\/sddefault\.jpg\)/) || [])[1];
  chk(!!hq, 'card ' + (i + 1) + ' declares hqdefault');
  chk(!!sd, 'card ' + (i + 1) + ' declares sddefault');
  if (hq && sd) chk(hq === sd, 'card ' + (i + 1) + ' declares both sizes for the same video');
  chk(d.indexOf('background-image') < 0, 'card ' + (i + 1) + ' lets the CSS choose the size');
});
ft.forEach(function (d) {
  var sd = (d.match(/--sd:url\(https:\/\/img\.youtube\.com\/vi\/([A-Za-z0-9_-]+)\/sddefault\.jpg\)/) || [])[1];
  var mx = (d.match(/--mx:url\(https:\/\/img\.youtube\.com\/vi\/([A-Za-z0-9_-]+)\/maxresdefault\.jpg\)/) || [])[1];
  chk(!!sd, 'featured card declares sddefault');
  chk(!!mx, 'featured card declares maxresdefault');
  if (sd && mx) chk(sd === mx, 'featured card declares both sizes for the same video');
  chk(d.indexOf('background-image') < 0, 'featured card lets the CSS choose the size');
});
chk(html.indexOf('.v .th{background-image:var(--hq)}') >= 0, 'cards start on hqdefault');
chk(html.indexOf('@media(min-width:880px){.v .th{background-image:var(--sd,var(--hq))}}') >= 0, 'cards move to sddefault from 880px, falling back to hqdefault');
chk(html.indexOf('.feat .t{background-image:var(--sd)}') >= 0, 'the featured card starts on sddefault');
chk(html.indexOf('@media(min-width:480px){.feat .t{background-image:var(--mx,var(--sd))}}') >= 0, 'the featured card moves to maxresdefault from 480px, falling back to sddefault');

/* A card that lost its larger size must still render: the fallback in the var() is
   what keeps it from showing an empty box. */
var noSd = html.replace(/;--sd:url\(https:\/\/img\.youtube\.com\/vi\/[A-Za-z0-9_-]+\/sddefault\.jpg\)/, '');
chk(noSd !== html, 'a card without its sddefault was produced for the fallback check');
var noMx = html.replace(/;--mx:url\(https:\/\/img\.youtube\.com\/vi\/[A-Za-z0-9_-]+\/maxresdefault\.jpg\)/, '');
chk(noMx.indexOf('background-image:var(--mx,var(--sd))') >= 0, 'the featured card falls back to sddefault when maxres is missing');

/* what the page actually applies at each width */
var PROBE = "<script>setTimeout(function(){var c=getComputedStyle(document.querySelector('.v .th')).backgroundImage,f=getComputedStyle(document.querySelector('.feat .t')).backgroundImage;" +
  "function k(s){var m=s.match(/\\/([a-z]+)\\.jpg/);return m?m[1]:'';}" +
  "parent.postMessage(JSON.stringify({w:window.innerWidth,card:k(c),feat:k(f)}),'*');},2000);</script>";
var MIME = { '.html': 'text/html; charset=utf-8', '.woff': 'font/woff', '.jpg': 'image/jpeg', '.png': 'image/png', '.txt': 'text/plain' };
var srv = http.createServer(function (q, res) {
  var u = q.url.split('?')[0], fm = u.match(/^\/__f\/(\d+)$/);
  if (fm) {
    res.writeHead(200, { 'content-type': MIME['.html'] });
    res.end('<!doctype html><body style="margin:0"><iframe src="/" style="border:0;width:' + fm[1] + 'px;height:1400px"></iframe><script>addEventListener("message",function(e){document.documentElement.setAttribute("data-probe",e.data);});</script></body>');
    return;
  }
  var rel = u === '/' ? 'index.html' : u.slice(1), full = path.join(root, rel);
  if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.writeHead(404); res.end(); return; }
  var body = rel === 'index.html' ? Buffer.from(html.replace('</body>', PROBE + '</body>')) : fs.readFileSync(full);
  res.writeHead(200, { 'content-type': MIME[path.extname(rel)] || 'application/octet-stream' });
  res.end(body);
});
function dump(url) {
  return new Promise(function (ok) {
    cp.execFile(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--window-size=1500,1500', '--virtual-time-budget=6000', '--user-data-dir=' + fs.mkdtempSync('/tmp/th-'), '--dump-dom', url], { maxBuffer: 20e6, timeout: 60000 }, function (e, out) { ok(String(out || '')); });
  });
}
srv.listen(0, '127.0.0.1', async function () {
  var port = srv.address().port;
  var want = { 390: { card: 'hqdefault', feat: 'sddefault' }, 1280: { card: 'sddefault', feat: 'maxresdefault' } };
  for (var w of [390, 1280]) {
    var d = await dump('http://127.0.0.1:' + port + '/__f/' + w), m = d.match(/data-probe="([^"]*)"/), r = null;
    try { r = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')); } catch (e) { }
    chk(!!r && r.w === w, w + 'px: probe ran at the real width' + (r ? ' (saw ' + r.w + ')' : ''));
    if (r) {
      chk(r.card === want[w].card, w + 'px: the cards load ' + want[w].card + ' (saw ' + r.card + ')');
      chk(r.feat === want[w].feat, w + 'px: the featured card loads ' + want[w].feat + ' (saw ' + r.feat + ')');
    }
  }
  srv.close();
  var bytes = images.filter(function (i) { return i.status === 200; }).reduce(function (a, i) { return a + i.bytes; }, 0);
  console.log('thumbs-test ' + (fails ? 'FAIL ' + fails + ' of ' + n : 'PASS ' + n + ' checks') +
    ' - ' + images.length + ' images declared, ' + Math.round(bytes / 1024) + ' KB if all were loaded');
  process.exit(fails ? 1 : 0);
});
