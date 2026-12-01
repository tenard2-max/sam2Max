export type GeneralStatus =
  | '대기'
  | '출진'
  | '부상'
  | '이탈'
  | '재야'
  | '은닉'
  | '포로'
  | '투옥';

export interface GeneralState {
  code: number;
  factionId: string | null;
  cityCode: string | null;
  loyalty: number;
  hp: number;
  status: GeneralStatus;
  /** Captor faction when 포로/투옥. */
  capturedByFactionId?: string | null;
  /** Prison city when 투옥. */
  prisonCityCode?: string | null;
  /** Hidden from recruit lists until search succeeds. */
  hidden?: boolean;
}
