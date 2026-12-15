// Turns a photo into an N x N grid: which cells are background, and how
// light each face cell is (0 = darkest .. levels-1 = lightest).
import sharp from 'sharp';

/**
 * @param {string} file path to the photo
 * @param {{x:number,y:number,size:number}|null} crop optional square crop, as
 *   fractions of the photo (x, y = top-left corner; size = side / shorter side)
 */
export async function avatarGrid(file, { crop = null, n = 40, levels = 7, tolerance = 30 } = {}) {
  let img = sharp(file).rotate();
  const meta = await img.metadata();
  const W = meta.autoOrient?.width ?? meta.width;
  const H = meta.autoOrient?.height ?? meta.height;
  if (crop) {
    const side = Math.round(crop.size * Math.min(W, H));
    const left = Math.max(0, Math.min(W - side, Math.round(crop.x * W)));
    const top = Math.max(0, Math.min(H - side, Math.round(crop.y * H)));
    img = img.extract({ left, top, width: side, height: side });
  }
  const sub = 3; // sample 3x3 pixels per cell
  const { data } = await img
    .resize(n * sub, n * sub, { fit: 'cover', position: sharp.strategy.attention })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const cells = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      let R = 0, Gr = 0, B = 0;
      for (let dy = 0; dy < sub; dy++) {
        for (let dx = 0; dx < sub; dx++) {
          const i = ((r * sub + dy) * n * sub + (c * sub + dx)) * 3;
          R += data[i];
          Gr += data[i + 1];
          B += data[i + 2];
        }
      }
      const k = sub * sub;
      const rgb = [R / k, Gr / k, B / k];
      cells.push({ r, c, rgb, lum: (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255, bg: false });
    }
  }

  // Background: the colour along the edges, flood-filled inward.
  const border = cells.filter((x) => x.r === 0 || x.c === 0 || x.r === n - 1 || x.c === n - 1);
  const med = [0, 1, 2].map((ch) => {
    const v = border.map((x) => x.rgb[ch]).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  });
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const at = (r, c) => cells[r * n + c];
  const queue = border.filter((x) => dist(x.rgb, med) < tolerance);
  queue.forEach((x) => (x.bg = true));
  while (queue.length) {
    const x = queue.pop();
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r = x.r + dr, c = x.c + dc;
      if (r < 0 || c < 0 || r >= n || c >= n) continue;
      const y = at(r, c);
      if (!y.bg && dist(y.rgb, med) < tolerance && dist(y.rgb, x.rgb) < tolerance * 0.6) {
        y.bg = true;
        queue.push(y);
      }
    }
  }

  // Spread the face over every level by rank, so any photo uses the full range.
  const face = cells.filter((x) => !x.bg).sort((a, b) => a.lum - b.lum);
  face.forEach((x, i) => (x.level = Math.min(levels - 1, Math.floor((i / face.length) * levels))));
  return cells.map(({ r, c, bg, level }) => ({ r, c, bg, level: bg ? null : level }));
}
