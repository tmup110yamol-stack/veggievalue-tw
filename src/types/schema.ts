export type HpaCategory = "VEGETABLE" | "PROTEIN_BEAN" | "STARCH_GRAIN";

export type PriceUnit = "KG" | "TAIGIN";

export type DataStatus = "TRIAL_PENDING_AI_AUDIT" | "VERIFIED" | "VERIFIED_TFND_INFOID20";

export type AudienceTabKey = "fiber" | "protein" | "family";

export type TierBadge =
  | "高鉀優選"
  | "高纖推薦"
  | "高蛋白參考"
  | "補鈣優選"
  | "補鐵優選"
  | "平價首選"
  | "深色蔬菜"
  | "耐放囤菜";

export interface NutrientStat {
  mean: number;
  sd: number;
}

export interface NutrientsPer100g {
  kcal: NutrientStat;
  protein: NutrientStat;
  fiber: NutrientStat;
  potassium: NutrientStat;
  calcium: NutrientStat;
  iron: NutrientStat;
}

export interface SeedVegetable {
  food_id: string;
  common_name: string;
  aliases: string[];
  hpa_category: HpaCategory;
  is_dark_green: boolean;
  moa_crop_codes: string[];
  moa_crop_name_hints: string[];
  moa_unit_type: "KG";
  retail_markup_range: [number, number];
  tfnd_sample_id: string;
  tfnd_part_desc: string;
  waste_rate: number;
  shelf_life_days: number;
  peak_season_months: number[];
  season_note: string;
  data_status: DataStatus;
  nutrients_per_100g: NutrientsPer100g;
  v1_1_optional: {
    default_buy_units: string[];
    shrinkage_ratio: number | null;
  };
}

export interface MoaRawRecord {
  交易日期?: string;
  種類代碼?: string;
  作物代號?: string;
  作物名稱?: string;
  市場代號?: string;
  市場名稱?: string;
  交易單位?: string;
  單位?: string;
  上價?: number;
  中價?: number;
  下價?: number;
  平均價?: number;
  交易量?: number;
  _dirty_case?: string;
}

export interface MarketLatestPrice {
  market_code: string;
  market_name: string;
  crop_code: string;
  crop_name: string;
  merged_crop_codes?: string[];
  trading_date: string;
  avg_price_per_kg: number;
  mid_price_per_kg: number | null;
  volume_kg: number;
  is_fallback: boolean;
}

export interface DailyVegetablePrice {
  food_id: string;
  common_name: string;
  wholesale_avg_per_kg: number;
  market_count: number;
  latest_trading_date: string;
  has_fallback_market: boolean;
  markets: MarketLatestPrice[];
}

export interface ParseAuditLog {
  total_raw_records: number;
  accepted_records: number;
  deduplicated_count: number;
  skipped_missing_fields: number;
  skipped_non_kg: number;
  skipped_non_positive: number;
  skipped_outliers: number;
  fallback_market_count: number;
  notes: string[];
}

export interface DailyPricesSnapshot {
  snapshot_date: string;
  generated_at: string;
  source_mode: "LIVE" | "API_SNAPSHOT_OFFLINE_MOCK" | "SNAPSHOT_FIXTURE";
  parse_log: ParseAuditLog;
  prices: Record<string, DailyVegetablePrice>;
}

export interface DataManifest {
  version: string;
  latest_date: string;
  generated_at: string;
  data_file: string;
  history_file: string;
  sha256: string;
  source_mode: DailyPricesSnapshot["source_mode"];
  vegetable_count: number;
}

export interface CalculatedVegetableMetrics {
  vegetable: SeedVegetable;
  price: DailyVegetablePrice;
  wholesale_display_price: number;
  retail_estimate_range: [number, number];
  buy_grams_per_serving: number;
  cost_per_serving_ntd: number;
  dv_per_10_ntd: {
    fiber: number;
    protein: number;
    potassium: number;
    calcium: number;
    iron: number;
  };
  badges: TierBadge[];
  is_in_season: boolean;
}

export interface CustomWeightCalculation {
  buy_grams: number;
  edible_grams: number;
  servings: number;
  estimated_wholesale_cost_ntd: number;
  actual_nutrients: {
    kcal: number;
    protein: number;
    fiber: number;
    potassium: number;
    calcium: number;
    iron: number;
  };
}

export interface FreedomBaseline {
  target_servings: number;
  cheapest_three: CalculatedVegetableMetrics[];
  min_daily_wholesale_cost_ntd: number;
  avg_cost_per_serving_ntd: number;
}

export interface SubstituteSuggestion {
  triggered: boolean;
  leafy_avg_per_kg: number;
  baseline_threshold_per_kg: number;
  reason: string;
  recommended_substitutes: CalculatedVegetableMetrics[];
}

export const DAILY_REFERENCE_VALUES = {
  fiber_g: 25,
  protein_g: 60,
  potassium_mg: 3500,
  calcium_mg: 1000,
  iron_mg: 15,
} as const;

export const TEST_IDS = {
  HEADER_UNIT_TOGGLE: "header-unit-toggle",
  UNIT_BTN_KG: "unit-btn-kg",
  UNIT_BTN_TAIGIN: "unit-btn-taigin",
  SERVINGS_STEPPER: "servings-stepper",
  SERVINGS_DECREASE: "servings-decrease",
  SERVINGS_INCREASE: "servings-increase",
  SERVINGS_VALUE: "servings-value",
  FREEDOM_BASELINE_CARD: "freedom-baseline-card",
  SUBSTITUTE_BANNER: "substitute-banner",
  AUDIENCE_TABS: "audience-tabs",
  TAB_FIBER: "tab-fiber",
  TAB_PROTEIN: "tab-protein",
  TAB_FAMILY: "tab-family",
  PROTEIN_BEAN_SECTION: "protein-bean-section",
  STARCH_GRAIN_NOTICE: "starch-grain-notice",
  VEG_SEARCH_INPUT: "veg-search-input",
  VEG_DETAIL_CARD: "veg-detail-card",
  CUSTOM_GRAMS_INPUT: "custom-grams-input",
  CUSTOM_CALC_RESULT: "custom-calc-result",
  IN_SEASON_BADGE: "in-season-badge",
  SEASON_INFO: "season-info",
  COMPLIANCE_FOOTER: "compliance-footer",
} as const;
