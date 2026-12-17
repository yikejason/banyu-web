# -*- coding: utf-8 -*-
"""
旧版 RVM 重抠管线。发布蓝漠、赤焰人物视频请用 node scripts/recolor-boy-idle-glow.mjs。
星球页男生人物视频的「体外光效换色」变体管线：
  - 复用 matting-boy-idle-video.py 的 RVM 抠像（同权重/同参数，输出逐帧
    与现有 boy-idle-matte.webm 逐像素一致——金色星球继续用原片不重编）
  - 在编码前对前景 fgr 做「暖色光效 → 星球家族色」选择性重分级（规则见
    TARGETS 上方注释，2026-12-16 calib 目检定稿）：源片金色灯效烘在人物
    像素里，金色星球没问题，蓝漠/赤焰需要对应颜色。换色只改色相/S、
    保留 V（白热亮芯渐变自然保留）；皮肤带只做弱偏移+去饱和（环境光感）；
    中性色（白裤/白高领）与冷色（蓝外套）不受影响
  - 输出 public/videos/boy-idle-matte-{blue,red}.webm（VP9 alpha，
    编码参数与原片一致：yuva420p crf18）
换色规则：
  - 暖金 mask：hue∈[15°,65°] 且 S≥0.30 且 V≥0.45（饱和亮暖＝灯效；
    皮肤 S≈0.3/V≈0.6 会部分命中，由边缘带限制兜住）
  - 边缘带：pha 深内部（MinFilter 61px，向内 30px）不参与换色——
    体内暖色（金项链、肤色主体）保护，rim 反光留在轮廓带内
  - 羽化：mask 高斯模糊 2px，避免换色/原色硬边界
用法：python scripts/recolor-boy-idle-glow.py（依赖 torch / av / PIL）
"""
import sys
sys.path.insert(0, "D:/workspace/banyu/scratch-video1/rvm")

import subprocess

import av
import numpy as np
import torch
from PIL import Image, ImageFilter
from model import MattingNetwork

SRC = "D:/workspace/banyu/资料/星球页 重要/最终视频/1.mp4"
CKPT = "D:/workspace/banyu/scratch-video1/rvm_mobilenetv3.pth"
OUT_BLUE = "D:/workspace/banyu/banyu-web/public/videos/boy-idle-matte-blue.webm"
OUT_RED = "D:/workspace/banyu/banyu-web/public/videos/boy-idle-matte-red.webm"
CALIB_PNG = "D:/workspace/banyu/scratch-recolor-glow/calib-frame30.png"
CALIB_FRAME = 30  # t≈1.25s：全身站位，用于换色前后对照

CROP = {"x": 0, "y": 0, "w": 720, "h": 1280}
ALPHA_LIFT = 0.04
# 暖色重分级规则（2026-12-16 calib/fgr030+fgr150 目检定稿，与 tune.py 同步）：
#   ① 溢出带 alpha<0.65：RVM 边缘半透明像素的 RGB 是背景金光透出来的
#      （白金色 S 0.03-0.2），暖色相 hue∈[10,95] V≥0.45 一律强换色
#      （权重 0.85）并补饱和度 S→S×0.9+0.10
#   ② 体内暖域 hue∈[0,80°] 且 S≥0.04：≥28°＝灯效 wash/rim → 换家族色相
#      S×0.9；<28° 且 S<0.45＝皮肤 → 沿最短角路径偏 22%+S×0.55（环境光感）；
#      S≥0.45 的高饱和暖芯即使 <28° 也按灯效全换；强度 w=smoothstep(S/0.35)
#   ③ 中性色（白裤/白高领）与冷色（蓝外套）不受影响，V 全程保留
SAT_GATE = 0.04
HUE_MAX = 80.0
SKIN_HUE = 28.0
SKIN_SHIFT = 0.22
SKIN_DESAT = 0.55
LAMP_S = 0.45
TARGETS = [
    (OUT_BLUE, 200.0, 0.9),
    (OUT_RED, 352.0, 0.9),
]

def rgb_to_hsv(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx = rgb.max(-1)
    mn = rgb.min(-1)
    df = mx - mn
    s = np.where(mx > 0, df / np.maximum(mx, 1e-6), 0.0)
    v = mx
    hue = np.zeros_like(mx)
    m = (mx == r) & (df > 0)
    hue[m] = (60 * ((g - b) / np.maximum(df, 1e-6)) % 360)[m]
    m = (mx == g) & (df > 0)
    hue[m] = (60 * ((b - r) / np.maximum(df, 1e-6)) + 120)[m]
    m = (mx == b) & (df > 0)
    hue[m] = (60 * ((r - g) / np.maximum(df, 1e-6)) + 240)[m]
    return hue, s, v

def hsv_to_rgb(h, s, v):
    h6 = (h % 360) / 60.0
    i = np.floor(h6).astype(np.int32) % 6
    f = h6 - np.floor(h6)
    p = v * (1 - s)
    q = v * (1 - s * f)
    t = v * (1 - s * (1 - f))
    r = np.choose(i, [v, q, p, p, t, v])
    g = np.choose(i, [t, v, v, q, p, p])
    b = np.choose(i, [p, p, t, v, v, q])
    return np.stack([r, g, b], -1)

def regrade(rgb, alpha, target_hue, s_scale):
    hue, s, v = rgb_to_hsv(rgb)
    # ① 溢出带（半透明轮廓）：背景金光透出，强换色
    spill = (alpha < 0.65) & (hue >= 10) & (hue <= 95) & (v >= 0.45)
    # ② 体内暖域
    w = np.clip(s / 0.35, 0, 1)
    w = w * w * (3 - 2 * w)
    glow = (hue <= HUE_MAX) & (s >= SAT_GATE)
    skin = glow & (hue < SKIN_HUE) & (s < LAMP_S)
    dh = ((target_hue - hue + 180) % 360) - 180
    h2 = np.where(spill, target_hue, np.where(glow & ~skin, target_hue, np.where(skin, (hue + dh * SKIN_SHIFT) % 360, hue)))
    s_spill = np.clip(s * 0.9 + 0.10, 0, 0.75)
    s2 = np.where(
        spill,
        s_spill,
        np.where(glow & ~skin, np.clip(s * s_scale, 0, 1), np.where(skin, s * SKIN_DESAT, s)),
    )
    new = hsv_to_rgb(h2, s2, v)
    w_base = np.where(glow | skin, w, 0.0)
    wgt = (np.maximum(w_base, np.where(spill, 0.85, 0.0)) * (alpha > 0.02))[..., None]
    return rgb * (1 - wgt) + new * wgt

model = MattingNetwork(variant="mobilenetv3").eval()
model.load_state_dict(torch.load(CKPT, map_location="cpu"))
rec = [None] * 4

container = av.open(SRC)
stream = container.streams.video[0]
fps = float(stream.average_rate)

# VP9 alpha WebM ×2（与原片同参数），蓝/红各一条
procs = []
for out, _target_hue, _s_scale in TARGETS:
    procs.append(
        subprocess.Popen(
            [
                "ffmpeg", "-y",
                "-f", "rawvideo", "-pix_fmt", "rgba",
                "-s", f"{CROP['w']}x{CROP['h']}", "-r", str(int(round(fps))),
                "-i", "-",
                "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p",
                "-b:v", "0", "-crf", "18", "-auto-alt-ref", "0",
                "-an", out,
            ],
            stdin=subprocess.PIPE,
        )
    )

frame_idx = 0
for frame in container.decode(video=0):
    src = np.asarray(frame.to_image(), dtype=np.float32) / 255.0
    t = torch.from_numpy(src).permute(2, 0, 1)[None]
    with torch.no_grad():
        fgr, pha, *rec = model(t, *rec, downsample_ratio=0.3)
    fgr = fgr[0].permute(1, 2, 0).numpy()
    a = np.clip((pha[0, 0].numpy() - ALPHA_LIFT) / (1 - ALPHA_LIFT), 0, 1)

    x, y, w, h = CROP["x"], CROP["y"], CROP["w"], CROP["h"]
    fgr_c = np.clip(fgr[y : y + h, x : x + w], 0, 1)
    a_c = a[y : y + h, x : x + w]

    outs = []
    for _out, target_hue, s_scale in TARGETS:
        outs.append((np.clip(regrade(fgr_c, a_c, target_hue, s_scale), 0, 1) * 255).astype(np.uint8))

    if frame_idx == CALIB_FRAME:
        # 校准帧：原片 | 蓝变体 | 红变体 三联，供人工核对换色范围
        a255 = (a_c * 255).astype(np.uint8)
        strips = [(fgr_c * 255).astype(np.uint8)] + outs
        canvas = np.zeros((CROP["h"], CROP["w"] * 3, 4), dtype=np.uint8)
        for i, st in enumerate(strips):
            canvas[:, i * CROP["w"] : (i + 1) * CROP["w"], :3] = st
            canvas[:, i * CROP["w"] : (i + 1) * CROP["w"], 3] = a255
        Image.fromarray(canvas).save(CALIB_PNG)
        print(f"calib saved: {CALIB_PNG}（左=原片 中=蓝 右=红）", flush=True)

    rgba_common = (a_c * 255).astype(np.uint8)
    for proc, blended in zip(procs, outs):
        rgba = np.dstack([blended, rgba_common])
        proc.stdin.write(rgba.tobytes())

    frame_idx += 1
    if frame_idx % 20 == 0:
        print(f"{frame_idx} frames", flush=True)

for proc in procs:
    proc.stdin.close()
for proc in procs:
    proc.wait()
container.close()
print("done:", OUT_BLUE, "and", OUT_RED, frame_idx, "frames")
