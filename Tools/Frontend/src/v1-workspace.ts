import type { ReadonlyCanvasState } from '@merlin/plugin-api';
import { copyKey } from './copy-id';
import { builtinGraphName } from './generation';
import { renderedFiber } from './host-fiber';
import { getRenderedMenuAction } from './menu-dynamic';

const kinds = new Map(Object.entries({
  Image: '图像', Video: '视频', Audio: '音频', Text: '文本', Mesh: '网格模型', Splat: '高斯泼溅', Other: '其他',
}));
const panels = new Map(Object.entries({
  Agents: '智能体', Library: '资源库', Inspector: '检查器', Toolbox: '工具箱', Operations: '操作记录',
}));
const actions = new Map<string, [string, string]>([
  ['create-menu', ['Add to Canvas', '添加到画布']],
  ['focused-copy', ['Copy & paste', '复制与粘贴']],
  ['focused-more', ['More', '更多']],
  ['focused-adjust', ['Adjust', '调整']],
  ['focused-organize', ['Organize', '整理']],
  ['create-text-card', ['Text card', '文本卡片']],
  ['create-recipe-video_to_animation', ['Video to Animation', '视频转动画']],
  ['import-file', ['Import file…', '导入文件…']],
  ['card-rerun', ['Run', '运行']],
  ['create-deck', ['Frame (collapsed)', '框架（折叠）']],
  ['copy-to-workflow-graph', ['Graph (Copy to)', '复制到新节点图']],
  ['multi-create-subcanvas', ['Graph (Move to)', '移入新节点图']],
  ['add-comment', ['Add comment', '添加评论']],
  ['duplicate-graph', ['Duplicate graph', '复制节点图']],
  ['frame-rename', ['Rename', '重命名']],
  ['frame-color', ['Color…', '颜色…']],
  ['frame-collapse', ['Collapse frame', '折叠框架']],
  ['frame-layout-structured', ['Structured', '规整布局']],
  ['frame-layout-freeform', ['Freeform', '自由布局']],
  ['frame-freeform-options', ['Freeform layout options', '自由布局选项']],
  ['frame-layout-options', ['Structured Layout options', '规整布局选项']],
  ['frame-add-frame', ['Add frame', '添加框架']],
  ['frame-delete', ['Delete frame', '删除框架']],
  ['frame-layout-reset', ['Reset Freeform layout', '重置自由布局']],
  ['frame-tidy', ['Tidy cards into grid', '将卡片整理成网格']],
  ['collapse-to-menu', ['Collapse to', '折叠为']],
  ['delete-cards', ['Delete', '删除']],
]);
for (const [name, zh] of kinds) {
  const id = 'shelf:' + (name === 'Other' ? 'custom' : name.toLowerCase() + '-generator');
  actions.set(id, [name, zh]);
  actions.set(id + ':direct', ['Generate ' + name, '生成' + zh]);
}
actions.set('shelf:custom:direct', ['Choose a script', '选择脚本']);
const actionHints = new Map<string, [string, string]>([
  ['#49:575cbf2ebd1e1427', ['focused-adjust', '需要已有结果的图像或视频卡片才能调整。']],
  ['#62:016d612c6e8c5126', ['create-deck', '请选择至少两张卡片，或一张有多个版本的卡片。']],
  ['#69:c8ec072e046393f1', ['copy-to-workflow-graph', '将所选卡片复制到新节点图，原卡片保留在画布上。']],
  ['#72:a843d98f89810d8e', ['duplicate-graph', '将节点图复制到不带输出的新卡片，便于编辑和生成。']],
  ['#48:43d537894c3b2ebc', ['frame-add-frame', '在当前框架的最后一张卡片之后添加一个嵌套框架。']],
  ['#26:d4c351723096306a', ['frame-collapse', '将卡组收起为一张卡片。']],
  ['#31:59e7f96c304eb1c9', ['frame-tidy', '框架中至少需要两张卡片。']],
  [copyKey('Frame has no cards inside'), ['frame-layout-reset', '框架内没有卡片。']],
]);
const options = new Map<string, [string, string]>([
  ['layout', ['Layout', '布局']],
  ['none', ['No saved layouts yet', '尚未保存布局']],
  ['preset:core.default', ['Reset layout', '重置布局']],
  ['save', ['Save layout as…', '布局另存为…']],
  ['back', ['Back to previous layout', '恢复上一个布局']],
  ['rename', ['Rename…', '重命名…']],
  ['delete', ['Delete…', '删除…']],
  ['tutorial', ['Tutorial', '教程']],
]);

type OptionProps = { option?: {id: string; label: string} };
function layoutOption(button: Element, source: string) {
  for (let owner = renderedFiber<OptionProps>(button); owner; owner = owner.return ?? undefined) {
    const item = owner.memoizedProps?.option;
    if (!item || owner.key !== item.id || item.label !== source) continue;
    const pair = options.get(item.id);
    if (pair?.[0] === source) return pair[1];
    if (item.id.startsWith('saved:')) return null;
  }
}

function shelfRoute(row: Element, el: Element, field: string, source: string) {
  const control = row.querySelector('button.custom-select[role="combobox"]:is([aria-label="Route"],[aria-label="路由"])');
  if (!control) return;
  const label = el.classList.contains('merlin-param-label');
  const list = el.closest('[role="listbox"]');
  const ownsList = !!list?.id && control.getAttribute('aria-controls') === list.id;
  if (source === 'Route' && ((label && field === 'text') ||
    (field === 'aria-label' && (el === control || (el === list && ownsList))))) return '路由';
  if (field === 'title' || field === 'data-title-tip') {
    if (label && copyKey(source) === '#110:28588b96f36ffe7a') {
      return '选择运行此模型的服务商。“自动”会按设置中的路由顺序使用首个已连接的服务商。';
    }
    const prefix = 'The provider that runs ';
    if (el === control && source.startsWith(prefix) && copyKey(source.slice(-64)) === '#64:c9680d87db279ca6') {
      return '选择运行“' + source.slice(prefix.length, -64) + '”的服务商。“自动”会按路由顺序使用首个已连接的服务商。';
    }
  }
  if (field !== 'text') return;
  // The trigger renders a sizing copy of every choice, with Auto first. In the
  // open list, only reserved values identify Auto and the footer actions.
  const trigger = el.parentElement?.parentElement === control;
  const value = ownsList ? el.closest('[role="option"]')?.getAttribute('data-value') : null;
  if (!trigger && !value) return;
  if (value === '\0auto' || (trigger && !el.previousElementSibling)) {
    if (source === 'Auto') return '自动';
    const auto = /^Auto \((.+)\)$/s.exec(source);
    if (auto) return '自动（' + auto[1] + '）';
  }
  if (value?.startsWith('\0footer-action-')) {
    if (source === 'Route order…') return '路由顺序…';
    // Either name can contain " for ". Match the selected provider before splitting.
    const provider = list?.querySelector('[role="option"][aria-selected="true"]')?.textContent;
    const prefix = 'Always use ' + provider + ' for ';
    if (provider && source.startsWith(prefix)) return '始终使用 ' + provider + ' 运行 ' + source.slice(prefix.length);
    const reset = /^Let Auto choose for (.+)$/s.exec(source);
    if (reset) return '为“' + reset[1] + '”自动选择服务商';
    const setup = /^Set up (.+)…$/s.exec(source);
    if (setup) return '配置 ' + setup[1] + '…';
  }
  return null;
}

function focusedAction(el: Element, field: string, source: string, readCanvas?: () => ReadonlyCanvasState) {
  if ((field === 'title' || field === 'data-title-tip') && el.matches('button.focused-context-action')) {
    const hint = actionHints.get(copyKey(source));
    if (hint && getRenderedMenuAction(el)?.id === hint[0]) return hint[1];
  }
  if (field === 'text' && source === 'Needs 2+ cards or versions' && el.matches('button.focused-context-action > .ue-menu-count')
    && getRenderedMenuAction(el.parentElement!)?.id === 'create-deck') return '至少需要两张卡片或两个版本';
  const pin = field !== 'text' && el.matches('.focused-context-row > button[aria-pressed]') && /^(Unpin|Pin) (.+)$/s.exec(source);
  let button: Element | null | undefined;
  if (pin || (field === 'aria-label' && el.matches('button.focused-context-action'))) button = el;
  else if (field === 'text' && el.matches('.ue-menu-label,.feature-hint-menu-label')) button = el.closest('button.focused-context-action');
  else if ((field === 'aria-label' && el.matches('.focused-context-flyout')) ||
    (field === 'text' && el.matches('.focused-context-submenu-title[role="heading"]'))) {
    button = el.closest('.focused-context-flyout')?.parentElement?.querySelector(':scope > button.focused-context-action');
  }
  if (!button) return;
  const action = getRenderedMenuAction(button);
  const label = pin ? pin[2] : source;
  if (!action || action.label !== label) return;
  const pair = actions.get(action.id);
  const graph = /^shelf:[^:]+:([a-f0-9-]{36})$/.exec(action.id);
  const name = pair?.[0] === label ? pair[1] : graph ? builtinGraphName(graph[1], label, readCanvas) : undefined;
  if (pin) return (pin[1] === 'Pin' ? '置顶' : '取消置顶') + '“' + (name ?? label) + '”';
  // A user script can have exactly the same name as a command.
  if (!name && /^shelf:[^:]+:/.test(action.id)) return null;
  return name;
}

export function translateV1Workspace(el: Element, field: string, source: string, node: Node,
  readCanvas?: () => ReadonlyCanvasState): string | null | undefined {
  if (source.startsWith('Generate ') && ((field === 'aria-label' && el.matches('button.generation-shelf-generate'))
    || (field === 'text' && el.matches('button.generation-shelf-generate > .generation-shelf-generate-label')))) {
    const kind = kinds.get(source.slice(9));
    if (kind) return '生成' + kind;
  }
  const row = el.closest('.generation-shelf-fields > .merlin-param-row:not([data-param-key])');
  if (row) return shelfRoute(row, el, field, source);
  if (field === 'text' && el.matches('.app-shell > div > div[role="dialog"]:is([aria-label="Save this schema?"],[aria-label="保存此定义？"]) > [role="group"] > div > section > div > div > div > div > div')) {
    const summary = /^(Settings it shows|Inputs it takes|Uploads inputs first, as) \((\d+)\)$/.exec(source);
    if (summary) {
      const prefix = summary[1] === 'Settings it shows' ? '显示的设置' : summary[1] === 'Inputs it takes' ? '接受的输入' : '预先上传输入的格式';
      return prefix + '（' + summary[2] + '）';
    }
  }
  if (field === 'aria-label' && el.matches('.frame-color-picker .frame-color-presets > button') &&
    /^Preset #[a-f0-9]{6}$/i.test(source)) return '预设颜色 ' + source.slice(7);
  if ((field === 'title' || field === 'data-title-tip') && el.matches('.merlin-panel-context.merlin-rail-heading-target')) {
    const name = el.querySelector('.merlin-rail-heading-name')?.textContent;
    if (name && source === name + ' · Text Input') return name + ' · 文本输入';
    if (name && source === name + ' · Frame') return name + ' · 框架';
  }
  if (field === 'text' && source === 'View' && el.matches('body > [role="tooltip"] > div > div > div:first-child')
    && ['Switch, save or reset the panel layout', '切换、保存或重置面板布局'].includes(el.nextElementSibling?.textContent ?? '')) return '视图';
  if (field === 'text' && source.startsWith('Close ') && el.matches('body > [role="tooltip"] > div > div > div')) {
    const label = '关闭 ' + source.slice(6);
    for (const close of el.ownerDocument.querySelectorAll('.merlin-canvas-tab-close')) {
      if ([source, label].includes(close.getAttribute('aria-label') ?? '')) return label;
    }
  }
  if (source === 's' && field === 'text' && el.matches('.focused-context-submenu-count') &&
    /^(?:tool|option|个工具|个选项)$/.test(node.previousSibling?.nodeValue?.trim() ?? '')) return ' ';
  if (source.startsWith('Output type: ') && ((field === 'aria-label' &&
    el.matches('.generation-shelf-type-trigger,.focused-context-frame[role="menu"]')) ||
    (field === 'text' && el.matches('[role="tooltip"] div')))) {
    const type = kinds.get(source.slice(13));
    if (type) return '输出类型：' + type;
  }
  if (field === 'aria-label') {
    if (el.matches('.focused-context-section')) return kinds.get(source);
    if (el.matches('.shelf-landing-preview') && source.endsWith(' lands here')) {
      const type = kinds.get(source.slice(0, -11));
      if (type) return type + '将放在这里';
    }
    if (el.matches('button.merlin-panel-control-btn') && source.startsWith('Fill canvas with ')) {
      const panel = panels.get(source.slice(17));
      if (panel) return '让“' + panel + '”面板占满画布';
    }
    if (el.matches('.generation-shelf-selection-pin')) {
      const pin = /^(Pin|Unpin) (.+)$/s.exec(source);
      if (pin) return (pin[1] === 'Pin' ? '固定' : '取消固定') + '“' + pin[2] + '”';
    }
    if (el.matches('.generation-shelf-selection-item[role="listitem"]')) {
      const note = /^(.+) · Not used: this selection has no supported media output\. Use Agent mode for this selection\.$/s.exec(source);
      if (note) return note[1] + ' · 未使用：所选内容没有支持的媒体输出。请切换到智能体模式。';
    }
    if (el.matches('.canvas-card-header button.canvas-card-deck-action')) {
      const deck = /^(Expand|Collapse) (.+) · (\d+) cards?$/s.exec(source);
      if (deck) return (deck[1] === 'Expand' ? '展开' : '折叠') + '“' + deck[2] + '” · ' + deck[3] + ' 张卡片';
    }
    if (el.matches('.generation-shelf-selection-toggle') && source.startsWith('Remove ')) return '移除“' + source.slice(7) + '”';
    if (el.matches('.merlin-scripts-thumb')) {
      const thumb = /^(Graph|Subscript) · Outputs (\w+)$/.exec(source);
      const type = thumb && kinds.get(thumb[2]);
      if (type) return (thumb[1] === 'Graph' ? '节点图' : '子脚本') + ' · 输出' + type;
    }
  }
  if (el.matches('.generation-shelf-selection-badge')) {
    const slot = /^(Input slot: )?reference (\d+)$/.exec(source);
    if (slot) return (slot[1] ? '输入槽位：' : '') + '参考 ' + slot[2];
  }
  if ((field === 'text' && el.matches('.generation-shelf-menu-copy > span')) ||
    (field === 'aria-label' && el.matches('button.generation-shelf-menu-option'))) {
    const button = el.closest('.ue-menu.generation-shelf-menu button.generation-shelf-menu-option');
    if (button) return layoutOption(button, source);
  }
  if (el.closest('.focused-context-row')) return focusedAction(el, field, source, readCanvas);
}
