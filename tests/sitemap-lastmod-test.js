/* Does the sitemap tell the truth about when each page changed?
   Run: node tests/sitemap-lastmod-test.js

   The sitemap's lastmod is the date of the page's last change, and the only record of
   that change here is the commit that made it. Every page on this site is hand-written
   and so is the sitemap, so the two drift apart the moment a page is edited and its
   date is not: the home page changed on 27 December while the sitemap still said
   6 December, and the washer guide said 28 November after a December change.

   This reads each <loc>, finds the file it points at, and compares the date in the
   sitemap with the committer date of that file's last commit - the day the change
   landed on the site, which is what lastmod describes, not the day it was written.
   It needs the repository's history, so a shallow clone must fetch it first
   (actions/checkout with fetch-depth: 0).

   The two repair guides also show that date to the reader, because advice about a
   machine is only as useful as it is current. The visible line must be the same day
   as the sitemap and the commit, so the three cannot drift apart.

   LASTMOD_BAD=1..4 must FAIL
     (1 a date older than the last change, 2 a date newer than the last change,
      3 a page listed without a lastmod, 4 a visible review date that is not the
      sitemap date). */
'use strict';
var fs = require('fs'), path = require('path'), cp = require('child_process');
var root = path.join(__dirname, '..'), bad = process.env.LASTMOD_BAD, fails = 0, n = 0;
var BASE = 'https://bishoynabilanis.github.io/almohandes/';
function chk(c, m) { n++; if (!c) { fails++; console.log('FAIL: ' + m); } }

var xml = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
var urls = [];
xml.replace(/<url>([\s\S]*?)<\/url>/g, function (_, block) {
  var loc = (block.match(/<loc>([^<]+)<\/loc>/) || [])[1];
  var lm = (block.match(/<lastmod>([^<]+)<\/lastmod>/) || [])[1];
  if (loc) urls.push({ loc: loc, lastmod: lm || null });
  return '';
});

chk(urls.length > 0, 'the sitemap lists pages (' + urls.length + ')');
chk(urls.every(function (u) { return u.loc.indexOf(BASE) === 0; }), 'every loc is on this site');

/* The day the last commit that changed a file landed: its committer date. */
function lastChange(file) {
  try {
    return cp.execFileSync('git', ['log', '-1', '--format=%cd', '--date=short', '--', file],
      { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch (e) {
    return '';
  }
}

/* Today in the site's own timezone. The dates here are Dubai dates - the sitemap, the
   guides and git's committer date are all local - so comparing them with a UTC "today"
   marked every date between midnight and 04:00 Dubai as being in the future. */
var today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date());
urls.forEach(function (u, i) {
  var rel = u.loc.slice(BASE.length).replace(/\/$/, '');
  var file = rel ? rel + '/index.html' : 'index.html';
  var exists = fs.existsSync(path.join(root, file));
  chk(exists, u.loc + ': the page exists (' + file + ')');
  if (!exists) return;
  chk(!!u.lastmod, u.loc + ': has a lastmod');
  if (!u.lastmod) return;
  chk(/^\d{4}-\d{2}-\d{2}$/.test(u.lastmod), u.loc + ': lastmod is a date (' + u.lastmod + ')');
  chk(u.lastmod <= today, u.loc + ': lastmod is not in the future (' + u.lastmod + ')');
  var real = lastChange(file);
  chk(!!real, u.loc + ': git knows when ' + file + ' last changed');
  var want = real;
  if (bad === '1' && i === 0) want = '2026-01-01';
  if (bad === '2' && i === 0) want = '2026-12-31';
  if (bad === '3' && i === 1) want = '';
  chk(u.lastmod === want, u.loc + ': lastmod ' + u.lastmod + ' is the day ' + file + ' last changed (' + real + ')');
});

/* The reader sees the same date the sitemap and git agree on. */
var REVISED = ['washer-not-draining', 'kettle-not-heating'];
REVISED.forEach(function (p) {
  var file = p + '/index.html', body = fs.readFileSync(path.join(root, file), 'utf8');
  var m = body.match(/<p class="rev">[^<]*<time datetime="(\d{4}-\d{2}-\d{2})"/);
  chk(!!m, p + ': the page tells the reader when it was last reviewed');
  if (!m) return;
  var shown = m[1];
  if (bad === '4' && p === REVISED[0]) shown = '2026-01-01';
  var entry = urls.filter(function (x) { return x.loc === BASE + p + '/'; })[0];
  chk(!!entry, p + ': is listed in the sitemap');
  if (entry) chk(shown === entry.lastmod, p + ': the visible review date is the sitemap lastmod (' + shown + ' vs ' + entry.lastmod + ')');
  var real = lastChange(file);
  chk(!!real && shown === real, p + ': the visible review date is the day the page last changed (' + shown + ' vs ' + real + ')');
});

console.log('sitemap-lastmod-test ' + (fails ? 'FAIL ' + fails + ' of ' + n : 'PASS ' + n + ' checks'));
process.exit(fails ? 1 : 0);
