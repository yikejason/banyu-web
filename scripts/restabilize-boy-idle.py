# -*- coding: utf-8 -*-
"""
boy-idle-matte.webm 机位推近稳定化（2026-12-14 用户「脚一直要固定 不能陷
进地下 随着背景一起向前推进」）：
  源片所有版本（1.mp4/绿幕版/抠像版）都带机位推近——人物在画面里逐渐
  放大、脚部 3.4s 后滑出画框（像素不存在）。页面要求脚部全程钉在原地，
  带推近的素材无法满足 → 本脚本把已抠像视频逐帧反向缩放（按实测推镜
  曲线 s_b(t)，锚点 = 烘焙焦点 0.5167w/0.56h），人物恢复恒定大小、脚部
  固定在首帧位置；t>3.2s 源片脚部已出画的区域用 2.0s 帧（腿部完整、
  站姿相同）的稳定化结果拼接（拼接线在裤腰 0.72 处、40px 交叉渐隐——
  源片全程站姿、腿部静止，拼接安全）。
  输出：恒定大小全身像 + 完整表情弧线（闭眼→抬头睁眼→定住→闭眼低头），
  脚部全程可见且固定。页面推镜全部交给 CSS/JS（平滑、脚部锚定）。
用法：python scripts/restabilize-boy-idle.py（依赖 ffmpeg / PIL / numpy）
"""
import subprocess
import numpy as np
from PIL import Image

SRC = "D:/workspace/banyu/banyu-web/public/videos/boy-idle-matte.webm"
OUT = "D:/workspace/banyu/banyu-web/public/videos/boy-idle-matte-stab.webm"
W, H = 720, 1280
FPS = 24
FRAMES = 193

# 烘焙推镜曲线 [视频秒, 缩放]：源片实测（头部宽度刚性特征与头脚距混合）
PUSH_TABLE = [
    (0.0, 1.0), (1.0, 1.02), (2.0, 1.09), (3.0, 1.17), (4.0, 1.28),
    (5.0, 1.37), (6.0, 1.47), (7.0, 1.62), (8.0, 1.72),
]
# 稳定化锚点 = 烘焙推镜焦点（人物缩放的不动点，画面比例）
ANCHOR_X, ANCHOR_Y = 0.5167, 0.56
# 拼接：腰部以下用参考帧（2.0s，腿部完整）补齐；交叉渐隐带（画面高比例）
SPLICE_Y = 0.72
SPLICE_FEATHER = 0.04  # 上下各 2% 渐隐
REF_N = 48             # 参考帧（2.0s：全身、腿部完整、眼睛睁开）


def push_scale(t):
    """推镜曲线线性插值"""
    for i in range(1, len(PUSH_TABLE)):
        t0, s0 = PUSH_TABLE[i - 1]
        t1, s1 = PUSH_TABLE[i]
        if t <= t1:
            return s0 + (t - t0) / (t1 - t0) * (s1 - s0)
    return PUSH_TABLE[-1][1]


def stabilize(img, s_b):
    """反向缩放一帧：输出 (x,y) 采样输入 (cx+(x-cx)*s_b, cy+(y-cy)*s_b)
    —— 人物恢复 s_b=1 时的恒定大小，脚部回到首帧位置"""
    cx, cy = ANCHOR_X * W, ANCHOR_Y * H
    a, e = float(s_b), float(s_b)
    c, f = cx * (1 - s_b), cy * (1 - s_b)
    return img.transform((W, H), Image.AFFINE, (a, 0, c, 0, e, f),
                         resample=Image.BICUBIC)


def main():
    # 解码：ffmpeg → rawvideo RGBA 管道（⚠️ 必须 -c:v libvpx-vp9 指定
    # alpha 感知解码器——默认 native vp9 解码器忽略 alpha 通道，解出来
    # 全帧不透明，稳定化产物就没有透明度了）
    dec = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-c:v", "libvpx-vp9", "-i", SRC,
         "-f", "rawvideo", "-pix_fmt", "rgba", "-"],
        stdout=subprocess.PIPE,
    )
    # 编码：rawvideo RGBA → VP9 alpha WebM（与抠像脚本同一管线）
    enc = subprocess.Popen(
        ["ffmpeg", "-y", "-v", "error",
         "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{W}x{H}",
         "-r", str(FPS), "-i", "-",
         "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p",
         "-b:v", "0", "-crf", "18", "-auto-alt-ref", "0",
         "-an", OUT],
        stdin=subprocess.PIPE,
    )

    frame_size = W * H * 4
    ref_stable = None       # 参考帧（2.0s）的稳定化结果（腿部完整）
    ref_np = None
    splice_top = int(SPLICE_Y * H)
    feather = int(SPLICE_FEATHER * H)

    n = 0
    while n < FRAMES:
        buf = dec.stdout.read(frame_size)
        if len(buf) < frame_size:
            break
        img = Image.frombytes("RGBA", (W, H), buf)
        t = n / FPS
        s_b = push_scale(t)
        st = stabilize(img, s_b)

        if n == REF_N:
            ref_stable = st
            ref_np = np.asarray(st).astype(np.float32)

        if ref_np is not None and s_b > 1.0:
            # 拼接：腰部以下用参考帧补齐（源片脚部出画的区域），渐隐带过渡
            cur = np.asarray(st).astype(np.float32)
            top = max(0, splice_top - feather // 2)
            bot = min(H, splice_top + feather + feather // 2)
            for y in range(top, bot):
                w = min(1.0, max(0.0, (y - (splice_top - feather // 2))
                                 / max(1, feather)))
                cur[y] = cur[y] * (1 - w) + ref_np[y] * w
            if bot < H:
                cur[bot:] = ref_np[bot:]
            st = Image.fromarray(cur.astype(np.uint8), "RGBA")

        enc.stdin.write(st.tobytes())
        n += 1
        if n % 20 == 0:
            print(f"{n} frames", flush=True)

    enc.stdin.close()
    enc.wait()
    dec.stdout.close()
    dec.wait()
    print("done:", OUT, n, "frames")


if __name__ == "__main__":
    main()
