import type {
  DailyPricesSnapshot,
  DailyVegetablePrice,
  MarketLatestPrice,
  MoaRawRecord,
  ParseAuditLog,
  SeedVegetable,
} from "@/types/schema";

const NON_KG_UNIT_MARKERS = new Set(["把", "公噸", "箱", "件", "包", "籃", "袋"]);
const MAX_REASONABLE_PRICE_PER_KG = 500;

export function getTaipeiIsoDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function toTaipeiRocDate(date: Date = new Date()): string {
  const [year, month, day] = getTaipeiIsoDate(date).split("-");
  return `${Number(year) - 1911}.${month}.${day}`;
}

export function parseRocDate(rocDate: string | undefined): string | null {
  if (!rocDate) return null;
  const trimmed = rocDate.trim();
  const match = /^(\d{2,3})\.(\d{2})\.(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]) + 1911;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function isNonKgRecord(record: MoaRawRecord): boolean {
  const unit = (record.交易單位 ?? record.單位 ?? "").trim();
  if (unit && unit !== "公斤") {
    return true;
  }
  if (unit && NON_KG_UNIT_MARKERS.has(unit)) {
    return true;
  }
  const cropName = (record.作物名稱 ?? "").trim();
  if (/\(把\)|（把）|\s把$/.test(cropName)) {
    return true;
  }
  return false;
}

export function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

interface CleanRecord {
  isoDate: string;
  cropCode: string;
  cropName: string;
  marketCode: string;
  marketName: string;
  avgPrice: number;
  midPrice: number | null;
  volumeKg: number;
}

export interface NormalizeOptions {
  sourceMode?: DailyPricesSnapshot["source_mode"];
  historicalMedians?: Record<string, number>;
}

export function normalizeMoaRecords(
  rawRecords: MoaRawRecord[],
  seeds: SeedVegetable[],
  options: NormalizeOptions = {}
): DailyPricesSnapshot {
  const log: ParseAuditLog = {
    total_raw_records: rawRecords.length,
    accepted_records: 0,
    deduplicated_count: 0,
    skipped_missing_fields: 0,
    skipped_non_kg: 0,
    skipped_non_positive: 0,
    skipped_outliers: 0,
    fallback_market_count: 0,
    notes: [],
  };

  const trackedCropCodes = new Set(seeds.flatMap((s) => s.moa_crop_codes));
  const dedupMap = new Map<string, CleanRecord>();

  for (const row of rawRecords) {
    if (isNonKgRecord(row)) {
      log.skipped_non_kg += 1;
      log.notes.push(
        `Skipped non-KG record: ${row.作物代號 ?? "UNKNOWN"} ${row.作物名稱 ?? ""} (${row.交易單位 ?? row.單位 ?? "name-marker"})`
      );
      continue;
    }

    const isoDate = parseRocDate(row.交易日期);
    const cropCode = row.作物代號?.trim();
    const marketCode = row.市場代號?.trim();
    const avgPrice = typeof row.平均價 === "number" ? row.平均價 : Number(row.平均價);
    const volumeKg = typeof row.交易量 === "number" ? row.交易量 : Number(row.交易量 ?? 0);

    if (!isoDate || !cropCode || !marketCode || Number.isNaN(avgPrice)) {
      log.skipped_missing_fields += 1;
      log.notes.push(
        `Skipped missing fields: date=${row.交易日期 ?? ""} crop=${cropCode ?? ""} market=${marketCode ?? ""}`
      );
      continue;
    }

    if (!trackedCropCodes.has(cropCode)) {
      continue;
    }

    if (avgPrice <= 0 || Number.isNaN(volumeKg) || volumeKg <= 0) {
      log.skipped_non_positive += 1;
      continue;
    }

    const dedupKey = `${isoDate}|${marketCode}|${cropCode}`;
    if (dedupMap.has(dedupKey)) {
      log.deduplicated_count += 1;
      continue;
    }

    const midPrice =
      typeof row.中價 === "number" && !Number.isNaN(row.中價) && row.中價 > 0
        ? row.中價
        : null;

    dedupMap.set(dedupKey, {
      isoDate,
      cropCode,
      cropName: (row.作物名稱 ?? cropCode).trim(),
      marketCode,
      marketName: (row.市場名稱 ?? marketCode).trim(),
      avgPrice,
      midPrice,
      volumeKg,
    });
  }

  // Group by cropCode for outlier filtering
  const byCrop = new Map<string, CleanRecord[]>();
  for (const rec of dedupMap.values()) {
    const arr = byCrop.get(rec.cropCode) ?? [];
    arr.push(rec);
    byCrop.set(rec.cropCode, arr);
  }

  const validRecords: CleanRecord[] = [];
  for (const [cropCode, list] of byCrop.entries()) {
    const refMedian =
      options.historicalMedians?.[cropCode] ??
      computeMedian(list.map((r) => r.avgPrice));

    for (const rec of list) {
      const exceedsCap = rec.avgPrice > MAX_REASONABLE_PRICE_PER_KG;
      const exceeds3xMedian =
        list.length >= 3 && refMedian > 0 && rec.avgPrice > refMedian * 3;
      const belowQuarterMedian =
        list.length >= 5 && refMedian > 0 && rec.avgPrice < refMedian * 0.25;
      if (exceedsCap || exceeds3xMedian || belowQuarterMedian) {
        log.skipped_outliers += 1;
        log.notes.push(
          `Excluded outlier: ${rec.cropCode} @ ${rec.marketName}(${rec.marketCode}) ${rec.isoDate} price=${rec.avgPrice} (median=${refMedian.toFixed(1)})`
        );
        continue;
      }
      validRecords.push(rec);
    }
  }

  log.accepted_records = validRecords.length;

  // Determine global latest valid trading date across snapshot
  const allDates = validRecords.map((r) => r.isoDate).sort();
  const globalLatestDate =
    allDates.length > 0 ? allDates[allDates.length - 1] : getTaipeiIsoDate();

  const prices: Record<string, DailyVegetablePrice> = {};

  for (const seed of seeds) {
    const seedCodes = new Set(seed.moa_crop_codes);
    const matching = validRecords.filter((r) => seedCodes.has(r.cropCode));

    // Per-market (+ cropCode) independent latest valid date fallback
    const latestByMarketCrop = new Map<string, CleanRecord>();
    for (const rec of matching) {
      const key = `${rec.marketCode}|${rec.cropCode}`;
      const existing = latestByMarketCrop.get(key);
      if (!existing || rec.isoDate > existing.isoDate) {
        latestByMarketCrop.set(key, rec);
      }
    }

    // Merge multiple crop codes within the same market using volume-weighted average
    const byMarket = new Map<string, CleanRecord[]>();
    for (const rec of latestByMarketCrop.values()) {
      const arr = byMarket.get(rec.marketCode) ?? [];
      arr.push(rec);
      byMarket.set(rec.marketCode, arr);
    }

    const marketEntries: MarketLatestPrice[] = Array.from(byMarket.entries())
      .map(([marketCode, group]) => {
        const latestDateInMarket = group
          .map((r) => r.isoDate)
          .sort()
          .at(-1) ?? globalLatestDate;
        const latestDayGroup = group.filter(
          (r) => r.isoDate === latestDateInMarket
        );
        const totalVol = latestDayGroup.reduce((sum, r) => sum + r.volumeKg, 0);
        const weightedAvg =
          totalVol > 0
            ? latestDayGroup.reduce((sum, r) => sum + r.avgPrice * r.volumeKg, 0) / totalVol
            : latestDayGroup.reduce((sum, r) => sum + r.avgPrice, 0) / latestDayGroup.length;

        const midItems = latestDayGroup.filter((r) => r.midPrice !== null);
        const midVol = midItems.reduce((sum, r) => sum + r.volumeKg, 0);
        const weightedMid =
          midItems.length > 0
            ? midVol > 0
              ? midItems.reduce((sum, r) => sum + (r.midPrice ?? 0) * r.volumeKg, 0) /
                midVol
              : midItems.reduce((sum, r) => sum + (r.midPrice ?? 0), 0) /
                midItems.length
            : null;

        const isFallback = latestDateInMarket < globalLatestDate;
        if (isFallback) {
          log.fallback_market_count += 1;
        }

        const sortedBySeedOrder = [...latestDayGroup].sort(
          (a, b) =>
            seed.moa_crop_codes.indexOf(a.cropCode) -
            seed.moa_crop_codes.indexOf(b.cropCode)
        );
        const primary = sortedBySeedOrder[0];
        const mergedCropCodes = sortedBySeedOrder.map((r) => r.cropCode);
        const mergedCropNames = [
          ...new Set(sortedBySeedOrder.map((r) => r.cropName)),
        ].join(" / ");

        return {
          market_code: marketCode,
          market_name: primary.marketName,
          crop_code: primary.cropCode,
          crop_name: mergedCropNames,
          merged_crop_codes: mergedCropCodes,
          trading_date: latestDateInMarket,
          avg_price_per_kg: Number(weightedAvg.toFixed(2)),
          mid_price_per_kg:
            weightedMid !== null ? Number(weightedMid.toFixed(2)) : null,
          volume_kg: Number(totalVol.toFixed(2)),
          is_fallback: isFallback,
        };
      })
      .sort((a, b) => a.market_code.localeCompare(b.market_code));

    const wholesaleAvg =
      marketEntries.length > 0
        ? Number(
            (
              marketEntries.reduce((sum, m) => sum + m.avg_price_per_kg, 0) /
              marketEntries.length
            ).toFixed(2)
          )
        : 0;

    const latestVegDate =
      marketEntries.length > 0
        ? marketEntries.map((m) => m.trading_date).sort().at(-1) ?? globalLatestDate
        : globalLatestDate;

    prices[seed.food_id] = {
      food_id: seed.food_id,
      common_name: seed.common_name,
      wholesale_avg_per_kg: wholesaleAvg,
      market_count: marketEntries.length,
      latest_trading_date: latestVegDate,
      has_fallback_market: marketEntries.some((m) => m.is_fallback),
      markets: marketEntries,
    };
  }

  return {
    snapshot_date: globalLatestDate,
    generated_at: new Date().toISOString(),
    source_mode: options.sourceMode ?? "LIVE",
    parse_log: log,
    prices,
  };
}
