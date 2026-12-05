"use client";

import {
  TEST_IDS,
  type FreedomBaseline,
  type SubstituteSuggestion,
} from "@/types/schema";

interface DailyOverviewProps {
  baseline: FreedomBaseline;
  substitutes: SubstituteSuggestion;
  onSelectVegetable: (foodId: string) => void;
}

export function DailyOverview({
  baseline,
  substitutes,
  onSelectVegetable,
}: DailyOverviewProps) {
  return (
    <section className="space-y-3" aria-label="每日行情情報總覽">
      <div
        data-testid={TEST_IDS.FREEDOM_BASELINE_CARD}
        className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-800 to-emerald-700 p-4 text-white shadow-sm"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-emerald-100">
            今日批發蔬菜自由基準
          </h2>
          <span className="rounded-full bg-emerald-950/40 px-2 py-0.5 text-[11px] text-emerald-100">
            每日 {baseline.target_servings} 份可食生重
          </span>
        </div>

        <div className="mt-2 flex items-baseline gap-1.5">
          <span className="text-3xl font-extrabold tracking-tight">
            NT$ {baseline.min_daily_wholesale_cost_ntd.toFixed(1)}
          </span>
          <span className="text-xs text-emerald-100">
            ／日（平均每份 {baseline.avg_cost_per_serving_ntd.toFixed(2)} 元）
          </span>
        </div>

        <p className="mt-1.5 text-[11px] leading-relaxed text-emerald-100/90">
          依國健署每份 100g 可食生重、扣除 TFND 廢棄率後，加總今日批發成本最低的 3 種蔬菜計算：
        </p>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          {baseline.cheapest_three.map((item) => (
            <button
              key={item.vegetable.food_id}
              type="button"
              onClick={() => onSelectVegetable(item.vegetable.food_id)}
              className="min-w-0 rounded-xl bg-white/15 px-2 py-1.5 text-left transition hover:bg-white/25"
            >
              <div className="truncate text-xs font-bold text-white">
                {item.vegetable.common_name}
              </div>
              <div className="text-[11px] text-emerald-100">
                {item.cost_per_serving_ntd.toFixed(1)} 元/份
              </div>
            </button>
          ))}
        </div>
      </div>

      <div
        data-testid={TEST_IDS.SUBSTITUTE_BANNER}
        className={`rounded-2xl border p-3.5 ${
          substitutes.triggered
            ? "border-amber-300 bg-amber-50 text-amber-950"
            : "border-emerald-200 bg-white text-slate-800"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold">
            高價菜營養平替提示
          </h3>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              substitutes.triggered
                ? "bg-amber-200 text-amber-900"
                : "bg-emerald-100 text-emerald-800"
            }`}
          >
            {substitutes.triggered ? "葉菜偏高・建議平替" : "葉菜行情平穩"}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed opacity-90">
          {substitutes.reason}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {substitutes.recommended_substitutes.map((item) => (
            <button
              key={item.vegetable.food_id}
              type="button"
              onClick={() => onSelectVegetable(item.vegetable.food_id)}
              className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-900 shadow-2xs hover:bg-emerald-50"
            >
              {item.vegetable.common_name} · {item.cost_per_serving_ntd.toFixed(1)} 元/份
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
