/* almohandes home checks. Run: node tests/site-test.js
   SITE_BAD=1..8 must FAIL (1 canonical gone, 2 a link dropped, 3 time promise added, 4 tiny text, 5 small tap target, 6 low contrast, 7 a guarantee with an attached preposition, 8 a share title that disagrees with og:title,
   9 a share image that disagrees with og:image, 10 the Facebook page link back to a share URL,
   11 the body font no longer preloaded).
   Static checks first (SEO, links, content rules, local files, contrast), then a real headless Chrome render at 390, 768 and 1280. */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process');
var root = path.join(__dirname, '..'), bad = process.env.SITE_BAD, fails = 0, n = 0;
var CHROME = process.env.CHROME || 'google-chrome';
function chk(c, m) { n++; if (!c) { fails++; console.log('FAIL: ' + m); } }
function page() {
  var s = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  if (bad === '1') { s = s.replace('<link rel="canonical"', '<link rel="x"'); }
  if (bad === '2') { s = s.replace('href="kettle-not-heating/"', 'href="#"'); }
  if (bad === '3') { s = s.replace('الأمثلة توضيحية', 'هنصلحه في ٣٠ دقيقة'); }
  if (bad === '4') { s = s.replace('.sub{color:var(--mut);', '.sub{font-size:11px;color:var(--mut);'); }
  if (bad === '5') { s = s.replace('.chips a{min-height:44px', '.chips a{min-height:30px'); }
  if (bad === '6') { s = s.replace('--mut:#a79f92', '--mut:#4a4540'); }
  if (bad === '7') { s = s.replace('الأمثلة توضيحية', 'بضمان سنة كاملة'); }
  if (bad === '8') { s = s.replace('<meta name="twitter:title" content="', '<meta name="twitter:title" content="X'); }
  if (bad === '9') { s = s.replace('<meta name="twitter:image" content="https://img.youtube.com/vi/xdlNpc8Ezm0/maxresdefault.jpg">', '<meta name="twitter:image" content="https://img.youtube.com/vi/xdlNpc8Ezm0/hqdefault.jpg">'); }
  if (bad === '10') { s = s.replace(/https:\/\/www\.facebook\.com\/BishoyNabilEng/g, 'https://www.facebook.com/share/1G97dGe5D9/'); }
  if (bad === '11') { s = s.replace('<link rel="preload" as="font" type="font/woff" href="/almohandes/fonts/kufi-regular.woff" crossorigin>', ''); }
  return s;
}
var html = page();
/* SEO and existing links must survive the redesign */
['<link rel="canonical" href="https://bishoynabilanis.github.io/almohandes/">', '<meta property="og:url" content="https://bishoynabilanis.github.io/almohandes/">',
 '<meta name="description" content="المهندس: كل شروحات الأعطال في مكان واحد. أسباب ممكنة للغسالة والكاتل والخلاط والميكروويف وأجهزة البيت الصغيرة، وإيه اللي تفحصه من برّه ومتى تكلم فني متخصص."', '<meta name="robots" content="index,follow', '<title>المهندس | شرح أعطال الأجهزة المنزلية والإلكترونيات الصغيرة وطرق فحصها</title>',
 '<meta property="og:image"', '<html lang="ar" dir="rtl">', 'name="viewport"'].forEach(function (t) { chk(html.indexOf(t) >= 0, 'seo piece kept: ' + t.slice(0, 50)); });
var ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/); var g = null;
try { g = JSON.parse(ld[1])['@graph']; } catch (e) { }
chk(g && g.some(function (x) { return x['@type'] === 'Organization'; }), 'JSON-LD parses with the Organization');
chk(g && g.filter(function (x) { return x['@type'] === 'VideoObject'; }).length === 0, 'JSON-LD: no VideoObject on a page with no embedded player');
var list = (g || []).filter(function (x) { return x['@type'] === 'ItemList'; })[0];
/* The ItemList must mirror the video cards the page actually shows: every card link
   once, in the page's order, with the card's own title. */
var vidsBlock = (html.match(/<div class="vids">([\s\S]*?)\n<\/div>/) || [])[1] || '';
var cards = [];
vidsBlock.replace(/<a class="v" href="([^"]+)">[\s\S]*?<h3>([^<]+)<\/h3>/g, function (_, url, title) {
  cards.push({ url: url, title: title.trim() });
  return '';
});
chk(cards.length === 12, 'home shows 12 video cards (found ' + cards.length + ')');
var items = (list && list.itemListElement) || [];
chk(list && list.numberOfItems === cards.length && items.length === cards.length, 'JSON-LD: numberOfItems and itemListElement match the 12 cards');
chk(items.length === cards.length && items.every(function (e, i) {
  return e['@type'] === 'ListItem' && e.position === i + 1 && e.name === cards[i].title && e.url === cards[i].url;
}), 'JSON-LD: every ItemList entry is the card at the same position, same title and url');
var seen = {};
items.forEach(function (e) { seen[e.url] = (seen[e.url] || 0) + 1; });
chk(Object.keys(seen).length === cards.length && Object.keys(seen).every(function (u) { return seen[u] === 1; }), 'JSON-LD: every card link appears exactly once');
['https://www.youtube.com/@BishoyNabil-Eng', 'https://www.facebook.com/BishoyNabilEng', 'https://www.tiktok.com/@bishoy.nabil80', 'https://www.instagram.com/almohandes.homecare/', 'https://www.pinterest.com/bishoyn023/', 'https://almohandes-eg.blogspot.com/',
 'https://www.youtube.com/watch?v=xdlNpc8Ezm0', 'washer-not-draining/', 'kettle-not-heating/'].forEach(function (u) { chk(html.indexOf('href="' + u) >= 0, 'link kept: ' + u); });
/* The video cards are no longer written by hand: scripts/channel-videos.mjs fills them
   from the channel feed, so the kettle and washer videos stopped being cards here the
   day the feed's newest twelve did not include them. Their guide pages, and the videos
   on them, are still linked above. tests/videos-test.js proves the cards match the feed. */
chk(html.indexOf('sub_confirmation=1') >= 0, 'subscribe bar link kept');
/* The body font is fetched before layout instead of after it: one preload, the regular
   face only, so the bold one never competes with the first paint. */
chk(html.indexOf('<link rel="preload" as="font" type="font/woff" href="/almohandes/fonts/kufi-regular.woff" crossorigin>') >= 0, 'the body font is preloaded');
chk((html.match(/rel="preload"/g) || []).length === 1, 'exactly one preload on the page');
chk(html.indexOf('kufi-bold.woff" crossorigin>') < 0, 'the bold face is not preloaded');
/* The Facebook link is the page itself, not a share URL that redirects to it with
   tracking parameters. The same address is what the entity declaration names. */
chk(html.indexOf('facebook.com/share/') < 0, 'no Facebook share link on the page');
chk(html.indexOf('href="https://www.facebook.com/BishoyNabilEng"') >= 0, 'the Facebook link is the page address');
chk(/"sameAs":\[[^\]]*"https:\/\/www\.facebook\.com\/BishoyNabilEng"/.test(html), 'sameAs names the Facebook page, not a share link');
chk(html.indexOf('<meta name="twitter:card" content="summary_large_image">') >= 0, 'share card type declared');
['title', 'description', 'image'].forEach(function (k) {
  var tw = (html.match(new RegExp('<meta name="twitter:' + k + '" content="([^"]*)">')) || [])[1];
  var ogv = (html.match(new RegExp('<meta property="og:' + k + '" content="([^"]*)">')) || [])[1];
  chk(!!tw && !!ogv && tw === ogv, 'twitter:' + k + ' equals og:' + k);
});
var follow = (html.match(/rel="noopener me"/g) || []).length; chk(follow === 6, 'six follow links with rel=me (found ' + follow + ')');
/* content rules */
var text = html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
chk(text.indexOf('الأمثلة توضيحية') >= 0 && text.indexOf('مش توثيق لحالة إصلاح فعلية') >= 0, 'illustrative-examples line present');
chk(text.indexOf('من برّه') >= 0 && text.indexOf('للفني المؤهل') >= 0, 'external-checks and qualified-technician wording present');
/* Whole words only. A substring test turned the AI-assistance line in the footer -
   "اتجهّزوا بمساعدة الذكاء الاصطناعي" - into a time promise, because "ساع" sits inside
   "بمساعدة", so this check rang on every run and stopped meaning anything. The stem is
   matched at the start of a word with its common inflections, which still catches
   "دقيقة" and "ساعة" but not a word that merely contains those letters. */
var TIME_WORD = /^(?:و|ف|ب|ل|ك)?(?:ال)?(?:دقيق|دقائق|ساع(?!د)|ساعات|ثوان|ثاني|ضمان|مضمون|فور(?:ا|ي|ية|يا)?$)/;
/* Harakat and tatweel are removed first: the standard spelling of "فورًا" carries the
   tanwin, and keeping it inside the word would hide the very promise this looks for.
   The prefix group covers the attached و/ف/ب/ل/ك, so "بضمان" and "بالضمان" are caught
   the way the old substring check caught them. */
var timeHits = text.replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/\s+/g, ' ')
  .split(/[^\p{L}\p{M}]+/u).filter(function (w) { return TIME_WORD.test(w); });
chk(!timeHits.length, 'no time promise or guarantee words: ' + timeHits.slice(0, 3).join(','));
chk(!/(<form|<input|<textarea|contenteditable)/i.test(html), 'no free-text input');
chk(!/https?:\/\/(?!bishoynabilanis|www\.(youtube|facebook|tiktok|instagram|pinterest)\.com|youtube\.com|img\.youtube\.com|almohandes-eg\.blogspot\.com|wa\.me|schema\.org|www\.w3\.org)/.test(html.replace(/xmlns='[^']*'/g, '')), 'no unexpected external host');
/* local files exist */
(html.match(/url\((?!["']?(?:data|https?):)[^)]+\)/g) || []).forEach(function (u) { var f = u.replace(/^url\(["']?|["']?\)$/g, ''); chk(fs.existsSync(path.join(root, f)), 'local file exists: ' + f); });
/* contrast: declared colour pairs, 4.5:1 for text */
function lum(h) { var c = [1, 3, 5].map(function (i) { var v = parseInt(h.substr(i, 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
function cr(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
function v(name) { var m = html.match(new RegExp('--' + name + ':(#[0-9a-fA-F]{6})')); return m ? m[1] : '#000000'; }
var bg = v('bg'), card = '#17161b', tint = '#27221d';
[['ink', bg], ['ink', card], ['mut', bg], ['mut', card], ['gold2', bg], ['gold2', tint], ['gold', bg]].forEach(function (p) { chk(cr(v(p[0]), p[1]) >= 4.5, 'contrast ' + p[0] + ' on ' + p[1] + ' = ' + cr(v(p[0]), p[1]).toFixed(1)); });
chk(cr('#1b1206', '#c8954a') >= 4.5 && cr('#1b1206', '#f3dca8') >= 4.5, 'dark text on gold buttons >= 4.5');
/* render */
var PROBE = "<script>setTimeout(function(){var r={over:document.documentElement.scrollWidth>window.innerWidth,small:[],tap:[],cut:[],w:window.innerWidth};" +
  "document.querySelectorAll('body *').forEach(function(e){if(!e.children.length&&e.textContent.trim()&&e.closest('main,.top,footer,.bar')){var f=parseFloat(getComputedStyle(e).fontSize);if(f<13.99){r.small.push(e.className+':'+f);}}});" +
  "document.querySelectorAll('a').forEach(function(e){var b=e.getBoundingClientRect();if(b.width&&e.className.indexOf('logo')<0&&(b.height<43.5)){r.tap.push((e.className||e.textContent.slice(0,12))+':'+Math.round(b.width)+'x'+Math.round(b.height));}});" +
  "document.querySelectorAll('h1,h2,h3,p,span,b,.btn,.chips a').forEach(function(e){if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline'){r.cut.push(e.className+':'+e.textContent.slice(0,16));}});" +
  "parent.postMessage(JSON.stringify(r),'*');},2500);</script>";
var MIME = { '.html': 'text/html; charset=utf-8', '.woff': 'font/woff', '.txt': 'text/plain' };
var srv = http.createServer(function (q, res) {
  var u = q.url.split('?')[0]; if (u === '/') { u = '/index.html'; }
  var fm = u.match(/^\/__f\/(\d+)$/);
  if (fm) { res.writeHead(200, { 'content-type': MIME['.html'] }); res.end('<!doctype html><body style="margin:0"><iframe src="/" style="border:0;width:' + fm[1] + 'px;height:1800px"></iframe><script>addEventListener("message",function(e){document.documentElement.setAttribute("data-probe",e.data);});</script></body>'); return; }
  var full = path.join(root, u.slice(1));
  if (u.indexOf('..') >= 0 || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    /* GitHub Pages serves the site's own 404.html, with a 404 status, for any path it
       does not have; the local server has to behave the same or the page is never
       exercised. Never for /404.html itself, which is served as a normal file. */
    res.writeHead(404, { 'content-type': MIME['.html'] }); res.end(fs.readFileSync(path.join(root, '404.html'))); return; }
  var body = u === '/index.html' ? Buffer.from(html.replace('</body>', PROBE + '</body>')) : fs.readFileSync(full);
  res.writeHead(200, { 'content-type': MIME[path.extname(u)] || 'application/octet-stream' }); res.end(body);
});
function dump(url, w) {
  return new Promise(function (ok) {
    cp.execFile(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--window-size=1500,1900', '--virtual-time-budget=6000', '--user-data-dir=' + fs.mkdtempSync('/tmp/st-'), '--dump-dom', url], { maxBuffer: 20e6, timeout: 60000 }, function (e, out) { ok(String(out || '')); });
  });
}
srv.listen(0, '127.0.0.1', async function () {
  var port = srv.address().port, ws = [390, 768, 1280];
  for (var i = 0; i < ws.length; i++) {
    var d = await dump('http://127.0.0.1:' + port + '/__f/' + ws[i], ws[i]), m = d.match(/data-probe="([^"]*)"/), r = null;
    try { r = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')); } catch (e) { }
    chk(!!r && r.w === ws[i], ws[i] + 'px probe ran at the real width' + (r ? ' (saw ' + r.w + ')' : ''));
    if (r) {
      chk(!r.over, ws[i] + 'px no sideways scroll');
      chk(!r.small.length, ws[i] + 'px text under 14px: ' + r.small.slice(0, 3).join(','));
      chk(!r.tap.length, ws[i] + 'px tap targets under 44px high: ' + r.tap.slice(0, 3).join(','));
      chk(!r.cut.length, ws[i] + 'px cut-off text: ' + r.cut.slice(0, 3).join(','));
    }
  }
  srv.close();
  console.log('site-test ' + (fails ? 'FAIL ' + fails + ' of ' + n : 'PASS ' + n + ' checks'));
  process.exit(fails ? 1 : 0);
});
