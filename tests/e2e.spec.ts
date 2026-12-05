import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { TEST_IDS } from "../src/types/schema";

const SCREENSHOT_DIR = path.resolve("artifacts/screenshots");

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

async function assertNoHorizontalOverflow(page: import("@playwright/test").Page) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
}

test("390x844 手機版全流程 E2E 驗證與截圖產出", async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  await page.goto("/");
  await expect(page.getByTestId(TEST_IDS.FREEDOM_BASELINE_CARD)).toBeVisible();
  await expect(page.getByTestId(TEST_IDS.SUBSTITUTE_BANNER)).toBeVisible();
  await assertNoHorizontalOverflow(page);

  // Screenshot 01: Home & Daily Overview
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "01_home_overview_390x844.png"),
  });

  // 驗證公斤 / 台斤切換與 localStorage 持久化
  await page.getByTestId(TEST_IDS.UNIT_BTN_TAIGIN).click();
  await expect(page.getByTestId(TEST_IDS.VEG_DETAIL_CARD)).toContainText("台斤 (600g)");

  // 驗證每日目標蔬菜份數調整 (3 -> 5) 與 localStorage 持久化
  const incBtn = page.getByTestId(TEST_IDS.SERVINGS_INCREASE);
  await incBtn.click();
  await incBtn.click();
  await expect(page.getByTestId(TEST_IDS.SERVINGS_VALUE)).toHaveText("5 份");
  await expect(page.getByTestId(TEST_IDS.FREEDOM_BASELINE_CARD)).toContainText("每日 5 份可食生重");

  await page.reload();
  await expect(page.getByTestId(TEST_IDS.SERVINGS_VALUE)).toHaveText("5 份");
  await expect(page.getByTestId(TEST_IDS.VEG_DETAIL_CARD)).toContainText("台斤 (600g)");

  // 切回公斤
  await page.getByTestId(TEST_IDS.UNIT_BTN_KG).click();
  await expect(page.getByTestId(TEST_IDS.VEG_DETAIL_CARD)).toContainText("公斤");

  // 驗證模組 B：三大分眾頁籤與毛豆／全穀雜糧獨立分區
  await page.getByTestId(TEST_IDS.AUDIENCE_TABS).scrollIntoViewIfNeeded();
  await page.getByTestId(TEST_IDS.TAB_PROTEIN).click();
  await expect(page.getByTestId(TEST_IDS.PROTEIN_BEAN_SECTION)).toContainText("毛豆");
  await expect(page.getByTestId(TEST_IDS.STARCH_GRAIN_NOTICE)).toContainText("甜玉米");
  await expect(page.getByTestId(TEST_IDS.STARCH_GRAIN_NOTICE)).toContainText("南瓜");
  await expect(page.getByTestId(TEST_IDS.STARCH_GRAIN_NOTICE)).toContainText("馬鈴薯");
  await assertNoHorizontalOverflow(page);

  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "02_audience_tabs_390x844.png"),
  });

  await page.getByTestId(TEST_IDS.TAB_FAMILY).click();
  await expect(page.getByTestId(TEST_IDS.AUDIENCE_TABS)).toBeVisible();
  await assertNoHorizontalOverflow(page);

  // 驗證模組 A：口語別名搜尋「大陸妹」與自訂克數 250g 即時試算
  const searchInput = page.getByTestId(TEST_IDS.VEG_SEARCH_INPUT);
  await searchInput.scrollIntoViewIfNeeded();
  await searchInput.fill("大陸妹");
  await expect(page.getByTestId(TEST_IDS.VEG_DETAIL_CARD)).toContainText("大陸妹");
  await expect(page.getByTestId(TEST_IDS.VEG_DETAIL_CARD)).toContainText("VEG_004");
  await expect(page.getByTestId(TEST_IDS.IN_SEASON_BADGE)).toHaveText("本月當季");
  await expect(page.getByTestId(TEST_IDS.SEASON_INFO)).toContainText("盛產期：11–4 月");

  const gramsInput = page.getByTestId(TEST_IDS.CUSTOM_GRAMS_INPUT);
  await gramsInput.fill("250");
  // 大陸妹廢棄率 0.081 -> 250 * 0.919 = 229.75 g -> 2.3 份
  await expect(page.getByTestId(TEST_IDS.CUSTOM_CALC_RESULT)).toContainText("229.75 g");
  await expect(page.getByTestId(TEST_IDS.CUSTOM_CALC_RESULT)).toContainText("2.3 份");
  await expect(page.getByTestId(TEST_IDS.VEG_DETAIL_CARD)).toContainText("每 10 元批發預算可獲每日參考攝取量百分比");
  await assertNoHorizontalOverflow(page);

  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "03_search_calc_390x844.png"),
  });

  // 驗證非蔬菜類（毛豆）於自訂試算區不顯示「國健署蔬菜份數」
  await searchInput.fill("毛豆");
  await expect(page.getByTestId(TEST_IDS.VEG_DETAIL_CARD)).toContainText("毛豆");
  await expect(page.getByTestId(TEST_IDS.CUSTOM_CALC_RESULT)).toContainText("可食生重換算（非蔬菜類對照）");
  await expect(page.getByTestId(TEST_IDS.CUSTOM_CALC_RESULT)).not.toContainText("國健署蔬菜份數");

  // 驗證合規免責聲明頁尾
  const footer = page.getByTestId(TEST_IDS.COMPLIANCE_FOOTER);
  await footer.scrollIntoViewIfNeeded();
  await expect(footer).toHaveAttribute("data-compliance-disclaimer", "true");
  await expect(footer).toContainText("汆燙可降低草酸與鉀含量");
  await expect(footer).toContainText("腎臟病患限鉀提醒");
  await assertNoHorizontalOverflow(page);

  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, "04_compliance_footer_390x844.png"),
  });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
