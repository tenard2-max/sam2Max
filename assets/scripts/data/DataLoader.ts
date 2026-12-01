import { WorldId } from '../core/WorldId';
import { loadBalance, BalanceConfig, resetBalanceCache } from './BalanceConfig';
import { loadJson } from './JsonRepository';
import { normalizeCity, normalizeGeneral, NormalizeWarning } from './normalize';
import { City, General, GeneralRaw, CityRaw } from './types';
import { loadWorldRules, resetWorldRulesCache, WorldRulesConfig } from './worldRules';

interface GeneralsFile {
  generals: GeneralRaw[];
}

interface CitiesFile {
  cities: CityRaw[];
}

export interface LoadReport {
  warnings: NormalizeWarning[];
  errors: string[];
}

/**
 * Loads and normalizes generals/cities from JSON only.
 */
export class DataLoader {
  private generals: General[] = [];
  private cities: City[] = [];
  private report: LoadReport = { warnings: [], errors: [] };
  private balance: BalanceConfig | null = null;
  private rules: WorldRulesConfig | null = null;

  async loadAll(): Promise<LoadReport> {
    this.report = { warnings: [], errors: [] };
    this.generals = [];
    this.cities = [];

    try {
      this.balance = await loadBalance();
      this.rules = await loadWorldRules();
    } catch (err) {
      this.report.errors.push(`config load failed: ${String(err)}`);
      return this.report;
    }

    await this.loadGenerals();
    await this.loadCities();
    return this.report;
  }

  async loadGenerals(): Promise<General[]> {
    if (!this.balance || !this.rules) {
      this.balance = await loadBalance();
      this.rules = await loadWorldRules();
    }
    try {
      const data = await loadJson<GeneralsFile>('generals_all_3000.json');
      const seen = new Set<number>();
      const out: General[] = [];
      for (const raw of data.generals ?? []) {
        if (seen.has(raw.무장코드)) {
          this.report.warnings.push({
            code: raw.무장코드,
            message: 'duplicate 무장코드 skipped',
          });
          continue;
        }
        seen.add(raw.무장코드);
        out.push(normalizeGeneral(raw, this.rules, this.balance, this.report.warnings));
      }
      this.generals = out;
      return out;
    } catch (err) {
      this.report.errors.push(`generals load failed: ${String(err)}`);
      this.generals = [];
      return [];
    }
  }

  async loadCities(): Promise<City[]> {
    if (!this.balance || !this.rules) {
      this.balance = await loadBalance();
      this.rules = await loadWorldRules();
    }
    try {
      const data = await loadJson<CitiesFile>('cities_all.json');
      const seen = new Set<string>();
      const out: City[] = [];
      for (const raw of data.cities ?? []) {
        if (seen.has(raw.도시코드)) {
          this.report.warnings.push({
            code: raw.도시코드,
            message: 'duplicate 도시코드 skipped',
          });
          continue;
        }
        seen.add(raw.도시코드);
        out.push(normalizeCity(raw, this.rules, this.balance, this.report.warnings));
      }
      this.cities = out;
      return out;
    } catch (err) {
      this.report.errors.push(`cities load failed: ${String(err)}`);
      this.cities = [];
      return [];
    }
  }

  getByWorld(world: WorldId): { generals: General[]; cities: City[] } {
    return {
      generals: this.generals.filter((g) => g.world === world),
      cities: this.cities.filter((c) => c.world === world),
    };
  }

  getAllGenerals(): General[] {
    return this.generals.slice();
  }

  getAllCities(): City[] {
    return this.cities.slice();
  }

  getReport(): LoadReport {
    return this.report;
  }
}

/** Test helper to clear config caches between runs. */
export function resetDataCaches(): void {
  resetBalanceCache();
  resetWorldRulesCache();
}
