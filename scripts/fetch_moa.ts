import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { normalizeMoaRecords, toTaipeiRocDate } from "../src/lib/moaParser";
import type {
  DailyPricesSnapshot,
  DataManifest,
  MoaRawRecord,
  SeedVegetable,
} from "../src/types/schema";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchCropCode(
  cropCode: string,
  startDateRoc: string,
  endDateRoc: string
): Promise<MoaRawRecord[]> {
  const url = `https://data.moa.gov.tw/Service/OpenData/FromM/FarmTransData.aspx?StartDate=${encodeURIComponent(startDateRoc)}&EndDate=${encodeURIComponent(endDateRoc)}&CropCode=${encodeURIComponent(cropCode)}`;
  const backoffs = [1000, 2000];

  for (let attempt = 0; attempt <= backoffs.length; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) {
        throw new Error(`MOA API HTTP ${res.status} for ${cropCode}`);
      }
      const json = (await res.json()) as unknown;
      if (!Array.isArray(json)) return [];
      return (json as MoaRawRecord[]).filter(
        (r) => r.種類代碼 === "N04" && r.作物代號 === cropCode
      );
    } catch (err) {
      if (attempt < backoffs.length) {
        await sleep(backoffs[attempt]);
        continue;
      }
      throw err;
    }
  }
  return [];
}

async function main() {
  const useSnapshotFlag = process.argv.includes("--snapshot");
  const seedsPath = path.resolve("data/seed_vegetables.json");
  const snapshotFixturePath = path.resolve("data/moa_api_snapshot.json");
  const dailyPricesPath = path.resolve("public/data/daily_prices.json");
  const seeds = JSON.parse(fs.readFileSync(seedsPath, "utf8")) as SeedVegetable[];
  const cropCodes = [...new Set(seeds.flatMap((s) => s.moa_crop_codes))];

  let rawRecords: MoaRawRecord[] = [];
  let sourceMode: DailyPricesSnapshot["source_mode"] = "LIVE";

  if (!useSnapshotFlag) {
    try {
      const now = new Date();
      const start = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
      const startRoc = toTaipeiRocDate(start);
      const endRoc = toTaipeiRocDate(now);

      const batchSize = 6;
      for (let i = 0; i < cropCodes.length; i += batchSize) {
        const batch = cropCodes.slice(i, i + batchSize);
        const batchResults = await Promise.all(
          batch.map((code) => fetchCropCode(code, startRoc, endRoc))
        );
        for (const rows of batchResults) {
          rawRecords.push(...rows);
        }
        if (i + batchSize < cropCodes.length) {
          await sleep(150);
        }
      }
      if (rawRecords.length === 0) {
        throw new Error("Live MOA API returned 0 matching records");
      }
      console.log(`Fetched ${rawRecords.length} live MOA records.`);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (process.env.CI === "true" || fs.existsSync(dailyPricesPath)) {
        console.error(
          "Live MOA fetch failed after retries; aborting without overwriting production data:",
          errMsg
        );
        process.exit(1);
      }
      console.warn(
        "Live MOA fetch failed on initial bootstrap, falling back to data/moa_api_snapshot.json:",
        errMsg
      );
      const fixture = JSON.parse(
        fs.readFileSync(snapshotFixturePath, "utf8")
      ) as {
        metadata?: { source_mode?: DailyPricesSnapshot["source_mode"] };
        records: MoaRawRecord[];
      };
      rawRecords = fixture.records;
      sourceMode =
        fixture.metadata?.source_mode === "API_SNAPSHOT_OFFLINE_MOCK"
          ? "API_SNAPSHOT_OFFLINE_MOCK"
          : "SNAPSHOT_FIXTURE";
    }
  } else {
    const fixture = JSON.parse(fs.readFileSync(snapshotFixturePath, "utf8")) as {
      metadata?: { source_mode?: DailyPricesSnapshot["source_mode"] };
      records: MoaRawRecord[];
    };
    rawRecords = fixture.records;
    sourceMode = fixture.metadata?.source_mode ?? "SNAPSHOT_FIXTURE";
  }

  const normalized = normalizeMoaRecords(rawRecords, seeds, {
    sourceMode,
  });

  const outDir = path.resolve("public/data");
  const historyDir = path.join(outDir, "history");
  fs.mkdirSync(historyDir, { recursive: true });

  const dailyPath = path.join(outDir, "daily_prices.json");
  const historyPath = path.join(historyDir, `${normalized.snapshot_date}.json`);
  const manifestPath = path.join(outDir, "manifest.json");

  const computeContentHash = (snap: DailyPricesSnapshot) =>
    crypto
      .createHash("sha256")
      .update(
        JSON.stringify({
          snapshot_date: snap.snapshot_date,
          source_mode: snap.source_mode,
          prices: snap.prices,
        })
      )
      .digest("hex");

  const nextContentHash = computeContentHash(normalized);

  if (
    fs.existsSync(dailyPath) &&
    fs.existsSync(manifestPath) &&
    fs.existsSync(historyPath)
  ) {
    try {
      const existing = JSON.parse(
        fs.readFileSync(dailyPath, "utf8")
      ) as DailyPricesSnapshot;
      if (computeContentHash(existing) === nextContentHash) {
        console.log(
          `No substantive price changes (content_sha256=${nextContentHash.slice(0, 12)}); keeping existing public/data/ files.`
        );
        return;
      }
    } catch {
      // Fall through and regenerate if existing file is unreadable
    }
  }

  const dailyJson = JSON.stringify(normalized, null, 2);
  fs.writeFileSync(dailyPath, dailyJson, "utf8");
  fs.writeFileSync(historyPath, dailyJson, "utf8");

  const sha256 = crypto.createHash("sha256").update(dailyJson).digest("hex");
  const manifest: DataManifest = {
    version: "v1-beta",
    latest_date: normalized.snapshot_date,
    generated_at: normalized.generated_at,
    data_file: "/data/daily_prices.json",
    history_file: `/data/history/${normalized.snapshot_date}.json`,
    sha256,
    source_mode: normalized.source_mode,
    vegetable_count: Object.keys(normalized.prices).length,
  };

  fs.writeFileSync(
    manifestPath,
    JSON.stringify(manifest, null, 2),
    "utf8"
  );

  console.log(
    `Generated public/data/daily_prices.json & manifest.json (date=${manifest.latest_date}, source=${manifest.source_mode}, veg=${manifest.vegetable_count})`
  );
}

main();
