import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isNonKgRecord, normalizeMoaRecords, parseRocDate } from "@/lib/moaParser";
import type { MoaRawRecord, SeedVegetable } from "@/types/schema";

const seeds = JSON.parse(
  fs.readFileSync(path.resolve("data/seed_vegetables.json"), "utf8")
) as SeedVegetable[];

const snapshot = JSON.parse(
  fs.readFileSync(path.resolve("data/moa_api_snapshot.json"), "utf8")
) as {
  metadata: { source_mode: string; latest_roc_date: string };
  records: MoaRawRecord[];
};

describe("moaParser — 農業部 FarmTransData 髒資料與逐市場回退測試", () => {
  it("正確將民國日期轉換為 ISO 日期", () => {
    expect(parseRocDate("115.12.02")).toBe("2026-12-02");
    expect(parseRocDate("114.01.05")).toBe("2025-01-05");
    expect(parseRocDate("invalid")).toBeNull();
  });

  it("正確偵測並過濾非公斤單位（如「把」、「公噸」或名稱含(把)）", () => {
    expect(
      isNonKgRecord({ 交易單位: "把", 作物名稱: "蕹菜-小葉" })
    ).toBe(true);
    expect(
      isNonKgRecord({ 交易單位: "公噸", 作物名稱: "甘藍-初秋" })
    ).toBe(true);
    expect(
      isNonKgRecord({ 作物名稱: "蕹菜-小葉(把)" })
    ).toBe(true);
    expect(
      isNonKgRecord({ 交易單位: "公斤", 作物名稱: "甘藍-初秋" })
    ).toBe(false);
  });

  it("使用 moa_api_snapshot.json 驗證 4 種髒資料防護（缺欄、把、999元異常價、逐市場休市回退）", () => {
    const result = normalizeMoaRecords(snapshot.records, seeds);

    expect(result.parse_log.skipped_missing_fields).toBeGreaterThanOrEqual(1);
    expect(result.parse_log.skipped_non_kg).toBeGreaterThanOrEqual(1);
    expect(result.parse_log.skipped_outliers).toBeGreaterThanOrEqual(1);
    expect(result.parse_log.skipped_non_positive).toBeGreaterThanOrEqual(1);

    // 確認所有 60 種蔬菜皆有正規化價格輸出且 MOA 作物代號無跨菜重複綁定
    expect(Object.keys(result.prices)).toHaveLength(60);
    const seenCropCodes = new Set<string>();
    for (const seed of seeds) {
      for (const code of seed.moa_crop_codes) {
        expect(seenCropCodes.has(code)).toBe(false);
        seenCropCodes.add(code);
      }
      const p = result.prices[seed.food_id];
      expect(p).toBeDefined();
      expect(p.wholesale_avg_per_kg).toBeGreaterThan(0);
      expect(p.wholesale_avg_per_kg).toBeLessThan(500);
    }

    // 驗證 VEG_001（高麗菜）：市場 400 的 999 元異常高價必須被排除，不得拉高均價
    const veg001 = result.prices["VEG_001"];
    expect(veg001.markets.some((m) => m.avg_price_per_kg >= 500)).toBe(false);

    // 驗證逐市場獨立休市回退：市場 109 (台北一) 的 LA1 今日為 0，必須獨立回退到前一日並標記 is_fallback: true；
    // 而市場 104 (台北二) 保持最新交易日且 is_fallback: false
    const market109La1 = veg001.markets.find(
      (m) => m.market_code === "109" && m.crop_code === "LA1"
    );
    const market104La1 = veg001.markets.find(
      (m) => m.market_code === "104" && m.crop_code === "LA1"
    );
    expect(market109La1).toBeDefined();
    expect(market109La1?.is_fallback).toBe(true);
    expect(market109La1?.avg_price_per_kg).toBe(26.5);

    expect(market104La1).toBeDefined();
    expect(market104La1?.is_fallback).toBe(false);
    expect(market104La1?.trading_date).toBe(result.snapshot_date);
    expect(veg001.has_fallback_market).toBe(true);
  });

  it("依 isoDate + market_code + crop_code 冪等去重", () => {
    const duplicated: MoaRawRecord[] = [
      {
        交易日期: "115.12.02",
        種類代碼: "N04",
        作物代號: "LA1",
        作物名稱: "甘藍-初秋",
        市場代號: "104",
        市場名稱: "台北二",
        平均價: 25,
        交易量: 1000,
      },
      {
        交易日期: "115.12.02",
        種類代碼: "N04",
        作物代號: "LA1",
        作物名稱: "甘藍-初秋",
        市場代號: "104",
        市場名稱: "台北二",
        平均價: 25,
        交易量: 1000,
      },
    ];
    const result = normalizeMoaRecords(duplicated, seeds);
    expect(result.parse_log.deduplicated_count).toBe(1);
    expect(result.parse_log.accepted_records).toBe(1);
  });

  it("同市場綁定多作物代號時須依市場歸併為單一紀錄並採交易量加權均價", () => {
    const multiCodeSameMarket: MoaRawRecord[] = [
      {
        交易日期: "115.12.02",
        種類代碼: "N04",
        作物代號: "LA1",
        作物名稱: "甘藍-初秋",
        市場代號: "104",
        市場名稱: "台北二",
        平均價: 20,
        中價: 20,
        交易量: 3000,
      },
      {
        交易日期: "115.12.02",
        種類代碼: "N04",
        作物代號: "LA2",
        作物名稱: "甘藍-改良種",
        市場代號: "104",
        市場名稱: "台北二",
        平均價: 30,
        中價: 30,
        交易量: 1000,
      },
    ];
    const result = normalizeMoaRecords(multiCodeSameMarket, seeds);
    const veg001 = result.prices["VEG_001"];
    expect(veg001.market_count).toBe(1);
    expect(veg001.markets).toHaveLength(1);
    expect(veg001.markets[0].market_code).toBe("104");
    expect(veg001.markets[0].merged_crop_codes).toEqual(["LA1", "LA2"]);
    // (20*3000 + 30*1000) / 4000 = 22.5
    expect(veg001.markets[0].avg_price_per_kg).toBe(22.5);
    expect(veg001.markets[0].volume_kg).toBe(4000);
  });
});
