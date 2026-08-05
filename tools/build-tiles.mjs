import sharp from "sharp";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const SRC = process.argv[2] ?? "pokemon_soulsilver_heartgold_map_by_brittlebear_dbwhano.png";
const OUT = process.argv[3] ?? "public/tiles";
const TILE = 256;

const meta = await sharp(SRC).metadata();
const { width, height } = meta;
console.log(`source ${width}x${height}`);

// Number of zoom levels: at maxZoom the image is 1:1, at z0 it fits one tile.
const maxZoom = Math.ceil(Math.log2(Math.max(width, height) / TILE));
console.log(`maxZoom ${maxZoom} (world ${TILE * 2 ** maxZoom}px)`);

await rm(OUT, { recursive: true, force: true });

for (let z = maxZoom; z >= 0; z--) {
  const scale = 2 ** (maxZoom - z);
  const w = Math.max(1, Math.round(width / scale));
  const h = Math.max(1, Math.round(height / scale));
  const cols = Math.ceil(w / TILE);
  const rows = Math.ceil(h / TILE);

  // Render this zoom level once to a buffer, then slice it into tiles.
  const level = await sharp(SRC, { limitInputPixels: false })
    .resize(w, h, { kernel: z === maxZoom ? "nearest" : "lanczos3" })
    .png({ compressionLevel: 1 })
    .toBuffer();

  await mkdir(path.join(OUT, String(z)), { recursive: true });
  let count = 0;
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      const left = x * TILE;
      const top = y * TILE;
      const tw = Math.min(TILE, w - left);
      const th = Math.min(TILE, h - top);
      const dir = path.join(OUT, String(z), String(x));
      await mkdir(dir, { recursive: true });
      // Tiles de borda precisam sair com 256x256 mesmo assim: o Leaflet desenha
      // todo tile no tamanho nominal e esticaria os recortes parciais.
      await sharp(level, { limitInputPixels: false })
        .extract({ left, top, width: tw, height: th })
        .extend({
          right: TILE - tw,
          bottom: TILE - th,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .webp({ quality: 92, effort: 5, smartSubsample: false })
        .toFile(path.join(dir, `${y}.webp`));
      count++;
    }
  }
  console.log(`z${z}: ${w}x${h} -> ${count} tiles (${cols}x${rows})`);
}

await writeFile(
  path.join(OUT, "meta.json"),
  JSON.stringify({ width, height, tileSize: TILE, maxZoom }, null, 2)
);

// Small raster for the sidebar minimap / social preview.
await sharp(SRC, { limitInputPixels: false })
  .resize(1200)
  .webp({ quality: 80 })
  .toFile("public/preview.webp");

console.log("done");
