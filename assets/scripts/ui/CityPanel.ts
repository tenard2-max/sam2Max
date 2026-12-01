import { _decorator, Component, Label } from 'cc';
import { GameSession } from './map/GameSession';

const { ccclass, property } = _decorator;

/** Cocos view for city info. Binds labels only — no rule math. */
@ccclass('CityPanel')
export class CityPanel extends Component {
  @property(Label)
  titleLabel: Label | null = null;

  @property(Label)
  bodyLabel: Label | null = null;

  private session: GameSession | null = null;
  private emptyText = '';
  private labels: Record<string, string> = {};

  bindSession(
    session: GameSession,
    emptyText: string,
    labels: Record<string, string>,
  ): void {
    this.session = session;
    this.emptyText = emptyText;
    this.labels = labels;
    this.refresh();
  }

  refresh(): void {
    if (!this.session) {
      return;
    }
    const view = this.session.cityPanelView();
    if (this.titleLabel) {
      this.titleLabel.string = view.empty ? this.emptyText : view.name;
    }
    if (!this.bodyLabel) {
      return;
    }
    if (view.empty) {
      this.bodyLabel.string = this.emptyText;
      return;
    }
    const garrison = view.garrison.map((g) => g.name).join(', ') || '-';
    const owner =
      view.ownerName ?? view.ownerId ?? this.labels.neutralOwner ?? '-';
    this.bodyLabel.string = [
      `${this.labels.owner ?? '소속'}: ${owner}`,
      `${this.labels.population}: ${view.population}`,
      `${this.labels.gold ?? '금'}: ${view.gold}`,
      `${this.labels.morale}: ${view.morale}`,
      `${this.labels.defense}: ${view.defense}`,
      `${this.labels.commerce}: ${view.commerce}`,
      `${this.labels.troops}: ${view.troops}`,
      `${this.labels.food}: ${view.food}`,
      `${this.labels.garrison}: ${garrison}`,
    ].join('\n');
  }
}
