import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  areStatisticallyTied,
  calculateBuyWeightPerServing,
  calculateCostPerServing,
  calculateCustomWeight,
  calculateDvPer10Ntd,
  calculateEdibleWeight,
  calculateFreedomBaseline,
  calculateServings,
  calculateSubstituteSuggestions,
  calculateVegetableMetrics,
  estimateRetailRange,
  filterByAudienceTab,
  formatSeasonMonths,
  isInSeason,
  normalizeWholesalePrice,
  searchVegetablesByAlias,
} from "@/lib/calculator";
import { normalizeMoaRecords } from "@/lib/moaParser";
import type { MoaRawRecord, SeedVegetable } from "@/types/schema";

const seeds = JSON.parse(
  fs.readFileSync(path.resolve("data/seed_vegetables.json"), "utf8")
) as SeedVegetable[];

const snapshot = JSON.parse(
  fs.readFileSync(path.resolve("data/moa_api_snapshot.json"), "utf8")
) as { records: MoaRawRecord[] };

describe("calculator — 四階段精算引擎與合規分類測試", () => {
  it("步驟一：正確計算公斤／台斤（× 0.6）與推估零售區間", () => {
    expect(normalizeWholesalePrice(50, "KG")).toBe(50);
    expect(normalizeWholesalePrice(50, "TAIGIN")).toBe(30);
    expect(estimateRetailRange(50, [1.9, 2.2], "KG")).toEqual([95, 110]);
    expect(estimateRetailRange(50, [1.9, 2.2], "TAIGIN")).toEqual([57, 66]);
  });

  it("步驟二與三：扣除 TFND 廢棄率之可食生重、份數與每份需買生重", () => {
    // 地瓜葉 waste_rate = 0.20
    expect(calculateEdibleWeight(500, 0.2)).toBe(400);
    expect(calculateServings(400)).toBe(4);
    expect(calculateBuyWeightPerServing(0.2)).toBe(125);
  });

  it("步驟四：計算每份真實批發成本與設上限之 % DV / 10 元", () => {
    // 批發 40 元/kg，廢棄率 0.20 -> 每份需買 125g -> 40/1000 * 125 = 5 元/份
    const costPerServing = calculateCostPerServing(40, 0.2);
    expect(costPerServing).toBe(5);
    // 每 10 元可買 2 份；鉀 401mg / 3500mg * 100 * 2 = 22.9%
    expect(calculateDvPer10Ntd(costPerServing, 401, 3500, 100)).toBe(22.9);
    // 測試上限 cap = 100
    expect(calculateDvPer10Ntd(0.5, 500, 100, 100)).toBe(100);
  });

  it("TFND 標準差（SD）並列判斷與禁用嚴格 #1/#2 名次", () => {
    // 小白菜纖維 1.3 ± 0.2 vs 青江菜纖維 1.4 ± 0.2 => |0.1| <= sqrt(0.08)=0.283 => 統計並列
    expect(
      areStatisticallyTied({ mean: 1.3, sd: 0.2 }, { mean: 1.4, sd: 0.2 })
    ).toBe(true);
    // 高麗菜鉀 187 ± 22 vs 紅莧菜鉀 530 ± 58 => |343| > sqrt(22^2+58^2)=62.03 => 非並列
    expect(
      areStatisticallyTied({ mean: 187, sd: 22 }, { mean: 530, sd: 58 })
    ).toBe(false);
  });

  it("自訂克數試算與口語別名搜尋（大陸妹、花椰菜）", () => {
    const normalized = normalizeMoaRecords(snapshot.records, seeds);
    const allMetrics = seeds.map((s) =>
      calculateVegetableMetrics(s, normalized.prices[s.food_id], "KG")
    );

    const searchResult = searchVegetablesByAlias(allMetrics, "大陸妹");
    expect(searchResult.map((m) => m.vegetable.food_id)).toContain("VEG_004");

    const brocResult = searchVegetablesByAlias(allMetrics, "花椰菜");
    expect(brocResult.map((m) => m.vegetable.food_id)).toEqual(
      expect.arrayContaining(["VEG_009", "VEG_010"])
    );

    const cabbage = seeds.find((s) => s.food_id === "VEG_001")!;
    const custom = calculateCustomWeight(cabbage, 30, 500);
    expect(custom.edible_grams).toBe(455);
    expect(custom.servings).toBe(4.55);
    expect(custom.estimated_wholesale_cost_ntd).toBe(15);
    expect(custom.actual_nutrients.fiber).toBeCloseTo(5.0, 1);
  });

  it("國健署分類隔離（毛豆 PROTEIN_BEAN 獨立、玉米南瓜 STARCH_GRAIN）與模組 C 自由基準／平替", () => {
    const normalized = normalizeMoaRecords(snapshot.records, seeds);
    const allMetrics = seeds.map((s) =>
      calculateVegetableMetrics(s, normalized.prices[s.food_id], "KG")
    );

    const grouped = filterByAudienceTab(allMetrics, "protein");
    expect(
      grouped.vegetables.every((m) => m.vegetable.hpa_category === "VEGETABLE")
    ).toBe(true);
    expect(grouped.proteinBeans.map((m) => m.vegetable.food_id)).toEqual(["VEG_018"]);
    expect(grouped.starchGrains.map((m) => m.vegetable.food_id)).toEqual(
      expect.arrayContaining(["VEG_019", "VEG_020", "VEG_046"])
    );

    const baseline3 = calculateFreedomBaseline(allMetrics, 3);
    const baseline5 = calculateFreedomBaseline(allMetrics, 5);
    expect(baseline3.cheapest_three).toHaveLength(3);
    expect(baseline5.min_daily_wholesale_cost_ntd).toBeGreaterThan(
      baseline3.min_daily_wholesale_cost_ntd
    );

    const sub = calculateSubstituteSuggestions(allMetrics);
    expect(sub.recommended_substitutes.length).toBeGreaterThan(0);
    expect(
      sub.recommended_substitutes.map((m) => m.vegetable.food_id)
    ).not.toContain("VEG_012");
  });

  it("反轉輸入陣列順序後，三大分眾排序結果完全一致（無非遞移循環）", () => {
    const normalized = normalizeMoaRecords(snapshot.records, seeds);
    const allMetrics = seeds.map((s) =>
      calculateVegetableMetrics(s, normalized.prices[s.food_id], "KG")
    );
    const reversed = [...allMetrics].reverse();

    for (const tab of ["fiber", "protein", "family"] as const) {
      const forwardIds = filterByAudienceTab(allMetrics, tab).vegetables.map(
        (m) => m.vegetable.food_id
      );
      const reversedIds = filterByAudienceTab(reversed, tab).vegetables.map(
        (m) => m.vegetable.food_id
      );
      expect(reversedIds).toEqual(forwardIds);
    }
  });

  it("低鉀低纖低價蔬菜（白蘿蔔、高麗菜）不可因低價洗榜獲得高鉀優選或高纖推薦", () => {
    const cheapRadish = seeds.find((s) => s.food_id === "VEG_012")!;
    const cheapCabbage = seeds.find((s) => s.food_id === "VEG_001")!;

    const radishMetrics = calculateVegetableMetrics(
      cheapRadish,
      {
        food_id: "VEG_012",
        common_name: "白蘿蔔",
        wholesale_avg_per_kg: 10,
        market_count: 1,
        latest_trading_date: "2026-12-02",
        has_fallback_market: false,
        markets: [],
      },
      "KG"
    );
    const cabbageMetrics = calculateVegetableMetrics(
      cheapCabbage,
      {
        food_id: "VEG_001",
        common_name: "高麗菜",
        wholesale_avg_per_kg: 12,
        market_count: 1,
        latest_trading_date: "2026-12-02",
        has_fallback_market: false,
        markets: [],
      },
      "KG"
    );

    expect(radishMetrics.badges).not.toContain("高鉀優選");
    expect(radishMetrics.badges).not.toContain("高纖推薦");
    expect(cabbageMetrics.badges).not.toContain("高鉀優選");
    expect(cabbageMetrics.badges).not.toContain("高纖推薦");
  });

  it("is_in_season 與 formatSeasonMonths 當季月份判斷正確（含跨年冬春季、全年與分段產季）", () => {
    // 跨年冬春季 [11,12,1,2,3]
    expect(isInSeason([11, 12, 1, 2, 3], 12)).toBe(true);
    expect(isInSeason([11, 12, 1, 2, 3], 1)).toBe(true);
    expect(isInSeason([11, 12, 1, 2, 3], 7)).toBe(false);
    expect(formatSeasonMonths([11, 12, 1, 2, 3, 4])).toBe("11–4 月");

    // 全年 [1..12]
    expect(isInSeason([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 8)).toBe(true);
    expect(formatSeasonMonths([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])).toBe("全年");

    // 春秋兩季 [4,5,6,10,11,12]
    expect(isInSeason([4, 5, 6, 10, 11, 12], 12)).toBe(true);
    expect(isInSeason([4, 5, 6, 10, 11, 12], 8)).toBe(false);
    expect(formatSeasonMonths([4, 5, 6, 10, 11, 12])).toBe("4–6 月、10–12 月");

    const cabbage = seeds.find((s) => s.food_id === "VEG_001")!;
    const winterMetrics = calculateVegetableMetrics(
      cabbage,
      {
        food_id: "VEG_001",
        common_name: "高麗菜",
        wholesale_avg_per_kg: 20,
        market_count: 1,
        latest_trading_date: "2026-12-05",
        has_fallback_market: false,
        markets: [],
      },
      "KG",
      12
    );
    const summerMetrics = calculateVegetableMetrics(
      cabbage,
      {
        food_id: "VEG_001",
        common_name: "高麗菜",
        wholesale_avg_per_kg: 20,
        market_count: 1,
        latest_trading_date: "2026-12-05",
        has_fallback_market: false,
        markets: [],
      },
      "KG",
      7
    );
    expect(winterMetrics.is_in_season).toBe(true);
    expect(summerMetrics.is_in_season).toBe(false);
  });

  it("無行情（0 / NaN / Infinity / null / undefined）不崩潰且不排入推薦首位，搜尋「菜豆」優先命中 VEG_056", () => {
    // NaN / Infinity / null / undefined 防護
    expect(normalizeWholesalePrice(Number.NaN, "KG")).toBe(0);
    expect(normalizeWholesalePrice(Number.POSITIVE_INFINITY, "TAIGIN")).toBe(0);
    expect(normalizeWholesalePrice(null as unknown as number, "KG")).toBe(0);
    expect(estimateRetailRange(undefined as unknown as number, [1.6, 1.9], "KG")).toEqual([0, 0]);
    expect(calculateEdibleWeight(Number.NaN, 0.2)).toBe(0);
    expect(calculateBuyWeightPerServing(Number.NaN)).toBe(0);
    expect(calculateServings(Number.NaN)).toBe(0);
    expect(calculateCostPerServing(0, 0.2)).toBe(0);
    expect(calculateCostPerServing(Number.NaN, 0.2)).toBe(0);
    expect(calculateDvPer10Ntd(0, 300, 3500)).toBe(0);
    expect(calculateDvPer10Ntd(Number.NaN, 300, 3500)).toBe(0);

    const normalized = normalizeMoaRecords(snapshot.records, seeds);
    const allMetrics = seeds.map((s) =>
      calculateVegetableMetrics(s, normalized.prices[s.food_id], "KG")
    );

    const cabbage = seeds.find((s) => s.food_id === "VEG_001")!;
    const customZero = calculateCustomWeight(
      cabbage,
      undefined as unknown as number,
      Number.NaN
    );
    expect(customZero.edible_grams).toBe(0);
    expect(customZero.servings).toBe(0);
    expect(customZero.estimated_wholesale_cost_ntd).toBe(0);

    // 模擬某高纖菜（VEG_050 黑木耳）無近期行情（wholesale_avg_per_kg: 0）
    const withZeroItem = allMetrics.map((m) =>
      m.vegetable.food_id === "VEG_050"
        ? calculateVegetableMetrics(
            m.vegetable,
            {
              ...m.price,
              wholesale_avg_per_kg: 0,
              market_count: 0,
              markets: [],
            },
            "KG"
          )
        : m
    );

    for (const tab of ["fiber", "protein", "family"] as const) {
      const sorted = filterByAudienceTab(withZeroItem, tab).vegetables;
      expect(sorted[0].cost_per_serving_ntd).toBeGreaterThan(0);
      const zeroIdx = sorted.findIndex((m) => m.vegetable.food_id === "VEG_050");
      expect(zeroIdx).toBe(sorted.length - 1);
    }

    // 搜尋「菜豆」優先精準命中 VEG_056（菜豆）
    const beanResults = searchVegetablesByAlias(allMetrics, "菜豆");
    expect(beanResults.length).toBeGreaterThan(0);
    expect(beanResults[0].vegetable.food_id).toBe("VEG_056");
  });
});
