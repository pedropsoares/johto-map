import sharp from "sharp";
const SRC = "pokemon_soulsilver_heartgold_map_by_brittlebear_dbwhano.png";
const OUTDIR = process.argv[2];
const [left, top, w, h, outW] = process.argv.slice(3).map(Number);
await sharp(SRC, { limitInputPixels: false })
  .extract({ left, top, width: w, height: h })
  .resize(outW)
  .png()
  .toFile(`${OUTDIR}/crop_${left}_${top}.png`);
console.log(`${OUTDIR}/crop_${left}_${top}.png`);
