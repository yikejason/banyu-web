/* 能量球蓄能帧图转换（一次性脚本）：星球页标题能量球按 24h 进度切换
   6 张状态图（空 → 满）。源图 1536×1536 PNG（自带透明通道），压缩为
   256×256 WebP（显示尺寸 64-80px，2x DPR 留足余量）输出到 public/orbs/，
   按星球娃娃 id 命名（liujin=橙光 / jingchuan=赤焰） */
import sharp from "sharp";
import { existsSync } from "node:fs";
import path from "node:path";

const BASE = "D:/workspace/banyu/资料/星球页 重要/球的能量变化";
const OUT_DIR = path.resolve("public/orbs");

const SETS = [
  { srcDir: path.join(BASE, "金色/无背景"), prefix: "liujin" },
  { srcDir: path.join(BASE, "红色/无背景"), prefix: "jingchuan" },
  { srcDir: path.join(BASE, "蓝色/无背景"), prefix: "feiyan" },
];

for (const { srcDir, prefix } of SETS) {
  for (let i = 1; i <= 6; i++) {
    const src = path.join(srcDir, `${i}.png`);
    if (!existsSync(src)) {
      console.log(`${prefix}-${i}.png 源文件缺失，跳过`);
      continue;
    }
    const target = path.join(OUT_DIR, `${prefix}-${i}.webp`);
    const info = await sharp(src)
      .resize(256, 256, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 90, alphaQuality: 100 })
      .toFile(target);
    console.log(`${prefix}-${i}.webp: ${(info.size / 1024).toFixed(1)}KB`);
  }
}
