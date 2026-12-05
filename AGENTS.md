# AGENTS.md — VeggieValue TW 專案憲法與開發護欄

> 本文件為 VeggieValue TW Beta v1 的不可違反工程與法遵憲法，任何開發者或自動化代理皆必須嚴格遵守。

---

## 1. 嚴格開發紀律（Iron Rules）
1. **線性接力與 Self-Gate**：嚴格遵守 `Phase 0 → Stage 0 → Stage 1 → Stage 2 → Stage 3`，上一階段 Self-Gate 未全數通過前，禁止進入下一階段。
2. **禁止刪除或放寬測試斷言**：任何情況下皆嚴禁刪除、註解、skip 或放寬既有單元測試、法遵掃描或 Playwright E2E 斷言；測試失敗必須修正實作或資料處理邏輯。
3. **試跑資料標註**：`data/seed_vegetables.json` 全數 20 種蔬菜在未經外部 AI 與官方 TFND / MOA EIR030 核對定稿前，必須維持 `"data_status": "TRIAL_PENDING_AI_AUDIT"`。

---

## 2. 四階段精算公式（Beta v1 純明確重量版）
- **計價與份量邊界**：僅支援「公斤 / 台斤（× 0.6）」切換、每份 100g 可食生重、自訂克數試算；不提供模糊採買單位換算。
- **步驟一（批發正規化與推估零售區間）**：
  - `wholesale_per_taigin = wholesale_per_kg * 0.6`
  - `estimated_retail_range = wholesale_price * retail_markup_range`（葉菜 `1.9–2.2`、根莖瓜果 `1.6–1.9`、工廠化菇類 `1.2–1.4`）。批發價為唯一事實基準，零售區間強制附誤差警語。
- **步驟二（扣除 TFND 廢棄率之可食生重）**：
  - `edible_grams = buy_grams * (1 - waste_rate)`
  - `buy_grams_per_serving = 100 / (1 - waste_rate)`
- **步驟三（國健署蔬菜份數與實際營養量）**：
  - `servings = edible_grams / 100`
  - `actual_nutrient = servings * nutrient_mean_per_100g`
- **步驟四（每份真實批發成本與合規營養達成率）**：
  - `cost_per_serving = (wholesale_per_kg / 1000) * (100 / (1 - waste_rate))`
  - `dv_per_10_ntd = min((10 / cost_per_serving) * (nutrient_mean_per_100g / daily_reference_value) * 100, cap)`（上限 `cap = 100`）。

---

## 3. 農業部 FarmTransData 髒資料與休市回退規則
1. **作物代號為主鍵**：橋樑表必須以正式 `moa_crop_codes` 為主鍵比對，禁止僅以模糊中文品名 exact match。
2. **僅限公斤單位**：Beta v1 只處理標準「公斤」交易紀錄；遇 `交易單位` 為「把」、「公噸」或作物名稱含「(把)」等非公斤標記時，必須過濾並記錄於 parse log。
3. **冪等去重**：依 `isoDate + market_code + crop_code` 去重，確保每日多次排程重試寫入結果冪等。
4. **逐市場獨立休市回退**：週一及國定假日或單一市場延遲未更新時，必須**逐市場獨立往前追溯最近有效交易日**（平均價 > 0 且交易量 > 0），嚴禁全市場整日統一回退。若某市場追溯日期早於快照最新日期，須標註 `is_fallback: true`。
5. **異常值過濾**：偏離該作物中位數 3 倍以上（樣本數 >= 3）或單價超過合理上限（`> 500` 元/公斤）之極端價格，必須標記排除並記錄於 log。

---

## 4. TFND 標準差（SD）並列與國健署分類規則
1. **放棄嚴格名次排名**：禁止使用 `#1`、`#2`、`第 1 名`、`第 2 名` 等名次排序。若兩項蔬菜營養素差距小於聯合標準差 `sqrt(sdA^2 + sdB^2)`，視為統計並列同級，改以「% DV 分級徽章」（如 `高鉀優選`、`高纖推薦`、`高蛋白參考`、`補鈣優選`、`補鐵優選`、`平價首選`）呈現。
2. **國健署 2026 飲食指南分類**：
   - 每日目標蔬菜份數可於 `3–8` 份之間調整（預設 `3` 份）。
   - `PROTEIN_BEAN`（毛豆）屬豆魚蛋肉類，必須置於獨立對照區。
   - `STARCH_GRAIN`（甜玉米、南瓜）屬全穀雜糧類，必須明確顯示「全穀雜糧澱粉提醒」。
   - 汆燙說明統一寫為「可降低草酸與鉀含量」。

---

## 5. 食安法第 28 條法規紅線（禁語黑名單）
全站非免責聲明區塊嚴禁出現任何涉及醫療效能、改變生理機能或外觀之誇張誤解詞彙：
- **禁語黑名單**：`消水腫`、`減脂`、`刮油`、`排毒`、`瘦身`、`甩肉`、`去水`、`降血壓`、`降血糖`、`抗癌`、`防癌`、`治癒`、`療效`、`燃脂`、`去濕`。
- **免責聲明隔離**：法規警語與腎臟病限鉀提醒區塊必須標註 `data-compliance-disclaimer="true"`，自動化合規掃描測試於檢核前會排除該屬性區塊以避免誤殺。
- **必要警語**：全站必須包含「未烹調生鮮可食基準」、「汆燙可降低草酸與鉀含量」、「腎臟病患限鉀提醒」與「批發價基準／推估零售區間誤差警語」。

---

## 6. 架構鎖定、資料抽象與 `data-testid` 合約
1. **強制靜態匯出**：`next.config.ts` 必須鎖定 `output: 'export'` 與 `images: { unoptimized: true }`；禁止使用 Next.js API Routes、Server Actions 或動態 SSR。
2. **資料抽象層**：`src/app/` 與 `src/components/` 嚴禁直接 `fetch('/data/...')`，一律透過 `src/lib/dataProvider.ts` 存取靜態快照。
3. **關鍵 UI `data-testid` 合約**（定義於 `src/types/schema.ts`）：
   - `header-unit-toggle`：公斤 / 台斤切換按鈕群
   - `unit-btn-kg` / `unit-btn-taigin`：公斤與台斤按鈕
   - `servings-stepper` / `servings-decrease` / `servings-increase` / `servings-value`：每日目標份數（3–8 份）控制
   - `freedom-baseline-card`：今日批發蔬菜自由基準卡片
   - `substitute-banner`：高價菜營養平替提示區塊
   - `audience-tabs` / `tab-fiber` / `tab-protein` / `tab-family`：Module B 三大分眾頁籤
   - `protein-bean-section`：毛豆（豆魚蛋肉類）獨立對照區
   - `starch-grain-notice`：全穀雜糧澱粉提醒標籤
   - `veg-search-input`：蔬菜別名搜尋輸入框
   - `veg-detail-card`：單品菜價與精算明細卡片
   - `custom-grams-input` / `custom-calc-result`：自訂克數輸入框與試算結果
   - `compliance-footer`：免責聲明頁尾（含 `data-compliance-disclaimer="true"`）
