from pathlib import Path

p = Path(r'D:\Cursor\Sam2Ex\assets\scripts\ui\style\StrategyHud.ts')
text = p.read_text(encoding='utf-8')
start = text.find('  // Header strip pinned to TOP (B3 select plate).')
end = text.find('  const ownedActionButtons: Node[] = [];')
if start < 0 or end < 0 or end <= start:
    raise SystemExit(f'anchors missing start={start} end={end}')

new = r'''  const pad = resolveUiTextInset(STRATEGY_HUD.cityCardW, STRATEGY_HUD.cityCardH);
  const innerW = STRATEGY_HUD.cityCardW - pad * 2;
  const colW = Math.floor((innerW - 8) / 2);
  const left = -STRATEGY_HUD.cityCardW / 2 + pad;
  // Header plate: clear outer silver (~10), title/icon share its vertical CENTER.
  const headerH = 36;
  const headerY = STRATEGY_HUD.cityCardH / 2 - 12 - headerH / 2;
  applyFantasyBox(
    root,
    STRATEGY_HUD.cityCardW - 16,
    headerH,
    'select',
    'CtxHeader',
    1,
  );
  const headerNode = root.getChildByName('CtxHeader');
  if (headerNode) {
    headerNode.setPosition(0, headerY, 0);
  }

  const bodyTop = headerY - headerH / 2 - 14;
  const line = UI_FONT_BODY + 8;

  const headerIcon = ensureUiNode(root, 'CtxHeaderIcon');
  headerIcon.setPosition(left + 2, headerY, 0);
  ensureSized(headerIcon, 20, 20);
  applyUiSprite(headerIcon, 'icon_header_castle', 20, 20);

  // Title pinned to CtxHeader vertical CENTER (LEFT + inset clear of silver).
  const nameLabel = ensureLabel(root, 'CityName', '도시', 0, UI_FONT_TITLE);
  nameLabel.node.setPosition(left + 28, headerY, 0);
  nameLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  nameLabel.verticalAlign = Label.VerticalAlign.CENTER;
  nameLabel.overflow = Label.Overflow.CLAMP;
  applyGoldLabel(nameLabel, UI_FONT_TITLE);
  const nUt = nameLabel.node.getComponent(UITransform);
  if (nUt) {
    nUt.setContentSize(Math.max(1, innerW - 28 - pad), headerH - 8);
    nUt.setAnchorPoint(0, 0.5);
  }
  nameLabel.node.setSiblingIndex(root.children.length - 1);
  headerIcon.setSiblingIndex(root.children.length - 1);

  const ownerLabel = ensureLabel(root, 'CityOwner', '소유 —', 0, UI_FONT_BODY);
  ownerLabel.node.setPosition(left, bodyTop, 0);
  ownerLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  ownerLabel.verticalAlign = Label.VerticalAlign.CENTER;
  ownerLabel.overflow = Label.Overflow.CLAMP;
  applyParchmentLabel(ownerLabel, UI_FONT_BODY);
  const oUt = ownerLabel.node.getComponent(UITransform);
  if (oUt) {
    oUt.setContentSize(innerW, line);
    oUt.setAnchorPoint(0, 0.5);
  }

  const popLabel = ensureLabel(root, 'CityPop', '인구 0', 0, UI_FONT_BODY);
  popLabel.node.setPosition(left, bodyTop - line, 0);
  popLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  popLabel.verticalAlign = Label.VerticalAlign.CENTER;
  popLabel.overflow = Label.Overflow.CLAMP;
  applyParchmentLabel(popLabel, UI_FONT_BODY);
  const pUt = popLabel.node.getComponent(UITransform);
  if (pUt) {
    pUt.setContentSize(colW, line);
    pUt.setAnchorPoint(0, 0.5);
  }

  const troopsLabel = ensureLabel(root, 'CityTroops', '병력 0', 0, UI_FONT_BODY);
  troopsLabel.node.setPosition(left + colW + 8, bodyTop - line, 0);
  troopsLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  troopsLabel.verticalAlign = Label.VerticalAlign.CENTER;
  troopsLabel.overflow = Label.Overflow.CLAMP;
  applyParchmentLabel(troopsLabel, UI_FONT_BODY);
  const tUt = troopsLabel.node.getComponent(UITransform);
  if (tUt) {
    tUt.setContentSize(colW, line);
    tUt.setAnchorPoint(0, 0.5);
  }

  const goldLabel = ensureLabel(root, 'CityGold', '금고 금 0', 0, UI_FONT_BODY);
  goldLabel.node.setPosition(left, bodyTop - line * 2, 0);
  goldLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  goldLabel.verticalAlign = Label.VerticalAlign.CENTER;
  goldLabel.overflow = Label.Overflow.CLAMP;
  applyParchmentLabel(goldLabel, UI_FONT_BODY);
  const gUt = goldLabel.node.getComponent(UITransform);
  if (gUt) {
    gUt.setContentSize(colW, line);
    gUt.setAnchorPoint(0, 0.5);
  }

  const foodLabel = ensureLabel(root, 'CityFood', '식량 0', 0, UI_FONT_BODY);
  foodLabel.node.setPosition(left + colW + 8, bodyTop - line * 2, 0);
  foodLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  foodLabel.verticalAlign = Label.VerticalAlign.CENTER;
  foodLabel.overflow = Label.Overflow.CLAMP;
  applyParchmentLabel(foodLabel, UI_FONT_BODY);
  const fUt = foodLabel.node.getComponent(UITransform);
  if (fUt) {
    fUt.setContentSize(colW, line);
    fUt.setAnchorPoint(0, 0.5);
  }

  const garrisonLabel = ensureLabel(root, 'CityGarrison', '주둔: —', 0, UI_FONT_BODY);
  garrisonLabel.node.setPosition(left, bodyTop - line * 3.2, 0);
  garrisonLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  garrisonLabel.verticalAlign = Label.VerticalAlign.CENTER;
  garrisonLabel.overflow = Label.Overflow.CLAMP;
  applyParchmentLabel(garrisonLabel, UI_FONT_BODY);
  const gaUt = garrisonLabel.node.getComponent(UITransform);
  if (gaUt) {
    gaUt.setContentSize(innerW, line + 6);
    gaUt.setAnchorPoint(0, 0.5);
  }

  // Help above action row — fixed ≥ UI_FONT_MIN (never shrink).
  const helpLabel = ensureLabel(root, 'CityHelp', '', 0, UI_FONT_BODY);
  helpLabel.node.setPosition(
    left,
    -STRATEGY_HUD.cityCardH / 2 + pad + STRATEGY_HUD.cityActionH + 36,
    0,
  );
  helpLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  helpLabel.verticalAlign = Label.VerticalAlign.CENTER;
  helpLabel.overflow = Label.Overflow.CLAMP;
  applyGoldLabel(helpLabel, UI_FONT_BODY);
  const hUt = helpLabel.node.getComponent(UITransform);
  if (hUt) {
    hUt.setContentSize(innerW, line + 4);
    hUt.setAnchorPoint(0, 0.5);
  }

  const actionRoot = ensureUiNode(root, 'CtxActionRow');
  actionRoot.setPosition(0, -STRATEGY_HUD.cityCardH / 2 + pad + 14, 0);
  ensureSized(actionRoot, innerW, STRATEGY_HUD.cityActionH + 4);
  actionRoot.setSiblingIndex(root.children.length - 1);

'''

p.write_text(text[:start] + new + text[end:], encoding='utf-8')
print('ok patched CityContext')
