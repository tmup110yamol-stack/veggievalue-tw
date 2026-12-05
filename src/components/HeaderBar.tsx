"use client";

import { TEST_IDS, type PriceUnit } from "@/types/schema";

interface HeaderBarProps {
  unit: PriceUnit;
  onUnitChange: (unit: PriceUnit) => void;
  targetServings: number;
  onServingsChange: (next: number) => void;
  snapshotDate: string;
  sourceMode: string;
}

export function HeaderBar({
  unit,
  onUnitChange,
  targetServings,
  onServingsChange,
  snapshotDate,
  sourceMode,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-emerald-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-md px-4 py-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-emerald-950">
              VeggieValue TW
            </h1>
            <p className="text-xs text-emerald-700">
              即時批發菜價 × 可食營養精算
            </p>
          </div>
          <div
            className="inline-flex shrink-0 rounded-lg border border-emerald-200 bg-emerald-50 p-0.5"
            data-testid={TEST_IDS.HEADER_UNIT_TOGGLE}
            role="group"
            aria-label="計價單位切換"
          >
            <button
              type="button"
              data-testid={TEST_IDS.UNIT_BTN_KG}
              onClick={() => onUnitChange("KG")}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                unit === "KG"
                  ? "bg-emerald-700 text-white shadow-xs"
                  : "text-emerald-800 hover:bg-emerald-100"
              }`}
            >
              公斤
            </button>
            <button
              type="button"
              data-testid={TEST_IDS.UNIT_BTN_TAIGIN}
              onClick={() => onUnitChange("TAIGIN")}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                unit === "TAIGIN"
                  ? "bg-emerald-700 text-white shadow-xs"
                  : "text-emerald-800 hover:bg-emerald-100"
              }`}
            >
              台斤
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-100 pt-2">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
            <span>資料基準：{snapshotDate}</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
              {sourceMode === "LIVE" ? "MOA 即時" : "試跑快照"}
            </span>
          </div>

          <div
            className="flex items-center gap-1.5"
            data-testid={TEST_IDS.SERVINGS_STEPPER}
          >
            <span className="text-[11px] font-medium text-slate-700">
              每日目標
            </span>
            <button
              type="button"
              data-testid={TEST_IDS.SERVINGS_DECREASE}
              aria-label="減少每日目標蔬菜份數"
              onClick={() => onServingsChange(Math.max(3, targetServings - 1))}
              disabled={targetServings <= 3}
              className="flex h-6 w-6 items-center justify-center rounded border border-emerald-300 bg-white text-xs font-bold text-emerald-800 disabled:opacity-40"
            >
              -
            </button>
            <span
              data-testid={TEST_IDS.SERVINGS_VALUE}
              className="min-w-[3.2rem] text-center text-xs font-bold text-emerald-900"
            >
              {targetServings} 份
            </span>
            <button
              type="button"
              data-testid={TEST_IDS.SERVINGS_INCREASE}
              aria-label="增加每日目標蔬菜份數"
              onClick={() => onServingsChange(Math.min(8, targetServings + 1))}
              disabled={targetServings >= 8}
              className="flex h-6 w-6 items-center justify-center rounded border border-emerald-300 bg-white text-xs font-bold text-emerald-800 disabled:opacity-40"
            >
              +
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
