"use client";

import { filterByAudienceTab } from "@/lib/calculator";
import {
  TEST_IDS,
  type AudienceTabKey,
  type CalculatedVegetableMetrics,
  type PriceUnit,
} from "@/types/schema";

interface AudienceRecommendationsProps {
  allMetrics: CalculatedVegetableMetrics[];
  activeTab: AudienceTabKey;
  onTabChange: (tab: AudienceTabKey) => void;
  unit: PriceUnit;
  onSelectVegetable: (foodId: string) => void;
}

const TAB_CONFIG: Array<{
  key: AudienceTabKey;
  testId: string;
  label: string;
  subtitle: string;
}> = [
  {
    key: "fiber",
    testId: TEST_IDS.TAB_FIBER,
    label: "高纖低熱量",
    subtitle: "聚焦每份可食成本、膳食纖維與鉀含量之分級參考（統計誤差內採同級呈現）",
  },
  {
    key: "protein",
    testId: TEST_IDS.TAB_PROTEIN,
    label: "蛋白與礦物質",
    subtitle: "依國健署分類將蔬菜、毛豆（豆魚蛋肉類）與全穀雜糧清楚分區呈現",
  },
  {
    key: "family",
    testId: TEST_IDS.TAB_FAMILY,
    label: "家庭防坑囤菜",
    subtitle: "對照每 100g 可食真實成本、補鈣／補鐵參考與冷藏耐放天數",
  },
];

function VegetableRow({
  item,
  unit,
  activeTab,
  onSelect,
}: {
  item: CalculatedVegetableMetrics;
  unit: PriceUnit;
  activeTab: AudienceTabKey;
  onSelect: () => void;
}) {
  const unitLabel = unit === "KG" ? "kg" : "台斤";
  const n = item.vegetable.nutrients_per_100g;
  const hasPrice = item.price.market_count > 0 && item.price.wholesale_avg_per_kg > 0;

  return (
    <button
      type="button"
      onClick={onSelect}
      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-emerald-400"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-bold text-slate-900">
              {item.vegetable.common_name}
            </span>
            {item.is_in_season && (
              <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-semibold text-teal-900">
                本月當季
              </span>
            )}
            {item.vegetable.is_dark_green && (
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                深色蔬菜
              </span>
            )}
            {item.price.has_fallback_market && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                含休市回退市場
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {hasPrice
              ? `批發均價 ${item.wholesale_display_price.toFixed(1)} 元/${unitLabel}`
              : "暫無近期行情"}{" "}
            · 廢棄率 {Math.round(item.vegetable.waste_rate * 100)}%（1份需買{" "}
            {item.buy_grams_per_serving.toFixed(0)}g）
          </p>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-sm font-extrabold text-emerald-800">
            {hasPrice ? `NT$ ${item.cost_per_serving_ntd.toFixed(2)}` : "暫無近期行情"}
          </div>
          <div className="text-[10px] text-slate-500">每份 100g 可食成本</div>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-1">
        {item.badges
          .filter((badge) => badge !== "深色蔬菜")
          .slice(0, 4)
          .map((badge) => (
            <span
              key={badge}
              className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-900"
            >
              {badge}
            </span>
          ))}
      </div>

      <div className="mt-2 grid grid-cols-3 gap-1.5 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
        {activeTab === "fiber" && (
          <>
            <div>
              纖維 <strong className="text-slate-900">{n.fiber.mean}g</strong>
            </div>
            <div>
              鉀 <strong className="text-slate-900">{n.potassium.mean}mg</strong>
            </div>
            <div>
              熱量 <strong className="text-slate-900">{n.kcal.mean} kcal</strong>
            </div>
          </>
        )}
        {activeTab === "protein" && (
          <>
            <div>
              蛋白 <strong className="text-slate-900">{n.protein.mean}g</strong>
            </div>
            <div>
              鉀 <strong className="text-slate-900">{n.potassium.mean}mg</strong>
            </div>
            <div>
              鐵 <strong className="text-slate-900">{n.iron.mean}mg</strong>
            </div>
          </>
        )}
        {activeTab === "family" && (
          <>
            <div>
              耐放 <strong className="text-slate-900">{item.vegetable.shelf_life_days} 天</strong>
            </div>
            <div>
              鈣 <strong className="text-slate-900">{n.calcium.mean}mg</strong>
            </div>
            <div>
              鐵 <strong className="text-slate-900">{n.iron.mean}mg</strong>
            </div>
          </>
        )}
      </div>
    </button>
  );
}

export function AudienceRecommendations({
  allMetrics,
  activeTab,
  onTabChange,
  unit,
  onSelectVegetable,
}: AudienceRecommendationsProps) {
  const grouped = filterByAudienceTab(allMetrics, activeTab);
  const currentTabMeta = TAB_CONFIG.find((t) => t.key === activeTab)!;

  return (
    <section className="space-y-3" aria-label="分眾合規營養價值分級推薦">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-slate-900">
          營養價值分級推薦（非名次排行）
        </h2>
        <span className="text-[11px] text-slate-500">每份 = 100g 可食生重</span>
      </div>

      <div
        data-testid={TEST_IDS.AUDIENCE_TABS}
        className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-200/70 p-1"
        role="tablist"
      >
        {TAB_CONFIG.map((tab) => {
          const active = tab.key === activeTab;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={tab.testId}
              onClick={() => onTabChange(tab.key)}
              className={`rounded-lg px-1.5 py-2 text-center text-[11px] font-semibold leading-tight whitespace-nowrap transition ${
                active
                  ? "bg-white text-emerald-900 shadow-xs"
                  : "text-slate-700 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <p className="rounded-lg bg-emerald-50/70 px-3 py-2 text-[11px] leading-relaxed text-emerald-900">
        {currentTabMeta.subtitle}
      </p>

      <div className="space-y-2">
        {grouped.vegetables.slice(0, 6).map((item) => (
          <VegetableRow
            key={item.vegetable.food_id}
            item={item}
            unit={unit}
            activeTab={activeTab}
            onSelect={() => onSelectVegetable(item.vegetable.food_id)}
          />
        ))}
      </div>

      {/* 毛豆（豆魚蛋肉類）獨立對照區 */}
      <div
        data-testid={TEST_IDS.PROTEIN_BEAN_SECTION}
        className="space-y-2 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-indigo-950">
            豆魚蛋肉類獨立對照區（非蔬菜類）
          </h3>
          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-900">
            國健署分類：豆魚蛋肉類
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-indigo-900/90">
          毛豆富含植物性蛋白質，依國健署飲食指南歸類於豆魚蛋肉類，不計入每日蔬菜份數基準。
        </p>
        {grouped.proteinBeans.map((item) => (
          <VegetableRow
            key={item.vegetable.food_id}
            item={item}
            unit={unit}
            activeTab={activeTab}
            onSelect={() => onSelectVegetable(item.vegetable.food_id)}
          />
        ))}
      </div>

      {/* 全穀雜糧類（甜玉米、南瓜）澱粉提醒區 */}
      <div
        data-testid={TEST_IDS.STARCH_GRAIN_NOTICE}
        className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-amber-950">
            全穀雜糧澱粉提醒（非純蔬菜類）
          </h3>
          <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-semibold text-amber-950">
            國健署分類：全穀雜糧類
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-amber-900">
          甜玉米、南瓜與馬鈴薯碳水化合物含量較高，屬全穀雜糧類食材，採買搭配時可替代部分主食份量。
        </p>
        <div className="space-y-2">
          {grouped.starchGrains.map((item) => (
            <VegetableRow
              key={item.vegetable.food_id}
              item={item}
              unit={unit}
              activeTab={activeTab}
              onSelect={() => onSelectVegetable(item.vegetable.food_id)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
