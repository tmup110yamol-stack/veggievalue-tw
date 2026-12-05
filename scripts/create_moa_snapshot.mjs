import fs from "node:fs";
import path from "node:path";

const seedsPath = path.resolve("data/seed_vegetables.json");
const snapshotPath = path.resolve("data/moa_api_snapshot.json");

const seeds = JSON.parse(fs.readFileSync(seedsPath, "utf8"));
const targetCodes = [...new Set(seeds.flatMap((s) => s.moa_crop_codes))];

function toRocDate(date) {
  const iso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  const [year, month, day] = iso.split("-");
  return `${Number(year) - 1911}.${month}.${day}`;
}

async function fetchCropRecords(cropCode, startDateRoc, endDateRoc) {
  const url = `https://data.moa.gov.tw/Service/OpenData/FromM/FarmTransData.aspx?StartDate=${encodeURIComponent(startDateRoc)}&EndDate=${encodeURIComponent(endDateRoc)}&CropCode=${encodeURIComponent(cropCode)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${cropCode}`);
  const data = await res.json();
  if (!Array.isArray(data)) return [];
  return data.filter((r) => r["種類代碼"] === "N04" && r["作物代號"] === cropCode);
}

async function main() {
  const now = new Date();
  const start = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
  const startDateRoc = toRocDate(start);
  const endDateRoc = toRocDate(now);
  const apiBaseUrl = `https://data.moa.gov.tw/Service/OpenData/FromM/FarmTransData.aspx?StartDate=${startDateRoc}&EndDate=${endDateRoc}&CropCode=<code_list>`;

  let sourceMode = "LIVE";
  let liveRecords = [];
  let latestDateRoc = endDateRoc;

  try {
    // Query in parallel batches of 6 crop codes
    const batchSize = 6;
    for (let i = 0; i < targetCodes.length; i += batchSize) {
      const batch = targetCodes.slice(i, i + batchSize);
      const results = await Promise.all(
        batch.map((code) => fetchCropRecords(code, startDateRoc, endDateRoc))
      );
      for (const rows of results) {
        // Keep up to 20 most recent records per crop code
        rows.sort((a, b) =>
          String(b["交易日期"]).localeCompare(String(a["交易日期"]))
        );
        liveRecords.push(...rows.slice(0, 20));
      }
    }
    if (liveRecords.length === 0) {
      throw new Error("No matching N04 records in live MOA response");
    }
    liveRecords.sort((a, b) =>
      String(b["交易日期"]).localeCompare(String(a["交易日期"]))
    );
    latestDateRoc = liveRecords[0]["交易日期"];
    console.log(
      `Fetched live N04 records: ${liveRecords.length}, latest ROC date: ${latestDateRoc}`
    );
  } catch (err) {
    sourceMode = "API_SNAPSHOT_OFFLINE_MOCK";
    console.error("MOA API fetch failed, using OFFLINE MOCK:", err.message);
  }

  // Compute previous ROC date for fallback test
  const parts = latestDateRoc.split(".");
  const dayNum = Number(parts[2] ?? "2");
  const prevDay = String(Math.max(1, dayNum - 1)).padStart(2, "0");
  const prevDateRoc = `${parts[0]}.${parts[1]}.${prevDay}`;

  const dirtyFixtures = [
    // Case 1: Per-market holiday/empty price on latest date for market 109 (台北一) LA1,
    // while market 104 (台北二) has valid price on latest date and 109 has valid price on prevDateRoc.
    {
      交易日期: latestDateRoc,
      種類代碼: "N04",
      作物代號: "LA1",
      作物名稱: "甘藍-初秋",
      市場代號: "109",
      市場名稱: "台北一",
      上價: 0,
      中價: 0,
      下價: 0,
      平均價: 0,
      交易量: 0,
      _dirty_case: "MARKET_HOLIDAY_EMPTY",
    },
    {
      交易日期: prevDateRoc,
      種類代碼: "N04",
      作物代號: "LA1",
      作物名稱: "甘藍-初秋",
      市場代號: "109",
      市場名稱: "台北一",
      上價: 32.0,
      中價: 26.0,
      下價: 20.0,
      平均價: 26.5,
      交易量: 45200,
    },
    // Case 2: Non-KG unit (把)
    {
      交易日期: latestDateRoc,
      種類代碼: "N04",
      作物代號: "LF2",
      作物名稱: "蕹菜-小葉(把)",
      市場代號: "104",
      市場名稱: "台北二",
      交易單位: "把",
      上價: 25.0,
      中價: 22.0,
      下價: 18.0,
      平均價: 22.0,
      交易量: 1200,
      _dirty_case: "NON_KG_UNIT_BUNCH",
    },
    // Case 3: Extreme outlier price (999 NTD/kg)
    {
      交易日期: latestDateRoc,
      種類代碼: "N04",
      作物代號: "LA1",
      作物名稱: "甘藍-初秋",
      市場代號: "400",
      市場名稱: "台中市",
      上價: 1050.0,
      中價: 999.0,
      下價: 900.0,
      平均價: 999.0,
      交易量: 10,
      _dirty_case: "EXTREME_OUTLIER_999",
    },
    // Case 4: Missing required fields (missing 作物代號 & 平均價)
    {
      交易日期: latestDateRoc,
      種類代碼: "N04",
      作物名稱: "小白菜-土白菜",
      市場代號: "104",
      市場名稱: "台北二",
      交易量: 500,
      _dirty_case: "MISSING_FIELDS",
    },
  ];

  // Ensure deterministic testing of Case 1 and Case 3
  const cleanedLive = liveRecords.filter((r) => {
    if (
      r["交易日期"] === latestDateRoc &&
      (r["作物代號"] === "LA1" || r["作物代號"] === "LA2") &&
      (r["市場代號"] === "109" || r["市場代號"] === "400")
    ) {
      return false;
    }
    if (
      r["交易日期"] === prevDateRoc &&
      (r["作物代號"] === "LA1" || r["作物代號"] === "LA2") &&
      r["市場代號"] === "109"
    ) {
      return false;
    }
    return true;
  });

  // Ensure market 104 has a valid LA1 record on latestDateRoc
  const has104Latest = cleanedLive.some(
    (r) =>
      r["交易日期"] === latestDateRoc &&
      r["作物代號"] === "LA1" &&
      r["市場代號"] === "104"
  );
  if (!has104Latest) {
    cleanedLive.unshift({
      交易日期: latestDateRoc,
      種類代碼: "N04",
      作物代號: "LA1",
      作物名稱: "甘藍-初秋",
      市場代號: "104",
      市場名稱: "台北二",
      上價: 28.0,
      中價: 23.0,
      下價: 18.0,
      平均價: 23.4,
      交易量: 38000,
    });
  }

  const foundCodes = new Set(cleanedLive.map((r) => r["作物代號"]));
  const missingVeg = seeds
    .filter((s) => !s.moa_crop_codes.some((c) => foundCodes.has(c)))
    .map((s) => `${s.food_id}:${s.common_name}(${s.moa_crop_codes.join(",")})`);

  const snapshot = {
    metadata: {
      source_mode: sourceMode,
      fetched_at: new Date().toISOString(),
      api_url: apiBaseUrl,
      latest_roc_date: latestDateRoc,
      live_record_count: cleanedLive.length,
      missing_vegetables_in_sample: missingVeg,
      dirty_cases_injected: [
        "MARKET_HOLIDAY_EMPTY",
        "NON_KG_UNIT_BUNCH",
        "EXTREME_OUTLIER_999",
        "MISSING_FIELDS",
      ],
    },
    records: [...cleanedLive, ...dirtyFixtures],
  };

  fs.writeFileSync(snapshotPath, JSON.stringify(snapshot, null, 2), "utf8");
  console.log("Wrote data/moa_api_snapshot.json. source_mode =", sourceMode);
  console.log(
    "Missing vegetables:",
    missingVeg.length ? missingVeg.join("; ") : `NONE (all ${seeds.length} covered!)`
  );
}

main();
