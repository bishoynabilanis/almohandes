#!/usr/bin/env node
/* The home page's "مقالات ونصائح مكتوبة" block is written from the blog's own Atom
   feed, so the list cannot sit at an old date and every row carries the day it was
   published - which is what makes its "الأحدث فوق" claim checkable.

   The feed is public and needs no key:
     https://almohandes-eg.blogspot.com/feeds/posts/default?alt=atom&max-results=40

   Run:
     node scripts/blog-posts.mjs           rewrite the block + the snapshot
     node scripts/blog-posts.mjs --check   fetch and say whether the committed block
                                           still matches the feed (exit 1 if not)

   The block sits between <!-- blog:start --> and <!-- blog:end -->; nothing outside
   those markers is touched. A failed fetch exits non-zero and writes nothing: a block
   that claims "newest first" must never be rendered without its dates.

   tests/blog-posts.json records what the last run used, so tests/blog-posts-test.js
   can check the page without the network. */
'use strict';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FEED = 'https://almohandes-eg.blogspot.com/feeds/posts/default?alt=atom&max-results=40';
const PAGE = 'index.html';
const SNAPSHOT = 'tests/blog-posts.json';
const START = '<!-- blog:start -->';
const END = '<!-- blog:end -->';

const unescape = (s) => s
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

const escapeHtml = (s) => s
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function parseFeed(xml) {
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => m[1]);
  if (!entries.length) throw new Error('blog-posts: the feed carried no entries');
  const posts = [];
  for (const entry of entries) {
    const title = entry.match(/<title[^>]*>([\s\S]*?)<\/title>/);
    const link = entry.match(/<link\s+rel=['"]alternate['"][^>]*href=['"]([^'"]+)['"]/);
    const published = entry.match(/<published>(\d{4}-\d{2}-\d{2})/);
    if (!title || !link || !published) continue;
    posts.push({
      url: link[1],
      title: unescape(title[1].trim()),
      date: published[1],
    });
  }
  if (!posts.length) throw new Error('blog-posts: no entry carried a title, link and date');
  posts.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
  return posts;
}

function renderRows(posts) {
  return posts
    .map((p) => `<li><a href="${escapeHtml(p.url)}">${escapeHtml(p.title)}<span class="d">${p.date}</span></a></li>`)
    .join('');
}

function readPage() {
  return fs.readFileSync(path.join(ROOT, PAGE), 'utf8');
}

function blockOf(page) {
  const start = page.indexOf(START);
  const end = page.indexOf(END);
  if (start < 0 || end < 0 || end < start) throw new Error(`blog-posts: markers missing in ${PAGE}`);
  return page.slice(start + START.length, end).trim();
}

async function fetchPosts() {
  const res = await fetch(FEED, { headers: { 'user-agent': 'almohandes-site-builder' } });
  if (!res.ok) throw new Error(`blog-posts: the feed answered ${res.status} ${res.statusText}`);
  return parseFeed(await res.text());
}

async function main() {
  const check = process.argv.includes('--check');
  const posts = await fetchPosts();
  const rows = renderRows(posts);

  if (check) {
    const committed = blockOf(readPage());
    if (committed !== rows) {
      console.error('blog-posts: the committed block does not match the feed; run node scripts/blog-posts.mjs');
      process.exit(1);
    }
    console.log(`blog-posts: ok (${posts.length} row(s), newest ${posts[0].date})`);
    return;
  }

  const page = readPage();
  const start = page.indexOf(START);
  const end = page.indexOf(END);
  if (start < 0 || end < 0) throw new Error(`blog-posts: markers missing in ${PAGE}`);
  const next = page.slice(0, start + START.length) + rows + page.slice(end);
  fs.writeFileSync(path.join(ROOT, PAGE), next);
  fs.writeFileSync(path.join(ROOT, SNAPSHOT), JSON.stringify({ feed: FEED, posts }, null, 1) + '\n');
  console.log(`blog-posts: ${posts.length} row(s) written, newest ${posts[0].date}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
