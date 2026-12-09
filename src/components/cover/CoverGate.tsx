"use client";

import { CoverScreen } from "@/components/cover/CoverScreen";
import { DollSelectScreen } from "@/components/doll/DollSelectScreen";
import { useOptionalToast } from "@/components/m3/Toast";
import { MoodSelectScreen } from "@/components/mood/MoodSelectScreen";
import {
  commitMoodSelection,
  getMoodSelection,
  isMoodCooldownDisabled,
} from "@/lib/doll/moodSelection";
import { getMoodCompanion, setMoodCompanion } from "@/lib/mood/companion";
import { ensureDeviceVault } from "@/lib/storage/vault";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

type Gate = "cover" | "mood" | "doll" | "app";

interface CoverGateContextValue {
  returnToCover: () => void;
}

const CoverGateContext = createContext<CoverGateContextValue>({
  returnToCover: () => {},
});

export function useCoverGate() {
  return useContext(CoverGateContext);
}

/* 入口门控：
   - 已有本地心境记录（currentMood + selectTime）：刷新/再次进入直接进入对应心境场景
     （同时跳过封面与性别选择页，沿用上次记住的人物角色）
   - 尚未选定心境：从封面页走完整流程（封面 → 选人物 → 选心境 → 星球页）
   - 在应用内点击「返回首页」可回到封面重新进入选择流程（受 24h 冷却规则约束） */
export function CoverGate({ children }: { children: React.ReactNode }) {
  const toast = useOptionalToast();
  const [gate, setGate] = useState<Gate | null>(null);
  const [ready, setReady] = useState(false);
  const [entering, setEntering] = useState(false);

  useEffect(() => {
    const saved = getMoodSelection();
    setGate(saved ? "app" : "cover");

    ensureDeviceVault()
      .then(() => setReady(true))
      .catch(() => setReady(true));
  }, []);

  useEffect(() => {
    if (entering && ready && gate === "cover") {
      setGate("mood");
      setEntering(false);
    }
  }, [entering, ready, gate]);

  const returnToCover = useCallback(() => {
    setEntering(false);
    setGate("cover");
  }, []);

  if (gate === null || (gate === "app" && !ready)) {
    return <main className="planet-scene min-h-dvh" aria-busy="true" />;
  }

  if (gate === "app") {
    return (
      <CoverGateContext.Provider value={{ returnToCover }}>
        {children}
      </CoverGateContext.Provider>
    );
  }

  if (gate === "mood") {
    return (
      <MoodSelectScreen
        initialSelected={getMoodCompanion()}
        onConfirm={(id) => {
          setMoodCompanion(id);
          setGate("doll");
        }}
      />
    );
  }

  if (gate === "doll") {
    return (
      <DollSelectScreen
        onConfirm={(id) => {
          const res = commitMoodSelection(id);
          if (res.ok) {
            // 自由切换（调试开关开启）时不弹冷却提示（2026-12-09 用户要求）
            if (res.action === "switch_locked" && !isMoodCooldownDisabled()) {
              toast?.("已切换心境，进入 24 小时冷却");
            }
            setGate("app");
          }
        }}
      />
    );
  }

  return (
    <CoverScreen
      busy={entering && !ready}
      onEnter={() => {
        setEntering(true);
        if (ready) setGate("mood");
      }}
    />
  );
}
