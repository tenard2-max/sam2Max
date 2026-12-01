/**
 * Mutual exclusion for map detail panels.
 * Safe zones: left HUD / bottom advice / BR minimap stay independent;
 * at most one of Context | Domestic | Stub is active.
 */
export type DetailPanelKind = 'none' | 'context' | 'domestic' | 'stub';

export interface ExclusivePanelHooks {
  showContext: (visible: boolean) => void;
  showDomestic: (visible: boolean) => void;
  showStub: (visible: boolean) => void;
}

export class UiExclusivePresenter {
  private kind: DetailPanelKind = 'none';
  private readonly hooks: ExclusivePanelHooks;

  constructor(hooks: ExclusivePanelHooks) {
    this.hooks = hooks;
  }

  getKind(): DetailPanelKind {
    return this.kind;
  }

  /** Count of active detail panels (must be 0 or 1). */
  getActiveDetailCount(): number {
    return this.kind === 'none' ? 0 : 1;
  }

  showPanel(kind: DetailPanelKind): void {
    this.kind = kind;
    this.hooks.showContext(kind === 'context');
    this.hooks.showDomestic(kind === 'domestic');
    this.hooks.showStub(kind === 'stub');
  }

  closeAll(): void {
    this.showPanel('none');
  }

  /** Open context only when no higher-priority detail (domestic/stub) is up. */
  showContextIfIdle(): void {
    if (this.kind === 'domestic' || this.kind === 'stub') {
      return;
    }
    this.showPanel('context');
  }
}
