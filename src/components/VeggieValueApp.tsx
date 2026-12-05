"use client";

import { useEffect, useMemo, useState } from "react";
import { AudienceRecommendations } from "@/components/AudienceRecommendations";
import { ComplianceFooter } from "@/components/ComplianceFooter";
import { DailyOverview } from "@/components/DailyOverview";
import { HeaderBar } from "@/components/HeaderBar";
import { VegetableSearchAndCalc } from "@/components/VegetableSearchAndCalc";
import {
  calculateFreedomBaseline,
  calculateSubstituteSuggestions,
  calculateVegetableMetrics,
} from "@/lib/calculator";
import { defaultDataProvider } from "@/lib/dataProvider";
import type {
  AudienceTabKey,
  DailyPricesSnapshot,
  PriceUnit,
  SeedVegetable,
} from "@/types/schema";

const STORAGE_UNIT_KEY = "veggievalue_unit_v1";
const STORAGE_SERVINGS_KEY = "veggievalue_servings_v1";

export function VeggieValueApp() {
  const seeds: SeedVegetable[] = useMemo(
    () => defaultDataProvider.getSeedVegetables(),
    []
  );
  const [snapshot, setSnapshot] = useState<DailyPricesSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [unit, setUnit] = useState<PriceUnit>("KG");
  const [targetServings, setTargetServings] = useState<number>(3);
  const [activeTab, setActiveTab] = useState<AudienceTabKey>("fiber");
  const [selectedFoodId, setSelectedFoodId] = useState<string>("VEG_001");

  useEffect(() => {
    try {
      const savedUnit = window.localStorage.getItem(STORAGE_UNIT_KEY);
      if (savedUnit === "KG" || savedUnit === "TAIGIN") {
        setUnit(savedUnit);
      }
      const savedServings = Number(
        window.localStorage.getItem(STORAGE_SERVINGS_KEY)
      );
      if (Number.isInteger(savedServings) && savedServings >= 3 && savedServings <= 8) {
        setTargetServings(savedServings);
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    defaultDataProvider
      .getDailyPrices()
      .then((data) => {
        if (!cancelled) {
          setSnapshot(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "資料載入失敗");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleUnitChange = (nextUnit: PriceUnit) => {
    setUnit(nextUnit);
    try {
      window.localStorage.setItem(STORAGE_UNIT_KEY, nextUnit);
    } catch {
      // ignore
    }
  };

  const handleServingsChange = (nextServings: number) => {
    const clamped = Math.min(8, Math.max(3, nextServings));
    setTargetServings(clamped);
    try {
      window.localStorage.setItem(STORAGE_SERVINGS_KEY, String(clamped));
    } catch {
      // ignore
    }
  };

  const allMetrics = useMemo(() => {
    if (!snapshot) return [];
    return seeds.map((veg) => {
      const price = snapshot.prices[veg.food_id] ?? {
        food_id: veg.food_id,
        common_name: veg.common_name,
        wholesale_avg_per_kg: 0,
        market_count: 0,
        latest_trading_date: snapshot.snapshot_date,
        has_fallback_market: false,
        markets: [],
      };
      return calculateVegetableMetrics(veg, price, unit);
    });
  }, [seeds, snapshot, unit]);

  const baseline = useMemo(
    () => calculateFreedomBaseline(allMetrics, targetServings),
    [allMetrics, targetServings]
  );

  const substitutes = useMemo(
    () => calculateSubstituteSuggestions(allMetrics),
    [allMetrics]
  );

  const handleSelectVegetable = (foodId: string) => {
    setSelectedFoodId(foodId);
    const el = document.getElementById("module-a-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f8f5] pb-10">
      <HeaderBar
        unit={unit}
        onUnitChange={handleUnitChange}
        targetServings={targetServings}
        onServingsChange={handleServingsChange}
        snapshotDate={snapshot?.snapshot_date ?? "載入中..."}
        sourceMode={snapshot?.source_mode ?? "LIVE"}
      />

      <main className="mx-auto max-w-md space-y-6 px-4 pt-4">
        {loadError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            無法取得每日批發快照：{loadError}
          </div>
        )}

        {!snapshot && !loadError && (
          <div className="space-y-3" aria-busy="true">
            <div className="h-36 animate-pulse rounded-2xl bg-emerald-100" />
            <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
          </div>
        )}

        {snapshot && (
          <>
            <DailyOverview
              baseline={baseline}
              substitutes={substitutes}
              onSelectVegetable={handleSelectVegetable}
            />

            <AudienceRecommendations
              allMetrics={allMetrics}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              unit={unit}
              onSelectVegetable={handleSelectVegetable}
            />

            <div id="module-a-section">
              <VegetableSearchAndCalc
                allMetrics={allMetrics}
                selectedFoodId={selectedFoodId}
                onSelectVegetable={setSelectedFoodId}
                unit={unit}
              />
            </div>
          </>
        )}

        <ComplianceFooter />
      </main>
    </div>
  );
}
