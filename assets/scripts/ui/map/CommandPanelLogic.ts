import { Command, CommandType } from '../../engine/Command';

export interface DraftCommand {
  type: CommandType;
  factionId: string;
  generalCode?: number;
  cityCode?: string;
  target?: string;
}

/** Collects player command drafts and converts them for TurnEngine.plan. */
export class CommandPanelLogic {
  private drafts: DraftCommand[] = [];

  constructor(private allowedTypes: string[]) {}

  clear(): void {
    this.drafts = [];
  }

  list(): DraftCommand[] {
    return this.drafts.slice();
  }

  add(draft: DraftCommand): boolean {
    if (!this.allowedTypes.includes(draft.type)) {
      return false;
    }
    this.drafts.push({ ...draft });
    return true;
  }

  toCommands(): Command[] {
    return this.drafts.map((d) => ({
      type: d.type,
      factionId: d.factionId,
      generalCode: d.generalCode,
      cityCode: d.cityCode,
      target: d.target,
    }));
  }
}
