// Scans the source map for label plates and reports their bounding boxes, so
// the POI dataset can be checked against every label actually drawn on the map.
import sharp from "sharp";

const SRC = "pokemon_soulsilver_heartgold_map_by_brittlebear_dbwhano.png";
const { data, info } = await sharp(SRC, { limitInputPixels: false })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const { width: W, height: H, channels: C } = info;

const px = (x, y) => {
  const i = (y * W + x) * C;
  return [data[i], data[i + 1], data[i + 2]];
};

// Sample the header colour of a few known plates to learn what to look for.
for (const [name, x, y] of [
  ["Ecruteak City", 5074, 2247],
  ["Route 38", 4395, 1488],
  ["Mt. Mortar", 5338, 405],
]) {
  console.log(name, px(x, y));
}

const near = ([r, g, b], [R, G, B], t = 26) =>
  Math.abs(r - R) <= t && Math.abs(g - G) <= t && Math.abs(b - B) <= t;

const KINDS = [
  { kind: "city", rgb: [33, 118, 214] },
  { kind: "route", rgb: [247, 206, 66] },
  { kind: "place", rgb: [225, 54, 76] },
];

const seen = new Uint8Array(W * H);
const boxes = [];
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    if (seen[y * W + x]) continue;
    const c = px(x, y);
    const k = KINDS.find((k) => near(c, k.rgb));
    if (!k) continue;
    // Flood fill this plate.
    let minX = x, maxX = x, minY = y, maxY = y, n = 0;
    const stack = [[x, y]];
    seen[y * W + x] = 1;
    while (stack.length) {
      const [cx, cy] = stack.pop();
      n++;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        if (seen[ny * W + nx]) continue;
        if (!near(px(nx, ny), k.rgb)) continue;
        seen[ny * W + nx] = 1;
        stack.push([nx, ny]);
      }
    }
    const w = maxX - minX + 1, h = maxY - minY + 1;
    // Label plates are wide, short, and reasonably large.
    if (n > 1200 && w > 90 && h > 18 && h < 70 && w / h > 2.2) {
      boxes.push({ kind: k.kind, x: minX, y: minY, w, h, cx: Math.round((minX + maxX) / 2), cy: Math.round((minY + maxY) / 2) });
    }
  }
}
boxes.sort((a, b) => a.y - b.y || a.x - b.x);
console.log(`\n${boxes.length} label plates`);
for (const b of boxes) console.log(`${b.kind.padEnd(6)} x=${b.x} y=${b.y} w=${b.w} h=${b.h} center=${b.cx},${b.cy}`);
