// Local preview: the README in light and dark, side by side, at GitHub's README width.
// Usage: npm run preview  (then open the printed link; add ?mode=light or ?mode=dark for one column)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 4173;

// GitHub picks the <source> in dark mode and the <img> in light mode; do the same, per column.
const forMode = (html, mode) =>
  html.replace(/<picture><source[^>]*srcset="([^"]+)"[^>]*>(<img[^>]*>)<\/picture>/g, (_, dark, img) =>
    mode === 'dark' ? img.replace(/src="[^"]+"/, `src="${dark}"`) : img
  );

async function page(only) {
  const readme = (await readFile(path.join(root, 'README.md'), 'utf8')).replace(/<!--[\s\S]*?-->/g, '');
  const col = (mode) => `
  <section class="${mode}">
    <h2>${mode}</h2>
    <div class="box"><div class="hd">README.md</div><article>${forMode(readme, mode)}</article></div>
  </section>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Profile cards preview</title>
<style>
  body{margin:0;font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;display:flex;flex-wrap:wrap;gap:24px;justify-content:center;padding:24px;background:#888}
  section{padding:20px;border-radius:12px}
  section h2{margin:0 0 12px;font-size:13px;text-transform:uppercase;letter-spacing:.08em}
  .light{background:#fff;color:#1f2328}.dark{background:#0d1117;color:#e6edf3}
  .box{width:838px;max-width:calc(100vw - 88px);border:1px solid;border-radius:6px}
  .light .box{border-color:#d1d9e0}.dark .box{border-color:#3d444d}
  .hd{padding:8px 16px;font-size:12px;border-bottom:1px solid;border-color:inherit}
  article{padding:24px}
  article p{margin:0 0 16px}
  article img{max-width:100%;vertical-align:middle}
  article a{text-decoration:none}
</style></head><body>${only === 'dark' ? '' : col('light')}${only === 'light' ? '' : col('dark')}</body></html>`;
}

const TYPES = { '.svg': 'image/svg+xml', '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg' };
createServer(async (req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(await page(new URL(req.url, 'http://x').searchParams.get('mode')));
    }
    const file = path.join(root, url);
    if (!file.startsWith(path.join(root, 'profile', 'cards'))) throw Object.assign(new Error(), { code: 'ENOENT' });
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Preview: http://localhost:${port}/`));
