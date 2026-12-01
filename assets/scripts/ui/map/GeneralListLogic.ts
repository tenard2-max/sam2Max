import { GameState } from '../../core/GameState';
import { WorldId } from '../../core/WorldId';
import { General } from '../../data/types';

export interface GeneralFilter {
  world: WorldId | null;
  origin: string | null;
  job: string | null;
}

export interface GeneralListRow {
  code: number;
  name: string;
  world: WorldId;
  origin: string;
  job: string;
  factionId: string | null;
  cityCode: string | null;
  status: string;
  loyalty: number;
  stats: General['stats'];
  gauges: Record<keyof General['stats'], number>;
}

/**
 * Filters generals for display. Unknown origin/job use the provided unknownLabel
 * (from ui_strings / balance defaults) — no rule calculation.
 */
export class GeneralListLogic {
  constructor(
    private unknownLabel: string,
    private gaugeMax: number,
  ) {}

  list(state: GameState, filter: GeneralFilter): GeneralListRow[] {
    const rows: GeneralListRow[] = [];
    for (const [code, cat] of state.generalCatalog) {
      const runtime = state.getGeneral(code);
      const origin = cat.origin && cat.origin.length > 0 ? cat.origin : this.unknownLabel;
      const job = cat.job && cat.job.length > 0 ? cat.job : this.unknownLabel;
      if (filter.world !== null && cat.world !== filter.world) {
        continue;
      }
      if (filter.origin !== null && origin !== filter.origin) {
        continue;
      }
      if (filter.job !== null && job !== filter.job) {
        continue;
      }
      rows.push({
        code,
        name: cat.name,
        world: cat.world,
        origin,
        job,
        factionId: runtime?.factionId ?? null,
        cityCode: runtime?.cityCode ?? null,
        status: runtime?.status ?? '',
        loyalty: runtime?.loyalty ?? 0,
        stats: cat.stats,
        gauges: {
          force: this.toGauge(cat.stats.force),
          intel: this.toGauge(cat.stats.intel),
          politics: this.toGauge(cat.stats.politics),
          charm: this.toGauge(cat.stats.charm),
          magic: this.toGauge(cat.stats.magic),
          science: this.toGauge(cat.stats.science),
          stamina: this.toGauge(cat.stats.stamina),
        },
      });
    }
    return rows.sort((a, b) => a.code - b.code);
  }

  availableOrigins(state: GameState): string[] {
    const set = new Set<string>();
    for (const g of state.generalCatalog.values()) {
      set.add(g.origin && g.origin.length > 0 ? g.origin : this.unknownLabel);
    }
    return [...set].sort();
  }

  availableJobs(state: GameState): string[] {
    const set = new Set<string>();
    for (const g of state.generalCatalog.values()) {
      set.add(g.job && g.job.length > 0 ? g.job : this.unknownLabel);
    }
    return [...set].sort();
  }

  private toGauge(value: number): number {
    if (this.gaugeMax <= 0) {
      return 0;
    }
    return Math.max(0, Math.min(1, value / this.gaugeMax));
  }
}
