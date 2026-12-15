// Logos from simple-icons; a simple line icon when a brand isn't there.
import * as si from 'simple-icons';
import { contrast } from './svg.mjs';

const bySlug = new Map();
const byTitle = new Map();
for (const icon of Object.values(si)) {
  if (icon && icon.slug && icon.path) {
    bySlug.set(icon.slug, icon);
    byTitle.set(icon.title.toLowerCase(), icon);
  }
}

const ALIAS = {
  html: 'html5',
  js: 'javascript',
  ts: 'typescript',
  node: 'nodedotjs',
  'claude code': 'claude',
  tailwind: 'tailwindcss',
  postgres: 'postgresql',
  'c#': 'csharp',
  'c++': 'cplusplus',
  vue: 'vuedotjs',
  'vs code': 'visualstudiocode',
};

const slugify = (name) =>
  name
    .toLowerCase()
    .replace(/\+/g, 'plus')
    .replace(/\./g, 'dot')
    .replace(/#/g, 'sharp')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');

export function findIcon(name, slug) {
  const key = String(name).toLowerCase().trim();
  return (
    (slug && bySlug.get(slug)) ||
    bySlug.get(ALIAS[key] ?? '') ||
    byTitle.get(key) ||
    bySlug.get(slugify(name)) ||
    null
  );
}

// 24x24 line icons, drawn with a stroke.
const LINE = {
  email: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7.5l8.5 6 8.5-6"/>',
  linkedin:
    '<rect x="3" y="3" width="18" height="18" rx="3.5"/><path d="M8 10.5v6.5M8 7.4v.1M12 17v-6.5M12 13.5a2.6 2.6 0 0 1 5.2 0V17"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 9.5l3 2.5-3 2.5M12.5 15h4.5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  code: '<path d="M8.5 7l-5 5 5 5M15.5 7l5 5-5 5"/>',
  database: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
};
const LINE_FOR = {
  email: 'email',
  mail: 'email',
  linkedin: 'linkedin',
  powershell: 'terminal',
  bash: 'terminal',
  shell: 'terminal',
  terminal: 'terminal',
  website: 'globe',
  web: 'globe',
  sql: 'database',
};

/**
 * Draw a logo at (x, y) with the given size. Picks the brand colour when it
 * reads on `bg`, otherwise the text colour.
 */
export function logo(name, { x, y, size, bg, fallbackColor, slug, mono = false }) {
  const s = size / 24;
  const icon = findIcon(name, slug);
  if (icon) {
    const brand = '#' + icon.hex;
    const fill = !mono && contrast(brand, bg) >= 2.2 ? brand : fallbackColor;
    return `<g transform="translate(${x} ${y}) scale(${s})"><path d="${icon.path}" fill="${fill}"/></g>`;
  }
  const kind = LINE_FOR[String(name).toLowerCase()] ?? 'code';
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${fallbackColor}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${LINE[kind]}</g>`;
}
