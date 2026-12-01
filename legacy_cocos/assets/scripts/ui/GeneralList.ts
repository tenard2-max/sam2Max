import { _decorator, Component, Label } from 'cc';
import { GameSession } from './map/GameSession';

const { ccclass, property } = _decorator;

/** Cocos list preview (text). Filtering happens in GeneralListLogic. */
@ccclass('GeneralList')
export class GeneralList extends Component {
  @property(Label)
  listLabel: Label | null = null;

  private session: GameSession | null = null;
  private maxRows = 20;

  bindSession(session: GameSession, maxRows = 20): void {
    this.session = session;
    this.maxRows = maxRows;
    this.refresh();
  }

  refresh(): void {
    if (!this.session || !this.listLabel) {
      return;
    }
    const rows = this.session.filteredGenerals().slice(0, this.maxRows);
    this.listLabel.string = rows
      .map(
        (r) =>
          `${r.code} ${r.name} [${r.origin}/${r.job}] 무력${r.stats.force} 지력${r.stats.intel}`,
      )
      .join('\n');
  }
}
