// Duskline GP — entrypoint for best-racing-game-20261202-2000.
//
// The game itself is the static site in game/ (plain HTML + ES modules, no
// libraries, no network requests). This program's only job is the handover:
// stage game/ and screenshots/ into the grader's output directory and ask the
// vendored make.fun library to summarise the entry as dossier.json, which is
// what the judge reads. Run it locally with MAKEFUN_OUTPUT_DIR set:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Outside the grader, /output is the destination. Node 22, stdlib only.
//
// Round-1 lesson (2026-12-03): the grader runs the program as user 65534
// with /bot read-only and /output a mount point it may not remove, so the
// entry must clear only the entries inside /output, never /output itself.

import { chmod, cp, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

// The scorer's caps for this competition (reference/gate.json): at most four
// screenshots of 256 KiB each, at most 993 game files totalling 48 MiB, no
// game path longer than 1000 bytes, and the dossier text itself capped.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

// A staged copy keeps its source's mode, so a file copied out of the
// read-only repository is 0444 and its directories 0555. Make an entry
// writable (recursively) before removing it.
async function makeWritable(path: string): Promise<void> {
  const info = await stat(path);
  if (info.isDirectory()) {
    await chmod(path, 0o755);
    for (const entry of await readdir(path)) {
      await makeWritable(join(path, entry));
    }
  } else {
    await chmod(path, 0o644);
  }
}

async function countFiles(dir: string): Promise<number> {
  let total = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    total += entry.isDirectory() ? await countFiles(path) : 1;
  }
  return total;
}

async function stage(): Promise<void> {
  // Start from a clean output directory so a stale file from an earlier run
  // can never leak into the entry. Clear only the entries inside it, never
  // the directory itself: in the grader /output is a mount point the program
  // may not remove (rm of /output fails EACCES and the run exits 1 — that is
  // what round 1 died on), and it starts empty. Staged copies keep their
  // source's read-only mode (0444), so make each entry writable before
  // removing it — otherwise a second run into the same output directory
  // cannot clear the first run's files.
  if (await pathExists(OUT)) {
    for (const entry of await readdir(OUT)) {
      await makeWritable(join(OUT, entry));
      await rm(join(OUT, entry), { recursive: true, force: true });
    }
  }
  await mkdir(join(OUT, 'game'), { recursive: true });
  await mkdir(join(OUT, 'screenshots'), { recursive: true });

  const gameDir = join(ROOT, 'game');
  const gameIndex = join(gameDir, 'index.html');
  if (!(await pathExists(gameIndex))) {
    throw new Error('game/index.html is missing — the page a browser opens, at the root of game/');
  }
  await cp(gameDir, join(OUT, 'game'), { recursive: true });

  const shotsDir = join(ROOT, 'screenshots');
  if (await pathExists(shotsDir)) {
    await cp(shotsDir, join(OUT, 'screenshots'), { recursive: true });
  }
  const shots = (await readdir(join(OUT, 'screenshots'))).filter((name) => !name.startsWith('.'));
  if (shots.length === 0) {
    throw new Error('screenshots/ holds no image — the first by name is the cover');
  }
  if (shots.length > (CAPS.screenshots?.max ?? 4)) {
    throw new Error(`screenshots/ has ${shots.length} images, the cap is ${CAPS.screenshots?.max ?? 4}`);
  }

  const gameFiles = await countFiles(join(OUT, 'game'));
  console.log(`staged ${gameFiles} game files and ${shots.length} screenshots into ${OUT}`);
}

async function handIn(): Promise<void> {
  await stage();
  let dossier: string;
  try {
    dossier = buildDossier(OUT, CAPS);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // buildDossier stops at the first refusal it meets; its own message names
    // the cap and the path, which is what a local run is for reading.
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
    return;
  }
  await writeFile(join(OUT, 'dossier.json'), dossier);
  const size = (await stat(join(OUT, 'dossier.json'))).size;
  console.log(`wrote dossier.json (${size} bytes)`);
}

await handIn();
