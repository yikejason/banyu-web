/**
 * 性别选择页资源准备：
 *  - AI 抠像成品（G:/workspace/banyu/scratch-cutout/{boy,girl}.png）→ trim → 压到 760 宽 → public/gender/
 *  - 星球背景（资料/性别选择页面资源/星球背景.jpg）→ 压缩 jpg → public/gender/planet-bg.jpg
 * 用法：node scripts/prep-gender-assets.mjs
 */
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const SRC = "G:/workspace/banyu/scratch-cutout";
const RES = "G:/workspace/banyu/资料/性别选择页面资源";
const OUT = join(process.cwd(), "public", "gender");
mkdirSync(OUT, { recursive: true });

// ---- 人物：手动 alpha bbox trim + resize ----
for (const name of ["boy", "girl"]) {
  const { data, info } = await sharp(join(SRC, `${name}.png`))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const pad = 6;
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(W - 1, maxX + pad); maxY = Math.min(H - 1, maxY + pad);
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  await sharp(join(SRC, `${name}.png`))
    .extract({ left: minX, top: minY, width: bw, height: bh })
    .resize(760, null, { withoutEnlargement: true })
    .png({ compressionLevel: 9, palette: false })
    .toFile(join(OUT, `${name}.png`));
  console.log(`${name}.png ${bw}x${bh} -> 760宽`);
}

// ---- 背景：jpg 压缩（方形 1536，竖屏 cover 时纵向全显、左右裁切）----
const bgInfo = await sharp(join(RES, "星球背景.jpg"))
  .jpeg({ quality: 82, mozjpeg: true })
  .toFile(join(OUT, "planet-bg.jpg"));
console.log(`planet-bg.jpg ${bgInfo.width}x${bgInfo.height} ${(bgInfo.size / 1024).toFixed(0)}KB`);
