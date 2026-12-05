import seedVegetablesJson from "../../data/seed_vegetables.json";
import type {
  DailyPricesSnapshot,
  DataManifest,
  SeedVegetable,
} from "@/types/schema";

export interface DataProvider {
  getSeedVegetables(): SeedVegetable[];
  getManifest(): Promise<DataManifest>;
  getDailyPrices(): Promise<DailyPricesSnapshot>;
}

export class StaticJsonDataProvider implements DataProvider {
  getSeedVegetables(): SeedVegetable[] {
    return seedVegetablesJson as unknown as SeedVegetable[];
  }

  async getManifest(): Promise<DataManifest> {
    const res = await fetch("/data/manifest.json", { cache: "no-cache" });
    if (!res.ok) {
      throw new Error(`無法載入 manifest.json (HTTP ${res.status})`);
    }
    return (await res.json()) as DataManifest;
  }

  async getDailyPrices(): Promise<DailyPricesSnapshot> {
    const manifest = await this.getManifest();
    const baseUrl = manifest.data_file || "/data/daily_prices.json";
    const versionParam = manifest.sha256
      ? `${baseUrl.includes("?") ? "&" : "?"}v=${encodeURIComponent(manifest.sha256.slice(0, 8))}`
      : "";
    const targetUrl = `${baseUrl}${versionParam}`;
    const res = await fetch(targetUrl, { cache: "default" });
    if (!res.ok) {
      throw new Error(`無法載入每日菜價快照 (HTTP ${res.status})`);
    }
    return (await res.json()) as DailyPricesSnapshot;
  }
}

export const defaultDataProvider: DataProvider = new StaticJsonDataProvider();
