# -*- coding: utf-8 -*-
"""
1.mp4 人物抠像 → 无背景人物视频（VP9 alpha WebM，全程推镜版）：
  - RVM (RobustVideoMatting, mobilenetv3) 逐帧人像抠像（带循环记忆），
    全部 193 帧（8.04s）——源视频的镜头推进完整保留：人物从标准站位
    随推镜缓慢放大，下身逐渐被画框下缘裁掉，结尾停在上半身取景
  - 不经过绿幕（避免合成/再抠像的双重画质损失）：RVM 的前景色(fgr)+
    alpha(pha) 直接编码为 VP9 alpha（yuva420p）WebM——Chrome/Firefox
    原生渲染透明度，页面无需 canvas/WebGL（BoyIdleVideo.tsx 简化为
    原生 <video> + 回退）
  - 取景框 = 源全画面（720x1280，网页按舞台映射 1:1 还原参考构图），
    不做逐帧脚底锚定（推过头的下出画裁切就是参考效果的一部分）
  - Safari/iOS 对 VP9 alpha 支持不完整：组件内建静态原图回退兜底
用法：python scripts/matting-boy-idle-video.py（依赖 torch / av 与 RVM 权重）
"""
import sys
sys.path.insert(0, "D:/workspace/banyu/scratch-video1/rvm")

import subprocess
import av
import numpy as np
import torch
from model import MattingNetwork

SRC = "D:/workspace/banyu/资料/星球页 重要/最终视频/1.mp4"
OUT = "D:/workspace/banyu/banyu-web/public/videos/boy-idle-matte.webm"
CKPT = "D:/workspace/banyu/scratch-video1/rvm_mobilenetv3.pth"

# 取景框 = 源全画面（网页 1:1 舞台映射），宽高取偶
CROP = {"x": 0, "y": 0, "w": 720, "h": 1280}
ALPHA_LIFT = 0.04  # alpha 抬底：清地面阴影/光晕的半透明残影

model = MattingNetwork(variant="mobilenetv3").eval()
model.load_state_dict(torch.load(CKPT, map_location="cpu"))
rec = [None] * 4

container = av.open(SRC)
stream = container.streams.video[0]
fps = float(stream.average_rate)

# VP9 alpha WebM（ffmpeg CLI 编码：PyAV 编出的 h264 在 Chrome 解码全黑——
# 2026-12-13 实测；VP9 alpha webm 经 Chrome drawImage 实测 alpha 正确）
proc = subprocess.Popen(
    [
        "ffmpeg", "-y",
        "-f", "rawvideo", "-pix_fmt", "rgba",
        "-s", f"{CROP['w']}x{CROP['h']}", "-r", str(int(round(fps))),
        "-i", "-",
        "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p",
        "-b:v", "0", "-crf", "18", "-auto-alt-ref", "0",
        "-an", OUT,
    ],
    stdin=subprocess.PIPE,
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
    rgba = np.dstack([
        (np.clip(fgr[y : y + h, x : x + w], 0, 1) * 255).astype(np.uint8),
        (a[y : y + h, x : x + w] * 255).astype(np.uint8),
    ])
    proc.stdin.write(rgba.tobytes())

    frame_idx += 1
    if frame_idx % 20 == 0:
        print(f"{frame_idx} frames", flush=True)

proc.stdin.close()
proc.wait()
container.close()
print("done:", OUT, frame_idx, "frames")
