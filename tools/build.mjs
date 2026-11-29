#!/usr/bin/env node
// FITT3D build: joins src/ into the single index.html the app runs from.
//
//   node tools/build.mjs           build index.html
//   node tools/build.mjs --watch   rebuild on every change in src/
//   node tools/build.mjs --check   fail if index.html is not up to date with src/
//
// Directives (each on a line of its own in src/index.html or a markup file):
//   <!-- @include path -->        insert one file (path relative to src/)
//   <!-- @bundle path/_bundle.txt --> insert every file the list names, in order
//                                    (one path per line, relative to the list; # starts a comment)
// Inside any inserted text:
//   {{png:images/name.png}}       becomes a base64 data URI of that image
//
// Files are joined exactly as they are: no wrapping, no minifying. All app script files
// share one scope (the app's main IIFE), so the order in app/_bundle.txt matters.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'index.html');
const DIRECTIVE = /^<!-- @(include|bundle) (\S+) -->\n/gm;

const read = p => fs.readFileSync(p, 'utf8');

function inlineImages(text) {
  return text.replace(/\{\{png:([^}]+)\}\}/g, (_, rel) =>
    'data:image/png;base64,' + fs.readFileSync(path.join(SRC, rel)).toString('base64'));
}

function bundleList(listPath) {
  const dir = path.dirname(listPath);
  return read(listPath).split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#'))
    .map(rel => path.join(dir, rel));
}

function expand(text) {
  return text.replace(DIRECTIVE, (_, kind, rel) => {
    const p = path.join(SRC, rel);
    if (!fs.existsSync(p)) throw new Error(`missing ${kind} file: src/${rel}`);
    const files = kind === 'include' ? [p] : bundleList(p);
    return files.map(f => {
      if (!fs.existsSync(f)) throw new Error(`missing file in ${rel}: ${path.relative(ROOT, f)}`);
      const body = read(f);
      if (!body.endsWith('\n')) throw new Error(`${path.relative(ROOT, f)} must end with a newline`);
      return expand(body);
    }).join('');
  });
}

function build() {
  return inlineImages(expand(read(path.join(SRC, 'index.html'))));
}

const args = new Set(process.argv.slice(2));

if (args.has('--check')) {
  const fresh = build(), cur = fs.existsSync(OUT) ? read(OUT) : '';
  if (fresh !== cur) { console.error('index.html is out of date: run  node tools/build.mjs'); process.exit(1); }
  console.log('index.html is up to date');
} else {
  const once = () => {
    try {
      const html = build();
      fs.writeFileSync(OUT, html);
      console.log(`built index.html  ${(html.length / 1024).toFixed(0)} KB  ${new Date().toLocaleTimeString()}`);
    } catch (err) { console.error('build failed:', err.message); if (!args.has('--watch')) process.exit(1); }
  };
  once();
  if (args.has('--watch')) {
    let t = 0;
    fs.watch(SRC, { recursive: true }, () => { clearTimeout(t); t = setTimeout(once, 80); });
    console.log('watching src/ ...');
  }
}
