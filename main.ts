// main.ts — hands in EMBER CIRCUIT GP (Node 22, standard library only).
// The game is game/: static files (index.html + ES modules under game/src/) that play offline in a
// desktop browser with no library and no network request. This program copies game/ and
// screenshots/ next to it into the output directory and writes dossier.json there with the
// vendored make.fun library, exactly as the grader expects. It must write the same bytes on every run,
// so it only copies files and lets buildDossier serialise them.
//
// Locally: `node serve.ts` to play on http://localhost:8080, and
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// to build the hand-in (the grader's /output is replaced by MAKEFUN_OUTPUT_DIR).

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const repo = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: at most 4 screenshots of 256 KiB each, at most 993 entries and 48 MiB under
// game/, paths up to 1,000 bytes, and 160 KiB of source text in the dossier.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(repo, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repo, 'screenshots'))) cpSync(join(repo, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const line of explainRefusal(outDir)) console.error(`  ${line}`);
  process.exitCode = 1;
}

/** A short local diagnosis of the usual reasons buildDossier refuses an entry. */
function explainRefusal(dir: string): string[] {
  const notes: string[] = [];
  let entries = 0;
  let bytes = 0;
  const walk = (rel: string): void => {
    for (const e of readdirSync(join(dir, 'game', rel), { withFileTypes: true })) {
      const path = rel ? `${rel}/${e.name}` : e.name;
      entries++;
      if (e.isDirectory()) walk(path);
      else if (e.isFile()) bytes += lstatSync(join(dir, 'game', path)).size;
      else notes.push(`game/${path} is a link or special file`);
    }
  };
  if (existsSync(join(dir, 'game'))) walk('');
  if (entries > (caps.game_max_files ?? Infinity)) notes.push(`game/ has ${entries} entries (max ${caps.game_max_files})`);
  if (bytes > (caps.game_max_bytes ?? Infinity)) notes.push(`game/ holds ${bytes} bytes (max ${caps.game_max_bytes})`);
  const index = join(dir, 'game', 'index.html');
  if (!existsSync(index)) notes.push('game/index.html is missing');
  else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) notes.push(`game/index.html is over ${INDEX_HTML_MAX_BYTES} bytes`);
  const shots = existsSync(join(dir, 'screenshots')) ? readdirSync(join(dir, 'screenshots')).filter((n) => !n.startsWith('.')).sort() : [];
  if (shots.length < 1 || shots.length > (caps.screenshots?.max ?? 4)) notes.push(`screenshots/ holds ${shots.length} files (1 to ${caps.screenshots?.max} allowed, 3 or 4 expected)`);
  for (const name of shots) {
    const size = lstatSync(join(dir, 'screenshots', name)).size;
    if (size > (caps.screenshots?.max_bytes ?? Infinity)) notes.push(`screenshots/${name} is ${size} bytes (max ${caps.screenshots?.max_bytes})`);
  }
  return notes;
}
