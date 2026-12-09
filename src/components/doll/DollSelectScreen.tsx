"use client";

import { useOptionalToast } from "@/components/m3/Toast";
import { Starfield } from "@/components/planet/Starfield";
import { DOLL_OPTIONS, type DollId } from "@/lib/doll/dolls";
import {
  formatRemainingCooldown,
  getMoodCooldownStatus,
  isMoodCooldownDisabled,
  isMoodOptionLocked,
} from "@/lib/doll/moodSelection";
import { MoodOrb } from "./MoodOrb";
import { CooldownDebugToggle } from "./CooldownDebugToggle";
import { useEffect, useRef, useState } from "react";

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
    toast?.("还没到能量重置时间");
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
      {/* 调试开关（仅 development 渲染）：跳过 24h 冷却；关闭开关会清空
          记录回到全新未选定状态，此时同步清空选中态，让用户重新做第 1 次选定 */}
      {process.env.NODE_ENV === "development" && (
        <CooldownDebugToggle
          className="absolute bottom-3 left-3"
          onChanged={() => {
            const next = getMoodCooldownStatus();
            setNow(Date.now());
            setSelected(next.record ? next.record.currentMood : null);
          }}
        />
      )}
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
                  {/* 心境能量球：原内联 3D 球体标记已提取为 MoodOrb 复用组件 */}
                  <MoodOrb id={doll.id} className="h-28 w-28" />
                  <span className="mt-2 text-base font-medium">{doll.label}</span>
                  <span className="text-xs text-on-surface-variant">{doll.hint}</span>
                </button>
              );
            })}
          </div>
          {isMoodCooldownDisabled() ? (
            <p
              role="status"
              className="mt-6 text-sm leading-relaxed text-[#a8d8ff]"
            >
              调试模式：24 小时重置已关闭，可自由切换心境
            </p>
          ) : status.phase === "cooldown" ? (
            <p
              role={lockedNotice ? "alert" : "status"}
              className={`mt-6 text-sm leading-relaxed transition-colors ${
                lockedNotice ? "text-[#ffe3a8]" : "text-on-surface-variant"
              }`}
            >
              {lockedNotice
                ? `心境蓄能中，${remainingText}后能量重置`
                : `24 小时能量蓄能中，约 ${remainingText} 后能量重置`}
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
