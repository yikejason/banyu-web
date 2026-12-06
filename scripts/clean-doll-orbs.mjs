/**
 * 清理 dolls 球体素材：检测球体轮廓，把轮廓外的旧星环/半圆全部裁掉（alpha 置 0）。
 * - 720 条射线从球心向外找球缘（连续 5px 变暗/透明且其后 24px 基本全透明才算出球，
 *   避免环带镂空纹理的洞形成假边缘），离群射线取中位半径抗干扰
 * - 逐像素按角度查裁剪半径硬裁（沿射线采样会留网格空隙），feather px 抗锯齿羽化
 * - 原图备份在 dolls-original-backup/（不在 public 内，避免被打包上线）
 * 用法：node scripts/clean-doll-orbs.mjs [feather=1.5]
 */
import sharp from "sharp";
import { mkdirSync, copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const FILES = ["chengguang.png", "lanmo.png", "chiyan.png"];
const DIR = join(process.cwd(), "public", "dolls");
const BACKUP = join(process.cwd(), "dolls-original-backup");
const FEATHER = Number(process.argv[2] ?? 1.5);
mkdirSync(BACKUP, { recursive: true });

const lumAt = (data, W, i) => {
  const o = i * 4;
  return 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
};
// 饱和度：深红/深蓝等饱和色亮度低但属于球体，不能当"背景"裁掉
const satAt = (data, W, i) => {
  const o = i * 4;
  const r = data[o],
    g = data[o + 1],
    b = data[o + 2];
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  return mx === 0 ? 0 : (mx - mn) / mx;
};

for (const file of FILES) {
  const src = join(DIR, file);
  const { data, info } = await sharp(src)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const N = W * H;

  // 1) 球心：中心窗口内高亮不透明像素的质心
  let sx = 0,
    sy = 0,
    n = 0;
  const cx0 = W / 2,
    cy0 = H / 2;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const dx = x - cx0,
        dy = y - cy0;
      if (Math.hypot(dx, dy) > W * 0.34) continue;
      if (
        data[i * 4 + 3] > 200 &&
        (lumAt(data, W, i) > 165 || satAt(data, W, i) > 0.5)
      ) {
        sx += x;
        sy += y;
        n++;
      }
    }
  }
  const cx = sx / n,
    cy = sy / n;

  // 2) 逐射线找球缘：连续 5px 变暗/透明，且其后 24px 内基本全透明才算出球
  //    （环带镂空纹理里的洞会形成假边缘，其后是环带实体，继续向外走）
  const rays = 720;
  const edgeByRay = new Float64Array(rays).fill(-1);
  const isEmptyAfter = (ux, uy, r0) => {
    let empty = 0,
      total = 0;
    for (let r = r0; r < r0 + 24; r += 1) {
      const x = Math.round(cx + ux * r);
      const y = Math.round(cy + uy * r);
      if (x < 0 || y < 0 || x >= W || y >= H) {
        total++;
        empty++;
        continue;
      }
      total++;
      if (data[(y * W + x) * 4 + 3] < 12) empty++;
    }
    return empty / total >= 0.92;
  };
  for (let k = 0; k < rays; k++) {
    const th = (k / rays) * Math.PI * 2;
    const ux = Math.cos(th),
      uy = Math.sin(th);
    let run = 0;
    let runStart = 0;
    for (let r = 4; r < W * 0.52; r += 0.5) {
      const x = Math.round(cx + ux * r);
      const y = Math.round(cy + uy * r);
      if (x < 0 || y < 0 || x >= W || y >= H) break;
      const i = y * W + x;
      const bad =
        data[i * 4 + 3] < 140 ||
        (lumAt(data, W, i) < 128 && satAt(data, W, i) < 0.45);
      if (bad) {
        if (run === 0) runStart = r;
        run++;
      } else {
        run = 0;
      }
      if (run >= 5) {
        if (isEmptyAfter(ux, uy, r + 1)) {
          edgeByRay[k] = runStart;
          break;
        }
        // 后方仍是环带实体：跳过这一段继续找
        r += 20;
        run = 0;
      }
    }
  }
  const detected = [...edgeByRay].filter((e) => e > 0).sort((a, b) => a - b);
  const med = detected[Math.floor(detected.length / 2)];
  // 离群射线（撞上环带或凹陷）剔除后取中位半径；球是圆的，中位即真实球缘
  const central = detected.filter((e) => Math.abs(e - med) < med * 0.08);
  const R = central.length ? central[Math.floor(central.length / 2)] : med;

  // 3) 逐像素统一圆裁：星球是圆的，统一半径裁得最干净——逐射线"保留自然轮廓"
  //    会把贴着球缘的环带残段（边缘值落在容差内）留下来形成刺状残迹
  const CUT = R + 2;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      const o = (y * W + x) * 4;
      if (dist > CUT) {
        data[o + 3] = 0;
      } else if (dist > CUT - FEATHER) {
        const t = (dist - (CUT - FEATHER)) / FEATHER;
        data[o + 3] = Math.round(data[o + 3] * (1 - t));
      }
    }
  }

  const backup = join(BACKUP, file);
  if (!existsSync(backup)) copyFileSync(src, backup);
  await sharp(data, { raw: { width: W, height: H, channels: 4 } })
    .png()
    .toFile(src);
  console.log(
    `${file}: center=(${cx.toFixed(0)},${cy.toFixed(0)}) R=${R.toFixed(0)}px cut=${(R + 2).toFixed(0)}px`,
  );
}
