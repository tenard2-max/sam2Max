import { General } from '../data/types';
import { BalanceConfig } from '../data/BalanceConfig';

export type OfficerSortKey =
  | 'force'
  | 'intel'
  | 'politics'
  | 'charm'
  | 'magic'
  | 'science'
  | 'stamina'
  | 'name'
  | 'code'
  | 'age';

/**
 * Sortable roster for initial officer pick (maxSelect from balance).
 */
export class OfficerPick {
  static maxSelect(balance: BalanceConfig): number {
    return balance.officerPick?.maxSelect ?? 20;
  }

  static sort(
    generals: General[],
    key: OfficerSortKey,
    ascending: boolean,
  ): General[] {
    const copy = generals.slice();
    const dir = ascending ? 1 : -1;
    copy.sort((a, b) => {
      let cmp = 0;
      switch (key) {
        case 'name':
          cmp = a.name.localeCompare(b.name);
          break;
        case 'code':
          cmp = a.code - b.code;
          break;
        case 'age':
          cmp = (a.age ?? 0) - (b.age ?? 0);
          break;
        default:
          cmp = (a.stats[key] ?? 0) - (b.stats[key] ?? 0);
          break;
      }
      if (cmp === 0) {
        cmp = a.code - b.code;
      }
      return cmp * dir;
    });
    return copy;
  }

  static clampSelection(
    selected: number[],
    lockedLord: number | null,
    balance: BalanceConfig,
  ): number[] {
    const max = this.maxSelect(balance);
    const set = new Set(selected);
    if (lockedLord != null && balance.officerPick?.lordLocked !== false) {
      set.add(lockedLord);
    }
    return [...set].slice(0, max);
  }
}
