import { renderedFiber } from './host-fiber';

// The filter pane also lists user-defined tags, team names and providers.
// Translate a facet only when both its host key and the visible label match.
const cardFilters = new Map<string, [string, string]>([
  ['For review', ['for_review', '待审阅']],
  ['No status', ['none', '无状态']],
  ['File', ['file', '文件']],
  ['No media', ['none', '无媒体']],
  ['No team', ['none', '无团队']],
  ['Unknown', ['unknown', '未知']],
  ['Untagged', ['none', '无标签']],
  ['Unrated', ['none', '未评分']],
]);
const modelFilters = new Map<string, [string, string]>([
  ['Approved', ['Approved', '已批准']],
  ['Limited Use', ['Limited Use', '限制使用']],
  ['Unreviewed', ['Unreviewed', '未审阅']],
  ['Blocked', ['Blocked', '已阻止']],
  ['Local', ['local', '本地']],
]);

export function translateFilterOption(el: Element, field: string, source: string) {
  const button = field === 'text' && el.classList.contains('ue-menu-label') ? el.parentElement
    : field === 'aria-label' && el.classList.contains('ue-menu-item') ? el : undefined;
  if (!button?.matches('.nodrag.nowheel[role="dialog"] > .ue-menu > div > button.ue-menu-item')) return;
  const dialog = button.closest('[role="dialog"]')?.getAttribute('aria-label');
  const model = dialog === '模型筛选' || dialog === 'Model filters';
  if (!model && !['筛选卡片', 'Filter cards', 'Filter media', '筛选媒体'].includes(dialog ?? '')) return;
  const key = renderedFiber(button)?.key;
  const pair = (model ? modelFilters : cardFilters).get(source);
  if (pair) return pair[0] === key ? pair[1] : null;
  if (!model && /^[1-5]★ \(avg\)$/.test(source) && source[0] === key) return source[0] + '★（平均）';
}
