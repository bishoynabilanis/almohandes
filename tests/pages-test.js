/* almohandes inner pages (washer, kettle). Run: node tests/pages-test.js
   PAGES_BAD=1..11 must FAIL (1 a safety word changed, 2 canonical gone, 3 tiny text, 4 small tap target, 5 low contrast, 6 broken font path, 7 a share title that disagrees with og:title, 8 the Facebook link back on a share URL,
   9 the body font no longer preloaded, 10 the og:video tag gone, 11 og:video:secure_url on a different host).
   Content check: the visible article text and the head above the first <style> (title, description, canonical, og/robots, JSON-LD) must equal the pre-redesign pages (hashes in tests/pages-fixture.json).
   Render: real headless Chrome in an iframe at the exact width (390, 768, 1280). */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
var root = path.join(__dirname, '..'), bad = process.env.PAGES_BAD, fails = 0, n = 0;
var CHROME = process.env.CHROME || 'google-chrome', fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'pages-fixture.json'), 'utf8'));
var PAGES = ['washer-not-draining', 'kettle-not-heating'];
var VIDEO = { 'washer-not-draining': 'nOTtHZrgjL4', 'kettle-not-heating': '1Fuf-yl8mB4' };
function chk(c, m) { n++; if (!c) { fails++; console.log('FAIL: ' + m); } }
function sha(s) { return crypto.createHash('sha1').update(s).digest('hex'); }
function page(p) {
  var s = fs.readFileSync(path.join(root, p, 'index.html'), 'utf8');
  if (bad === '1') { s = s.replace('افصل', 'سيب'); }
  if (bad === '2') { s = s.replace('<link rel="canonical"', '<link rel="x"'); }
  if (bad === '3') { s = s.replace('.note{color:var(--mut);', '.note{font-size:11px;color:var(--mut);'); }
  if (bad === '4') { s = s.replace('a.back{display:inline-flex;align-items:center;min-height:44px', 'a.back{display:inline-flex;align-items:center;min-height:28px'); }
  if (bad === '5') { s = s.replace('--mut:#a79f92', '--mut:#4a4540'); }
  if (bad === '6') { s = s.replace('../fonts/kufi-regular.woff', '../fonts/nope.woff'); }
  if (bad === '7') { s = s.replace('<meta name="twitter:title" content="', '<meta name="twitter:title" content="X'); }
  if (bad === '8') { s = s.replace(/https:\/\/www\.facebook\.com\/BishoyNabilEng/g, 'https://www.facebook.com/share/1G97dGe5D9/'); }
  if (bad === '9') { s = s.replace('<link rel="preload" as="font" type="font/woff" href="/almohandes/fonts/kufi-regular.woff" crossorigin>', ''); }
  if (bad === '10') { s = s.replace(/<meta property="og:video" content="[^"]*">/, ''); }
  if (bad === '11') { s = s.replace(/<meta property="og:video:secure_url" content="https:\/\/www\.youtube\.com/, '<meta property="og:video:secure_url" content="https://www.youtube-nocookie.com'); }
  return s;
}
/* A page's fixture may name blocks that were added on purpose after the hash was
   taken ("ignore": ["video"]). Only those blocks are removed before hashing, so
   every other change to the head or the article text still fails the check.
   Both exclusions are structural and tied to the page's own video id: the JSON-LD
   object is located by its own braces and must name this page's /embed/<id>, so
   another graph entry - before or after it - is never swallowed, and the section
   match refuses to run past a nested <section>. */
function stripVideoEntry(h, vid) {
  var m = h.match(new RegExp('\\{[^{}]*"@type":\\s*"VideoObject"[^{}]*/embed/' + vid + '"[^{}]*\\}'));
  if (!m) return h;
  var before = h.slice(0, m.index).replace(/,\s*$/, '');
  return before + h.slice(m.index + m[0].length);
}
function stripOgImage(h, url) {
  var tag = '<meta property="og:image" content="' + url + '">', i = h.indexOf(tag);
  if (i < 0) return h;
  return h.slice(0, i) + h.slice(i + tag.length);
}
/* The share tags are declared from the page's own og values, so they are stripped
   before the head hash: the hash still proves every other head byte is untouched,
   and the checks below prove the twitter tags equal the og ones. */
/* The share video tags are declared from the page's own video id, so they are stripped
   before the head hash for the same reason as og:image: the hash still proves every other
   head byte is untouched, and the checks below prove the tags name this page's video. */
function stripVideo(h) {
  return h.replace(/<meta property="og:video(?::[a-z_]+)?" content="[^"]*">/g, '');
}
function stripTwitter(h) {
  return h.replace(/<meta name="twitter:[^"]*" content="[^"]*">/g, '');
}
/* The icon links are declared on every page and are covered by tests/icons-test.js;
   they are stripped here so the head hash keeps describing everything else. */
function stripIcons(h) {
  return h.replace(/<link rel="icon"[^>]*>|<link rel="apple-touch-icon"[^>]*>|<link rel="alternate"[^>]*>|<link rel="preload"[^>]*>/g, '');
}
function normalize(h, p) {
  var ig = fx[p].ignore || [];
  if (ig.indexOf('video') >= 0) {
    h = h.replace(/<section class="pg" id="video">(?:(?!<section)[\s\S])*?<\/section>/, '');
    h = stripVideoEntry(h, VIDEO[p]);
  }
  if (fx[p].ogImage) h = stripOgImage(h, fx[p].ogImage);
  h = stripVideo(h);
  h = stripTwitter(h);
  h = stripIcons(h);
  return h;
}
function lum(h) { var c = [1, 3, 5].map(function (i) { var v = parseInt(h.substr(i, 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
function cr(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
var HTML = {};
PAGES.forEach(function (p) {
  var h = HTML[p] = page(p), hn = normalize(h, p);
  var pre = hn.split('<style>')[0].replace('content="#0b0a10"', 'content="@@"');
  /* The hash covers the head up to the first <style> - the title, the description, the
     canonical, og/robots and the JSON-LD - not the stylesheet below it, and not the
     twitter tags or the page's own og:image, which are stripped above. */
  var main = hn.split('<main>')[1].split('</main>')[0];
  var mainHash = sha(main.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  /* PAGES_FIXTURE_UPDATE=1 records the current hashes instead of comparing them, for the
     times a head change is meant to land (a date added to the JSON-LD). Run it, read the
     diff of tests/pages-fixture.json, and commit that with the page change it belongs to. */
  if (process.env.PAGES_FIXTURE_UPDATE === '1') {
    fx[p].head = sha(pre);
    fx[p].main = mainHash;
    fs.writeFileSync(path.join(__dirname, 'pages-fixture.json'), JSON.stringify(fx, null, 2) + '\n');
    console.log('recorded ' + p + ': head ' + fx[p].head.slice(0, 8) + ', text ' + mainHash.slice(0, 8));
  }
  chk(process.env.PAGES_FIXTURE_UPDATE === '1' || sha(pre) === fx[p].head, p + ': head above the first <style> unchanged');
  chk(process.env.PAGES_FIXTURE_UPDATE === '1' || mainHash === fx[p].main, p + ': article text unchanged');
  chk(h.indexOf('<link rel="canonical" href="https://bishoynabilanis.github.io/almohandes/' + p + '/">') >= 0, p + ': canonical');
  /* The follow page is linked from the page's bottom block, outside <main>: the link
     must be there, and it must stay out of the article so the text hash above keeps
     describing the same article (idea 255). */
  chk(h.indexOf('<a href="../follow/">تابع جديد الأعطال والحلول</a>') >= 0, p + ': links to the follow page');
  chk((hn.split('</main>')[1] || '').indexOf('href="../follow/"') >= 0, p + ': the follow link sits outside <main>');
  var vid = VIDEO[p];
  chk(h.indexOf('id="video"') >= 0 && h.indexOf('https://www.youtube.com/embed/' + vid) >= 0, p + ': the fault video is embedded (' + vid + ')');
  var vo = (h.match(/\{[^{}]*"@type":\s*"VideoObject"[^{}]*\}/) || [''])[0];
  chk(vo.indexOf('"embedUrl"') >= 0 && vo.indexOf('/embed/' + vid) >= 0, p + ': VideoObject names the same video');
  if (fx[p].videoLink) chk(h.indexOf('href="https://www.youtube.com/watch?v=' + vid + '"') >= 0, p + ': direct link to the same video');
  if (fx[p].ogImage) chk(h.indexOf('<meta property="og:image" content="' + fx[p].ogImage + '">') >= 0, p + ': share image is the page video, and only once');
  chk(h.indexOf('<meta property="og:video" content="https://www.youtube.com/embed/' + vid + '">') >= 0, p + ': share video is the page video');
  chk(h.indexOf('<meta property="og:video:secure_url" content="https://www.youtube.com/embed/' + vid + '">') >= 0, p + ': secure share video is the same host and the same video');
  chk(h.indexOf('<meta property="og:video:type" content="text/html">') >= 0, p + ': share video type declared');
  chk(/<meta property="og:video:width" content="1280"><meta property="og:video:height" content="720">/.test(h), p + ': share video size declared');
  chk(h.indexOf('<meta name="twitter:card" content="summary_large_image">') >= 0, p + ': share card type declared');
  ['title', 'description', 'image'].forEach(function (k) {
    var tw = (h.match(new RegExp('<meta name="twitter:' + k + '" content="([^"]*)">')) || [])[1];
    var ogv = (h.match(new RegExp('<meta property="og:' + k + '" content="([^"]*)">')) || [])[1];
    chk(!!tw && !!ogv && tw === ogv, p + ': twitter:' + k + ' equals og:' + k);
  });
  chk(/class="pg stop"/.test(h) && /(اوقف|وقّف)/.test(h), p + ': stop-and-call-a-technician section present');
  chk(!/(<form|<input|<textarea|contenteditable)/i.test(h), p + ': no free-text input');
  chk(!/(دقيق|ساع|ضمان|مضمون)/.test(main.replace(/<[^>]+>/g, ' ')), p + ': no time promise or guarantee words');
  chk(h.indexOf('href="../"') >= 0 && h.indexOf('sub_confirmation=1') >= 0 && (h.match(/rel="noopener me"/g) || []).length === 6, p + ': home link, subscribe bar, six follow links');
  chk(h.indexOf('<link rel="preload" as="font" type="font/woff" href="/almohandes/fonts/kufi-regular.woff" crossorigin>') >= 0, p + ': the body font is preloaded');
  chk(h.indexOf('href="https://www.facebook.com/BishoyNabilEng"') >= 0 && h.indexOf('facebook.com/share/') < 0, p + ': the Facebook link is the page address');
  (h.match(/url\((?!["']?(?:data|https?):)[^)]+\)/g) || []).forEach(function (u) { var f = u.replace(/^url\(["']?|["']?\)$/g, ''); chk(fs.existsSync(path.join(root, p, f)), p + ': local file exists ' + f); });
  function v(name) { var m = h.match(new RegExp('--' + name + ':(#[0-9a-fA-F]{6})')); return m ? m[1] : '#000000'; }
  [['ink', v('bg')], ['ink', '#17161b'], ['mut', v('bg')], ['mut', '#17161b'], ['gold2', v('bg')], ['warn', '#241a1c']].forEach(function (q) { chk(cr(v(q[0]), q[1]) >= 4.5, p + ': contrast ' + q[0] + ' on ' + q[1] + ' = ' + cr(v(q[0]), q[1]).toFixed(1)); });
});
chk(cr('#1b1206', '#c8954a') >= 4.5, 'dark text on gold bar >= 4.5');
var PROBE = "<script>setTimeout(function(){var r={over:document.documentElement.scrollWidth>window.innerWidth,small:[],tap:[],cut:[],w:window.innerWidth,font:document.fonts.check('16px MK')};" +
  "document.querySelectorAll('body *').forEach(function(e){if(!e.children.length&&e.textContent.trim()&&e.closest('main,.sitebar,footer,.bar,header,.follow')){var f=parseFloat(getComputedStyle(e).fontSize);if(f<13.99){r.small.push(e.className+':'+f);}}});" +
  "document.querySelectorAll('a').forEach(function(e){var b=e.getBoundingClientRect();if(b.width&&b.height<43.5){r.tap.push((e.className||e.textContent.slice(0,12))+':'+Math.round(b.height));}});" +
  "document.querySelectorAll('h1,h2,p,li,.btn,.follow a').forEach(function(e){if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline'){r.cut.push(e.className+':'+e.textContent.slice(0,16));}});" +
  "parent.postMessage(JSON.stringify(r),'*');},2500);</script>";
var MIME = { '.html': 'text/html; charset=utf-8', '.woff': 'font/woff', '.txt': 'text/plain' };
var srv = http.createServer(function (q, res) {
  var u = q.url.split('?')[0], fm = u.match(/^\/__f\/(\d+)\/(.+)$/);
  if (fm) { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end('<!doctype html><body style="margin:0"><iframe src="/' + fm[2] + '/" style="border:0;width:' + fm[1] + 'px;height:1800px"></iframe><script>addEventListener("message",function(e){document.documentElement.setAttribute("data-probe",e.data);});</script></body>'); return; }
  var pm = u.match(/^\/([a-z-]+)\/$/);
  if (pm && HTML[pm[1]]) { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end(HTML[pm[1]].replace('</body>', PROBE + '</body>')); return; }
  var full = path.join(root, u.slice(1));
  if (u.indexOf('..') >= 0 || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    /* GitHub Pages serves the site's own 404.html, with a 404 status, for any path it
       does not have; the local server has to behave the same or the page is never
       exercised. Never for /404.html itself, which is served as a normal file. */
    res.writeHead(404, { 'content-type': MIME['.html'] }); res.end(fs.readFileSync(path.join(root, '404.html'))); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(u)] || 'application/octet-stream' }); res.end(fs.readFileSync(full));
});
function dump(url) {
  return new Promise(function (ok) {
    cp.execFile(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--window-size=1500,1900', '--virtual-time-budget=6000', '--user-data-dir=' + fs.mkdtempSync('/tmp/pt-'), '--dump-dom', url], { maxBuffer: 20e6, timeout: 60000 }, function (e, out) { ok(String(out || '')); });
  });
}
srv.listen(0, '127.0.0.1', async function () {
  var port = srv.address().port, ws = [390, 768, 1280];
  for (var a = 0; a < PAGES.length; a++) for (var i = 0; i < ws.length; i++) {
    var tag = PAGES[a] + ' ' + ws[i] + 'px';
    var d = await dump('http://127.0.0.1:' + port + '/__f/' + ws[i] + '/' + PAGES[a]), m = d.match(/data-probe="([^"]*)"/), r = null;
    try { r = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')); } catch (e) { }
    chk(!!r && r.w === ws[i], tag + ': probe ran at the real width' + (r ? ' (saw ' + r.w + ')' : ''));
    if (r) {
      chk(r.font, tag + ': Kufi font loaded');
      chk(!r.over, tag + ': no sideways scroll');
      chk(!r.small.length, tag + ': text under 14px: ' + r.small.slice(0, 3).join(','));
      chk(!r.tap.length, tag + ': tap targets under 44px: ' + r.tap.slice(0, 3).join(','));
      chk(!r.cut.length, tag + ': cut-off text: ' + r.cut.slice(0, 3).join(','));
    }
  }
  srv.close();
  console.log('pages-test ' + (fails ? 'FAIL ' + fails + ' of ' + n : 'PASS ' + n + ' checks'));
  process.exit(fails ? 1 : 0);
});
