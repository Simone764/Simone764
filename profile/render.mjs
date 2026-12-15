// Draws every card twice (light and dark) into profile/cards/ and writes README.md.
import { mkdir, readFile, readdir, rm, writeFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { avatarGrid } from './lib/avatar.mjs';
import { loadData } from './lib/data.mjs';
import {
  makeThemes, headerCard, aboutCard, stackCard, statsCard, languagesCard, streakCard,
  projectsHeadingCard, projectCard, linkCard, linkHandle, footerCard,
} from './lib/cards.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const cardsDir = path.join(here, 'cards');

const cfg = JSON.parse(await readFile(path.join(here, 'config.json'), 'utf8'));
const data = await loadData(path.join(here, 'data', 'github.json'), cfg.username);
const themes = makeThemes(cfg.colors);

const photo = path.join(here, cfg.photo?.file ?? 'avatar.jpg');
let grid;
try {
  await access(photo);
  grid = await avatarGrid(photo, { crop: cfg.photo?.crop ?? null, tolerance: cfg.photo?.backgroundTolerance ?? 30 });
} catch (err) {
  console.warn(`No usable photo at ${path.relative(root, photo)} (${err.code ?? err.message}); the header shows an empty grid.`);
  grid = Array.from({ length: 1600 }, (_, i) => ({ r: Math.floor(i / 40), c: i % 40, bg: true, level: null }));
}

const links = Object.entries(cfg.links).filter(([, v]) => v);
const projects = cfg.projects.slice(0, 4);
const linkLayout = links.length <= 2 ? { width: '49%', px: 630 } : links.length === 3 ? { width: '32%', px: 410 } : { width: '23%', px: 300 };
const href = (kind, v) => (kind === 'email' && !v.startsWith('mailto:') ? 'mailto:' + v : v);

// Every card, in README order. `width` is the share of the README it takes.
const cards = [
  { id: 'header', width: '100%', make: (t) => headerCard(t, cfg, grid), alt: `${cfg.name} — ${cfg.role} — ${cfg.location}` },
  ...(cfg.about.length
    ? [{ id: 'about', width: '100%', make: (t) => aboutCard(t, cfg), alt: 'About me, as a git log: ' + cfg.about.map((a) => `${a.message} (${a.when})`).join('; ') }]
    : []),
  { id: 'stack', width: '100%', make: (t) => stackCard(t, cfg), alt: 'My stack: ' + cfg.stack.map((s) => s.name ?? s).join(', ') },
  { id: 'stats', width: '49%', row: 'pair1', make: (t) => statsCard(t, data), alt: statsAlt() },
  { id: 'languages', width: '49%', row: 'pair1', make: (t) => languagesCard(t, data), alt: 'Languages I write, by share of code' + (data.sample ? ' (sample data)' : '') },
  { id: 'streak', width: '100%', make: (t) => streakCard(t, data), alt: streakAlt() },
  ...(projects.length ? [{ id: 'projects', width: '100%', make: (t) => projectsHeadingCard(t, cfg), alt: 'Projects' }] : []),
  // Projects sit in pairs; an odd one out takes the full width.
  ...projects.map((p, i) => {
    const alone = i === projects.length - 1 && projects.length % 2 === 1;
    return {
      id: `project-${i + 1}`, width: alone ? '100%' : '49%', row: alone ? undefined : `proj${Math.floor(i / 2)}`, link: p.link,
      make: (t) => projectCard(t, p, i, alone ? 1280 : 630), alt: `${p.name}: ${p.description}`,
    };
  }),
  // Link buttons share one row: wider when there are fewer of them.
  ...links.map(([kind, v], i) => ({
    id: `link-${kind}`, width: linkLayout.width, row: 'links', link: href(kind, v),
    make: (t) => linkCard(t, kind, v, i, linkLayout.px), alt: `${kind[0].toUpperCase() + kind.slice(1)}: ${linkHandle(kind, v)}`,
  })),
  { id: 'footer', width: '100%', make: (t) => footerCard(t, cfg), alt: 'git push origin main — Everything up-to-date' },
];

function statsAlt() {
  const s = data.stats;
  return `GitHub stats: ${s.commits} commits, ${s.pullRequests} pull requests, ${s.issues} issues, ${s.stars} stars, ${s.repos} repos` + (data.sample ? ' (sample data)' : '');
}
function streakAlt() {
  const { current, longest } = data.streaks;
  return `Contribution graph: current streak ${current.length} days, longest streak ${longest.length} days` + (data.sample ? ' (sample data)' : '');
}

// Draw. Clear old files first so removed cards don't linger.
await rm(cardsDir, { recursive: true, force: true });
await mkdir(cardsDir, { recursive: true });
for (const card of cards) {
  for (const mode of ['light', 'dark']) {
    await writeFile(path.join(cardsDir, `${card.id}-${mode}.svg`), await card.make(themes[mode]));
  }
}

// README: <picture> switches light/dark; a link wraps the clickable cards.
const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const picture = (c) => {
  const pic =
    `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${c.id}-dark.svg">` +
    `<img src="profile/cards/${c.id}-light.svg" width="${c.width}" alt="${attr(c.alt)}"></picture>`;
  return c.link ? `<a href="${attr(c.link)}">${pic}</a>` : pic;
};
const blocks = [];
for (let i = 0; i < cards.length; i++) {
  const c = cards[i];
  if (!c.row) {
    blocks.push(`<p align="center">\n${picture(c)}\n</p>`);
    continue;
  }
  const group = [];
  while (i < cards.length && cards[i].row === c.row) group.push(cards[i++]);
  i--;
  blocks.push(`<p align="center">\n${group.map(picture).join('\n')}\n</p>`);
}
const readme = `<!-- Generated by profile/render.mjs. Edit profile/config.json instead. -->\n\n${blocks.join('\n\n')}\n`;
await writeFile(path.join(root, 'README.md'), readme);

const files = (await readdir(cardsDir)).length;
console.log(`Rendered ${files} cards (${data.sample ? 'sample data' : 'GitHub data from ' + data.fetchedAt}) and README.md`);
