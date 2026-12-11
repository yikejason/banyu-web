/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ToastProvider } from "@/components/m3/Toast";
import { MOOD_COOLDOWN_MS, saveMoodSelection } from "@/lib/doll/moodSelection";
import { DollSelectScreen } from "./DollSelectScreen";

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe("DollSelectScreen 1+1 选择与 24h 冷却", () => {
  test("首次选择时三个心境全部开放可选", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <ToastProvider>
        <DollSelectScreen onConfirm={onConfirm} />
      </ToastProvider>,
    );

    const goldBtn = screen.getByRole("button", { name: /澄光/ });
    expect(goldBtn.getAttribute("aria-disabled")).toBeNull();

    await user.click(goldBtn);
    await user.click(screen.getByRole("button", { name: "确认选择" }));

    expect(onConfirm).toHaveBeenCalledWith("liujin");
  });

  test("第 1 次选定后（can_switch）仍保留 1 次切换其他心境的机会，且提示切换后锁定 24 小时", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    saveMoodSelection("liujin", Date.now() - 60_000, 1);

    render(
      <ToastProvider>
        <DollSelectScreen onConfirm={onConfirm} />
      </ToastProvider>,
    );

    const goldBtn = screen.getByRole("button", { name: /澄光/ });
    const redBtn = screen.getByRole("button", { name: /赤焰/ });

    expect(goldBtn.getAttribute("aria-pressed")).toBe("true");
    expect(redBtn.getAttribute("aria-disabled")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("保留 1 次切换");

    await user.click(redBtn);
    expect(redBtn.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("status").textContent).toContain("最后 1 次切换机会");

    await user.click(screen.getByRole("button", { name: "确认选择" }));
    expect(onConfirm).toHaveBeenCalledWith("jingchuan");
  });

  test("用掉切换机会进入 24h 冷却后，其他心境置灰禁点，点击弹出「还没到能量重置时间」", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    saveMoodSelection("jingchuan", Date.now() - 60_000, 0);

    render(
      <ToastProvider>
        <DollSelectScreen onConfirm={onConfirm} />
      </ToastProvider>,
    );

    const redBtn = screen.getByRole("button", { name: /赤焰/ });
    const blueBtn = screen.getByRole("button", { name: /蓝漠/ });
    const goldBtn = screen.getByRole("button", { name: /澄光/ });

    expect(redBtn.getAttribute("aria-pressed")).toBe("true");
    expect(redBtn.getAttribute("aria-disabled")).toBeNull();
    expect(blueBtn.getAttribute("aria-disabled")).toBe("true");
    expect(blueBtn.className).toContain("mood-figure-locked");
    expect(goldBtn.getAttribute("aria-disabled")).toBe("true");

    await user.click(blueBtn);

    expect(redBtn.getAttribute("aria-pressed")).toBe("true");
    expect(blueBtn.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("status").textContent).toContain("还没到能量重置时间");
    expect(screen.getByRole("alert").textContent).toContain("心境蓄能中");
    expect(screen.getByRole("alert").textContent).toContain("后能量重置");

    await user.click(screen.getByRole("button", { name: "确认选择" }));
    expect(onConfirm).toHaveBeenCalledWith("jingchuan");
  });

  test("24 小时冷却结束后全部心境解锁重置，可开始新一轮选择", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    saveMoodSelection("jingchuan", Date.now() - MOOD_COOLDOWN_MS - 1_000, 0);

    render(
      <ToastProvider>
        <DollSelectScreen onConfirm={onConfirm} />
      </ToastProvider>,
    );

    const blueBtn = screen.getByRole("button", { name: /蓝漠/ });
    expect(blueBtn.getAttribute("aria-disabled")).toBeNull();
    expect(blueBtn.className).not.toContain("mood-figure-locked");
    expect(screen.getByText(/已恢复 1 次选定 \+ 1 次额外切换机会/)).toBeTruthy();

    await user.click(blueBtn);
    await user.click(screen.getByRole("button", { name: "确认选择" }));

    expect(onConfirm).toHaveBeenCalledWith("feiyan");
  });
});
