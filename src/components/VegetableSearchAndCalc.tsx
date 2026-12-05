"use client";

import { useMemo, useState } from "react";
import {
  calculateCustomWeight,
  formatSeasonMonths,
  searchVegetablesByAlias,
} from "@/lib/calculator";
import {
  TEST_IDS,
  type CalculatedVegetableMetrics,
  type PriceUnit,
} from "@/types/schema";

interface VegetableSearchAndCalcProps {
  allMetrics: CalculatedVegetableMetrics[];
  selectedFoodId: string;
  onSelectVegetable: (foodId: string) => void;
  unit: PriceUnit;
}

type QuickCategory = "all" | "leafy" | "gourd_pod" | "root_spice" | "mushroom" | "other_hpa";

const QUICK_CATEGORIES: Array<{ key: QuickCategory; label: string }> = [
  { key: "all", label: "全部" },
  { key: "leafy", label: "葉菜" },
  { key: "gourd_pod", label: "瓜果豆莢" },
  { key: "root_spice", label: "根莖辛香" },
  { key: "mushroom", label: "菇蕈" },
  { key: "other_hpa", label: "全穀豆類" },
];

const ROOT_SPICE_IDS = new Set([
  "VEG_011",
  "VEG_012",
  "VEG_013",
  "VEG_041",
  "VEG_042",
  "VEG_043",
  "VEG_044",
  "VEG_045",
  "VEG_055",
  "VEG_058",
  "VEG_060",
]);

function matchesQuickCategory(
  item: CalculatedVegetableMetrics,
  cat: QuickCategory
): boolean {
  if (cat === "all") return true;
  const v = item.vegetable;
  if (cat === "other_hpa") return v.hpa_category !== "VEGETABLE";
  if (v.hpa_category !== "VEGETABLE") return false;
  if (cat === "mushroom") return v.retail_markup_range[0] === 1.2;
  if (cat === "leafy") return v.retail_markup_range[0] === 1.9;
  if (cat === "root_spice") return ROOT_SPICE_IDS.has(v.food_id);
  // gourd_pod: remaining 1.6-1.9 VEGETABLE items
  return v.retail_markup_range[0] === 1.6 && !ROOT_SPICE_IDS.has(v.food_id);
}

export function VegetableSearchAndCalc({
  allMetrics,
  selectedFoodId,
  onSelectVegetable,
  unit,
}: VegetableSearchAndCalcProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [quickCat, setQuickCat] = useState<QuickCategory>("all");
  const [customGramsStr, setCustomGramsStr] = useState("300");

  const filteredList = useMemo(() => {
    const bySearch = searchVegetablesByAlias(allMetrics, searchQuery);
    if (searchQuery.trim()) return bySearch;
    return bySearch.filter((item) => matchesQuickCategory(item, quickCat));
  }, [allMetrics, searchQuery, quickCat]);

  const selected = useMemo(() => {
    const exact = allMetrics.find(
      (m) => m.vegetable.food_id === selectedFoodId
    );
    if (searchQuery.trim() && filteredList.length > 0) {
      const stillInFilter = filteredList.some(
        (m) => m.vegetable.food_id === selectedFoodId
      );
      if (!stillInFilter) return filteredList[0];
    }
    return exact ?? filteredList[0] ?? allMetrics[0];
  }, [allMetrics, filteredList, searchQuery, selectedFoodId]);

  const customGrams = Number(customGramsStr);
  const validGrams = Number.isFinite(customGrams) && customGrams > 0 ? customGrams : 0;

  const customCalc = useMemo(() => {
    if (!selected) return null;
    return calculateCustomWeight(
      selected.vegetable,
      selected.price.wholesale_avg_per_kg,
      validGrams
    );
  }, [selected, validGrams]);

  const unitLabel = unit === "KG" ? "公斤" : "台斤 (600g)";
  const hasPrice = Boolean(
    selected && selected.price.market_count > 0 && selected.price.wholesale_avg_per_kg > 0
  );

  return (
    <section className="space-y-3" aria-label="單品菜價與純重量份量精算器">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-slate-900">
          單品菜價與純重量精算器
        </h2>
        <span className="text-[11px] text-slate-500">
          支援 {allMetrics.length} 種核心蔬菜別名
        </span>
      </div>

      <div>
        <label htmlFor="veg-search" className="sr-only">
          搜尋蔬菜名稱或口語別名
        </label>
        <input
          id="veg-search"
          type="search"
          data-testid={TEST_IDS.VEG_SEARCH_INPUT}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="輸入菜名或別名，例如：大陸妹、花椰菜、杏鮑菇..."
          className="w-full rounded-xl border border-emerald-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
        />
      </div>

      {!searchQuery.trim() && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1 overflow-x-auto pb-0.5">
            {QUICK_CATEGORIES.map((cat) => {
              const active = quickCat === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setQuickCat(cat.key)}
                  className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                    active
                      ? "bg-emerald-100 text-emerald-900"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
          <span className="shrink-0 text-[10px] text-slate-500">
            {filteredList.length}/{allMetrics.length}
          </span>
        </div>
      )}

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {filteredList.map((item) => {
          const isSelected = selected?.vegetable.food_id === item.vegetable.food_id;
          return (
            <button
              key={item.vegetable.food_id}
              type="button"
              onClick={() => onSelectVegetable(item.vegetable.food_id)}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition ${
                isSelected
                  ? "border-emerald-700 bg-emerald-700 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:border-emerald-400"
              }`}
            >
              {item.vegetable.common_name}
            </button>
          );
        })}
        {filteredList.length === 0 && (
          <p className="text-xs text-slate-500">
            找不到符合「{searchQuery}」的蔬菜，請嘗試其他別名。
          </p>
        )}
      </div>

      {selected && (
        <div
          data-testid={TEST_IDS.VEG_DETAIL_CARD}
          className="space-y-3 rounded-2xl border border-emerald-200 bg-white p-4 shadow-2xs"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="text-lg font-bold text-slate-900">
                  {selected.vegetable.common_name}
                </h3>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                  {selected.vegetable.food_id}
                </span>
                {selected.is_in_season && (
                  <span
                    data-testid={TEST_IDS.IN_SEASON_BADGE}
                    className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-semibold text-teal-900"
                  >
                    本月當季
                  </span>
                )}
                {selected.vegetable.hpa_category === "PROTEIN_BEAN" && (
                  <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-900">
                    豆魚蛋肉類
                  </span>
                )}
                {selected.vegetable.hpa_category === "STARCH_GRAIN" && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                    全穀雜糧澱粉提醒
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                別名：{selected.vegetable.aliases.join("、")}
              </p>
              <p
                data-testid={TEST_IDS.SEASON_INFO}
                className="mt-1 text-[11px] font-medium text-teal-800"
              >
                盛產期：{formatSeasonMonths(selected.vegetable.peak_season_months)}｜
                {selected.vegetable.season_note}
              </p>
            </div>

            <div className="shrink-0 text-right">
              <div className="whitespace-nowrap text-xs text-slate-500">
                批發均價（{unitLabel}）
              </div>
              <div className="whitespace-nowrap text-xl font-extrabold text-emerald-800">
                {hasPrice ? `NT$ ${selected.wholesale_display_price.toFixed(1)}` : "暫無近期行情"}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
            <div>
              <div className="text-[11px] text-slate-500">推估零售參考區間</div>
              <div className="font-bold text-slate-900">
                {hasPrice
                  ? `NT$ ${selected.retail_estimate_range[0]} – ${selected.retail_estimate_range[1]} / ${unitLabel}`
                  : "暫無近期行情"}
              </div>
              <div className="text-[10px] text-slate-500">
                品類係數 {selected.vegetable.retail_markup_range[0]}–
                {selected.vegetable.retail_markup_range[1]}x（依通路浮動）
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">
                每份 100g 可食批發成本
              </div>
              <div className="font-bold text-emerald-800">
                {hasPrice ? `NT$ ${selected.cost_per_serving_ntd.toFixed(2)} / 份` : "暫無近期行情"}
              </div>
              <div className="text-[10px] text-slate-500">
                廢棄率 {Math.round(selected.vegetable.waste_rate * 100)}% · 需買{" "}
                {selected.buy_grams_per_serving.toFixed(0)}g 生重
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-3">
            <div className="flex items-center justify-between">
              <label
                htmlFor="custom-grams-input"
                className="text-xs font-bold text-slate-800"
              >
                自訂採買克數試算（生重 g）
              </label>
              <span className="text-[11px] text-slate-500">
                耐放約 {selected.vegetable.shelf_life_days} 天
              </span>
            </div>

            <div className="mt-2 flex items-center gap-2">
              <input
                id="custom-grams-input"
                type="number"
                min={0}
                step={50}
                data-testid={TEST_IDS.CUSTOM_GRAMS_INPUT}
                value={customGramsStr}
                onChange={(e) => setCustomGramsStr(e.target.value)}
                className="w-28 rounded-lg border border-emerald-300 px-2.5 py-1.5 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
              <span className="text-xs text-slate-600">公克生重</span>
              <div className="ml-auto flex gap-1">
                {[300, 600].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCustomGramsStr(String(preset))}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100"
                  >
                    {preset}g
                  </button>
                ))}
              </div>
            </div>

            {customCalc && (
              <div
                data-testid={TEST_IDS.CUSTOM_CALC_RESULT}
                className="mt-2.5 grid grid-cols-3 items-end gap-2 rounded-lg bg-emerald-50/70 p-2.5 text-xs"
              >
                <div>
                  <div className="text-[10px] text-slate-500">扣除廢棄可食重</div>
                  <div className="font-bold text-slate-900">
                    {customCalc.edible_grams} g
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">
                    {selected.vegetable.hpa_category === "VEGETABLE"
                      ? "國健署蔬菜份數"
                      : "可食生重換算（非蔬菜類對照）"}
                  </div>
                  <div className="font-bold text-emerald-900">
                    {customCalc.servings} 份
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">推估批發總額</div>
                  <div className="font-bold text-slate-900">
                    {hasPrice
                      ? `NT$ ${customCalc.estimated_wholesale_cost_ntd.toFixed(1)}`
                      : "暫無近期行情"}
                  </div>
                </div>
                <div className="col-span-3 border-t border-emerald-200/70 pt-1.5 text-[11px] text-slate-700">
                  實際可獲營養參考：熱量 {customCalc.actual_nutrients.kcal} kcal · 蛋白{" "}
                  {customCalc.actual_nutrients.protein}g · 纖維{" "}
                  {customCalc.actual_nutrients.fiber}g · 鉀{" "}
                  {customCalc.actual_nutrients.potassium}mg
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl bg-emerald-50/50 px-3 py-2 text-[11px] text-slate-700">
            <div className="font-semibold text-emerald-900">
              每 10 元批發預算可獲每日參考攝取量百分比（% DV，上限 100%）
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
              <span>纖維 {selected.dv_per_10_ntd.fiber}%</span>
              <span>鉀 {selected.dv_per_10_ntd.potassium}%</span>
              <span>蛋白 {selected.dv_per_10_ntd.protein}%</span>
              <span>鈣 {selected.dv_per_10_ntd.calcium}%</span>
              <span>鐵 {selected.dv_per_10_ntd.iron}%</span>
            </div>
          </div>

          <div className="text-[11px] text-slate-500">
            <div>
              採計批發市場（{selected.price.market_count} 處）：
              {selected.price.markets
                .slice(0, 4)
                .map(
                  (m) =>
                    `${m.market_name} ${m.avg_price_per_kg}元(${m.trading_date.slice(5)}${m.is_fallback ? "休市回退" : ""})`
                )
                .join("、")}
            </div>
            <div className="mt-0.5">
              可食部位說明：{selected.vegetable.tfnd_part_desc}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
