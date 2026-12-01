import { _decorator, Component, Label } from 'cc';
import { CommandType } from '../engine/Command';
import { GameSession } from './map/GameSession';

const { ccclass, property } = _decorator;

/** Cocos command draft panel. Forwards drafts to GameSession only. */
@ccclass('CommandPanel')
export class CommandPanel extends Component {
  @property(Label)
  draftLabel: Label | null = null;

  private session: GameSession | null = null;

  bindSession(session: GameSession): void {
    this.session = session;
    this.refresh();
  }

  queueCommand(
    type: CommandType,
    generalCode?: number,
    cityCode?: string,
    target?: string,
  ): void {
    if (!this.session) {
      return;
    }
    this.session.addCommand({ type, generalCode, cityCode, target });
    this.refresh();
  }

  clearCommands(): void {
    this.session?.clearCommands();
    this.refresh();
  }

  refresh(): void {
    if (!this.session || !this.draftLabel) {
      return;
    }
    const cmds = this.session.plannedCommands();
    this.draftLabel.string = cmds
      .map((c) => `${c.type} @${c.cityCode ?? '-'} #${c.generalCode ?? '-'}`)
      .join('\n');
  }
}
