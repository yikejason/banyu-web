"use client";

import {
  isMoodChargePreviewEnabled,
  isMoodCooldownDisabled,
  setMoodChargePreviewEnabled,
  setMoodCooldownDisabled,
} from "@/lib/doll/moodSelection";
import { useState } from "react";

/* 调试开关（2026-12-09 用户「测试调试期间关掉24小时重置」）：主开关切换
   「自由选择 / 24h 重置模式」；处于 24h 重置模式时额外提供「一分钟速览
   星球变化」子开关（60s 循环播放 6 个球，仅测试看效果用；自由切换时
   能量恒满值，速览无意义故隐藏）。
   状态持久化在 localStorage，切换后经 onChanged 通知父组件刷新
   （如 DollSelectScreen 重算冷却状态）。调用处需自行用
   process.env.NODE_ENV === "development" 门控渲染，生产构建不出现。
   后期下线速览功能：删除预览按钮 + moodSelection.ts 里
   MOOD_CHARGE_PREVIEW 一段即可。 */
export function CooldownDebugToggle({
  onChanged,
  className = "",
}: {
  onChanged?: (disabled: boolean) => void;
  className?: string;
}) {
  const [disabled, setDisabled] = useState(() => isMoodCooldownDisabled());
  const [preview, setPreview] = useState(() => isMoodChargePreviewEnabled());

  const toggleMode = () => {
    const next = !disabled;
    setDisabled(next);
    setMoodCooldownDisabled(next);
    onChanged?.(next);
  };

  const togglePreview = () => {
    const next = !preview;
    setPreview(next);
    setMoodChargePreviewEnabled(next);
    onChanged?.(disabled);
  };

  return (
    <div className={`flex flex-col items-start gap-2 ${className}`}>
      <button
        type="button"
        onClick={toggleMode}
        aria-pressed={disabled}
        title="调试开关：自由选择 / 24h 重置模式切换"
        className={`debug-cooldown-toggle ${disabled ? "debug-cooldown-toggle-on" : ""}`}
      >
        <span aria-hidden className="debug-cooldown-toggle-dot" />
        <span>
          {disabled
            ? "调试：自由选择已开启，点击切换为正常24重置模式"
            : "调试：24重置模式已开启，点击切换为自由选择模式"}
        </span>
      </button>
      {/* 速览子开关：仅 24h 重置模式下出现 */}
      {!disabled && (
        <button
          type="button"
          onClick={togglePreview}
          aria-pressed={preview}
          title="调试开关：60 秒循环播放能量球 6 档蓄能状态"
          className={`debug-cooldown-toggle ${preview ? "debug-cooldown-toggle-on" : ""}`}
        >
          <span aria-hidden className="debug-cooldown-toggle-dot" />
          <span>调试：一分钟速览星球变化已{preview ? "开启，点击关闭" : "关闭，点击开启"}</span>
        </button>
      )}
    </div>
  );
}
