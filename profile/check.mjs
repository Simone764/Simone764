// Checks that every card is a valid SVG: parses it as XML (librsvg, via sharp)
// and saves a PNG of its resting state to profile/data/snapshots/ for a quick look.
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const cardsDir = path.join(here, 'cards');
const outDir = path.join(here, 'data', 'snapshots');
await mkdir(outDir, { recursive: true });

let bad = 0;
const files = (await readdir(cardsDir)).filter((f) => f.endsWith('.svg'));
for (const f of files) {
  const svg = await readFile(path.join(cardsDir, f), 'utf8');
  const problems = [];
  if (!svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')) problems.push('missing SVG namespace');
  if (/<script|on\w+=|href="http/i.test(svg)) problems.push('scripts, handlers or outside files are not allowed');
  if (!/<title>[^<]+<\/title>/.test(svg)) problems.push('no <title>');
  try {
    await sharp(Buffer.from(svg)).png().toFile(path.join(outDir, f.replace('.svg', '.png')));
  } catch (err) {
    problems.push('does not parse: ' + err.message.split('\n')[0]);
  }
  if (problems.length) {
    bad++;
    console.log(`✗ ${f}: ${problems.join('; ')}`);
  }
}
console.log(bad ? `${bad} of ${files.length} cards have problems.` : `All ${files.length} cards are valid SVG. Snapshots in profile/data/snapshots/`);
process.exit(bad ? 1 : 0);
