/**
 * 女孩整体提亮：站立原图（public/gender/girl.png）在星球场景里比紫色星空+
 * 亮金水面的背景暗一档，用户「女生颜色有点暗 调亮一点 和背景相匹配」。
 * 做法 = 逐通道 gamma 抬中间调（高光/星光亮斑不炸）+ 轻微饱和补偿
 * （gamma 抬亮会让暗部略发灰）。alpha 抠像轮廓不动。
 * 已有备份时不重复覆盖备份。用法：node scripts/brighten-girl.mjs [gamma] [sat]
 * （gamma 默认 1.25，越大越亮；sat 默认 1.05）
 */
/* 本机 node 18/20.9 跑不动 sharp 的 ESM 版（import attributes 需 ≥20.10），
   走 CJS require 兜底 */
import { createRequire } from "node:module";
import { join } from "node:path";
import { copyFileSync, existsSync } from "node:fs";

const require = createRequire(import.meta.url);
const sharp = require("sharp");

const GIRL = join(process.cwd(), "public", "gender", "girl.png");
const BACKUP = existsSync("G:/workspace/banyu/scratch-cutout")
  ? "G:/workspace/banyu/scratch-cutout/girl-before-brighten.png" // 原惯例路径
  : "D:/workspace/banyu/scratch-cutout/girl-before-brighten.png"; // G 盘未挂载时的兜底
const BG = join(process.cwd(), "public", "planet-scene-gold-mobile.jpg");

const GAMMA = Number(process.argv[2] ?? 1.25);
const SAT = Number(process.argv[3] ?? 1.05);
console.log(`gamma=${GAMMA} sat=${SAT}`);
if (!existsSync(BACKUP)) copyFileSync(GIRL, BACKUP);

// 逐通道 gamma 查找表：out = 255*(v/255)^(1/gamma)
const LUT = new Uint8Array(256);
for (let v = 0; v < 256; v++) LUT[v] = Math.round(255 * Math.pow(v / 255, 1 / GAMMA));

const { data, info } = await sharp(GIRL).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;

for (let o = 0; o < data.length; o += 4) {
  if (data[o + 3] === 0) continue;
  // gamma 抬亮
  let r = LUT[data[o]], g = LUT[data[o + 1]], b = LUT[data[o + 2]];
  // 围绕亮度做轻饱和补偿（gamma 后暗部略发灰）
  const L = 0.299 * r + 0.587 * g + 0.114 * b;
  data[o] = Math.max(0, Math.min(255, Math.round(L + (r - L) * SAT)));
  data[o + 1] = Math.max(0, Math.min(255, Math.round(L + (g - L) * SAT)));
  data[o + 2] = Math.max(0, Math.min(255, Math.round(L + (b - L) * SAT)));
}

await sharp(data, { raw: { width: W, height: H, channels: 4 } })
  .png({ compressionLevel: 9 })
  .toFile(GIRL);

// 预览 1：提亮后全身小图
await sharp(GIRL).resize(300).png().toFile(join(process.cwd(), "scratch-girl-brighten.png"));

// 预览 2：合成到金星球场景（脚≈92%、身高≈62% 舞台高，与 page.tsx 同几何）
const bg = await sharp(BG).resize(460).toBuffer();
const bgMeta = await sharp(bg).metadata();
const girlH = Math.round(bgMeta.height * 0.62);
const girlW = Math.round((W / H) * girlH);
const girl = await sharp(GIRL).resize({ height: girlH }).toBuffer();
await sharp(bg)
  .composite([
    {
      input: girl,
      left: Math.round((bgMeta.width - girlW) / 2),
      top: Math.round(bgMeta.height * 0.92 - girlH),
    },
  ])
  .jpeg({ quality: 88 })
  .toFile(join(process.cwd(), "scratch-girl-brighten-scene.jpg"));

console.log("girl.png brightened");
