/**
 * 女孩外层裙子换色：深色近黑紫 → 内层纱裙的紫色（保持褶皱明暗结构）。
 * 选区 = 裙子矩形 (x100-445, y455-1235) 内、亮度低于阈值的像素（手部/披风/亮纱被亮度排除，
 * 星点亮斑因偏亮也被排除）。混合用软阈值，避免硬边。
 * 已有备份时不重复覆盖备份。用法：node scripts/recolor-girl-skirt.mjs
 */
import sharp from "sharp";
import { join } from "node:path";
import { copyFileSync, existsSync } from "node:fs";

const GIRL = join(process.cwd(), "public", "gender", "girl.png");
const BACKUP = "G:/workspace/banyu/scratch-cutout/girl-before-skirt.png";
if (!existsSync(BACKUP)) copyFileSync(GIRL, BACKUP);

const { data, info } = await sharp(GIRL).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;

// ---- 采样内层纱裙目标色（亮部均值）----
let tr = 0, tg = 0, tb = 0, tn = 0;
for (let y = 1120; y < 1180; y++) {
  for (let x = 270; x < 340; x++) {
    const o = (y * W + x) * 4;
    if (data[o + 3] < 200) continue;
    const L = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
    if (L < 110) continue;
    tr += data[o]; tg += data[o + 1]; tb += data[o + 2]; tn++;
  }
}
tr = Math.round(tr / tn); tg = Math.round(tg / tn); tb = Math.round(tb / tn);
const targetLum = 0.299 * tr + 0.587 * tg + 0.114 * tb;
console.log("inner tulle target:", tr, tg, tb, "lum:", targetLum.toFixed(1));

// ---- 换色 ----
// 选区与软阈值参数
const RX = 85, RY = 450, RW = 375, RH = 790; // 裙子矩形
const T_HI = 115, T_LO = 85;                  // L>T_HI 不选，L<T_LO 全选，中间线性过渡
const L_LO = 0, L_HI = 90, OUT_LO = 55, OUT_HI = 150; // 亮度仿射重映射 [0,90]→[55,150]                              // 明暗映射的抬升量：t=(L+LIFT)/(targetLum+LIFT)

for (let y = RY; y < RY + RH; y++) {
  for (let x = RX; x < RX + RW; x++) {
    const o = (y * W + x) * 4;
    if (data[o + 3] < 8) continue;
    const r = data[o], g = data[o + 1], b = data[o + 2];
    const L = 0.299 * r + 0.587 * g + 0.114 * b;
    if (L >= T_HI) continue;
    const m = L <= T_LO ? 1 : 1 - (L - T_LO) / (T_HI - T_LO);
    const t = (OUT_LO + Math.min(L, L_HI) * ((OUT_HI - OUT_LO) / (L_HI - L_LO))) / targetLum;
    data[o]     = Math.round(r * (1 - m) + Math.min(255, tr * t) * m);
    data[o + 1] = Math.round(g * (1 - m) + Math.min(255, tg * t) * m);
    data[o + 2] = Math.round(b * (1 - m) + Math.min(255, tb * t) * m);
  }
}

await sharp(data, { raw: { width: W, height: H, channels: 4 } })
  .png({ compressionLevel: 9 })
  .toFile(GIRL);

// 预览：换色后的裙子区
await sharp(GIRL).extract({ left: 0, top: 400, width: W, height: 900 }).resize(300).png()
  .toFile(join(process.cwd(), "scratch-skirt-after.png"));
console.log("girl.png recolored");
