/* The site's icon. Run: node tests/icons-test.js

   Every page declares the same two files, and both files are real: an SVG whose mark is
   a vector path (not text that renders in whatever font the viewer happens to have) and a
   180x180 PNG for the one place that ignores SVG. The site had neither, and its
   /favicon.ico answered 404.

   ICONS_BAD=1..4 must FAIL
     (1 a page that declares no icon, 2 an icon link that is not an absolute
      /almohandes/ path, 3 an SVG mark made of <text>, 4 a PNG that is not 180x180). */
'use strict';
var fs = require('fs'), path = require('path'), http = require('http');
var root = path.join(__dirname, '..'), bad = process.env.ICONS_BAD, fails = 0, n = 0;
function chk(c, m) { n++; if (!c) { fails++; console.log('FAIL: ' + m); } }

var PAGES = ['index.html', 'washer-not-draining/index.html', 'kettle-not-heating/index.html', 'follow/index.html', '404.html'];
var SVG = 'favicon.svg', PNG = 'apple-touch-icon.png';
var svg = fs.readFileSync(path.join(root, SVG), 'utf8');
var png = fs.readFileSync(path.join(root, PNG));
/* the controls change the files themselves, so the static checks below see them too */
if (bad === '3') svg = svg.replace(/<path d="[^"]*"[^>]*\/>/, '<text x="32" y="46">م</text>');
if (bad === '4') png = Buffer.concat([png.slice(0, 16), Buffer.from([0, 0, 0, 96]), png.slice(20)]);

/* ---- the files ---- */
chk(/^<svg[^>]*viewBox="0 0 64 64"/.test(svg), 'the icon is an SVG with a 64x64 viewBox');
chk(/<path d="M[^"]{40,}"/.test(svg), 'the mark is a vector path');
chk(svg.indexOf('<text') < 0, 'the mark is not text: it must not depend on the viewer\'s fonts');
chk(/<linearGradient/.test(svg), 'the icon keeps the site\'s gradient');
/* The mark must be the one the site already shows, not a new logo: its path is the
   header's own wrench, character for character. */
var markPath = (svg.match(/<path d="([^"]+)"/) || [])[1];
chk(!!markPath && fs.readFileSync(path.join(root, 'index.html'), 'utf8').indexOf(markPath) >= 0,
  'the icon draws the same mark as the header');
chk(!/href=|url\(\s*["']?https?:/.test(svg), 'the icon fetches nothing: every shape is inline');
chk((svg.match(/http/g) || []).length === (svg.match(/www\.w3\.org/g) || []).length, 'the only URLs in it are the SVG namespace declarations');
chk(svg.length < 4096, 'the icon is small enough to fetch on every page (' + svg.length + ' bytes)');
chk(png.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'the touch icon is a real PNG');
var w = png.readUInt32BE(16), h = png.readUInt32BE(20);
chk(w === 180 && h === 180, 'the touch icon is 180x180 (' + w + 'x' + h + ')');

/* ---- every page declares both, with an absolute path ---- */
PAGES.forEach(function (p) {
  var s = fs.readFileSync(path.join(root, p), 'utf8');
  if (bad === '1' && p === 'follow/index.html') s = s.replace(/<link rel="icon"[^>]*>/, '');
  if (bad === '2') s = s.replace('href="/almohandes/favicon.svg"', 'href="favicon.svg"');
  var icon = (s.match(/<link rel="icon" type="image\/svg\+xml" href="([^"]+)">/) || [])[1];
  var touch = (s.match(/<link rel="apple-touch-icon" href="([^"]+)">/) || [])[1];
  chk(!!icon, p + ': declares the SVG icon');
  chk(!!touch, p + ': declares the touch icon');
  if (icon) chk(icon === '/almohandes/' + SVG, p + ': the icon path is absolute and names the file (' + icon + ')');
  if (touch) chk(touch === '/almohandes/' + PNG, p + ': the touch icon path is absolute and names the file (' + touch + ')');
});

/* ---- served the way the host serves them ---- */
var files = {};
files['/almohandes/' + SVG] = svg;
files['/almohandes/' + PNG] = png;
var MIME = { '.svg': 'image/svg+xml', '.png': 'image/png', '.html': 'text/html; charset=utf-8' };
var srv = http.createServer(function (q, res) {
  var u = q.url.split('?')[0];
  if (files[u]) { res.writeHead(200, { 'content-type': MIME[path.extname(u)] }); res.end(files[u]); return; }
  var rel = u.replace(/^\/almohandes\/?/, ''), full = path.join(root, rel || 'index.html');
  if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(full)] || 'application/octet-stream' }); res.end(fs.readFileSync(full));
});
function get(url) {
  return new Promise(function (ok) {
    http.get(url, function (r) { var b = ''; r.setEncoding('utf8'); r.on('data', function (c) { b += c; }); r.on('end', function () { ok({ status: r.statusCode, body: b }); }); }).on('error', function () { ok({ status: 0, body: '' }); });
  });
}
srv.listen(0, '127.0.0.1', async function () {
  var base = 'http://127.0.0.1:' + srv.address().port;
  var a = await get(base + '/almohandes/' + SVG);
  chk(a.status === 200, 'the SVG answers 200 (' + a.status + ')');
  chk(a.body.indexOf('<svg') === 0, 'the SVG is served as markup');
  var b = await get(base + '/almohandes/' + PNG);
  chk(b.status === 200, 'the touch icon answers 200 (' + b.status + ')');
  srv.close();
  console.log('icons-test ' + (fails ? 'FAIL ' + fails + ' of ' + n : 'PASS ' + n + ' checks') +
    ' - svg ' + svg.length + ' bytes, png ' + png.length + ' bytes');
  process.exit(fails ? 1 : 0);
});
