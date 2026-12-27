/* almohandes 404 page. Run: node tests/notfound-test.js
   The page is what GitHub Pages serves (with a 404 status) for any path the site does
   not have, so it is checked as a page, not as a file: it must be Arabic RTL, say
   noindex, route back to the home page, both guides and the blog with absolute
   /almohandes/ paths that work at any depth, and it must not be listed in the sitemap.
   NF_BAD=1..5 must FAIL (1 relative asset path, 2 noindex gone, 3 a link dropped,
   4 text under 14px, 5 the server answering 200 instead of 404).
   Render: real headless Chrome at the exact widths (390, 768, 1280). */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process');
var root = path.join(__dirname, '..'), bad = process.env.NF_BAD, fails = 0, n = 0;
var CHROME = process.env.CHROME || 'google-chrome';
var LINKS = ['/almohandes/', '/almohandes/washer-not-draining/', '/almohandes/kettle-not-heating/', 'https://almohandes-eg.blogspot.com/'];
function chk(c, m) { n++; if (!c) { fails++; console.log('FAIL: ' + m); } }
function page() {
  var s = fs.readFileSync(path.join(root, '404.html'), 'utf8');
  if (bad === '1') { s = s.replace(/\/almohandes\/fonts\//g, 'fonts/'); }
  if (bad === '2') { s = s.replace('<meta name="robots" content="noindex,follow">', ''); }
  if (bad === '3') { s = s.replace('<li><a href="/almohandes/kettle-not-heating/">', '<li><a href="#">'); }
  if (bad === '4') { s = s.replace('.pg li a{display:flex;align-items:center;min-height:52px;padding:0 18px;border-radius:16px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--gold2);font-weight:800;font-size:1.05rem;text-decoration:none}', '.pg li a{display:flex;align-items:center;min-height:52px;padding:0 18px;border-radius:16px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--gold2);font-weight:800;font-size:.7rem;text-decoration:none}'); }
  return s;
}
var HTML = page();

/* ---- the page itself ---- */
chk(/^<!doctype html>/i.test(HTML), 'doctype present');
chk(/<html lang="ar" dir="rtl">/.test(HTML), 'Arabic RTL document');
chk(/<meta name="robots" content="noindex,follow">/.test(HTML), 'noindex on the error page');
chk(HTML.indexOf('<script') < 0, 'no scripts on the error page');
chk(HTML.indexOf('googletagmanager') < 0 && HTML.indexOf('gtag(') < 0 && HTML.indexOf('fbq(') < 0, 'no analytics or tracking tags');
chk(/<title>[^<]*المهندس[^<]*<\/title>/.test(HTML), 'title names the site');
LINKS.forEach(function (u) {
  chk(HTML.indexOf('href="' + u + '"') >= 0, 'link back: ' + u);
});
/* Absolute /almohandes/ paths only: the page is served at whatever depth the reader
   mistyped, so a relative asset or link would resolve against the wrong folder. */
var hrefs = (HTML.match(/href="([^"]+)"/g) || []).map(function (h) { return h.slice(6, -1); });
var assets = (HTML.match(/url\(([^)]+)\)/g) || []).map(function (h) { return h.slice(4, -1); });
var internal = hrefs.concat(assets).filter(function (u) { return u.charAt(0) === '/' || !/^[a-z]+:/i.test(u); });
chk(internal.length === 8, 'eight internal references (the logo, four links, two font files, the icon and the touch icon, nothing relative) - found ' + internal.length);
chk(internal.every(function (u) { return u.indexOf('/almohandes/') === 0; }), 'every internal reference is an absolute /almohandes/ path: ' + internal.filter(function (u) { return u.indexOf('/almohandes/') !== 0; }).join(','));
/* Every internal reference must exist on disk, resolved from the site root. */
internal.forEach(function (u) {
  var f = path.join(root, u.replace('/almohandes/', ''));
  if (/\/$/.test(u)) { f = path.join(f, 'index.html'); }
  chk(fs.existsSync(f), 'internal reference resolves: ' + u);
});
/* The sitemap is a list of pages readers should find; an error page is not one. */
var xml = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
chk(xml.indexOf('404') < 0, 'the sitemap does not list the 404 page');

/* ---- served the way GitHub Pages serves it ---- */
var PROBE = "<script>setTimeout(function(){var r={over:document.documentElement.scrollWidth>window.innerWidth,small:[],tap:[],cut:[],w:window.innerWidth,font:document.fonts.check('16px MK')};" +
  "document.querySelectorAll('body *').forEach(function(e){if(!e.children.length&&e.textContent.trim()&&e.closest('main,.sitebar,footer')){var f=parseFloat(getComputedStyle(e).fontSize);if(f<13.99){r.small.push(e.className+':'+f);}}});" +
  "document.querySelectorAll('a').forEach(function(e){var b=e.getBoundingClientRect();if(b.width&&b.height<43.5){r.tap.push((e.className||e.textContent.slice(0,12))+':'+Math.round(b.height));}});" +
  "document.querySelectorAll('h1,h2,p,li,.lead,.note').forEach(function(e){if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline'){r.cut.push(e.className+':'+e.textContent.slice(0,16));}});" +
  "parent.postMessage(JSON.stringify(r),'*');},2500);</script>";
var MIME = { '.html': 'text/html; charset=utf-8', '.woff': 'font/woff', '.txt': 'text/plain' };
var srv = http.createServer(function (q, res) {
  var u = q.url.split('?')[0];
  var fm = u.match(/^\/__f\/(\d+)$/);
  if (fm) { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end('<!doctype html><body style="margin:0"><iframe src="/__404__/" style="border:0;width:' + fm[1] + 'px;height:1200px"></iframe><script>addEventListener("message",function(e){document.documentElement.setAttribute("data-probe",e.data);});</script></body>'); return; }
  /* The site is published under /almohandes/, so that is where the local server puts
     it: the page's absolute paths must resolve exactly as they do live. */
  var rel = u.replace(/^\/almohandes\/?/, '');
  var full = path.join(root, rel);
  if (rel === '' || /\/$/.test(rel)) { full = path.join(full, 'index.html'); }
  if (u === '/__404__/' || bad === '5' && !fs.existsSync(full) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    /* GitHub Pages: the site's own 404.html, with a 404 status. NF_BAD=5 is the
       control for a host that answers 200 instead. */
    res.writeHead(bad === '5' ? 200 : 404, { 'content-type': MIME['.html'] });
    res.end(HTML.replace('</body>', PROBE + '</body>'));
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(full)] || 'application/octet-stream' }); res.end(fs.readFileSync(full));
});
function get(url) {
  return new Promise(function (ok) {
    http.get(url, function (r) { var b = ''; r.setEncoding('utf8'); r.on('data', function (c) { b += c; }); r.on('end', function () { ok({ status: r.statusCode, body: b }); }); }).on('error', function () { ok({ status: 0, body: '' }); });
  });
}
function dump(url) {
  return new Promise(function (ok) {
    cp.execFile(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--window-size=1500,1300', '--virtual-time-budget=6000', '--user-data-dir=' + fs.mkdtempSync('/tmp/nf-'), '--dump-dom', url], { maxBuffer: 20e6, timeout: 60000 }, function (e, out) { ok(String(out || '')); });
  });
}
srv.listen(0, '127.0.0.1', async function () {
  var port = srv.address().port, base = 'http://127.0.0.1:' + port, ws = [390, 768, 1280];
  var miss = await get(base + '/no-such-page-xyz/');
  chk(miss.status === 404, 'a missing path answers 404 (saw ' + miss.status + ')');
  chk(miss.body.indexOf('الصفحة مش موجودة') >= 0 || miss.body.indexOf('مش بيوصّل لصفحة') >= 0, 'a missing path serves the site 404 page');
  var own = await get(base + '/404.html');
  chk(own.status === 200, '404.html itself is served as a normal page (saw ' + own.status + ')');
  for (var i = 0; i < LINKS.length; i++) {
    if (LINKS[i].charAt(0) !== '/') continue;
    var r = await get(base + LINKS[i]);
    chk(r.status === 200, 'link resolves: ' + LINKS[i] + ' (saw ' + r.status + ')');
  }
  for (var j = 0; j < ws.length; j++) {
    var tag = ws[j] + 'px';
    var d = await dump(base + '/__f/' + ws[j]), m = d.match(/data-probe="([^"]*)"/), pr = null;
    try { pr = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')); } catch (e) { }
    chk(!!pr && pr.w === ws[j], tag + ': probe ran at the real width' + (pr ? ' (saw ' + pr.w + ')' : ''));
    if (pr) {
      chk(pr.font, tag + ': Kufi font loaded');
      chk(!pr.over, tag + ': no sideways scroll');
      chk(!pr.small.length, tag + ': text under 14px: ' + pr.small.slice(0, 3).join(','));
      chk(!pr.tap.length, tag + ': tap targets under 44px: ' + pr.tap.slice(0, 3).join(','));
      chk(!pr.cut.length, tag + ': cut-off text: ' + pr.cut.slice(0, 3).join(','));
    }
  }
  srv.close();
  console.log('notfound-test ' + (fails ? 'FAIL ' + fails + ' of ' + n : 'PASS ' + n + ' checks'));
  process.exit(fails ? 1 : 0);
});
