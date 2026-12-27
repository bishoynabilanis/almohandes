#!/usr/bin/env node
/* The video cards on the home page and on the follow page are written from the
   channel's own Atom feed, so neither page can sit at an old date.

   The feed is public and needs no key and no quota:
     https://www.youtube.com/feeds/videos.xml?channel_id=UCTI-S-cSVeXYXo2gPYEs6xQ

   Run:
     node scripts/channel-videos.mjs           rewrite both card blocks + the snapshot
     node scripts/channel-videos.mjs --check   fetch the feed and say whether the
                                               committed cards still match it (exit 1 if not)

   Each card block sits between <!-- videos:start --> and <!-- videos:end -->; nothing
   outside those markers is touched. The home page's JSON-LD ItemList is rewritten from
   the same entries, because site-test.js requires it to mirror the cards exactly.

   tests/channel-videos.json records what the last run used, and tests/videos-test.js
   checks the two pages against it, so the test needs no network. */
'use strict';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHANNEL_ID = 'UCTI-S-cSVeXYXo2gPYEs6xQ';
const FEED = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + CHANNEL_ID;
const HOME = 'index.html';
const FOLLOW = 'follow/index.html';
const SNAPSHOT = 'tests/channel-videos.json';
const START = '<!-- videos:start -->';
const END = '<!-- videos:end -->';
/* The home page keeps its own count of cards: twelve, the number its ItemList and
   site-test.js are written against. */
const HOME_COUNT = 12;
/* The follow page renders six cards itself, from the channel stats feed; its script
   replaces this block and then renames the section. These six are what a reader without
   that script sees, so they are the same six - the newest the channel feed carries. */
const FOLLOW_COUNT = 6;

/* The one card on the home page that is not from the feed: the motion-graphic
   explainer, an older long video the page has always carried last. It stays where it
   is, with its own label instead of a date, so the block keeps the shape it has. */
const HOME_EXTRA = [{
  id: 'xdlNpc8Ezm0',
  title: 'المكنسة شفطها ضعيف؟',
  meta: 'شرح بالموشن جرافيك',
}];

function fail(msg) {
  console.error('channel-videos: ' + msg);
  process.exit(1);
}

function decodeXml(s) {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* Every <entry> in the feed, newest first, as the three fields a card shows:
   the video id, the channel's own title, and the date it was published. */
function parseFeed(xml) {
  const entries = [];
  const blocks = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  for (const block of blocks) {
    const id = (block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) || [])[1];
    const title = (block.match(/<title>([\s\S]*?)<\/title>/) || [])[1];
    const published = (block.match(/<published>([^<]+)<\/published>/) || [])[1];
    if (!id || !title || !published) continue;
    entries.push({
      id: id.trim(),
      title: decodeXml(title).trim(),
      published: published.trim(),
      date: published.trim().slice(0, 10),
    });
  }
  return entries;
}

function homeCard(e) {
  const t = escapeHtml(e.title);
  return (
    '<a class="v" href="https://www.youtube.com/shorts/' + e.id + '">' +
    '<div class="th" role="img" aria-label="صورة مصغّرة: ' + t + '" ' +
    'style="background-image:url(https://img.youtube.com/vi/' + e.id + '/hqdefault.jpg)"></div>' +
    '<div><h3>' + t + '</h3><p>' + (e.meta || e.date) + '</p></div></a>'
  );
}

function followCard(e) {
  const t = escapeHtml(e.title);
  return (
    '<a class="v" href="https://www.youtube.com/shorts/' + e.id + '" rel="noopener">' +
    '<div class="t" style="background-image:url(https://i.ytimg.com/vi/' + e.id + '/hqdefault.jpg)"></div>' +
    '<h3>' + t + '</h3><p>' + e.date + '</p></a>'
  );
}

/* Replace only what sits between the two markers. */
function spliceCards(html, cards, file) {
  const a = html.indexOf(START);
  const b = html.indexOf(END);
  if (a < 0 || b < 0 || b < a) fail(file + ': the ' + START + ' / ' + END + ' markers are missing');
  if (html.indexOf(START, a + 1) >= 0 || html.indexOf(END, b + 1) >= 0) fail(file + ': more than one marker pair');
  return html.slice(0, a + START.length) + '\n' + cards.join('\n') + '\n' + html.slice(b);
}

/* Walk a JSON object's text from its opening brace to its matching close, so only
   the ItemList node is replaced and every other byte of the JSON-LD stays put. */
function objectEnd(text, start) {
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

function updateItemList(html, entries, file) {
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (!m) fail(file + ': no JSON-LD block');
  const ld = m[1];
  const at = ld.indexOf('"@type":"ItemList"');
  if (at < 0) fail(file + ': no ItemList in the JSON-LD');
  const start = ld.lastIndexOf('{', at);
  const end = objectEnd(ld, start);
  if (start < 0 || end < 0) fail(file + ': the ItemList object does not close');
  const node = JSON.parse(ld.slice(start, end));
  node.numberOfItems = entries.length;
  node.itemListElement = entries.map((e, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: e.title,
    url: 'https://www.youtube.com/shorts/' + e.id,
  }));
  const next = JSON.stringify(node).replace(/<\//g, '<\\/');
  return html.slice(0, m.index) + m[0].replace(ld, ld.slice(0, start) + next + ld.slice(end)) + html.slice(m.index + m[0].length);
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function write(rel, text) {
  fs.writeFileSync(path.join(ROOT, rel), text);
}

async function fetchFeed() {
  const res = await fetch(FEED, { headers: { 'user-agent': 'almohandes-channel-videos/1' } });
  if (!res.ok) fail('the feed answered ' + res.status);
  const xml = await res.text();
  const entries = parseFeed(xml);
  if (entries.length < 1) fail('the feed carried no entries');
  for (const e of entries) {
    if (!/^[A-Za-z0-9_-]{11}$/.test(e.id)) fail('not a video id: ' + e.id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) fail('not a publish date: ' + e.published);
  }
  const seen = new Set();
  for (const e of entries) {
    if (seen.has(e.id)) fail('the feed repeats ' + e.id);
    seen.add(e.id);
  }
  return entries;
}

/* What the pages must show: the newest feed entries on the home page, then the page's
   own explainer card; the whole feed on the follow page. */
function expected(entries) {
  const fromFeed = Math.max(0, HOME_COUNT - HOME_EXTRA.length);
  return {
    home: entries.slice(0, Math.min(fromFeed, entries.length)).concat(HOME_EXTRA),
    follow: entries.slice(0, Math.min(FOLLOW_COUNT, entries.length)),
  };
}

/* Re-read the two pages and prove the cards on them are the entries that were asked
   for. A run that cannot show its own output is a failed run. */
function verify(entries) {
  const want = expected(entries);
  const cardRe = /<a class="v" href="https:\/\/www\.youtube\.com\/shorts\/([A-Za-z0-9_-]{11})"[^>]*>[\s\S]*?<h3>([^<]*)<\/h3><p>([^<]*)<\/p>/g;
  const readCards = (rel) => {
    const html = read(rel);
    const a = html.indexOf(START), b = html.indexOf(END);
    if (a < 0 || b < 0) fail(rel + ': no marker pair after writing');
    const cards = [];
    let m;
    cardRe.lastIndex = 0;
    const block = html.slice(a, b);
    while ((m = cardRe.exec(block))) cards.push({ id: m[1], title: decodeXml(m[2]), date: m[3] });
    return cards;
  };
  for (const [rel, list] of [[HOME, want.home], [FOLLOW, want.follow]]) {
    const cards = readCards(rel);
    if (cards.length !== list.length) fail(rel + ': wrote ' + cards.length + ' cards, expected ' + list.length);
    cards.forEach((c, i) => {
      if (c.id !== list[i].id) fail(rel + ': card ' + (i + 1) + ' links ' + c.id + ', expected ' + list[i].id);
      if (c.title !== list[i].title) fail(rel + ': card ' + (i + 1) + ' title is not the feed title');
      if (c.date !== (list[i].meta || list[i].date)) fail(rel + ': card ' + (i + 1) + ' date is not the feed date');
    });
  }
  return want;
}

async function main() {
  const check = process.argv.includes('--check');
  const entries = await fetchFeed();
  const want = expected(entries);

  if (check) {
    let snap = null;
    try {
      snap = JSON.parse(read(SNAPSHOT));
    } catch (e) {
      fail('no snapshot at ' + SNAPSHOT + ' - run node scripts/channel-videos.mjs first');
    }
    const before = JSON.stringify(snap.entries.map((e) => [e.id, e.title, e.published]));
    const now = JSON.stringify(entries.map((e) => [e.id, e.title, e.published]));
    if (before === now) {
      console.log('channel-videos: the pages match the feed (' + entries.length + ' entries)');
      return;
    }
    const old = new Map(snap.entries.map((e) => [e.id, e]));
    const fresh = entries.filter((e) => !old.has(e.id));
    const gone = snap.entries.filter((e) => !entries.some((n) => n.id === e.id));
    console.log('channel-videos: the feed has moved on since ' + snap.fetchedAt);
    if (fresh.length) console.log('  new in the feed: ' + fresh.map((e) => e.date + ' ' + e.title).join(' | '));
    if (gone.length) console.log('  no longer in the feed: ' + gone.map((e) => e.id).join(', '));
    console.log('  run node scripts/channel-videos.mjs to refresh the pages');
    process.exit(1);
  }

  const home = updateItemList(spliceCards(read(HOME), want.home.map(homeCard), HOME), want.home, HOME);
  const follow = spliceCards(read(FOLLOW), want.follow.map(followCard), FOLLOW);

  /* Write only when something a reader sees has changed. A run that finds the same
     entries must leave the tree exactly as it found it: rewriting the snapshot's
     fetchedAt alone would make an empty commit every time the schedule fired. */
  let before = null;
  try {
    before = JSON.parse(read(SNAPSHOT));
  } catch (e) {
    before = null;
  }
  const sameEntries = before && JSON.stringify(before.entries) === JSON.stringify(entries);
  const sameShape = before && before.homeCount === HOME_COUNT &&
    before.followCount === FOLLOW_COUNT && JSON.stringify(before.homeExtra) === JSON.stringify(HOME_EXTRA);
  const pagesSame = read(HOME) === home && read(FOLLOW) === follow;
  if (sameEntries && sameShape && pagesSame) {
    console.log('channel-videos: the feed has not moved (' + entries.length + ' entries, newest ' + entries[0].date + '); nothing written');
    return;
  }
  if (before && !sameEntries) {
    const had = new Set(before.entries.map((e) => e.id));
    const fresh = entries.filter((e) => !had.has(e.id));
    const gone = before.entries.filter((e) => !entries.some((n) => n.id === e.id));
    if (fresh.length) console.log('channel-videos: new in the feed: ' + fresh.map((e) => e.date + ' ' + e.title).join(' | '));
    if (gone.length) console.log('channel-videos: no longer in the feed: ' + gone.map((e) => e.id).join(', '));
  }

  write(HOME, home);
  write(FOLLOW, follow);
  write(SNAPSHOT, JSON.stringify({
    channelId: CHANNEL_ID,
    feed: FEED,
    fetchedAt: new Date().toISOString(),
    homeCount: HOME_COUNT,
    followCount: FOLLOW_COUNT,
    homeExtra: HOME_EXTRA,
    entries,
  }, null, 2) + '\n');

  const proved = verify(entries);
  console.log(
    'channel-videos: ' + entries.length + ' feed entries; home shows ' + proved.home.length +
    ' (' + proved.home[0].date + ' .. ' + proved.home[proved.home.length - 2].date + ' from the feed, then the explainer), ' +
    'follow shows ' + proved.follow.length + ' (' + proved.follow[0].date + ' .. ' + proved.follow[proved.follow.length - 1].date + ')'
  );
}

main().catch((e) => fail(e && e.message ? e.message : String(e)));
