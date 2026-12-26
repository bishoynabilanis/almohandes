/* almohandes sitemap checks. Run: node tests/sitemap-test.js
   Every page that embeds a YouTube video must declare it in sitemap.xml, and every
   video entry must point back at the page that embeds it. Fields come from the
   page's own VideoObject, so a sitemap entry can never drift from the page. */
'use strict';
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), fails = 0, n = 0;
function chk(c, m) { n++; if (!c) { fails++; console.log('FAIL: ' + m); } }
var xml = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');

chk(xml.indexOf('xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"') >= 0, 'video sitemap namespace declared');
chk((xml.match(/<url>/g) || []).length === (xml.match(/<\/url>/g) || []).length, 'every <url> is closed');

var blocks = xml.match(/<url>[\s\S]*?<\/url>/g) || [];
var entries = {};
blocks.forEach(function (b) {
  var loc = (b.match(/<loc>([^<]+)<\/loc>/) || [])[1];
  if (!loc) return;
  var v = b.match(/<video:video>([\s\S]*?)<\/video:video>/);
  entries[loc] = v ? v[1] : null;
});
chk(Object.keys(entries).length === blocks.length, 'every <url> has a <loc>');

function pageFile(loc) {
  var rel = loc.replace('https://bishoynabilanis.github.io/almohandes/', '');
  return path.join(root, rel, 'index.html');
}
function field(block, name) {
  var m = block.match(new RegExp('<' + name + '>([\\s\\S]*?)</' + name + '>'));
  return m ? m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"') : '';
}

Object.keys(entries).forEach(function (loc) {
  var file = pageFile(loc);
  chk(fs.existsSync(file), loc + ': page exists');
  if (!fs.existsSync(file)) return;
  var html = fs.readFileSync(file, 'utf8');
  var emb = (html.match(/<iframe[^>]+src="https:\/\/www\.youtube\.com\/embed\/([A-Za-z0-9_-]{11})"/) || [])[1] || '';
  var vo = (html.match(/\{[^{}]*"@type":\s*"VideoObject"[^{}]*\}/) || [''])[0];
  var block = entries[loc];
  if (!emb) { chk(!block, loc + ': no video entry without an embedded video'); return; }
  chk(!!block, loc + ': embedded video declared in sitemap');
  if (!block) return;
  chk(field(block, 'video:player_loc') === 'https://www.youtube.com/embed/' + emb, loc + ': player_loc is the embedded video');
  chk(vo.indexOf('/embed/' + emb + '"') >= 0, loc + ': page VideoObject names the embedded video');
  ['name', 'description', 'thumbnailUrl'].forEach(function (k) {
    var val = (vo.match(new RegExp('"' + k + '":\\s*"([^"]*)"')) || [])[1] || '';
    chk(val !== '', loc + ': page VideoObject has ' + k);
  });
  chk(field(block, 'video:title') !== '' && field(block, 'video:description') !== '' && field(block, 'video:thumbnail_loc') !== '', loc + ': entry carries title, description and thumbnail');
});

// the two fault pages are the ones with a public embedded video today
['washer-not-draining', 'kettle-not-heating'].forEach(function (p) {
  var loc = 'https://bishoynabilanis.github.io/almohandes/' + p + '/';
  chk(!!entries[loc], p + ': listed in the sitemap with a video entry');
});

console.log('sitemap-test ' + (fails ? 'FAIL ' + fails + ' of ' + n : 'PASS ' + n + ' checks'));
process.exit(fails ? 1 : 0);
