"use client";

export type PlanetTrace = {
  id: string;
  hue: number;
  label: string;
};

/* 2026-12-10 人物集群（站立原图/脚下涟漪/轮廓光/填充光/溅射星光）已整体
   迁往 page.tsx 的 .planet-stage 全屏舞台层（参考效果图定版：人物要踩在
   场景平台上，内容流的 bottom-0 锚定对不上平台位置）。本组件只保留
   心情轨迹星点（traces）的定位层，悬浮在人物上方供点选回看；
   visual/family 随之不再需要（三色系由舞台层按 entryFamily 走） */
export function PlanetView({
  traces = [],
  activeId,
  onSelect,
}: {
  traces?: PlanetTrace[];
  activeId?: string;
  onSelect?: (id: string) => void;
}) {
  return (
    /* 星球圆球已移除（2026-12-08 用户「背后这个圆球也删掉」）：不再渲染
        aura 光晕与 SVG 星球本体；容器保留，作为心情轨迹星点（traces）的定位层 */
    <div className="relative flex min-h-0 w-full flex-1 flex-col items-center">
      <div className="relative h-64 w-64 md:h-72 md:w-72">
        {traces.slice(0, 8).map((trace, i) => {
          const angle = (i / Math.max(traces.length, 8)) * Math.PI * 2 - Math.PI / 2;
          const left = 50 + 38 * Math.cos(angle);
          const top = 53 + 15 * Math.sin(angle);
          const active = trace.id === activeId;
          return (
            <button
              key={trace.id}
              type="button"
              aria-label={trace.label}
              title={trace.label}
              onClick={() => onSelect?.(trace.id)}
              className={`absolute size-3 rounded-full -translate-x-1/2 -translate-y-1/2 shadow-[0_0_12px_currentColor] transition-transform ${active ? "scale-150 ring-2 ring-white/80" : "hover:scale-125"
                }`}
              style={{
                left: `${left}%`,
                top: `${top}%`,
                background: `hsl(${trace.hue} 80% 72%)`,
                color: `hsl(${trace.hue} 80% 72%)`,
              }}
            />
          );
        })}
      </div>
      {/* 情绪文字（暖光等）已去掉（2026-12-07 用户要求） */}
    </div>
  );
}
