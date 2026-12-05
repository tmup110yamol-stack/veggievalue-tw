import {
  DAILY_REFERENCE_VALUES,
  type AudienceTabKey,
  type CalculatedVegetableMetrics,
  type CustomWeightCalculation,
  type DailyVegetablePrice,
  type FreedomBaseline,
  type NutrientStat,
  type PriceUnit,
  type SeedVegetable,
  type SubstituteSuggestion,
  type TierBadge,
} from "@/types/schema";

const TAIGIN_FACTOR = 0.6;

export function normalizeWholesalePrice(
  pricePerKg: number,
  unit: PriceUnit
): number {
  if (!Number.isFinite(pricePerKg) || pricePerKg <= 0) return 0;
  const value = unit === "TAIGIN" ? pricePerKg * TAIGIN_FACTOR : pricePerKg;
  return Number(value.toFixed(2));
}

export function estimateRetailRange(
  pricePerKg: number,
  markupRange: [number, number],
  unit: PriceUnit
): [number, number] {
  if (
    !Number.isFinite(pricePerKg) ||
    pricePerKg <= 0 ||
    !Array.isArray(markupRange) ||
    !Number.isFinite(markupRange[0]) ||
    !Number.isFinite(markupRange[1])
  ) {
    return [0, 0];
  }
  const base = normalizeWholesalePrice(pricePerKg, unit);
  return [
    Number((base * markupRange[0]).toFixed(1)),
    Number((base * markupRange[1]).toFixed(1)),
  ];
}

export function calculateEdibleWeight(
  buyGrams: number,
  wasteRate: number
): number {
  if (!Number.isFinite(buyGrams) || !Number.isFinite(wasteRate) || buyGrams <= 0) {
    return 0;
  }
  const clampedWaste = Math.min(Math.max(wasteRate, 0), 0.95);
  return Number((buyGrams * (1 - clampedWaste)).toFixed(2));
}

export function calculateBuyWeightPerServing(wasteRate: number): number {
  if (!Number.isFinite(wasteRate)) return 0;
  const clampedWaste = Math.min(Math.max(wasteRate, 0), 0.95);
  return Number((100 / (1 - clampedWaste)).toFixed(1));
}

export function calculateServings(edibleGrams: number): number {
  if (!Number.isFinite(edibleGrams) || edibleGrams <= 0) return 0;
  return Number((edibleGrams / 100).toFixed(2));
}

export function calculateCostPerServing(
  wholesalePricePerKg: number,
  wasteRate: number
): number {
  if (
    !Number.isFinite(wholesalePricePerKg) ||
    !Number.isFinite(wasteRate) ||
    wholesalePricePerKg <= 0
  ) {
    return 0;
  }
  const buyGramsPerServing = 100 / (1 - Math.min(Math.max(wasteRate, 0), 0.95));
  return Number(((wholesalePricePerKg / 1000) * buyGramsPerServing).toFixed(2));
}

export function calculateDvPer10Ntd(
  costPerServingNtd: number,
  nutrientMeanPer100g: number,
  dailyReferenceValue: number,
  cap = 100
): number {
  if (
    !Number.isFinite(costPerServingNtd) ||
    !Number.isFinite(nutrientMeanPer100g) ||
    !Number.isFinite(dailyReferenceValue) ||
    !Number.isFinite(cap) ||
    costPerServingNtd <= 0 ||
    dailyReferenceValue <= 0 ||
    nutrientMeanPer100g <= 0
  ) {
    return 0;
  }
  const raw =
    (10 / costPerServingNtd) * (nutrientMeanPer100g / dailyReferenceValue) * 100;
  return Number(Math.min(raw, cap).toFixed(1));
}

export function areStatisticallyTied(
  statA: NutrientStat,
  statB: NutrientStat
): boolean {
  const combinedSd = Math.sqrt(statA.sd ** 2 + statB.sd ** 2);
  return Math.abs(statA.mean - statB.mean) <= combinedSd;
}

export function assignTierBadges(
  veg: SeedVegetable,
  costPerServingNtd: number,
  _dvPer10Ntd?: CalculatedVegetableMetrics["dv_per_10_ntd"]
): TierBadge[] {
  const badges: TierBadge[] = [];
  if (costPerServingNtd > 0 && costPerServingNtd <= 4.5) {
    badges.push("平價首選");
  }
  if (veg.nutrients_per_100g.fiber.mean >= 2.2) {
    badges.push("高纖推薦");
  }
  if (veg.nutrients_per_100g.potassium.mean >= 310) {
    badges.push("高鉀優選");
  }
  if (veg.nutrients_per_100g.protein.mean >= 2.8) {
    badges.push("高蛋白參考");
  }
  if (veg.nutrients_per_100g.calcium.mean >= 75) {
    badges.push("補鈣優選");
  }
  if (veg.nutrients_per_100g.iron.mean >= 1.5) {
    badges.push("補鐵優選");
  }
  if (veg.is_dark_green) {
    badges.push("深色蔬菜");
  }
  if (veg.shelf_life_days >= 10) {
    badges.push("耐放囤菜");
  }
  return badges;
}

export function getTaipeiMonth(date: Date = new Date()): number {
  return Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Taipei",
      month: "numeric",
    }).format(date)
  );
}

export function isInSeason(
  peakSeasonMonths: number[],
  month: number = getTaipeiMonth()
): boolean {
  return peakSeasonMonths.includes(month);
}

export function formatSeasonMonths(peakSeasonMonths: number[]): string {
  const unique = [...new Set(peakSeasonMonths.filter((m) => m >= 1 && m <= 12))].sort(
    (a, b) => a - b
  );
  if (unique.length === 0) return "未標註";
  if (unique.length === 12) return "全年";

  const runs: Array<{ start: number; end: number }> = [];
  for (const m of unique) {
    const last = runs[runs.length - 1];
    if (last && m === last.end + 1) {
      last.end = m;
    } else {
      runs.push({ start: m, end: m });
    }
  }

  if (runs.length >= 2 && runs[0].start === 1 && runs[runs.length - 1].end === 12) {
    const tail = runs.pop()!;
    runs[0] = { start: tail.start, end: runs[0].end };
  }

  return runs
    .map((r) => (r.start === r.end ? `${r.start} 月` : `${r.start}–${r.end} 月`))
    .join("、");
}

export function calculateVegetableMetrics(
  veg: SeedVegetable,
  price: DailyVegetablePrice,
  unit: PriceUnit,
  currentMonth?: number
): CalculatedVegetableMetrics {
  const wholesaleDisplay = normalizeWholesalePrice(
    price.wholesale_avg_per_kg,
    unit
  );
  const retailRange = estimateRetailRange(
    price.wholesale_avg_per_kg,
    veg.retail_markup_range,
    unit
  );
  const buyGramsPerServing = calculateBuyWeightPerServing(veg.waste_rate);
  const costPerServing = calculateCostPerServing(
    price.wholesale_avg_per_kg,
    veg.waste_rate
  );

  const dv = {
    fiber: calculateDvPer10Ntd(
      costPerServing,
      veg.nutrients_per_100g.fiber.mean,
      DAILY_REFERENCE_VALUES.fiber_g
    ),
    protein: calculateDvPer10Ntd(
      costPerServing,
      veg.nutrients_per_100g.protein.mean,
      DAILY_REFERENCE_VALUES.protein_g
    ),
    potassium: calculateDvPer10Ntd(
      costPerServing,
      veg.nutrients_per_100g.potassium.mean,
      DAILY_REFERENCE_VALUES.potassium_mg
    ),
    calcium: calculateDvPer10Ntd(
      costPerServing,
      veg.nutrients_per_100g.calcium.mean,
      DAILY_REFERENCE_VALUES.calcium_mg
    ),
    iron: calculateDvPer10Ntd(
      costPerServing,
      veg.nutrients_per_100g.iron.mean,
      DAILY_REFERENCE_VALUES.iron_mg
    ),
  };

  return {
    vegetable: veg,
    price,
    wholesale_display_price: wholesaleDisplay,
    retail_estimate_range: retailRange,
    buy_grams_per_serving: buyGramsPerServing,
    cost_per_serving_ntd: costPerServing,
    dv_per_10_ntd: dv,
    badges: assignTierBadges(veg, costPerServing, dv),
    is_in_season: isInSeason(veg.peak_season_months, currentMonth),
  };
}

export function calculateCustomWeight(
  veg: SeedVegetable,
  pricePerKg: number,
  buyGrams: number
): CustomWeightCalculation {
  const safePrice = Number.isFinite(pricePerKg) && pricePerKg > 0 ? pricePerKg : 0;
  const safeGrams = Number.isFinite(buyGrams) && buyGrams > 0 ? buyGrams : 0;
  const edibleGrams = calculateEdibleWeight(safeGrams, veg.waste_rate);
  const servings = calculateServings(edibleGrams);
  const cost = Number(((safePrice / 1000) * safeGrams).toFixed(2));
  const n = veg.nutrients_per_100g;

  return {
    buy_grams: safeGrams,
    edible_grams: edibleGrams,
    servings,
    estimated_wholesale_cost_ntd: cost,
    actual_nutrients: {
      kcal: Number((servings * n.kcal.mean).toFixed(1)),
      protein: Number((servings * n.protein.mean).toFixed(1)),
      fiber: Number((servings * n.fiber.mean).toFixed(1)),
      potassium: Number((servings * n.potassium.mean).toFixed(0)),
      calcium: Number((servings * n.calcium.mean).toFixed(0)),
      iron: Number((servings * n.iron.mean).toFixed(2)),
    },
  };
}

export function calculateFreedomBaseline(
  allMetrics: CalculatedVegetableMetrics[],
  targetServings: number
): FreedomBaseline {
  const validVegetables = allMetrics
    .filter(
      (m) =>
        m.vegetable.hpa_category === "VEGETABLE" && m.cost_per_serving_ntd > 0
    )
    .sort((a, b) => a.cost_per_serving_ntd - b.cost_per_serving_ntd);

  const cheapestThree = validVegetables.slice(0, 3);
  const avgCostPerServing =
    cheapestThree.length > 0
      ? cheapestThree.reduce((sum, m) => sum + m.cost_per_serving_ntd, 0) /
        cheapestThree.length
      : 0;

  return {
    target_servings: targetServings,
    cheapest_three: cheapestThree,
    avg_cost_per_serving_ntd: Number(avgCostPerServing.toFixed(2)),
    min_daily_wholesale_cost_ntd: Number(
      (avgCostPerServing * targetServings).toFixed(2)
    ),
  };
}

export function calculateSubstituteSuggestions(
  allMetrics: CalculatedVegetableMetrics[]
): SubstituteSuggestion {
  const leafyItems = allMetrics.filter(
    (m) =>
      m.vegetable.hpa_category === "VEGETABLE" &&
      m.vegetable.retail_markup_range[0] === 1.9 &&
      m.price.wholesale_avg_per_kg > 0
  );

  const leafyAvg =
    leafyItems.length > 0
      ? Number(
          (
            leafyItems.reduce((s, m) => s + m.price.wholesale_avg_per_kg, 0) /
            leafyItems.length
          ).toFixed(1)
        )
      : 0;

  const threshold = 40;
  const triggered = leafyAvg > threshold;

  const substituteIds = new Set(["VEG_016", "VEG_017", "VEG_009", "VEG_001"]);
  const substitutes = allMetrics
    .filter(
      (m) => substituteIds.has(m.vegetable.food_id) && m.cost_per_serving_ntd > 0
    )
    .sort((a, b) => a.cost_per_serving_ntd - b.cost_per_serving_ntd)
    .slice(0, 3);

  const reason = triggered
    ? `今日葉菜類批發均價 ${leafyAvg} 元/kg（高於參考基準 ${threshold} 元/kg），推薦改搭價格穩定的工廠化菇類或耐放結球蔬菜作為高鉀與高纖平替參考。`
    : `今日葉菜類批發均價 ${leafyAvg} 元/kg（處於平穩區間），亦可搭配工廠化菇類或高麗菜平衡每份可食成本。`;

  return {
    triggered,
    leafy_avg_per_kg: leafyAvg,
    baseline_threshold_per_kg: threshold,
    reason,
    recommended_substitutes: substitutes,
  };
}

export function filterByAudienceTab(
  allMetrics: CalculatedVegetableMetrics[],
  tab: AudienceTabKey
): {
  vegetables: CalculatedVegetableMetrics[];
  proteinBeans: CalculatedVegetableMetrics[];
  starchGrains: CalculatedVegetableMetrics[];
} {
  const vegOnly = allMetrics.filter(
    (m) => m.vegetable.hpa_category === "VEGETABLE"
  );
  const proteinBeans = allMetrics.filter(
    (m) => m.vegetable.hpa_category === "PROTEIN_BEAN"
  );
  const starchGrains = allMetrics.filter(
    (m) => m.vegetable.hpa_category === "STARCH_GRAIN"
  );

  // Deterministic Quantized Tier Bucket + Strict Weak Ordering (no non-transitive cycles)
  // Always rank priced items ahead of items with missing/zero wholesale price.
  const sortedVeg = [...vegOnly].sort((a, b) => {
    const aHasPrice = a.cost_per_serving_ntd > 0;
    const bHasPrice = b.cost_per_serving_ntd > 0;
    if (aHasPrice !== bHasPrice) return aHasPrice ? -1 : 1;

    if (tab === "fiber") {
      const bucketA =
        a.vegetable.nutrients_per_100g.fiber.mean >= 2.5
          ? 3
          : a.vegetable.nutrients_per_100g.fiber.mean >= 1.5
            ? 2
            : 1;
      const bucketB =
        b.vegetable.nutrients_per_100g.fiber.mean >= 2.5
          ? 3
          : b.vegetable.nutrients_per_100g.fiber.mean >= 1.5
            ? 2
            : 1;
      if (bucketB !== bucketA) return bucketB - bucketA;
      if (a.cost_per_serving_ntd !== b.cost_per_serving_ntd) {
        return a.cost_per_serving_ntd - b.cost_per_serving_ntd;
      }
      return a.vegetable.food_id.localeCompare(b.vegetable.food_id);
    }

    if (tab === "protein") {
      const bucketA = Math.floor(
        (a.vegetable.nutrients_per_100g.protein.mean * 2 +
          a.vegetable.nutrients_per_100g.potassium.mean / 150) /
          2
      );
      const bucketB = Math.floor(
        (b.vegetable.nutrients_per_100g.protein.mean * 2 +
          b.vegetable.nutrients_per_100g.potassium.mean / 150) /
          2
      );
      if (bucketB !== bucketA) return bucketB - bucketA;
      if (a.cost_per_serving_ntd !== b.cost_per_serving_ntd) {
        return a.cost_per_serving_ntd - b.cost_per_serving_ntd;
      }
      return a.vegetable.food_id.localeCompare(b.vegetable.food_id);
    }

    const bucketA = Math.floor(a.vegetable.shelf_life_days / 7);
    const bucketB = Math.floor(b.vegetable.shelf_life_days / 7);
    if (bucketB !== bucketA) return bucketB - bucketA;
    if (a.cost_per_serving_ntd !== b.cost_per_serving_ntd) {
      return a.cost_per_serving_ntd - b.cost_per_serving_ntd;
    }
    return a.vegetable.food_id.localeCompare(b.vegetable.food_id);
  });

  const sortedProteinBeans = [...proteinBeans].sort((a, b) =>
    a.vegetable.food_id.localeCompare(b.vegetable.food_id)
  );
  const sortedStarchGrains = [...starchGrains].sort((a, b) =>
    a.vegetable.food_id.localeCompare(b.vegetable.food_id)
  );

  return {
    vegetables: sortedVeg,
    proteinBeans: sortedProteinBeans,
    starchGrains: sortedStarchGrains,
  };
}

export function searchVegetablesByAlias(
  allMetrics: CalculatedVegetableMetrics[],
  query: string
): CalculatedVegetableMetrics[] {
  const q = query.trim().toLowerCase();
  if (!q) return allMetrics;

  const getMatchRank = (m: CalculatedVegetableMetrics): number | null => {
    const v = m.vegetable;
    const nameLower = v.common_name.toLowerCase();
    const idLower = v.food_id.toLowerCase();
    if (nameLower === q || idLower === q) return 0;
    if (v.aliases.some((alias) => alias.toLowerCase() === q)) return 1;
    if (
      nameLower.includes(q) ||
      idLower.includes(q) ||
      v.aliases.some((alias) => alias.toLowerCase().includes(q))
    ) {
      return 2;
    }
    return null;
  };

  return allMetrics
    .map((m) => ({ m, rank: getMatchRank(m) }))
    .filter((entry): entry is { m: CalculatedVegetableMetrics; rank: number } => entry.rank !== null)
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => entry.m);
}
