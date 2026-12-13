// Thornbanner Tactics - make.fun hand-in program (Node 22, standard library only).
// The game itself is the static site under game/ (open game/index.html in desktop
// Chrome; it plays offline with keyboard and mouse and loads nothing remotely).
// This program copies game/ and screenshots/ from beside this file into the
// output directory and writes dossier.json there with the vendored library,
// which is the summary the judge reads. Outside the grader's container,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//   MAKEFUN_OUTPUT_DIR=/tmp/tactics-out node main.ts
// Both runs must write identical bytes, so nothing here depends on the clock,
// randomness, or filesystem ordering beyond what buildDossier itself sorts.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: dossier text budget, at most 4 screenshots of 256 KiB,
// and the game tree limits that share the output entry budget.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntryTree(): void {
  // Fail loudly and early if the game entry page is missing, rather than
  // copying a broken tree and letting the dossier builder report it later.
  if (!existsSync(join(here, 'game', 'index.html'))) {
    console.error('main.ts: game/index.html is missing beside main.ts; nothing handed in.');
    process.exit(1);
  }
  mkdirSync(outDir, { recursive: true });
  cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  const shots = join(here, 'screenshots');
  if (existsSync(shots)) cpSync(shots, join(outDir, 'screenshots'), { recursive: true });
}

function writeDossier(): boolean {
  try {
    writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
    return true;
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    console.error('main.ts: check screenshots/ holds 3-4 images of at most 256 KiB and game/index.html exists.');
    process.exitCode = 1;
    return false;
  }
}

copyEntryTree();
if (writeDossier()) console.log('Thornbanner Tactics: game/, screenshots/ and dossier.json written.');
