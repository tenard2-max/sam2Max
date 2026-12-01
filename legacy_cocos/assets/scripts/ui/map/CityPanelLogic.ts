import { GameState } from '../../core/GameState';
import { City } from '../../data/types';

export interface CityPanelView {
  empty: boolean;
  code: string;
  name: string;
  ownerId: string | null;
  /** Faction display name, or null when unsettled. */
  ownerName: string | null;
  population: number;
  morale: number;
  defense: number;
  commerce: number;
  troops: number;
  food: number;
  /** City treasury gold (falls back to faction total if city.gold missing). */
  gold: number;
  garrison: Array<{ code: number; name: string }>;
}

/** Presentation-only city panel model. No game-rule math. */
export class CityPanelLogic {
  build(state: GameState, cityCode: string | null): CityPanelView {
    if (!cityCode) {
      return emptyView();
    }
    const runtime = state.getCity(cityCode);
    const catalog = state.cityCatalog.get(cityCode);
    if (!runtime && !catalog) {
      return emptyView(cityCode);
    }
    const city: City | undefined = catalog;
    const ownerId = runtime?.factionId ?? null;
    const faction = ownerId ? state.getFaction(ownerId) : null;
    const garrison = (runtime?.garrison ?? []).map((code) => ({
      code,
      name: state.generalCatalog.get(code)?.name ?? String(code),
    }));
    return {
      empty: false,
      code: cityCode,
      name: city?.name ?? cityCode,
      ownerId,
      ownerName: faction?.name ?? null,
      population: runtime?.population ?? city?.population ?? 0,
      morale: runtime?.morale ?? 0,
      defense: runtime?.defense ?? city?.defense ?? 0,
      commerce: runtime?.commerce ?? city?.commerce ?? 0,
      troops: runtime?.troops ?? 0,
      food: runtime?.food ?? 0,
      gold: runtime?.gold ?? faction?.gold ?? 0,
      garrison,
    };
  }
}

function emptyView(code = ''): CityPanelView {
  return {
    empty: true,
    code,
    name: '',
    ownerId: null,
    ownerName: null,
    population: 0,
    morale: 0,
    defense: 0,
    commerce: 0,
    troops: 0,
    food: 0,
    gold: 0,
    garrison: [],
  };
}
