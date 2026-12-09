import type { CSSProperties } from "react";
import { dollById, type DollId } from "@/lib/doll/dolls";

/* 蓄能帧图（2026-12-09 用户提供 6 张状态图：空壳 → 逐级填满）：
   有帧图的星球蓄能时按进度直接切换球体图片（24h / 6 ≈ 每 4 小时进一格，
   自由切换模式恒为满值第 6 张），能量液面 CSS 填充层不再参与；
   光环/轨迹/星点等动效不受影响。无帧图的星球暂走 CSS 填充 */
const ORB_CHARGE_FRAMES: Partial<Record<DollId, readonly string[]>> = {
  liujin: [
    "/orbs/liujin-1.webp",
    "/orbs/liujin-2.webp",
    "/orbs/liujin-3.webp",
    "/orbs/liujin-4.webp",
    "/orbs/liujin-5.webp",
    "/orbs/liujin-6.webp",
  ],
  jingchuan: [
    "/orbs/jingchuan-1.webp",
    "/orbs/jingchuan-2.webp",
    "/orbs/jingchuan-3.webp",
    "/orbs/jingchuan-4.webp",
    "/orbs/jingchuan-5.webp",
    "/orbs/jingchuan-6.webp",
  ],
  feiyan: [
    "/orbs/feiyan-1.webp",
    "/orbs/feiyan-2.webp",
    "/orbs/feiyan-3.webp",
    "/orbs/feiyan-4.webp",
    "/orbs/feiyan-5.webp",
    "/orbs/feiyan-6.webp",
  ],
};

/* 心境能量球（2026-12-09 从 DollSelectScreen 原样提取复用）：外层 3D 细环
   进动/缓摆 + 土星轨道环亮弧公转 + 球体素材 + 高光漂移 + 星光闪点；
   环/轨道全部按容器百分比定位，尺寸由调用处 className 决定
   （选择页 h-28 w-28，星球页大标题正下方 h-16 w-16）。
   charge（0~1，可选）：动态蓄能效果（星球页 24h 慢慢填满）——
   配置了蓄能帧图的星球按进度切换帧图（见 ORB_CHARGE_FRAMES，橙光）；
   未配置的星球走 CSS 方案（素材从近乎透明变实体 + 能量层从左向右填充）。
   不传 charge 则不启用（选择页保持原样） */
export function MoodOrb({
  id,
  className = "",
  charge,
}: {
  id: DollId;
  className?: string;
  charge?: number;
}) {
  const doll = dollById(id);
  const charging = typeof charge === "number";
  const progress = charging ? Math.min(Math.max(charge, 0), 1) : 1;
  // 帧图模式：按进度取当前帧（0-1/6 → 第 1 张 … 5/6-1 → 第 6 张满值）
  const frames = ORB_CHARGE_FRAMES[id];
  const ballSrc =
    charging && frames
      ? frames[Math.min(frames.length - 1, Math.floor(progress * frames.length))]
      : doll.src;
  return (
    <span
      className={`orb-halo orb3d orb-${id} orb-float relative block ${className}`}
      style={
        {
          "--ring": doll.ring,
          ...(charging
            ? { "--charge": progress, "--charge-mask": `url(${doll.src})` }
            : {}),
        } as CSSProperties
      }
    >
      {/* 外层光圈：代码画的 3D 细环，按参考视频绕各自轴转动，
          整圈进动（tumble）与缓摆（sway）两层错开，前后穿插靠 preserve-3d */}
      <span className="orb3d-precess" aria-hidden>
        <span className="orb3d-ring orb3d-ring-a" aria-hidden />
        <span className="orb3d-ring orb3d-ring-b" aria-hidden />
      </span>
      <span className="orb3d-sway" aria-hidden>
        <span className="orb3d-ring orb3d-ring-c" aria-hidden />
        <span className="orb3d-ring orb3d-ring-d" aria-hidden>
          <span className="orb3d-ring-dash" aria-hidden />
        </span>
      </span>
      {/* 行星环：贴球紧环绕，像土星环一样固定倾角围在星球周围，
          亮弧沿环轨道公转，远端转到球后、近端扫过球前；
          a=主环 b/c=副环（默认隐藏，按星球启用） */}
      <span className="orb3d-orbit" aria-hidden>
        <span className="orb3d-ring-plane orb3d-plane-a" aria-hidden>
          <span className="orb3d-ring-track" aria-hidden />
          <span className="orb3d-ring-track orb3d-ring-track-outer" aria-hidden />
          <span className="orb3d-orbit-rotor" aria-hidden>
            <span className="orb3d-ring-arc" aria-hidden />
          </span>
        </span>
        <span className="orb3d-ring-plane orb3d-plane-b" aria-hidden>
          <span className="orb3d-yaw" aria-hidden>
            <span className="orb3d-ring-pose" aria-hidden>
              <span className="orb3d-ring-track" aria-hidden />
              <span className="orb3d-ring-track orb3d-ring-track-outer" aria-hidden />
              <span className="orb3d-orbit-rotor" aria-hidden>
                <span className="orb3d-ring-arc" aria-hidden />
              </span>
            </span>
          </span>
        </span>
        <span className="orb3d-ring-plane orb3d-plane-c" aria-hidden>
          <span className="orb3d-ring-track" aria-hidden />
          <span className="orb3d-orbit-rotor" aria-hidden>
            <span className="orb3d-ring-arc" aria-hidden />
          </span>
        </span>
      </span>
      {/* 球：蓄能帧图模式下按进度切换帧图（橙光）；否则用原球体素材。
          帧图模式不做透明度渐变/液面填充（帧图已表达空→满），
          3D 光环/轨迹/星点动效完全不变 */}
      <span className="orb3d-body">
        <img
          src={ballSrc}
          alt=""
          className={`h-full w-full object-contain ${
            charging && !frames ? "orb-chargeable" : ""
          }`}
        />
        {charging && !frames && <span aria-hidden className="orb-charge-fill" />}
        <span
          className="orb-sheen"
          aria-hidden
          style={
            {
              maskImage: `url(${doll.src})`,
              WebkitMaskImage: `url(${doll.src})`,
              maskSize: "contain",
              maskPosition: "center",
              maskRepeat: "no-repeat",
            } as CSSProperties
          }
        />
      </span>
      <span className="orb-spark orb-spark-1" aria-hidden />
      <span className="orb-spark orb-spark-2" aria-hidden />
    </span>
  );
}
