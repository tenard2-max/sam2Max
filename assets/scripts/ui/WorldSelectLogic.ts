import { EventBus, GameEvents } from '../core/EventBus';
import { WorldId } from '../core/WorldId';
import { WorldDef, playableWorlds } from '../data/WorldCatalog';

export type WorldSelectPhase = 'world' | 'mode';

export interface WorldButtonSpec {
  world: WorldId;
  label: string;
}

/**
 * UI-free world select.
 * phase world = highlight only; phase mode = allow confirm / continue emit.
 * World click never starts a campaign.
 */
export class WorldSelectLogic {
  private selectedWorld: WorldId | null = null;
  private worlds: WorldDef[] = [];
  private phase: WorldSelectPhase = 'world';

  setWorldDefs(worlds: WorldDef[]): void {
    this.worlds = worlds;
  }

  getPhase(): WorldSelectPhase {
    return this.phase;
  }

  listButtons(): WorldButtonSpec[] {
    return playableWorlds(this.worlds).map((w) => ({
      world: w.id as WorldId,
      label: w.name,
    }));
  }

  includesModernWorld(): boolean {
    return this.listButtons().some((b) => b.world === WorldId.Modern);
  }

  /** Highlight / remember choice only — does not emit or change phase. */
  selectWorld(world: WorldId): void {
    const allowed = playableWorlds(this.worlds).some((w) => w.id === world);
    if (!allowed) {
      return;
    }
    this.selectedWorld = world;
  }

  /**
   * Enter mode phase (새로 시작하기 / 로드).
   * Requires a selected playable world.
   */
  goModePhase(): boolean {
    if (this.selectedWorld == null) {
      return false;
    }
    const allowed = playableWorlds(this.worlds).some((w) => w.id === this.selectedWorld);
    if (!allowed) {
      return false;
    }
    this.phase = 'mode';
    return true;
  }

  /** Return to world pick; keeps current highlight. */
  backToWorldPhase(): void {
    this.phase = 'world';
  }

  /**
   * Emit WorldSelected only in mode phase with a valid selection.
   * @returns true when emit happened
   */
  confirmSelection(): boolean {
    if (this.phase !== 'mode') {
      return false;
    }
    if (this.selectedWorld == null) {
      return false;
    }
    const allowed = playableWorlds(this.worlds).some((w) => w.id === this.selectedWorld);
    if (!allowed) {
      return false;
    }
    EventBus.emit(GameEvents.WorldSelected, this.selectedWorld);
    return true;
  }

  getSelectedWorld(): WorldId | null {
    return this.selectedWorld;
  }

  getWorldLabel(world: WorldId): string {
    return this.worlds.find((w) => w.id === world)?.name ?? '';
  }
}
