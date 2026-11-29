#!/usr/bin/env node
// Builds the Rust core (core/) to WebAssembly and puts it where the app loads it.
//   node tools/build-core.mjs
// Needs Rust (https://rustup.rs) with the wasm target:  rustup target add wasm32-unknown-unknown
// Writes assets/core/fitt3d_core.wasm and the packed copy assets/core/fitt3d_core.wasm.txt
// (zlib + base64, the app's fallback for hosts that only serve text files).

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORE = path.join(ROOT, 'core');
const OUT = path.join(ROOT, 'assets', 'core');

try {
  execFileSync('cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown'], { cwd: CORE, stdio: 'inherit' });
} catch (err) {
  console.error('\ncargo build failed. Is Rust installed, with: rustup target add wasm32-unknown-unknown ?');
  process.exit(1);
}
const wasm = fs.readFileSync(path.join(CORE, 'target', 'wasm32-unknown-unknown', 'release', 'fitt3d_core.wasm'));
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'fitt3d_core.wasm'), wasm);
fs.writeFileSync(path.join(OUT, 'fitt3d_core.wasm.txt'), zlib.deflateSync(wasm, { level: 9 }).toString('base64'));
console.log(`assets/core/fitt3d_core.wasm  ${(wasm.length / 1024).toFixed(1)} KB`);
