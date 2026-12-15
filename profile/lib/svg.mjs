// Small SVG toolkit shared by every card: text with an embedded, subset font,
// CSS keyframe animations that loop, and colour helpers.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const FONT_FILES = {
  400: '../../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2',
  700: '../../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2',
};
const fontCache = new Map();
async function fontFile(weight) {
  if (!fontCache.has(weight)) {
    fontCache.set(weight, readFile(fileURLToPath(new URL(FONT_FILES[weight], import.meta.url))));
  }
  return fontCache.get(weight);
}

// JetBrains Mono advances every glyph by 600/1000 em.
export const charW = (size) => size * 0.6;

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const r2 = (n) => Math.round(n * 100) / 100;

// ---------- colour ----------
const hex2rgb = (h) => {
  const v = h.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
};
const rgb2hex = (rgb) => '#' + rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('').toUpperCase();
export const mix = (a, b, t) => {
  const A = hex2rgb(a), B = hex2rgb(b);
  return rgb2hex(A.map((c, i) => c + (B[i] - c) * t));
};
const lin = (c) => {
  c /= 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
export const luminance = (h) => {
  const [r, g, b] = hex2rgb(h).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
// Walk a list of anchor colours and return n evenly spaced shades along it.
export const ramp = (anchors, n) =>
  Array.from({ length: n }, (_, i) => {
    const t = (i / (n - 1)) * (anchors.length - 1);
    const k = Math.min(Math.floor(t), anchors.length - 2);
    return mix(anchors[k], anchors[k + 1], t - k);
  });

// ---------- deterministic randomness (stable output = no needless commits) ----------
export function seeded(seedText) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function wrap(text, max) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    if (!line) line = w;
    else if ((line + ' ' + w).length <= max) line += ' ' + w;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export const clip = (s, max) => (s.length > max ? s.slice(0, max - 1) + '…' : s);

// ---------- the card ----------
const EASE = {
  pop: 'cubic-bezier(.2,.7,.25,1)',
  soft: 'cubic-bezier(.4,0,.2,1)',
  linear: 'linear',
};

export class Card {
  /**
   * @param {object} o
   * @param {number} o.w width
   * @param {number} o.h height
   * @param {object} o.theme colours for this mode
   * @param {number} o.T loop length in seconds (10 to 14)
   * @param {string} o.label accessible name
   */
  constructor({ w, h, theme, T, label }) {
    Object.assign(this, { w, h, theme, T, label });
    this.parts = [];
    this.defs = [];
    this.chars = new Set(' ');
    this.weights = new Set();
    this.keyframes = new Map();
    this.delays = new Map();
    this.extraCss = [];
  }

  add(...s) {
    this.parts.push(...s);
    return this;
  }

  text(x, y, str, o = {}) {
    const size = o.size ?? 18;
    const weight = o.weight ?? 400;
    for (const ch of String(str)) this.chars.add(ch);
    this.weights.add(weight);
    const attrs = [
      `x="${r2(x)}"`,
      `y="${r2(y)}"`,
      `font-size="${size}"`,
      weight !== 400 ? `font-weight="${weight}"` : '',
      `fill="${o.fill ?? this.theme.text}"`,
      o.anchor ? `text-anchor="${o.anchor}"` : '',
      o.cls ? `class="${o.cls}"` : '',
      o.opacity != null ? `opacity="${o.opacity}"` : '',
    ].filter(Boolean);
    return `<text ${attrs.join(' ')}>${esc(str)}</text>`;
  }

  /** A class whose only job is to shift an element along the loop. */
  d(sec) {
    const s = Math.max(0, Math.round(sec * 100) / 100);
    if (s === 0) return '';
    if (!this.delays.has(s)) this.delays.set(s, `d${this.delays.size}`);
    return this.delays.get(s);
  }

  /**
   * Register a looping animation and return its class.
   * stops: [[seconds, 'css declarations'], ...] (seconds within 0..T)
   */
  anim(name, stops, ease = 'pop') {
    if (!this.keyframes.has(name)) {
      const body = stops
        .map(([s, css]) => `${r2(Math.min(100, Math.max(0, (s / this.T) * 100)))}%{${css}}`)
        .join('');
      this.keyframes.set(name, { body, ease: EASE[ease] ?? ease });
    }
    return `x-${name}`;
  }

  /**
   * The common shape: hidden, then in at `at`, held, then out at `out`.
   * `hidden` and `shown` are CSS declarations. `pop` adds a small overshoot.
   */
  appear(name, { at, dur = 0.35, out, outDur = 0.45, hidden = 'opacity:0', shown = 'opacity:1', over = null, ease }) {
    const T = this.T;
    out = Math.min(out ?? T - 1.1, T - outDur - 0.01);
    const stops = [[0, hidden], [at, hidden]];
    if (over) stops.push([at + dur * 0.6, over]);
    stops.push([at + dur, shown], [out, shown], [out + outDur, hidden], [T, hidden]);
    return this.anim(name, stops, ease);
  }

  frame({ title, cmd, sample } = {}) {
    const t = this.theme;
    this.add(
      `<rect x=".75" y=".75" width="${this.w - 1.5}" height="${this.h - 1.5}" rx="16" fill="${t.card}" stroke="${t.border}" stroke-width="1.5"/>`
    );
    if (title) {
      this.add(
        `<rect x="32" y="31" width="13" height="13" rx="2.5" fill="${t.sq[3]}"/>`,
        this.text(56, 44, title, { size: 19, weight: 700 }),
        cmd ? this.text(56 + charW(19) * (title.length + 1.2), 44, cmd, { size: 16, fill: t.muted }) : ''
      );
    }
    if (sample) this.sampleBadge();
    return this;
  }

  sampleBadge() {
    const t = this.theme;
    const label = 'Sample data';
    const w = charW(13) * label.length + 22;
    const x = this.w - 28 - w;
    this.add(
      `<rect x="${r2(x)}" y="24" width="${r2(w)}" height="26" rx="6" fill="none" stroke="${t.border}" stroke-width="1.5"/>`,
      this.text(x + w / 2, 41.5, label, { size: 13, fill: t.muted, anchor: 'middle' })
    );
  }

  async fontCss() {
    const text = [...this.chars].join('');
    const out = [];
    for (const weight of [...this.weights].sort()) {
      const sub = await subsetFont(await fontFile(weight), text, { targetFormat: 'woff2' });
      out.push(
        `@font-face{font-family:'JBM';font-weight:${weight};src:url(data:font/woff2;base64,${sub.toString('base64')}) format('woff2')}`
      );
    }
    return out.join('');
  }

  async render() {
    const anims = [...this.keyframes]
      .map(([name, k]) => `@keyframes ${name}{${k.body}}`)
      .join('');
    const classes = [...this.keyframes]
      .map(([name, k]) => `.x-${name}{animation:${name} ${this.T}s ${k.ease} infinite both}`)
      .join('');
    const delays = [...this.delays].map(([s, c]) => `.${c}{animation-delay:${s}s}`).join('');
    const css = [
      await this.fontCss(),
      `text{font-family:'JBM',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre}`,
      `.a{transform-box:fill-box;transform-origin:center}`,
      `.ab{transform-box:fill-box;transform-origin:50% 100%}`,
      ...this.extraCss,
      // Resting state = the finished card. Movement only when motion is welcome.
      `@media (prefers-reduced-motion:no-preference){${anims}${classes}}`,
      delays,
    ].join('');
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" aria-label="${esc(this.label)}">`,
      `<title>${esc(this.label)}</title>`,
      `<style>${css}</style>`,
      this.defs.length ? `<defs>${this.defs.join('')}</defs>` : '',
      ...this.parts,
      `</svg>`,
    ].join('\n');
  }
}
