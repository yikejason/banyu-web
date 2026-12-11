/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { getMoodSelection, saveMoodSelection } from "@/lib/doll/moodSelection";

vi.mock("@/lib/storage/vault", () => ({
  ensureDeviceVault: vi.fn(async () => {}),
}));

import { CoverGate, useCoverGate } from "./CoverGate";

function InsideApp() {
  const { returnToCover } = useCoverGate();
  return (
    <div>
      <p>inside</p>
      <button type="button" onClick={returnToCover}>
        返回首页
      </button>
    </div>
  );
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

afterEach(() => {
  cleanup();
});

test("首次进入点击开始连接进入人物选择页", async () => {
  const user = userEvent.setup();
  render(
    <CoverGate>
      <InsideApp />
    </CoverGate>,
  );

  await user.click(await screen.findByRole("button", { name: "开始连接" }));
  expect(await screen.findByRole("button", { name: "男生" })).toBeTruthy();
  expect(screen.queryByText("inside")).toBeNull();
});

test("第 1 次选定保留 1 次切换机会，使用第 2 次机会切换后锁死 24h", async () => {
  const user = userEvent.setup();
  render(
    <CoverGate>
      <InsideApp />
    </CoverGate>,
  );

  // 第 1 次选定澄光 → 剩余 1 次切换机会
  await user.click(await screen.findByRole("button", { name: "开始连接" }));
  await user.click(await screen.findByRole("button", { name: "男生" }));
  await user.click(screen.getByRole("button", { name: "确认选择" }));
  await user.click(await screen.findByRole("button", { name: /澄光/ }));
  await user.click(screen.getByRole("button", { name: "确认选择" }));

  expect(await screen.findByText("inside")).toBeTruthy();
  expect(getMoodSelection()?.currentMood).toBe("liujin");
  expect(getMoodSelection()?.remainingSwitches).toBe(1);

  // 返回首页使用最后 1 次切换机会 → 切赤焰 → 锁死 24h
  await user.click(screen.getByRole("button", { name: "返回首页" }));
  await user.click(await screen.findByRole("button", { name: "开始连接" }));
  await user.click(await screen.findByRole("button", { name: "确认选择" }));
  await user.click(await screen.findByRole("button", { name: /赤焰/ }));
  await user.click(screen.getByRole("button", { name: "确认选择" }));

  expect(await screen.findByText("inside")).toBeTruthy();
  expect(getMoodSelection()?.currentMood).toBe("jingchuan");
  expect(getMoodSelection()?.remainingSwitches).toBe(0);

  // 再次返回首页进入心境页 → 其他两个心境已锁死
  await user.click(screen.getByRole("button", { name: "返回首页" }));
  await user.click(await screen.findByRole("button", { name: "开始连接" }));
  await user.click(await screen.findByRole("button", { name: "确认选择" }));

  expect((await screen.findByRole("button", { name: /澄光/ })).getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByRole("button", { name: /蓝漠/ }).getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByRole("button", { name: /赤焰/ }).getAttribute("aria-disabled")).toBeNull();
});

test("已有本地心境记录时再次进入直接落到星球页", async () => {
  saveMoodSelection("feiyan", Date.now() - 60_000, 0);

  render(
    <CoverGate>
      <InsideApp />
    </CoverGate>,
  );

  expect(await screen.findByText("inside")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "开始连接" })).toBeNull();
});
