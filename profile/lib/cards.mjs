// The nine cards. Each function returns an SVG string for one colour mode.
import { createHash } from 'node:crypto';
import { Card, charW, clip, mix, r2, ramp, seeded, wrap } from './svg.mjs';
import { pixelText } from './pixel-font.mjs';
import { logo } from './icons.mjs';

// ---------- theme ----------
export function makeThemes(colors) {
  const out = {};
  for (const mode of ['light', 'dark']) {
    const c = colors[mode];
    const sq = c.squares; // empty .. full, 5 shades
    out[mode] = {
      mode,
      card: c.card,
      border: c.border,
      text: c.text,
      muted: c.muted,
      sq,
      face: ramp(sq.slice(1), 7), // 7 face shades, weakest .. strongest
      accent: sq[3],
      strong: sq[4],
      tile: mix(c.card, sq[0], 0.7),
      lang:
        mode === 'light'
          ? [sq[4], sq[3], sq[2], mix(sq[2], sq[1], 0.55), mix(c.muted, c.card, 0.25), mix(c.muted, c.card, 0.6)]
          : [sq[4], sq[3], sq[2], sq[1], mix(c.muted, c.card, 0.2), mix(c.muted, c.card, 0.6)],
    };
  }
  return out;
}

const fmt = (n) => (n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'k' : n.toLocaleString('en-US'));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fdate = (iso, year = true) => {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00Z');
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}${year ? ', ' + d.getUTCFullYear() : ''}`;
};
const range = (a, b) => {
  if (!a) return '';
  if (a === b) return fdate(a);
  const sameYear = a.slice(0, 4) === b.slice(0, 4);
  return `${fdate(a, !sameYear)} – ${fdate(b)}`;
};

// A reusable empty square: <use href="#e" x y/> keeps big grids small.
function emptyDef(c, sq, rx, fill, id = 'e') {
  c.defs.push(`<rect id="${id}" width="${sq}" height="${sq}" rx="${rx}" fill="${fill}"/>`);
  return (x, y) => `<use href="#${id}" x="${r2(x)}" y="${r2(y)}"/>`;
}
const POP = { hidden: 'opacity:0;transform:scale(.2)', over: 'opacity:1;transform:scale(1.22)', shown: 'opacity:1;transform:scale(1)' };
const RISE = { hidden: 'opacity:0;transform:translateY(10px)', shown: 'opacity:1;transform:translateY(0)' };

// ---------- 1. header ----------
export async function headerCard(t, cfg, grid) {
  const T = 12;
  const c = new Card({ w: 1280, h: 420, theme: t, T, label: `${cfg.name} — ${cfg.role} — ${cfg.location}` });
  c.frame();

  // Left: the photo as a 40x40 grid of squares.
  const n = Math.sqrt(grid.length);
  const ax = 40, ay = 40, cell = 340 / n, sq = cell * 0.84, rx = sq * 0.22;
  const empty = emptyDef(c, r2(sq), r2(rx), t.sq[0]);
  const face = c.appear('face', { at: 0.15, dur: 0.4, out: 10.3, ...POP });
  const base = [], lit = [];
  for (const g of grid) {
    const x = ax + g.c * cell, y = ay + g.r * cell;
    base.push(empty(x, y));
    if (g.bg) continue;
    // Light mode: dark parts of the photo get the strongest shade. Dark mode: the bright parts.
    const shade = t.mode === 'light' ? t.face[6 - g.level] : t.face[g.level];
    lit.push(
      `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(sq)}" height="${r2(sq)}" rx="${r2(rx)}" fill="${shade}" class="a ${face} ${c.d((g.r + g.c) * 0.018)}"/>`
    );
  }
  c.add(`<g>${base.join('')}</g>`, `<g>${lit.join('')}</g>`);

  // Right: the name in a 5x7 pixel font on a contribution graph.
  const { cells, width } = pixelText(cfg.name);
  const cols = Math.max(width + 4, 27), rows = 9;
  const areaX = 430, areaW = 1280 - areaX - 44;
  const nc = Math.min(26, Math.floor(areaW / cols)), nsq = nc * 0.82, nrx = nsq * 0.2;
  const gx = areaX, gy = 54;
  const on = new Set(cells.map((p) => `${p.col + 2},${p.row + 1}`));
  const rnd = seeded('header:' + cfg.name);
  const emptyN = emptyDef(c, r2(nsq), r2(nrx), t.sq[0], 'en');
  const rndCls = c.anim('rnd', [
    [0, 'opacity:1'], [1.0, 'opacity:1'], [1.35, 'opacity:0'], [10.55, 'opacity:0'], [11.1, 'opacity:1'], [T, 'opacity:1'],
  ]);
  const litCls = c.appear('name', { at: 1.05, dur: 0.35, out: 10.4, ...POP });
  const gBase = [], gRnd = [], gLit = [], mask = [];
  for (let col = 0; col < cols; col++) {
    for (let row = 0; row < rows; row++) {
      const x = gx + col * nc, y = gy + row * nc;
      const box = `x="${r2(x)}" y="${r2(y)}" width="${r2(nsq)}" height="${r2(nsq)}" rx="${r2(nrx)}"`;
      gBase.push(emptyN(x, y));
      const v = rnd();
      const lvl = v < 0.42 ? 0 : v < 0.67 ? 1 : v < 0.84 ? 2 : v < 0.95 ? 3 : 4;
      const delay = c.d(col * 0.045);
      // The random graph is only there while the name is building: hidden at rest.
      if (lvl) gRnd.push(`<rect ${box} fill="${t.sq[lvl]}" opacity="0" class="${rndCls} ${delay}"/>`);
      if (on.has(`${col},${row}`)) {
        gLit.push(`<rect ${box} fill="${t.accent}" class="a ${litCls} ${delay}"/>`);
        mask.push(`<rect ${box} fill="#fff"/>`);
      }
    }
  }
  const gw = cols * nc, gh = rows * nc;
  c.defs.push(
    `<mask id="nm">${mask.join('')}</mask>`,
    `<linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`
  );
  const travel = gw + 260;
  const sweep = c.anim(
    'sweep',
    [
      [0, 'opacity:0;transform:translateX(0)'], [3.7, 'opacity:0;transform:translateX(0)'],
      [3.75, 'opacity:1;transform:translateX(0)'], [5.1, `opacity:1;transform:translateX(${travel}px)`],
      [5.15, `opacity:0;transform:translateX(${travel}px)`], [T, `opacity:0;transform:translateX(${travel}px)`],
    ],
    'soft'
  );
  c.add(
    `<g>${gBase.join('')}</g>`,
    `<g>${gRnd.join('')}</g>`,
    `<g>${gLit.join('')}</g>`,
    `<g mask="url(#nm)"><rect x="${gx - 230}" y="${gy}" width="200" height="${r2(gh)}" fill="url(#sw)" opacity="0" class="${sweep}"/></g>`
  );

  // Role and location underneath.
  const txt = c.appear('txt', { at: 2.5, dur: 0.5, out: 10.4, ...RISE });
  const roleSize = Math.min(26, Math.floor(areaW / (cfg.role.length * 0.6)));
  const ry = gy + gh + 54;
  const pin = `<path transform="translate(${gx} ${ry + 22}) scale(.9)" d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" fill="none" stroke="${t.accent}" stroke-width="2" stroke-linejoin="round"/>`;
  c.add(
    `<g class="a ${txt}">`,
    c.text(gx, ry, cfg.role, { size: roleSize, weight: 700 }),
    pin,
    c.text(gx + 30, ry + 41, cfg.location, { size: 19, fill: t.muted }),
    `</g>`
  );
  return c.render();
}

// ---------- 2. about: git log --graph ----------
export function aboutCard(t, cfg) {
  const T = 11, items = cfg.about, rowH = 52, top = 104;
  const h = top + (items.length - 1) * rowH + 52;
  const c = new Card({ w: 1280, h, theme: t, T, label: 'About: ' + items.map((i) => i.message).join('. ') });
  c.frame({ title: 'about', cmd: 'git log --graph' });
  const gx = 62, step = 0.42;
  const y0 = top, yN = top + (items.length - 1) * rowH;
  const draw = c.anim(
    'draw',
    [
      [0, 'stroke-dashoffset:1'], [0.3, 'stroke-dashoffset:1'],
      [0.3 + (items.length - 1) * step, 'stroke-dashoffset:0'],
      [9.7, 'stroke-dashoffset:0'], [10.3, 'stroke-dashoffset:1'], [T, 'stroke-dashoffset:1'],
    ],
    'linear'
  );
  if (items.length > 1) {
    c.add(
      `<path d="M${gx} ${y0}V${yN}" stroke="${t.sq[2]}" stroke-width="3" stroke-linecap="round" pathLength="1" stroke-dasharray="1" class="${draw}"/>`
    );
  }
  const node = c.appear('node', { at: 0.3, dur: 0.35, out: 9.8, ...POP });
  const row = c.appear('row', {
    at: 0.42, dur: 0.45, out: 9.7,
    hidden: 'opacity:0;transform:translateX(-14px)', shown: 'opacity:1;transform:translateX(0)',
  });
  items.forEach((it, i) => {
    const y = top + i * rowH;
    const hash = createHash('sha1').update(it.message + '|' + it.when).digest('hex').slice(0, 7);
    const size = 19, cw = charW(size);
    const d = c.d(i * step);
    c.add(
      `<rect x="${gx - 9}" y="${y - 9}" width="18" height="18" rx="4" fill="${i === 0 ? t.strong : t.accent}" class="a ${node} ${d}"/>`
    );
    let x = 96;
    const parts = [c.text(x, y + 6.5, hash, { size, fill: t.accent })];
    x += cw * 8;
    if (i === 0) {
      const ref = '(HEAD -> main)';
      parts.push(c.text(x, y + 6.5, ref, { size, weight: 700, fill: t.strong }));
      x += cw * (ref.length + 1);
    }
    const dateX = 1240;
    const room = Math.floor((dateX - cw * it.when.length - 30 - x) / cw);
    parts.push(c.text(x, y + 6.5, clip(it.message, room), { size }));
    parts.push(c.text(dateX, y + 6.5, it.when, { size: 16, fill: t.muted, anchor: 'end' }));
    c.add(`<g class="a ${row} ${d}">`, ...parts, `</g>`);
  });
  return c.render();
}

// ---------- 3. stack ----------
export function stackCard(t, cfg) {
  const T = 12, tools = cfg.stack.slice(0, 16).map((s) => (typeof s === 'string' ? { name: s } : s));
  const cols = 8, slot = 150, tile = 134;
  const rows = Math.ceil(tools.length / cols);
  const top = 86, h = top + rows * slot + 18;
  const c = new Card({ w: 1280, h, theme: t, T, label: 'Stack: ' + tools.map((x) => x.name).join(', ') });
  c.frame({ title: 'stack', cmd: `ls ~/tools | wc -l  # ${tools.length}` });
  const flip = c.appear('flip', {
    at: 0.3, dur: 0.5, out: 10.3,
    hidden: 'opacity:0;transform:scaleX(0)', over: 'opacity:1;transform:scaleX(1.08)', shown: 'opacity:1;transform:scaleX(1)',
  });
  const x0 = (1280 - (cols * slot - (slot - tile))) / 2;
  tools.forEach((tool, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const x = x0 + col * slot, y = top + row * slot;
    const size = Math.min(16, Math.floor((tile - 16) / (tool.name.length * 0.6)));
    c.add(
      `<g class="a ${flip} ${c.d(i * 0.15)}">`,
      `<rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="12" fill="${t.tile}" stroke="${t.border}" stroke-width="1.5"/>`,
      logo(tool.name, { x: x + tile / 2 - 23, y: y + 26, size: 46, bg: t.tile, fallbackColor: t.text, slug: tool.icon }),
      c.text(x + tile / 2, y + 112, tool.name, { size, anchor: 'middle' }),
      `</g>`
    );
  });
  return c.render();
}

// ---------- 4. stats ----------
export function statsCard(t, data) {
  const T = 10, s = data.stats;
  const items = [
    ['commits', s.commits], ['PRs', s.pullRequests], ['issues', s.issues], ['stars', s.stars], ['repos', s.repos],
  ];
  const c = new Card({
    w: 630, h: 420, theme: t, T,
    label: 'GitHub stats: ' + items.map(([k, v]) => `${fmt(v)} ${k}`).join(', ') + (data.sample ? ' (sample data)' : ''),
  });
  c.frame({ title: 'stats', cmd: 'git shortlog', sample: data.sample });
  const maxV = Math.max(1, ...items.map(([, v]) => v));
  const maxBlocks = 10;
  // Log scale, so a 3 still gets a block next to a 3,000.
  const blocks = (v) => (v <= 0 ? 0 : 1 + Math.round((Math.log10(v + 1) / Math.log10(maxV + 1)) * (maxBlocks - 1)));
  const slot = 110, bw = 66, bh = 16, gap = 5, base = 344;
  const drop = c.appear('drop', {
    at: 0.3, dur: 0.45, out: 8.9,
    hidden: 'opacity:0;transform:translateY(-80px)', over: 'opacity:1;transform:translateY(5px)', shown: 'opacity:1;transform:translateY(0)',
  });
  const num = c.appear('num', { at: 0.75, dur: 0.4, out: 8.9, ...RISE });
  c.add(`<rect x="36" y="${base + 6}" width="558" height="3" rx="1.5" fill="${t.border}"/>`);
  items.forEach(([label, v], i) => {
    const cx = 40 + i * slot + slot / 2, n = blocks(v);
    for (let k = 0; k < n; k++) {
      const y = base - (k + 1) * (bh + gap) + gap;
      const shade = t.face[Math.round(1 + (k / (maxBlocks - 1)) * 5)];
      c.add(
        `<rect x="${cx - bw / 2}" y="${y}" width="${bw}" height="${bh}" rx="3.5" fill="${shade}" class="${drop} ${c.d(i * 0.28 + k * 0.08)}"/>`
      );
    }
    const topY = base - n * (bh + gap) - 12;
    c.add(
      `<g class="a ${num} ${c.d(i * 0.28 + n * 0.08)}">`,
      c.text(cx, topY, fmt(v), { size: 24, weight: 700, anchor: 'middle' }),
      `</g>`,
      c.text(cx, base + 40, label, { size: 17, fill: t.muted, anchor: 'middle' })
    );
  });
  return c.render();
}

// ---------- 5. languages ----------
export function languagesCard(t, data) {
  const T = 10;
  const langs = [...data.languages].sort((a, b) => b.size - a.size);
  const total = langs.reduce((a, l) => a + l.size, 0) || 1;
  let shown = langs.slice(0, 5);
  const rest = langs.slice(5).reduce((a, l) => a + l.size, 0);
  if (rest > 0) shown.push({ name: 'Other', size: rest });
  // Largest remainder, so the squares add up to exactly 100.
  const exact = shown.map((l) => (l.size / total) * 100);
  const pct = exact.map(Math.floor);
  let left = 100 - pct.reduce((a, b) => a + b, 0);
  exact.map((e, i) => [e - Math.floor(e), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => left-- > 0 && pct[i]++);
  shown = shown.map((l, i) => ({ ...l, pct: pct[i], color: t.lang[l.name === 'Other' ? 5 : i] })).filter((l) => l.pct > 0);

  const c = new Card({
    w: 630, h: 420, theme: t, T,
    label: 'Languages: ' + shown.map((l) => `${l.name} ${l.pct}%`).join(', ') + (data.sample ? ' (sample data)' : ''),
  });
  c.frame({ title: 'languages', cmd: '1 sq = 1%', sample: data.sample });
  const gx = 40, gy = 92, cell = 27, sq = 23, rx = 4.5;
  const empty = emptyDef(c, sq, rx, t.sq[0]);
  const pop = c.appear('fill', { at: 0.3, dur: 0.35, out: 8.9, ...POP });
  const order = shown.flatMap((l) => Array(l.pct).fill(l.color));
  const base = [], lit = [];
  for (let k = 0; k < 100; k++) {
    const x = gx + (k % 10) * cell, y = gy + Math.floor(k / 10) * cell;
    base.push(empty(x, y));
    if (order[k]) lit.push(`<rect x="${x}" y="${y}" width="${sq}" height="${sq}" rx="${rx}" fill="${order[k]}" class="a ${pop} ${c.d(k * 0.024)}"/>`);
  }
  c.add(`<g>${base.join('')}</g>`, `<g>${lit.join('')}</g>`);
  const leg = c.appear('leg', { at: 0.4, dur: 0.4, out: 8.9, ...RISE });
  const lx = 352;
  shown.forEach((l, i) => {
    const y = 118 + i * 41;
    c.add(
      `<g class="a ${leg} ${c.d(i * 0.15)}">`,
      `<rect x="${lx}" y="${y - 15}" width="18" height="18" rx="4" fill="${l.color}"/>`,
      c.text(lx + 30, y, clip(l.name, 13), { size: 18 }),
      c.text(592, y, `${l.pct}%`, { size: 18, fill: t.muted, anchor: 'end' }),
      `</g>`
    );
  });
  return c.render();
}

// ---------- 6. streak ----------
export function streakCard(t, data) {
  const T = 14, days = data.calendar, { current, longest } = data.streaks;
  const total = data.totalContributions ?? days.reduce((a, d) => a + d.count, 0);
  const c = new Card({
    w: 1280, h: 320, theme: t, T,
    label: `${fmt(total)} contributions in the last year. Current streak ${current.length} days, longest streak ${longest.length} days` +
      (data.sample ? ' (sample data)' : ''),
  });
  c.frame({ title: 'streak', cmd: 'contributions in the last year', sample: data.sample });
  const offset = days.length ? new Date(days[0].date + 'T00:00:00Z').getUTCDay() : 0;
  const ncols = Math.ceil((days.length + offset) / 7);
  const cell = Math.min(16, 850 / ncols), sq = cell * 0.8, rx = sq * 0.2;
  const gx = 40, gy = 106;
  const empty = emptyDef(c, r2(sq), r2(rx), t.sq[0]);
  const pop = c.appear('g', { at: 0.2, dur: 0.35, out: 12.6, ...POP });
  const pos = (i) => ({ x: gx + Math.floor((i + offset) / 7) * cell, y: gy + ((i + offset) % 7) * cell });
  const base = [], lit = [], months = [];
  let lastMonthCol = -9;
  days.forEach((d, i) => {
    const { x, y } = pos(i);
    const col = Math.floor((i + offset) / 7);
    base.push(empty(x, y));
    if (d.level > 0) {
      lit.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(sq)}" height="${r2(sq)}" rx="${r2(rx)}" fill="${t.sq[d.level]}" class="a ${pop} ${c.d(col * 0.03)}"/>`);
    }
    if (d.date.endsWith('-01') && col - lastMonthCol >= 3) {
      months.push(c.text(x, gy - 13, MONTHS[+d.date.slice(5, 7) - 1], { size: 13, fill: t.muted }));
      lastMonthCol = col;
    }
  });
  c.add(...months, `<g>${base.join('')}</g>`, `<g>${lit.join('')}</g>`);

  // The longest streak lights up one day at a time.
  if (longest.length) {
    const startIdx = days.findIndex((d) => d.date === longest.start);
    const stepS = Math.min(0.12, 4.5 / longest.length);
    const glow = c.appear('lit', {
      at: 2.0, dur: 0.3, out: 12.6,
      hidden: 'opacity:0;transform:scale(.3)', over: 'opacity:1;transform:scale(1.45)', shown: 'opacity:1;transform:scale(1)',
    });
    const run = [];
    for (let j = 0; j < longest.length; j++) {
      const { x, y } = pos(startIdx + j);
      run.push(
        `<rect x="${r2(x - 1)}" y="${r2(y - 1)}" width="${r2(sq + 2)}" height="${r2(sq + 2)}" rx="${r2(rx + 1)}" fill="${t.strong}" stroke="${t.text}" stroke-width="1.6" class="a ${glow} ${c.d(j * stepS)}"/>`
      );
    }
    c.add(`<g>${run.join('')}</g>`);
  }

  // Less .. More legend under the graph.
  const ly = gy + 7 * cell + 26;
  const legendX = gx + ncols * cell - 5 * 17 - 52;
  c.add(c.text(legendX - 10, ly + 11, 'Less', { size: 13, fill: t.muted, anchor: 'end' }));
  for (let k = 0; k < 5; k++) c.add(`<rect x="${legendX + k * 17}" y="${ly}" width="13" height="13" rx="2.6" fill="${t.sq[k]}"/>`);
  c.add(c.text(legendX + 5 * 17 + 6, ly + 11, 'More', { size: 13, fill: t.muted }));
  c.add(c.text(gx, ly + 11, 'longest streak', { size: 13, fill: t.muted }));
  c.add(`<rect x="${gx + charW(13) * 15}" y="${ly}" width="13" height="13" rx="2.6" fill="${t.strong}" stroke="${t.text}" stroke-width="1.6"/>`);

  // Numbers beside the graph.
  const px = Math.max(gx + ncols * cell + 50, 930);
  c.add(`<rect x="${px - 28}" y="78" width="1.5" height="210" fill="${t.border}"/>`);
  const first = days[0]?.date, last = days.at(-1)?.date;
  const blocks = [
    [fmt(total), 'contributions', range(first, last)],
    [`${current.length} ${current.length === 1 ? 'day' : 'days'}`, 'current streak', current.length ? range(current.start, current.end) : 'starts with your next commit'],
    [`${longest.length} ${longest.length === 1 ? 'day' : 'days'}`, 'longest streak', range(longest.start, longest.end)],
  ];
  const st = c.appear('st', { at: 1.4, dur: 0.45, out: 12.6, ...RISE });
  blocks.forEach(([big, label, dates], i) => {
    const y = 104 + i * 74;
    c.add(
      `<g class="a ${st} ${c.d(i * 0.25)}">`,
      c.text(px, y, big, { size: 28, weight: 700, fill: i === 2 ? t.strong : t.text }),
      c.text(px, y + 22, label, { size: 15, fill: t.muted }),
      c.text(px, y + 41, dates, { size: 13, fill: t.muted }),
      `</g>`
    );
  });
  return c.render();
}

// ---------- 7. projects ----------
export function projectsHeadingCard(t, cfg) {
  const T = 10;
  const c = new Card({ w: 1280, h: 96, theme: t, T, label: 'Projects' });
  c.add(`<rect x=".75" y=".75" width="1278.5" height="94.5" rx="16" fill="${t.card}" stroke="${t.border}" stroke-width="1.5"/>`);
  c.add(
    `<rect x="32" y="41" width="13" height="13" rx="2.5" fill="${t.accent}"/>`,
    c.text(56, 54, 'projects', { size: 19, weight: 700 }),
    c.text(56 + charW(19) * 9.2, 54, `ls ~/repos --pinned  # ${cfg.projects.length}`, { size: 16, fill: t.muted })
  );
  const rnd = seeded('projects:' + cfg.username);
  const pop = c.appear('p', { at: 0.3, dur: 0.35, out: 8.9, ...POP });
  const n = 20;
  for (let i = 0; i < n; i++) {
    const lvl = 1 + Math.floor(rnd() * 4);
    const x = 1240 - (n - i) * 19 + 3;
    c.add(`<rect x="${x}" y="39" width="16" height="16" rx="3.5" fill="${t.sq[0]}"/>`);
    c.add(`<rect x="${x}" y="39" width="16" height="16" rx="3.5" fill="${t.sq[lvl]}" class="a ${pop} ${c.d(i * 0.06)}"/>`);
  }
  return c.render();
}

const LANG_COLORS = {
  TypeScript: '#3178C6', JavaScript: '#F1E05A', Python: '#3572A5', HTML: '#E34C26', CSS: '#663399', Shell: '#89E051',
  PowerShell: '#012456', Go: '#00ADD8', Rust: '#DEA584', Java: '#B07219', 'C#': '#178600', 'C++': '#F34B7D', C: '#555555',
  Swift: '#F05138', Kotlin: '#A97BFF', Ruby: '#701516', PHP: '#4F5D95', Vue: '#41B883', Svelte: '#FF3E00', Dart: '#00B4AB',
  Lua: '#000080', GLSL: '#5686A5', Astro: '#FF5A03', MDX: '#FCB32C',
};

export function projectCard(t, p, idx, w = 630) {
  const T = 10;
  const perLine = Math.floor((w - 70) / charW(17));
  // Paired cards keep one height; a full-width card shrinks to its text.
  const lines = Math.min(2, wrap(p.description, perLine).length);
  const h = w > 630 ? 220 - (2 - lines) * 30 : 220;
  const c = new Card({ w, h, theme: t, T, label: `${p.name}: ${p.description}` });
  const W = w;
  c.frame();
  const inn = c.appear('in', { at: 0.35, dur: 0.45, out: 8.9, ...RISE });
  // Repo glyph: 2x2 squares.
  const glyph = [[0, 0, 3], [1, 0, 2], [0, 1, 2], [1, 1, 4]]
    .map(([x, y, l]) => `<rect x="${32 + x * 9}" y="${30 + y * 9}" width="7.5" height="7.5" rx="1.6" fill="${t.sq[l]}"/>`)
    .join('');
  // A little contribution strip, different for every repo.
  const rnd = seeded('repo:' + p.name);
  const pop = c.appear('m', { at: 0.2, dur: 0.35, out: 8.9, ...POP });
  const mini = [];
  for (let col = 0; col < 8; col++) {
    for (let row = 0; row < 3; row++) {
      const x = W - 30 - (8 - col) * 14 + 2, y = 27 + row * 14;
      const v = rnd();
      const lvl = v < 0.3 ? 0 : 1 + Math.floor(rnd() * 4);
      mini.push(`<rect x="${x}" y="${y}" width="11" height="11" rx="2.4" fill="${t.sq[0]}"/>`);
      if (lvl) mini.push(`<rect x="${x}" y="${y}" width="11" height="11" rx="2.4" fill="${t.sq[lvl]}" class="a ${pop} ${c.d((col + row) * 0.06 + idx * 0.1)}"/>`);
    }
  }
  const desc = wrap(p.description, perLine).slice(0, 2);
  if (wrap(p.description, perLine).length > 2) desc[1] = clip(desc[1] + ' …', perLine);
  const lang = p.language || '';
  const parts = [
    c.text(56, 46, clip(p.name, 30), { size: 22, weight: 700, fill: t.strong }),
    ...desc.map((line, i) => c.text(32, 98 + i * 27, line, { size: 17 })),
  ];
  let x = 32;
  const by = h - 38;
  if (lang) {
    parts.push(`<rect x="${x}" y="${by - 12}" width="13" height="13" rx="3" fill="${LANG_COLORS[lang] ?? t.accent}"/>`);
    parts.push(c.text(x + 21, by, lang, { size: 15, fill: t.muted }));
    x += 21 + charW(15) * lang.length + 20;
  }
  for (const tag of p.tags ?? []) {
    const w = charW(13) * tag.length + 18;
    if (x + w > W - 30) break;
    parts.push(`<rect x="${r2(x)}" y="${by - 17}" width="${r2(w)}" height="24" rx="6" fill="${t.tile}" stroke="${t.border}" stroke-width="1.2"/>`);
    parts.push(c.text(x + w / 2, by, tag, { size: 13, fill: t.muted, anchor: 'middle' }));
    x += w + 8;
  }
  c.add(glyph, ...mini, `<g class="a ${inn} ${c.d(idx * 0.1)}">`, ...parts, `</g>`);
  return c.render();
}

// ---------- 8. links ----------
const LINK_LABEL = { instagram: 'Instagram', github: 'GitHub', linkedin: 'LinkedIn', email: 'Email', website: 'Website', x: 'X' };
export function linkHandle(kind, url) {
  if (kind === 'email') return url.replace(/^mailto:/, '');
  try {
    const u = new URL(url);
    const seg = u.pathname.split('/').filter(Boolean).pop();
    return seg && kind !== 'website' ? '@' + seg : u.hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
export function linkCard(t, kind, url, idx, w = 300) {
  const T = 10;
  const label = LINK_LABEL[kind] ?? kind;
  const handle = linkHandle(kind, url);
  const c = new Card({ w, h: 100, theme: t, T, label: `${label}: ${handle}` });
  c.frame();
  const pop = c.appear('l', { at: 0.3, dur: 0.4, out: 8.9, ...POP });
  const inn = c.appear('t', { at: 0.5, dur: 0.4, out: 8.9, ...RISE });
  const d = c.d(idx * 0.18);
  c.add(
    `<g class="a ${pop} ${d}"><rect x="22" y="24" width="52" height="52" rx="12" fill="${t.tile}" stroke="${t.border}" stroke-width="1.2"/>`,
    logo(kind, { x: 33, y: 35, size: 30, bg: t.tile, fallbackColor: t.text }),
    `</g>`,
    `<g class="a ${inn} ${d}">`,
    c.text(90, 47, label, { size: 19, weight: 700 }),
    c.text(90, 72, clip(handle, Math.floor((w - 110) / charW(14))), { size: 14, fill: t.muted }),
    `</g>`
  );
  // Wide buttons get a short row of squares on the right, so they don't look empty.
  if (w >= 400) {
    const n = Math.min(10, Math.floor((w - 360) / 22));
    const sqPop = c.appear('s', { at: 0.6, dur: 0.3, out: 8.9, ...POP });
    for (let i = 0; i < n; i++) {
      const x = w - 30 - (n - i) * 22 + 4;
      c.add(`<rect x="${x}" y="41" width="18" height="18" rx="4" fill="${t.sq[0]}"/>`);
      c.add(`<rect x="${x}" y="41" width="18" height="18" rx="4" fill="${t.sq[1 + Math.floor((i / n) * 4)]}" class="a ${sqPop} ${c.d(idx * 0.18 + i * 0.07)}"/>`);
    }
  }
  return c.render();
}

// ---------- 9. footer ----------
export function footerCard(t, cfg) {
  const T = 11;
  const c = new Card({ w: 1280, h: 250, theme: t, T, label: 'git push origin main — Everything up-to-date' });
  c.frame();
  [3, 2, 1].forEach((l, i) => c.add(`<rect x="${32 + i * 20}" y="28" width="12" height="12" rx="2.5" fill="${t.sq[l]}"/>`));
  const size = 22, cw = charW(size);
  const cmd = '$ git push origin main';
  const type = c.anim('type', [[0, 'opacity:0'], [0.3, 'opacity:0'], [0.31, 'opacity:1'], [10.2, 'opacity:1'], [10.21, 'opacity:0'], [T, 'opacity:0']], 'linear');
  [...cmd].forEach((ch, i) => {
    if (ch !== ' ') c.add(`<g class="${type} ${c.d(i * 0.055)}">${c.text(40 + i * cw, 92, ch, { size, fill: i === 0 ? t.accent : t.text, weight: i === 0 ? 700 : 400 })}</g>`);
  });
  // The progress bar of squares.
  const n = 48, cell = 21, sq = 17, by = 118;
  const empty = emptyDef(c, sq, 3.6, t.sq[0]);
  const fill = c.appear('bar', { at: 1.7, dur: 0.25, out: 10.1, ...POP });
  const bar = [];
  for (let i = 0; i < n; i++) {
    const x = 40 + i * cell;
    bar.push(empty(x, by));
    const shade = t.face[Math.min(6, 1 + Math.floor((i / n) * 6))];
    bar.push(`<rect x="${x}" y="${by}" width="${sq}" height="${sq}" rx="3.6" fill="${shade}" class="a ${fill} ${c.d(i * 0.045)}"/>`);
  }
  c.add(...bar);
  const late = (name, at) => c.appear(name, { at, dur: 0.4, out: 10.1, ...RISE });
  c.add(
    `<g class="a ${late('pct', 3.9)}">`,
    c.text(40 + n * cell + 16, by + 15, '100%', { size: 18, weight: 700, fill: t.accent }),
    `</g>`,
    `<g class="a ${late('to', 4.2)}">`,
    c.text(40, 180, `To github.com/${cfg.username}/${cfg.username}.git`, { size: 18, fill: t.muted }),
    `</g>`,
    `<g class="a ${late('done', 4.6)}">`,
    c.text(40, 214, 'Everything up-to-date', { size: size, weight: 700, fill: t.strong }),
    `</g>`
  );
  const blink = c.anim('blink', [[0, 'opacity:0'], [4.9, 'opacity:0'], [4.91, 'opacity:1'], [5.5, 'opacity:1'], [5.51, 'opacity:0'], [6.1, 'opacity:0'], [6.11, 'opacity:1'], [6.7, 'opacity:1'], [6.71, 'opacity:0'], [7.3, 'opacity:0'], [7.31, 'opacity:1'], [10.1, 'opacity:1'], [10.11, 'opacity:0'], [T, 'opacity:0']], 'linear');
  c.add(`<rect x="${40 + cw * 22 + 8}" y="198" width="13" height="20" rx="2" fill="${t.accent}" class="${blink}"/>`);
  return c.render();
}
