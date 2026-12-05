import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const BANNED_WORDS = [
  "消水腫",
  "減脂",
  "刮油",
  "排毒",
  "瘦身",
  "甩肉",
  "去水",
  "降血壓",
  "降血糖",
  "抗癌",
  "防癌",
  "治癒",
  "療效",
  "燃脂",
  "去濕",
  "降三高",
  "消暑",
  "退火",
  "補血",
  "降火",
];

function collectFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(fullPath);
    }
  }
  return results;
}

function stripDisclaimerBlocks(source: string): string {
  // Exclude JSX elements annotated with data-compliance-disclaimer="true"
  return source.replace(
    /<([a-zA-Z0-9]+)[^>]*data-compliance-disclaimer="true"[\s\S]*?<\/\1>/g,
    ""
  );
}

describe("法遵與架構憲法自動化檢核（Stage 3 Compliance Gate）", () => {
  it("食安法第 28 條禁語黑名單掃描（涵蓋 src、seed_vegetables.json 與 out/index.html，排除免責聲明區塊）", () => {
    const targetFiles = [
      ...collectFiles(path.resolve("src/app"), [".ts", ".tsx"]),
      ...collectFiles(path.resolve("src/components"), [".ts", ".tsx"]),
      ...collectFiles(path.resolve("src/lib"), [".ts", ".tsx"]),
      path.resolve("data/seed_vegetables.json"),
    ];
    const outIndexPath = path.resolve("out/index.html");
    if (fs.existsSync(outIndexPath)) {
      targetFiles.push(outIndexPath);
    }
    expect(targetFiles.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of targetFiles) {
      const raw = fs.readFileSync(file, "utf8");
      const stripped = stripDisclaimerBlocks(raw);
      for (const word of BANNED_WORDS) {
        if (stripped.includes(word)) {
          violations.push(`${path.relative(process.cwd(), file)}: 含禁語「${word}」`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("禁止在推薦或排名邏輯使用嚴格名次（#1、#2、第 1 名、第 2 名）", () => {
    const uiFiles = [
      ...collectFiles(path.resolve("src/app"), [".ts", ".tsx"]),
      ...collectFiles(path.resolve("src/components"), [".ts", ".tsx"]),
    ];
    const strictRankPattern = /#\s*1\b|#\s*2\b|第\s*[12一二]\s*名/;
    for (const file of uiFiles) {
      const content = fs.readFileSync(file, "utf8");
      expect(strictRankPattern.test(content)).toBe(false);
    }
  });

  it("ComplianceFooter 必須包含 data-compliance-disclaimer='true' 與 4 項必要法定警語", () => {
    const footerPath = path.resolve("src/components/ComplianceFooter.tsx");
    const content = fs.readFileSync(footerPath, "utf8");
    expect(content).toContain('data-compliance-disclaimer="true"');
    expect(content).toContain("未烹調生鮮可食基準");
    expect(content).toContain("汆燙可降低草酸與鉀含量");
    expect(content).toContain("腎臟病患限鉀提醒");
    expect(content).toContain("批發價基準／推估零售區間誤差警語");
  });

  it("架構鎖定：next.config.ts 必須啟用 output: 'export' 與 images.unoptimized: true", () => {
    const nextConfig = fs.readFileSync(path.resolve("next.config.ts"), "utf8");
    expect(nextConfig).toContain('output: "export"');
    expect(nextConfig).toContain("unoptimized: true");
  });

  it("資料抽象層：src/app 與 src/components 嚴禁直接 fetch('/data/...')", () => {
    const uiFiles = [
      ...collectFiles(path.resolve("src/app"), [".ts", ".tsx"]),
      ...collectFiles(path.resolve("src/components"), [".ts", ".tsx"]),
    ];
    for (const file of uiFiles) {
      const content = fs.readFileSync(file, "utf8");
      expect(/fetch\s*\(\s*['"`]\/data\//.test(content)).toBe(false);
    }
  });

  it("資料核對標註：seed_vegetables.json 全數 60 筆必須對齊 TFND InfoId=20 且具備完整產季欄位", () => {
    const seeds = JSON.parse(
      fs.readFileSync(path.resolve("data/seed_vegetables.json"), "utf8")
    ) as Array<{
      data_status: string;
      tfnd_sample_id: string;
      peak_season_months: number[];
      season_note: string;
    }>;
    expect(seeds).toHaveLength(60);
    expect(seeds.every((s) => s.data_status === "VERIFIED_TFND_INFOID20")).toBe(
      true
    );
    expect(seeds.every((s) => s.tfnd_sample_id !== "PENDING_AUDIT")).toBe(true);
    expect(
      seeds.every(
        (s) =>
          Array.isArray(s.peak_season_months) &&
          s.peak_season_months.length > 0 &&
          s.peak_season_months.every((m) => Number.isInteger(m) && m >= 1 && m <= 12) &&
          typeof s.season_note === "string" &&
          s.season_note.trim().length > 0
      )
    ).toBe(true);
  });
});
