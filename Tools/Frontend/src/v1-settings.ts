// Canvas 1.x composes setting labels before rendering, including values supplied by the user.
import { copyKey } from './copy-id';

const agents = /^(Claude Code|Codex|(?:Gemini CLI|Cursor Agent|OpenCode|Antigravity) \(ACP\))$/;
const languages = /^(Match Unreal Editor|Match system language)(?: \((.+)\))?$/;
const memoryKinds = new Map(Object.entries({style: '风格', character: '角色', concept: '概念'}));
const relationships = new Map(Object.entries({example: '示例', depicts: '描绘', counterexample: '反例', related: '相关'}));
const concept = '.settings-row:has(.settings-row-value input:is([aria-label="Concept name"],[aria-label="概念名称"]))';

function memoryHint(el: Element, source: string) {
  const match = /^(Source|Learned from): (.+)$/s.exec(source);
  if (!match) return;
  const learned = match[1] === 'Learned from';
  const control = learned ? concept : '.settings-row textarea:is([aria-label="Preference"],[aria-label="偏好"])';
  if (!el.ownerDocument.querySelector('.settings-window-body ' + control)) return;
  const origin = match[2];
  if (!learned && origin === 'Edited in Settings') return '来源：在设置中编辑';
  if (learned && origin === 'Confirmed in Settings') return '来源：在设置中确认';
  return (learned ? '学习来源：' : '来源：') + origin;
}
const kinds = new Map(Object.entries({
  image: '图像', video: '视频', audio: '音频', text: '文本', mesh: '网格', splat: '高斯泼溅',
  'image generation': '图像生成', 'image upscaling': '图像放大', 'video generation': '视频生成',
  'video upscaling': '视频放大', 'audio generation': '音频生成', 'depth estimation': '深度估计',
  'text generation (llm)': '文本生成（LLM）', 'mesh generation': '网格生成', 'splat generation': '高斯泼溅生成',
  'rigging (auto-rig)': '自动绑定',
}));
const approval = new Map(Object.entries({
  Approved: '已批准', Unreviewed: '未审阅', Blocked: '已阻止', Rejected: '已拒绝',
  'Limited Use': '限制使用', 'Limited use': '限制使用', 'Not approved': '未批准',
}));
const statusNotes = new Map(Object.entries({
  'No one has rated it': '尚无人评价',
  'Tier: Built-in': '来源：内置', 'Tier: User': '来源：用户', 'Tier: Project': '来源：工程',
  'Its key or sign-in is in place': '密钥或登录凭据已就绪',
  'No key or sign-in: add one in Settings ▸ Providers': '尚无密钥或登录凭据，请在“设置 → 服务商”中添加。',
  'No route of this model can be chosen here.': '此处没有可选的模型路由。',
  'Approved by you': '你已批准', 'Blocked by you': '你已阻止',
  'Preferred for this category': '此类别的首选模型',
}));
const terms = new Map(Object.entries({tags: '标签', teams: '团队', users: '用户', tag: '标签', team: '团队', user: '用户'}));
const setupChoices = new Map(Object.entries({
  'Personal configuration': '个人配置', 'Clean context': '空白上下文', 'Subscription sign-in': '订阅账号登录',
  'Organization login': '组织账号登录', 'API key': 'API 密钥', 'Scenario account': 'Scenario 账号',
  'Scenario API id:secret': 'Scenario API 标识与密钥', 'Auth profile (API key or sign-in)': '身份验证（API 密钥或登录）',
  'Provider': '服务商', 'Model': '模型', 'Model route': '模型路由', 'Model route (service)': '模型路由（服务）',
  'Media upload': '媒体上传', 'Media download': '媒体下载',
}));

function languageLabel(source: string) {
  const parts = languages.exec(source);
  if (parts) return (parts[1] === 'Match Unreal Editor' ? '跟随虚幻编辑器' : '跟随系统语言') +
    (parts[2] ? '（' + parts[2] + '）' : '');
}

const firstChatModel = '.setup-flow button[role="combobox"]:is([aria-label="Model for your first chat"],[aria-label="首次对话使用的模型"])';

function setupListEntry(el: Element, source: string) {
  // The setup wizard uses the same combobox for fixed choices and arbitrary model names.
  if (el.closest(firstChatModel)) return null;
  const language = languageLabel(source);
  const choice = setupChoices.get(source);
  if (!language && !choice) return;
  const list = el.closest('[role="listbox"]');
  if (!list?.id) return;
  // Only touch a detached option if its owner is one of the system pickers.
  for (const control of el.ownerDocument.querySelectorAll('[role="combobox"][aria-controls]')) {
    if (control.getAttribute('aria-controls') !== list.id) continue;
    if (control.matches(firstChatModel)) return null;
    if (control.closest('.setup-flow,.model-definition-toolbar')) return choice;
    if (control.closest('.settings-row-value')) return language;
  }
}

function statusLine(source: string) {
  const state = /^Approval status: (.+)$/.exec(source);
  if (state) return '审批状态：' + (approval.get(state[1]) ?? state[1]);
  const denied = /^no provider is allowed to run "(.+)"$/s.exec(source);
  if (denied) return '没有获准运行“' + denied[1] + '”的服务商。';
  return statusNotes.get(source);
}

function modelRow(el: Element, field: string, source: string, node: Node): string | null | undefined {
  if (field === 'title' || field === 'data-title-tip') {
    if (el.matches('[data-testid="model-state"],[data-testid="route-state"]')) {
      return source.split('\n').map(line => statusLine(line) ?? line).join('\n');
    }
    if (el.matches('.model-provider-row[data-model-provider] > button')) {
      const oldPriority = /^Priority (\d+)\. Drag to reorder, or use the up and down arrow keys$/.exec(source);
      if (oldPriority) return '优先级 ' + oldPriority[1] + '。拖动或按上下方向键可调整顺序。';
      const priority = /^Priority (\d+): (.+)$/.exec(source);
      if (priority && copyKey(priority[2]) === '#121:79d4fb3e68de72cd') {
        return '优先级 ' + priority[1] + '。多个服务商支持同一模型时，优先使用排在前面且已配置的服务商。拖动或按上下方向键可调整顺序。';
      }
    }
    if (el.matches('.model-catalog-name > div')) return statusLine(source);
    if (el.matches('button.model-picker-trigger')) {
      const unavailable = /^(.+) is not available here\.$/s.exec(source);
      if (unavailable) return '此处无法使用 ' + unavailable[1] + '。';
    }
  }
  if (el.matches('.model-provider-row .credential-row-actions button')) {
    if (field === 'aria-label' && source.startsWith('Remove ')) return '移除“' + source.slice(7) + '”';
    const remove = /^Remove saved credential for (.+)$/s.exec(source);
    if (remove && (field === 'title' || field === 'data-title-tip')) return '移除为“' + remove[1] + '”保存的凭据';
  }
  if (field === 'aria-label' && el.matches('.model-provider-row[data-model-provider] > button')) {
    const name = (value: string) => value === 'Local' && el.parentElement?.getAttribute('data-model-provider') === 'local' ? '本地服务商' : value;
    if (source.startsWith('Reorder ')) return '调整“' + name(source.slice(8)) + '”的顺序';
    if (source.endsWith(' enabled') && el.matches('[role="switch"]')) return '启用“' + name(source.slice(0, -8)) + '”';
  }
  if (field !== 'text') return;
  if (el.parentElement?.classList.contains('model-catalog-name')) {
    // The first column starts with a free-form model label, then a separate row of ID, capability and route count.
    if (el === el.parentElement.firstElementChild || node === el.firstChild) return null;
    const routes = /^(\d+) routes?$/.exec(source);
    if (routes && node.previousSibling?.nodeValue?.trim() === '·') return routes[1] + ' 条路由';
  }
  if (el.matches('.model-catalog-name > div > span:not([data-testid])') && el.parentElement?.hasAttribute('title')) {
    return statusLine(source);
  }
  if (el.matches('.settings-window-body > main > div > div')) {
    const count = /^(?:(\d+) of )?(\d+) models? · (\d+) ready to use(?: · (\d+) pinned)?(?: · (\d+) added by you)?$/.exec(source);
    if (count) return (count[1] ? '显示 ' + count[1] + ' 个，共 ' : '') + count[2] + ' 个模型 · ' + count[3] + ' 个可用'
      + (count[4] ? ' · ' + count[4] + ' 个已置顶' : '') + (count[5] ? ' · 你添加了 ' + count[5] + ' 个' : '');
    const query = /^No models match "(.*)"\.$/s.exec(source);
    if (query) return '没有与“' + query[1] + '”匹配的模型。';
  }
}

function storage(el: Element, source: string) {
  if (el.matches('section:not(.settings-group) label > span:not([title]):not(:first-of-type)')) {
    const nodes = /^(\d+) nodes?$/.exec(source);
    if (nodes) return nodes[1] + ' 个节点';
  }
  if (!el.matches('section:not(.settings-group) div')) return;
  const selected = /^Canvases to import \((\d+) of (\d+)\)$/.exec(source);
  if (selected) return '待导入画布（已选 ' + selected[1] + ' 张，共 ' + selected[2] + ' 张）';
  const found = /^(\d+) canvas(?:es)?(?: \(\+ (\d+) subcanvas(?:es)?\))?, ~(\d+) cached result file\(s\), ([\d.,]+ [KMGT]?B) total\.$/.exec(source);
  if (found) return found[1] + ' 张画布' + (found[2] ? '（另有 ' + found[2] + ' 张子画布）' : '') +
    '，约 ' + found[3] + ' 个缓存结果文件，共 ' + found[4] + '。';
  const summary = /^(\d+) canvas(?:es)?(?: \+ (\d+) child canvas(?:es)? pulled in automatically)? — ([\d.,]+ [KMGT]?B) of canvas documents\. Cached results and screenshots follow the same selection\.$/.exec(source);
  if (summary) return summary[1] + ' 张画布' + (summary[2] ? '，自动包含 ' + summary[2] + ' 张子画布' : '') +
    '，画布文档共 ' + summary[3] + '。一并导入所选画布的缓存结果和截图。';
}

export function translateV1Settings(el: Element, field: string, source: string, node: Node): string | null | undefined {
  if (field === 'text' && (source.startsWith('Match ') || setupChoices.has(source))) {
    const entry = setupListEntry(el, source);
    if (entry !== undefined) return entry;
  }
  if ((field === 'placeholder' || field === 'aria-label') && el.matches('.model-picker-search input')) {
    const category = /^Search (.+) models…$/.exec(source);
    const kind = category && kinds.get(category[1].toLowerCase());
    if (kind) return '搜索' + kind + '模型…';
  }
  if (el.matches('button.model-picker-trigger') || el.closest('.model-picker-menu')) return modelRow(el, field, source, node);
  if (field === 'text' && el.matches('[role="tooltip"][data-menu-layer]')) return memoryHint(el, source);
  if (!el.closest('.settings-window-body > main')) return;
  if (field === 'aria-label' && el.closest(concept)) {
    if (el.matches('a') && source.startsWith('Open reference image ')) return '打开参考图像“' + source.slice(21) + '”';
    if (el.matches('button') && source.startsWith('Remove reference ')) return '移除参考“' + source.slice(17) + '”';
  }
  if (field === 'text' && el.matches('.settings-row-value :is([role="alert"],[role="status"])')) {
    const offline = /^Can't reach the Unreal Canvas server at (https?:\/\/\S+)\. It may have stopped or be restarting\.$/.exec(source);
    if (offline) return '无法连接到 ' + offline[1] + ' 上的 Unreal Canvas 服务。服务可能已停止或正在重启。';
    const separator = source.lastIndexOf(' — ');
    const start = separator < 0 ? 0 : separator + 3;
    if (copyKey(source.slice(start)) === '#57:b5cfcbe86f65cadd') return source.slice(0, start) + '需要授权。请在“管理连接”中完成设置。';
  }
  if (field === 'text' && el.matches('.settings-row label') && el.closest(concept)) {
    const entry = /^(style|character|concept): (.+)$/s.exec(source);
    if (entry) return memoryKinds.get(entry[1]) + '：' + entry[2];
  }
  if (field === 'text' && el.matches('.settings-row-value div:has(> strong + small,> strong + div + small)')
    && node.previousSibling?.nodeValue?.trim() === '·' && el.closest(concept)) return relationships.get(source);
  if (field === 'text') {
    if (el.matches('.settings-row-value button[role="combobox"] > span > span') && source.startsWith('Match ')) return languageLabel(source);
    if (el.matches('.settings-row label') && source.endsWith(' executable')) {
      const agent = source.slice(0,-11);
      if (agents.test(agent)) return agent + ' 可执行文件';
    }
    if (el.matches('.settings-group-body > div > div')) {
      const section = /^(my )?(tags|teams|users) \((\d+)\)$/.exec(source);
      if (section) return (section[1] ? '我的' : '') + terms.get(section[2]) + '（' + section[3] + '）';
      const record = /^(\d+) matching records?$/.exec(source);
      if (record) return '匹配 ' + record[1] + ' 条记录';
    }
    if (el.matches('.settings-group-body article > div') && node.previousSibling?.nodeValue?.trim() === '(') {
      if (source === 'agent') return '智能体';
      if (source === 'human') return '人工';
    }
    if (el.matches('.settings-group-body article > details > div')) {
      const ids = /^Canvas: ([\w-]+) · Item: ([\w-]+)$/.exec(source);
      if (ids) return '画布：' + ids[1] + ' · 项目：' + ids[2];
      const result = /^Result: ([\w-]+)$/.exec(source);
      if (result) return '结果：' + result[1];
    }
    if (el.closest('section:not(.settings-group)')) return storage(el, source);
  }
  if (field === 'placeholder' && el.matches('.settings-row-value input')) {
    if (source.startsWith('Auto-detect ') && agents.test(source.slice(12))) return '自动检测 ' + source.slice(12);
    const term = /^New (tag|team|user) name…$/.exec(source);
    if (term) return '新' + terms.get(term[1]) + '名称…';
  }
  if (el.classList.contains('merlin-skill-attach-add') && ['aria-label','title','data-title-tip'].includes(field)) {
    const match = /^Attach a skill to root canvas “(.+)”$/s.exec(source);
    if (match) return '将技能挂接到根画布“' + match[1] + '”';
  }
  return modelRow(el, field, source, node);
}
