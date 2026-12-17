import type { ReadonlyCanvasState } from '@merlin/plugin-api';
import { cardCompletionStatus, completionStatus, resultTooltip, resultVersion } from './agent-results';
import { copyId } from './copy-id';
import { currentFiber } from './host-fiber';

const statusText = new Map(Object.entries({
  'Ready': '就绪',
  'Closed · work retained': '已关闭 · 工作内容已保留',
  'Disconnected': '已断开连接',
  'Connecting': '正在连接',
  'Waiting for your approval': '等待你批准',
  'Needs your input': '需要你提供信息',
  'Working with local Codex': '本地 Codex 正在处理',
  'Working with local Claude Code': '本地 Claude Code 正在处理',
  'Waiting for model response': '正在等待模型回复',
  'Waiting for child reports': '正在等待子智能体反馈',
  'The reply reached the output limit; continuing': '回复已达到输出上限，正在继续',
  'Stopping after the current step': '当前步骤结束后停止',
  'Preparing context': '正在准备上下文',
  'Background work failed; telling the agent': '后台任务失败，正在通知智能体',
  'Waiting for a result': '正在等待结果',
  'Waiting for teammates': '正在等待队友',
  'Waiting for your team decision': '等待你确认是否组队',
  'Waiting for a team decision': '等待你确认是否组队',
  'Preparing team assignments': '正在分配团队任务',
  'Reading a file': '正在读取文件',
  'Editing files': '正在编辑文件',
  'Running a command': '正在运行命令',
  'Searching for information': '正在搜索信息',
  'Working': '正在处理',
  'Generating': '正在生成',
  'Thinking': '正在思考',
  'Idle': '空闲',
  'New': '新建',
  'Unread message': '有未读消息',
  'Failed': '失败',
  'Interrupted': '已中断',
  'Persistence error': '保存失败',
  'Task paused · ready to resume': '任务已暂停 · 可继续',
  'Task stopped · ready to resume': '任务已停止 · 可继续',
  'Task interrupted · ready to resume': '任务已中断 · 可继续',
  'Task failed · ready to resume': '任务失败 · 可继续',
}));

function agentState(text: string) {
  const base = text.replace(/(?:…|\.\.\.)$/, '');
  const translated = statusText.get(base);
  if (translated) return translated + (text === base ? '' : '…');
  if (base.startsWith('Waiting for approval: ')) return '等待批准：' + text.slice('Waiting for approval: '.length);
  if (base.startsWith('Working: ')) return '正在处理：' + text.slice(9);
}

function teamState(el: Element, text: string) {
  const parts = /^(.*?)(?: · (\d+) planned tasks?)?(?: · (\d+) pending handoffs?)?$/s.exec(text);
  if (!parts) return;
  const state = agentState(parts[1]) ?? completionStatus(el, parts[1]);
  if (state || parts[2] || parts[3]) return [state ?? parts[1], parts[2] && parts[2] + ' 项计划任务',
    parts[3] && parts[3] + ' 项待交接'].filter(Boolean).join(' · ');
}

const clickActions = new Map(Object.entries({
  'Click to work with this agent': '单击与此智能体协作', 'Click to open request': '单击打开请求',
  'Click to jump to current work': '单击跳至当前工作', 'Click to open chat': '单击打开对话',
}));
function shelfTooltip(el: Element, text: string) {
  if (el.matches(':first-child')) return; // User-chosen name.
  if (el.matches(':last-child')) {
    const footer = /^(?:Subagent of (.+) · )?Double-click to show latest outputs · (Click to .+)$/s.exec(text);
    if (footer && clickActions.has(footer[2])) return (footer[1] ? footer[1] + ' 的子智能体 · ' : '') +
      '双击查看最新结果 · ' + clickActions.get(footer[2]);
    return;
  }
  const [state, ...request] = text.split('\n');
  const translated = teamState(el, state);
  if (request.length === 1 && request[0].startsWith('Optional feedback: ')) {
    const result = completionStatus(el, request[0].slice('Optional feedback: '.length));
    if (result) return (translated ?? state) + '\n可选反馈：' + result;
  }
  if (translated) return [translated, ...request].join('\n');
}

type ShelfAgent = { agentName?: string; title?: string };
type ShelfProps = { chat?: ShelfAgent; parent?: ShelfAgent; summary?: string };
function shelfDescription(el: Element, text: string) {
  // The accessible description combines names, the host status and optional
  // free-form request text. Match the exact prefix before touching anything.
  for (let owner = currentFiber<ShelfProps>(el); owner; owner = owner.return) {
    const { chat, parent, summary } = owner.memoizedProps ?? {};
    const name = chat?.agentName ?? chat?.title;
    if (!name || !summary) continue;
    const lead = parent?.agentName ?? parent?.title;
    const prefix = name + '. ' + summary + (lead ? '. Subagent of ' + lead : '');
    if (text === prefix || text.startsWith(prefix + '. ')) {
      const tail = text.slice(prefix.length);
      const result = tail.startsWith('. Optional feedback: ') && completionStatus(el, tail.slice('. Optional feedback: '.length));
      return name + '。' + (teamState(el, summary) ?? summary) + (lead ? '。' + lead + ' 的子智能体' : '') +
        (result ? '。可选反馈：' + result : tail);
    }
    return;
  }
}

const skillSelection = new Map(Object.entries({
  'Selected only': '仅使用所选技能', 'Suggest': '建议启用', 'Add automatically': '自动添加',
}));

function translateSkillNotice(english: string): string | undefined {
  const skills = /^Skills for this prompt: (.+)\. Skill selection: (Selected only|Suggest|Add automatically)\.(?: Unavailable: (.+)\.)?$/s.exec(english);
  if (skills) {
    const list = skills[1] === 'None' ? '无' : skills[1];
    return `本次提示词使用的技能：${list}。技能选择：${skillSelection.get(skills[2])}。` +
      (skills[3] ? `不可用的技能：${skills[3]}。` : '');
  }
  const used = /^Agent reported using: (.+)\.$/s.exec(english);
  if (used) return `智能体报告使用了以下技能：${used[1]}。`;
  if (english.startsWith('Added skill: ')) return '已添加技能：' + english.slice('Added skill: '.length);
  const handoff = /^Continues from “(.+)”\. Its conversation and cards (were|are)\b.*\.$/s.exec(english);
  if (handoff) return `接续“${handoff[1]}”的工作。${handoff[2] === 'were' ? '对话和卡片已随你的第一条消息转交给此智能体。' : '发送第一条消息时，对话和卡片将一并转交给此智能体。'}`;
}

const userAuthor = '.agent-chat-message[data-role="user"] > .agent-chat-message-author';
const userContext = '.agent-chat-message[data-role="user"] > .agent-chat-message-inputs';
const restoreButton = '.agent-chat-message[data-role="user"] > .agent-chat-message-bubble > button[title]';
const resultAction = '.generation-shelf-results > span > button.generation-shelf-result,.agent-review-message button.agent-review-link';
const delivery = new Map(Object.entries({
  Queued: '已排队', 'Not sent': '未发送', 'Delivery unconfirmed': '送达状态未知', Delivered: '已送达',
}));
const nodeRequest = new Map([
  ['Ready to look at', '待查看'], ['Feedback requested', '待反馈'], ['Saved for later', '稍后处理'],
]);
const requestButton = '.node-agent-head[data-agent-preview-trigger]';
const requestDescription = requestButton + ' + span[hidden][id]';
const requestLabel = requestButton + ' > .node-agent-request-label';
const reviewAlert = '.agent-review-message .agent-chat-message p[role="alert"]';
const reviewSummary = '.agent-review-message .agent-chat-message .agent-review-context';
const resultName = '.generation-shelf-results button.generation-shelf-result > .generation-shelf-result-name';
const resultState = '.generation-shelf-results button.generation-shelf-result > .generation-shelf-result-status';
const assistantNotice = '.agent-chat-message[data-role="assistant"] > .agent-chat-message-bubble > .merlin-chat-md > p:only-child';
const chatTextControls = [reviewAlert, reviewSummary, resultName, resultState, assistantNotice].join(',');

function cardRequest(text: string, description: Element) {
  const match = /^(Saved for later · )?(Needs your input|Review when ready): (.+)$/s.exec(text);
  if (!match) return;
  const button = description.previousElementSibling;
  const name = description.firstChild?.nodeValue;
  if (!button?.matches(requestButton) || !name || button.getAttribute('aria-describedby') !== description.id) return;
  const status = button.getAttribute('aria-label')?.slice(name.length + 3);
  const expected = match[1] ? 'Saved for later' : match[2] === 'Needs your input' ? 'Feedback requested' : 'Ready to look at';
  if (status !== expected && status !== nodeRequest.get(expected)) return;
  const summary = match[2] === 'Review when ready' ? cardCompletionStatus(button, match[3]) : undefined;
  return (match[1] ? '稍后处理 · ' : '') + (match[2] === 'Needs your input' ? '需要你回复：' : '请你评审：') + (summary ?? match[3]);
}

// Only opt in to host controls and precisely identified system notices.
// The assistant's author label can be a user-chosen name, including "You".
export function isAgentChatChrome(element: Element, field: string): boolean {
  if (field === 'aria-label' && element.matches('.generation-shelf-results[role="group"]')) return true;
  if (field === 'text' && element.matches(chatTextControls)) return true;
  if (element.matches(resultAction)) return field !== 'text' || element.matches('button.agent-review-link');
  if (field === 'aria-label') return element.matches(userContext);
  if (field === 'title') return element.matches(restoreButton);
  return field === 'text' && element.matches(userAuthor + ',' + restoreButton);
}

export function translateAgentChat(element: Element, field: string, english: string, node?: Node,
  readCanvas?: () => ReadonlyCanvasState): string | undefined {
  const classes = element.classList;
  if (english === 'Click to review' || english === 'Click to show on canvas' || english.includes(' · Version ')) {
    const tip = resultTooltip(element, field, english, readCanvas);
    if (tip) return tip;
  }
  if (field === 'aria-label' && classes.contains('generation-shelf-results') && english === 'Agent results') return '智能体结果';
  if (element.matches(resultAction)) {
    if (field === 'text' && english === 'View request ↗') return '查看请求 ↗';
    if (field === 'aria-label' || field === 'title' || field === 'data-title-tip') {
      if (english === 'Open reviewed work in Unreal') return '在虚幻编辑器中打开待评审作品';
      const show = /^Show (.+) on canvas$/s.exec(english);
      if (show) return '在画布上显示“' + (resultVersion(element, show[1], readCanvas) ?? show[1]) + '”';
      if (english === 'Result unavailable' && element.matches('button:disabled')) return '结果不可用';
      const review = /^Review (.+) request$/s.exec(english);
      if (review) return '查看“' + review[1] + '”的请求';
    }
  }
  if (field === 'text' && element.matches(requestLabel)) {
    return nodeRequest.get(english);
  }
  if (field === 'text' && element.matches(reviewAlert) && copyId(english) === '18df7730f7af7529') return '此反馈对应的卡片已不可用。';
  if (field === 'aria-label' && classes.contains('viewer-agent-request') && english.endsWith(' · Open feedback request')) {
    return english.slice(0, -'Open feedback request'.length) + '打开反馈请求';
  }
  if (field === 'text' && element.matches(requestDescription)) {
    return node === element.lastChild ? cardRequest(english, element) ?? english : english;
  }
  if (field === 'text' && element.matches('[role="tooltip"][data-menu-layer] > div > div:nth-child(2)') &&
      /^(?:Saved for later · )?(?:Needs your input|Review when ready): /.test(english)) {
    const name = element.previousElementSibling?.textContent;
    for (const description of element.ownerDocument.querySelectorAll(requestDescription)) {
      if (name !== description.firstChild?.nodeValue) continue;
      const request = cardRequest(english, description);
      const current = description.lastChild?.nodeValue;
      if (request && (current === request || current === english)) return request;
    }
  }
  if (field === 'aria-label' && element.matches(requestButton)) {
    const description = element.nextElementSibling;
    const name = description?.matches('span[hidden][id]') && description.firstChild?.nodeType === 3
      ? description.firstChild.nodeValue : null;
    if (!name) return;
    if (english === 'Check in with ' + name) return '查看智能体“' + name + '”的状态';
    const prefix = name + ' · ';
    const request = english.startsWith(prefix) && nodeRequest.get(english.slice(prefix.length));
    if (request) return prefix + request;
  }
  if (field === 'text') {
    if (classes.contains('agent-review-context') && element.matches(reviewSummary)) return completionStatus(element, english);
    if (classes.contains('generation-shelf-result-name') && element.matches(resultName)) {
      if (english === 'Result unavailable' && element.parentElement?.matches('button:disabled')) return '结果不可用';
      return resultVersion(element, english, readCanvas);
    }
    if (english === 'Generating…' && element.matches(resultState)) return '正在生成…';
    if (english.length === 144 && element.matches(assistantNotice) && node === element.firstChild && node === element.lastChild &&
        copyId(english) === 'eb963f54a856477c') {
      // Canvas emits this fixed late-result notice as an assistant event.
      for (let owner = currentFiber<{ event?: { role?: string; text?: string } }>(element); owner; owner = owner.return) {
        const event = owner.memoizedProps?.event;
        if (!event) continue;
        if (event.role === 'assistant' && event.text === english && Object.keys(event).length === 2) {
          return '这个结果在智能体结束检查后才生成，尚未经过检查。你可以发消息让智能体检查这个结果。';
        }
        return;
      }
    }
    // Activity entries mix arbitrary tool output with system updates in identical markup.
    if ((classes.contains('agent-status-text') && element.matches('.agent-chat-status > .agent-status > span')) ||
      element.matches('.agent-shelf-person-copy > small,.agent-activity-presence > div > strong + span,.generation-shelf-menu-option:has(.shelf-collaborator-avatar) .ue-menu-detail')) {
      return element.matches('.agent-shelf-person-copy > small') ? teamState(element, english) :
        agentState(english) ?? completionStatus(element, english);
    }
    if (classes.contains('agent-shelf-description')) return shelfDescription(element, english);
    if (element.matches('.agent-shelf-tooltip > div > div')) return shelfTooltip(element, english);
    if (element.matches('[role="tooltip"][data-menu-layer][id]') && english.startsWith('Working with: ')) {
      const trigger = element.ownerDocument.querySelector('.agent-squad-roster [aria-describedby]:has(> .agent-squad-launcher)');
      if (trigger?.getAttribute('aria-describedby') === element.id) return '正在协作的智能体：' + english.slice(14);
    }
    if (classes.contains('shelf-skills-notice') && element.getAttribute('role') === 'note') return translateSkillNotice(english);
    if (classes.contains('agent-chat-message-author') && element.matches(userAuthor)) {
      if (english === 'You') return '你';
      // Recipient names and delivery suffixes are flattened into a single text node.
      if (english.startsWith('You → ')) return '你' + english.slice(3);
      if (english.startsWith('You · ')) {
        const state = delivery.get(english.slice('You · '.length));
        if (state) return '你 · ' + state;
      }
    }
    if (classes.contains('mini-agent-chat-receipt') && element.getAttribute('role') === 'status' && english === 'Queued') return '已排队';
    if (classes.contains('generation-shelf-jump-recent') && english === 'Jump to recent') return '跳至最新消息';
    if (classes.contains('mini-agent-chat-empty') && english === 'Start a conversation with the agent.') return '与智能体开始对话。';
    if (element.matches('.generation-shelf-activity-toggle > span')) {
      if (english === 'activity') return '条活动';
      if (english === 'update' || english === 'updates') return '更新';
    }
    if (element.matches(restoreButton) && english === 'Restore to draft') return '恢复为草稿';
    if (element.matches('.chat-skills-inherited > span > small') && node === element.lastChild && english === '· active through your Personal context') return '· 已通过个人上下文启用';
    if (element.matches('.chat-skills-chips > span[role="alert"]')) {
      if (english === 'Skills could not be loaded.') return '无法加载技能。';
      if (english === 'attached') return '项已挂接的';
      if (english === 'skill is' || english === 'skills are') return '技能';
      if (english === 'unavailable') return '不可用';
    }
  }
  if (field === 'aria-label') {
    if (classes.contains('generation-input-item') && element.closest('.mini-agent-chat-selection') && english.endsWith(' · Agent context')) {
      return english.slice(0, -'Agent context'.length) + '智能体上下文';
    }
    if (element.matches('.mini-agent-chat-inputs > button') && english.startsWith('Remove ') && english.endsWith(' context')) {
      return '移除“' + english.slice(7, -8) + '”的上下文';
    }
    if (classes.contains('agent-shelf-head') && english.startsWith('Select ') && english.endsWith(' agent')) return '选择智能体“' + english.slice(7, -6) + '”';
    if (classes.contains('agent-shelf-locate') && english.startsWith('Locate ')) return '定位智能体“' + english.slice(7) + '”';
    if (english === 'Message context' && element.matches(userContext)) return '消息上下文';
    if (element.closest('.chat-skills-entry') && element.matches('input,button,[role="switch"],[role="checkbox"]')) {
      if (english.startsWith('Enable ')) return '启用 ' + english.slice(7);
      if (english.startsWith('Inherited ')) return '继承的技能：' + english.slice(10);
    }
  }
  if ((field === 'title' || field === 'data-title-tip') && element.matches('.mini-agent-chat-selection > .generation-input-item')) {
    const context = /^(.+) · Included with your message( · Pinned input)?$/s.exec(english);
    if (context) return context[1] + ' · 随消息发送' + (context[2] ? ' · 已固定输入' : '');
  }
  if (field === 'title' && element.matches(restoreButton)) {
    if (copyId(english) === '8356c07c3afad5d1') return '请先检查对话，避免重复发送。';
    if (copyId(english) === 'cf620984371fb920') return '放回草稿，等待手动发送。';
  }
  if ((field === 'aria-label' || field === 'title') && classes.contains('mini-agent-chat-send')) {
    if (english === 'Stop agent') return '停止智能体';
    if (english === 'Stop agent (Esc)') return '停止智能体（Esc）';
    if (english === 'Send') return '发送';
  }
}
