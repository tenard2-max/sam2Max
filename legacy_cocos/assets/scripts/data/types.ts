import { WorldId } from '../core/WorldId';

/** Raw general record as stored in JSON (Korean keys). */
export interface GeneralRaw {
  이름: string;
  성별: string;
  무장코드: number;
  나이: number;
  국적?: string;
  출처?: string;
  대륙?: string;
  종족?: string;
  직업?: string;
  소속?: string;
  무력: number;
  지력: number;
  정치: number;
  매력: number;
  법술: number;
  과학: number;
  내공: number;
}

export interface GeneralStats {
  force: number;
  intel: number;
  politics: number;
  charm: number;
  magic: number;
  science: number;
  stamina: number;
}

export interface General {
  code: number;
  name: string;
  gender: string;
  age: number;
  world: WorldId;
  origin: string;
  race: string;
  job: string;
  stats: GeneralStats;
}

export interface CityRaw {
  도시코드: string;
  이름: string;
  지역?: string;
  국가: string;
  인구: number;
  등급: '대도시' | '중도시' | '소도시' | string;
  주산업?: string;
  방어?: number;
  상업?: number;
}

export interface City {
  code: string;
  name: string;
  region: string;
  country: string;
  population: number;
  grade: '대도시' | '중도시' | '소도시';
  industry: string;
  defense: number;
  commerce: number;
  world: WorldId;
}
