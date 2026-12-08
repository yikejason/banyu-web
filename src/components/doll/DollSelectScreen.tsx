"use client";

import { useOptionalToast } from "@/components/m3/Toast";
import { Starfield } from "@/components/planet/Starfield";
import { DOLL_OPTIONS, type DollId } from "@/lib/doll/dolls";
import {
  formatRemainingCooldown,
  getMoodCooldownStatus,
  isMoodOptionLocked,
} from "@/lib/doll/moodSelection";
import { useEffect, useRef, useState, type CSSProperties } from "react";

export function DollSelectScreen({
  onConfirm,
}: {
  onConfirm: (id: DollId) => void;
}) {
  const toast = useOptionalToast();
  const [now, setNow] = useState(() => Date.now());
  const status = getMoodCooldownStatus(now);
  const [selected, setSelected] = useState<DollId | null>(() => {
    const initial = getMoodCooldownStatus();
    if (
      (initial.phase === "can_switch" || initial.phase === "cooldown") &&
      initial.record
    ) {
      return initial.record.currentMood;
    }
    return null;
  });
  const [lockedNotice, setLockedNotice] = useState(false);
  const [shakeId, setShakeId] = useState<DollId | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 冷却期内定时刷新剩余时长，并在到达 unlockAt 那一刻自动解锁重置本轮选择权
  useEffect(() => {
    if (!status.locked || status.unlockAt === null) return;
    const waitMs = Math.min(Math.max(status.unlockAt - now + 50, 200), 60_000);
    const timer = window.setTimeout(() => {
      setNow(Date.now());
    }, waitMs);
    return () => window.clearTimeout(timer);
  }, [status.locked, status.unlockAt, now]);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const triggerLockedFeedback = (dollId: DollId) => {
    setLockedNotice(true);
    setShakeId(dollId);
    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = setTimeout(() => {
      setShakeId(null);
      shakeTimerRef.current = null;
    }, 380);
    toast?.("还没到更换时间");
  };

  const handleSelect = (dollId: DollId) => {
    const currentNow = Date.now();
    const latestStatus = getMoodCooldownStatus(currentNow);
    setNow(currentNow);
    if (isMoodOptionLocked(dollId, latestStatus)) {
      triggerLockedFeedback(dollId);
      return;
    }
    setLockedNotice(false);
    setSelected(dollId);
  };

  const handleConfirm = () => {
    if (!selected) return;
    const currentNow = Date.now();
    const latestStatus = getMoodCooldownStatus(currentNow);
    setNow(currentNow);
    if (isMoodOptionLocked(selected, latestStatus)) {
      triggerLockedFeedback(selected);
      return;
    }
    onConfirm(selected);
  };

  const remainingText = status.locked
    ? formatRemainingCooldown(status.remainingMs)
    : "";
  const isPickingOtherInSwitchPhase =
    status.phase === "can_switch" &&
    selected !== null &&
    status.record !== null &&
    selected !== status.record.currentMood;

  return (
    <main className="planet-scene relative isolate flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6">
      <Starfield />
      <div className="relative z-10 flex w-full max-w-[400px] flex-col items-center">
        <h1 className="text-center text-[1.7rem] font-medium tracking-wide">
          请选择你的心境能量
        </h1>
        <section className="planet-glass mt-7 w-full px-5 pb-8 pt-7 text-center">
          <div className="flex items-end justify-center gap-2">
            {DOLL_OPTIONS.map((doll) => {
              const active = selected === doll.id;
              const locked = isMoodOptionLocked(doll.id, status);
              const isCurrent =
                (status.phase === "can_switch" || status.phase === "cooldown") &&
                status.record?.currentMood === doll.id;
              const shaking = shakeId === doll.id;
              return (
                <button
                  key={doll.id}
                  type="button"
                  aria-disabled={locked || undefined}
                  aria-pressed={active}
                  onClick={() => handleSelect(doll.id)}
                  className={`mood-figure relative flex w-[31%] flex-col items-center rounded-3xl px-1 pb-3 pt-4 transition ${
                    locked
                      ? "mood-figure-locked"
                      : active
                        ? "mood-figure-on"
                        : "hover:bg-white/5"
                  } ${shaking ? "mood-figure-shake" : ""}`}
                >
                  {isCurrent && (
                    <span className="mood-figure-badge" aria-label="当前心境">
                      当前
                    </span>
                  )}
                  {locked && (
                    <span className="mood-figure-lock" aria-hidden>
                      <svg viewBox="0 0 20 20" fill="none" className="h-3.5 w-3.5">
                        <rect
                          x="4.5"
                          y="9"
                          width="11"
                          height="8"
                          rx="2"
                          stroke="currentColor"
                          strokeWidth="1.5"
                        />
                        <path
                          d="M7 9V6.8a3 3 0 0 1 6 0V9"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                        />
                      </svg>
                    </span>
                  )}
                  <span
                    className={`orb-halo orb3d orb-${doll.id} orb-float relative block h-28 w-28`}
                    style={{ "--ring": doll.ring } as CSSProperties}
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
                    {/* 球：PNG 素材（已烘入裁净旧星环，只留球体）+ 高光漂移 */}
                    <span className="orb3d-body">
                      <img
                        src={doll.src}
                        alt=""
                        className="h-full w-full object-contain"
                      />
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
                  <span className="mt-2 text-base font-medium">{doll.label}</span>
                  <span className="text-xs text-on-surface-variant">{doll.hint}</span>
                </button>
              );
            })}
          </div>
          {status.phase === "cooldown" ? (
            <p
              role={lockedNotice ? "alert" : "status"}
              className={`mt-6 text-sm leading-relaxed transition-colors ${
                lockedNotice ? "text-[#ffe3a8]" : "text-on-surface-variant"
              }`}
            >
              {lockedNotice
                ? `还没到更换时间（约 ${remainingText} 后解锁）`
                : `已进入 24 小时冷却期，约 ${remainingText} 后重置选择权`}
            </p>
          ) : status.phase === "can_switch" ? (
            <p
              role="status"
              className={`mt-6 text-sm leading-relaxed transition-colors ${
                isPickingOtherInSwitchPhase
                  ? "text-[#ffe3a8]"
                  : "text-on-surface-variant"
              }`}
            >
              {isPickingOtherInSwitchPhase
                ? "确认后将用掉本轮最后 1 次切换机会，并进入 24 小时冷却"
                : "已锁定当前心境，本轮仍保留 1 次切换其他心境的机会"}
            </p>
          ) : status.phase === "reset_ready" ? (
            <p className="mt-6 text-sm leading-relaxed text-on-surface-variant">
              24 小时冷却已结束，已恢复 1 次选定 + 1 次额外切换机会
            </p>
          ) : (
            <p className="mt-6 text-sm leading-relaxed text-on-surface-variant">
              选定后将锁定该心境，本轮仍保留 1 次切换其他心境的机会
            </p>
          )}
        </section>
        <button
          type="button"
          className="cover-connect mt-8"
          disabled={!selected}
          onClick={handleConfirm}
        >
          <span className="relative z-10">确认选择</span>
        </button>
      </div>
    </main>
  );
}
