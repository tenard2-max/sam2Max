/**
 * Korean raw JSON field names → English code names.
 * Conversion must happen only in normalize (implementation guide 0.3).
 */
export const GeneralField = {
  name: '이름',
  gender: '성별',
  code: '무장코드',
  age: '나이',
  nationality: '국적',
  source: '출처',
  continent: '대륙',
  race: '종족',
  job: '직업',
  group: '소속',
  force: '무력',
  intel: '지력',
  politics: '정치',
  charm: '매력',
  magic: '법술',
  science: '과학',
  stamina: '내공',
} as const;

export const CityField = {
  code: '도시코드',
  name: '이름',
  region: '지역',
  country: '국가',
  population: '인구',
  grade: '등급',
  industry: '주산업',
  defense: '방어',
  commerce: '상업',
} as const;
