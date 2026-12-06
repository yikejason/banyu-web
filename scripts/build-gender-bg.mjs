/**
 * 性别选择页背景（终版简化管线）：整图直用 背景.jpg（银河/月亮/掠尾弧/星球一次到位）。
 *  - cover 裁中到 900x1950（竖屏 393x852 等比），无任何合成
 *  - 弧线实测在源图 ~69.3% 高度 → CSS 人物站位 .gender-char-btn bottom ≈ 100 - 69.3 + 0.5 ≈ 31dvh
 *  - 输出 jpg q84 控制体积
 * 用法：node scripts/build-gender-bg.mjs
 */
import sharp from "sharp";
import { join } from "node:path";

const SRC = "G:/workspace/banyu/资料/性别选择页面资源/背景.jpg";
const OUT = join(process.cwd(), "public", "gender", "planet-bg.jpg");
const W = 900, H = 1950;

await sharp(SRC)
  .resize(W, H, { fit: "cover", position: "centre" })
  .jpeg({ quality: 84, mozjpeg: true })
  .toFile(OUT);
console.log(`planet-bg.jpg ${W}x${H} replaced with 背景.jpg (arc ~69.3%)`);
