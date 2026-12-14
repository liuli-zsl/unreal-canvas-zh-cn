import type { ReadonlyCanvasState } from '@merlin/plugin-api';
import { builtinGraphName } from './generation';
import { renderedFiber } from './host-fiber';
import { getRenderedMenuAction } from './menu-dynamic';

const kinds = new Map(Object.entries({
  Image: '图像', Video: '视频', Audio: '音频', Text: '文本', Mesh: '网格模型', Splat: '高斯泼溅', Other: '其他',
}));
const panels = new Map(Object.entries({
  Agents: '智能体', Library: '资源库', Inspector: '检查器', Toolbox: '工具箱', Operations: '操作',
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
  ['delete-cards', ['Delete', '删除']],
]);
for (const [name, zh] of kinds) {
  const id = 'shelf:' + (name === 'Other' ? 'custom' : name.toLowerCase() + '-generator');
  actions.set(id, [name, zh]);
  actions.set(id + ':direct', ['Generate ' + name, '生成' + zh]);
}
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

function focusedAction(el: Element, field: string, source: string, readCanvas?: () => ReadonlyCanvasState) {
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
