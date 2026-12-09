/* 星球页背景素材转换（一次性脚本）：
   资料/星球页 重要/ 下的四张背景（实为 PNG 数据、扩展名 .jpg）转成
   真 JPEG（q82）输出到 public/，按星球三色系 + 电脑/手机版命名 */
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import path from "node:path";

const SRC_DIR = "D:/workspace/banyu/资料/星球页 重要";
const OUT_DIR = path.resolve("public");

const JOBS = [
  { src: "蓝漠背景电脑.jpg", out: "planet-blue-desktop.jpg" },
  { src: "蓝漠背景手机.jpg", out: "planet-blue-mobile.jpg" },
  { src: "橙光背景电脑.jpg", out: "planet-gold-desktop.jpg" },
  { src: "橙光背景手机.jpg", out: "planet-gold-mobile.jpg" },
];

mkdirSync(OUT_DIR, { recursive: true });

for (const { src, out } of JOBS) {
  const target = path.join(OUT_DIR, out);
  const info = await sharp(path.join(SRC_DIR, src))
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(target);
  console.log(`${out}: ${info.width}x${info.height} ${(info.size / 1024).toFixed(0)}KB`);
}
