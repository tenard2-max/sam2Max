import { GameState } from '../../core/GameState';
import { factionColor, MapUiConfig } from './MapConfig';

export interface MapCityMarker {
  code: string;
  name: string;
  factionId: string | null;
  color: string;
  country: string;
  region: string;
  /** Runtime/catalog population for territory size bias. */
  population: number;
}

/** Map presentation helpers — ownership color only, no rule math. */
export class MapLogic {
  constructor(private config: MapUiConfig) {}

  markers(state: GameState): MapCityMarker[] {
    const list: MapCityMarker[] = [];
    // Array.from — web-desktop breaks [...map] / for-of helpers in some bundles.
    for (const [code, city] of Array.from(state.cityCatalog.entries())) {
      const runtime = state.getCity(code);
      const factionId = runtime?.factionId ?? null;
      list.push({
        code,
        name: city.name,
        factionId,
        color: factionColor(this.config, factionId),
        country: city.country ?? '',
        region: city.region ?? '',
        population: runtime?.population ?? city.population ?? 0,
      });
    }
    return list.sort((a, b) => a.code.localeCompare(b.code));
  }
}
