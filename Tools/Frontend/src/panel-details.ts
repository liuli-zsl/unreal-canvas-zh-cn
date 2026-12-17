import { copyId, copyKey } from './copy-id';
import { currentFiber } from './host-fiber';
import { translateCardTypeLabel, translateMediaTypeLabel } from './media-details';
import { nodeKindLabel } from './node-hover';
const skillModes: Record<string, readonly [string, string]> = {
  selected: ['Selected only', '仅使用所选技能'],
  suggest: ['Suggest', '建议启用'],
  auto: ['Add automatically', '自动添加'],
};

type InspectorNode = { kind?: string; pins?: { direction: string; dataType: string }[] };
type InspectorFieldProps = {
  fieldId?: string;
  targetKind?: string;
  node?: InspectorNode;
  sysNode?: InspectorNode;
};

function inspectorNodeField(element: Element, value: string) {
  const visible = currentFiber<InspectorFieldProps>(element);
  for (let owner = visible; owner; owner = owner.return) {
    const props = owner.memoizedProps;
    if (props?.fieldId !== owner.key) continue;
    const kind = props?.node?.kind;
    if (kind && props?.targetKind === 'node') {
      if (owner.key === 'sys:kindLabel') return nodeKindLabel(kind, value);
      if (owner.key === 'type') {
        const media = translateMediaTypeLabel(value);
        const pinsMatch = media && [props.node, props.sysNode].some(node =>
          node?.pins?.find(pin => pin.direction === 'output' && pin.dataType !== 'any')?.dataType === value.toLowerCase());
        return pinsMatch ? media : nodeKindLabel(kind, value);
      }
    }
    return;
  }
}

function skillStatus(english: string): string | undefined {
  const count = /^(\d+) active skills?$/.exec(english);
  if (count) return `已启用 ${count[1]} 项技能`;
  switch (english) {
    case 'No active skills': return '没有启用的技能';
    case 'Loading skills': return '正在加载技能';
    case 'Skills could not be loaded': return '无法加载技能';
  }
}

function skillSummary(value: string) {
  const [status, policy] = value.split(' · ');
  const label = skillStatus(status);
  if (!label) return;
  if (!policy) return '技能：' + label;
  if (policy === 'Agent can suggest skills') return '技能：' + label + ' · 智能体可以建议技能';
  if (policy === 'Agent can choose skills') return '技能：' + label + ' · 智能体可以选择技能';
}

function skillScope(value: string) {
  const scope = /^(root canvas|subcanvas|graph) “(.+)”$/s.exec(value);
  if (scope) {
    const label = scope[1] === 'root canvas' ? '根画布' : scope[1] === 'subcanvas' ? '子画布' : '节点图';
    return label + '“' + scope[2] + '”';
  }
}

const waitForAgentKey = '#63:010c751f5a7a3751';
const waitForAgent = '请等此智能体及其子智能体完成任务后再关闭。';
const keepAgentHistory = '稍后可以重新打开此智能体。对话、任务历史和已创建的卡片都会保留。';

function closeAgentDialog(element: Element, field: string, english: string) {
  // The same confirmation component also closes canvases and graphs. Only the
  // agent dialog has this action, or the wait notice while the agent is busy.
  const dialog = element.closest('[role="dialog"][aria-modal="true"]');
  const title = dialog?.getAttribute('aria-label') ?? '';
  const name = /^Close (.+)\?$/s.exec(title)?.[1] ?? /^要关闭“(.+)”吗？$/s.exec(title)?.[1];
  if (!dialog || !name) return;
  const body = dialog.querySelector(':scope > [data-confirm-body]');
  const actions = dialog.querySelector(':scope > [data-confirm-actions]');
  if (!body || !actions) return;
  const last = actions.lastElementChild?.textContent;
  const message = body.textContent ?? '';
  const busy = message === waitForAgent || copyKey(message) === waitForAgentKey;
  if (!busy && last !== 'Close agent' && last !== '关闭智能体') return;
  if (english === 'Close ' + name + '?' && ((element === dialog && field === 'aria-label')
    || (element === dialog.firstElementChild && field === 'text'))) return '要关闭“' + name + '”吗？';
  if (element === body && field === 'aria-label' && english === 'Message') return '说明';
  if (field !== 'text') return;
  if (element === body) {
    if (busy) return waitForAgent;
    if (copyKey(english) === '#91:1123f254ab3cac66') return keepAgentHistory;
    const failed = "Couldn't close " + name + '. ';
    if (english.startsWith(failed)) return '无法关闭“' + name + '”。' + english.slice(failed.length);
  }
  if (element.parentElement === actions && element.matches('button')) {
    if (english === 'Cancel') return '取消';
    if (english === 'Close agent') return '关闭智能体';
  }
}

export function translatePanelDetails(element: Element, field: string, english: string, node?: Node): string | null | undefined {
  if (field === 'text' && element.matches('[role="tooltip"][data-menu-layer] > div > div > span')) {
    if (english === 'Card type' && !element.previousElementSibling && element.nextElementSibling?.matches('span')) return '卡片类型';
    const label = element.previousElementSibling?.textContent;
    if (label === 'Card type' || label === '卡片类型') return translateCardTypeLabel(english);
  }
  if (field === 'text' && element.matches('[role="tooltip"][data-menu-layer] > div > div')) {
    if (english.startsWith('Skills · ') && element.ownerDocument.querySelector('.mini-agent-chat-skills')) {
      return skillSummary(english.slice(9));
    }
    if (copyId(english) === 'a8126c92b3f67d5d') return '选择本次对话使用的技能。星光图标表示智能体可以添加相关技能，你排除的技能仍会被跳过。';
  }
  if ((field === 'title' || field === 'data-title-tip') && element.matches('.merlin-skill-attach-add') && english.startsWith('Attach a skill to ')) {
    const scope = skillScope(english.slice('Attach a skill to '.length));
    if (scope) return '为' + scope + '挂接技能';
  }
  if (element.matches('.agent-nav-team-toggle') && (field === 'aria-label' || field === 'title' || field === 'data-title-tip')) {
    if (english.startsWith('Expand team under ')) return '展开团队：' + english.slice(18);
    if (english.startsWith('Collapse team under ')) return '收起团队：' + english.slice(20);
  }
  if (field === 'text' && element.matches('[role="tooltip"][data-menu-layer]') && english.endsWith(' · Double-click to show latest outputs')) {
    const label = english.slice(0, -' · Double-click to show latest outputs'.length);
    const buttons = element.ownerDocument.querySelectorAll('.agent-nav-identity button[aria-label]');
    for (const button of buttons) {
      const name = button.getAttribute('aria-label')?.replace(/^(?:Message |发消息给 )/, '');
      if (name && label === name) return name + ' · 双击查看最新结果';
      if (name && label.startsWith(name + ' · Following ')) return name + ' · 跟随 ' + label.slice(name.length + ' · Following '.length) + ' · 双击查看最新结果';
    }
  }
  if (english.startsWith('Close ') || element.matches('[data-confirm-body],[data-confirm-actions] > button')) {
    const translated = closeAgentDialog(element, field, english);
    if (translated) return translated;
  }
  if (field === 'text' && element.matches('.agent-action-menu > .agent-action-hint')
    && copyKey(english) === waitForAgentKey) return waitForAgent;
  if ((field === 'title' || field === 'data-title-tip') && element.matches('.agent-action-menu > button[role="menuitem"]')) {
    const continueWith = /^Start a new agent that reads (.+)'s conversation and cards first$/s.exec(english);
    if (continueWith) return '新智能体会先读取“' + continueWith[1] + '”的对话和卡片。';
  }
  if ((field === 'text' || field === 'title' || field === 'data-title-tip') &&
      element.matches('.merlin-inspector-panel span:is([title],[data-title-tip]):last-child')) {
    const copy = field === 'text' ? null : /^([^\n]+)\n\n\(right-click to copy\)$/.exec(english);
    const value = field === 'text' ? english : copy?.[1];
    if (value) {
      const label = element.previousElementSibling?.textContent;
      const translated = element.closest('.merlin-inspector-summary') && (label === 'Card type' || label === '卡片类型')
        ? translateCardTypeLabel(value)
        : inspectorNodeField(element, value);
      if (translated) return copy ? translated + '\n\n（右键复制）' : translated;
    }
  }
  if (field === 'text') {
    if (element.matches('.agent-retry-status > div > span')) {
      const recovering = /^(\d+) requests recovering\. (Active retry|Next retry)$/.exec(english);
      if (recovering) return recovering[1] + ' 个请求正在恢复。' + (recovering[2] === 'Next retry' ? '下次重试' : '正在重试');
      const delay = /^in (\d+)s…$/.exec(english);
      if (delay) return delay[1] + ' 秒后重试…';
    }
    if (element.matches('.generation-shelf-approval > strong') && element.childNodes.length === 3) {
      if (node === element.firstChild && english === 'Allow organization on') return '是否允许整理画布';
      if (node === element.lastChild && english === '?') return '？';
      return null; // The middle text node is the user's canvas name.
    }
    if (element.matches('.generation-shelf-approval > small')) {
      if (english === 'Local CLI action on the server computer') return '在服务器所在电脑上执行的本地命令行操作';
      if (english.startsWith('Canvas: ')) return '画布：' + english.slice(8);
    }
    if (element.matches('.agent-history-list > button[data-follower] > span > strong + small') && node === element.firstChild) {
      if (english === 'Closed') return '已关闭';
      if (english === 'Open') return '已打开';
    }
    if (element.matches('.agent-mcp-servers > p[role=status]') && element.childNodes.length === 3) {
      if (node === element.firstChild && english === 'Finish signing in to') return '请在浏览器中完成登录：';
      if (node === element.lastChild && copyId(english) === '7fb86d60be24c1c7') return '。连接成功后，即可在本次对话中使用其工具。';
      return null;
    }
    if (element.matches('.agent-mcp-servers li > small') && node === element.firstChild && element.childNodes.length === 2 &&
        english === 'The sign-in did not finish:') return '登录未完成：';
    if (element.matches('.agent-process-session > p:first-of-type') && node === element.firstChild) {
      if (english === 'No active turn') return '没有正在进行的交互';
      if (english === 'Agent turn active') return '智能体正在处理请求';
      if (english === 'Closed') return '已关闭';
    }
    if (element.matches('.mini-agent-chat-empty') && node === element.firstChild && english === 'Start a conversation with') {
      return '开始对话：';
    }
    if (element.matches('.merlin-skill-attach > .merlin-script-form-none')) {
      if (node === element.firstChild && english === 'No skills attached to') return '尚未挂接技能的位置：';
      if (node === element.childNodes[1]) return skillScope(english);
    }
    if (element.matches('.mini-agent-chat-compose [contenteditable="true"][role="textbox"] + [role="separator"] + div:not([contenteditable])') &&
        english.startsWith('Message ') && english.endsWith('…')) {
      return '发消息给 ' + english.slice(8);
    }
    if (element.matches('.agent-task-filters > button:nth-child(2)') && english.endsWith('’s tasks')) {
      return english.slice(0, -'’s tasks'.length) + '的任务';
    }
    if (element.matches('.agent-activity-presence > summary')) {
      const disconnected = /^· (\d+) disconnected$/.exec(english);
      if (disconnected) return `· ${disconnected[1]} 个已断开`;
    }
    if (element.matches('.chat-skills-heading > span')) return skillStatus(english);
    const option = element.closest('[role="listbox"]:is([aria-label="Skill selection"],[aria-label="技能选择"]) > [role="option"][data-value]');
    const mode = option && skillModes[option.getAttribute('data-value')!];
    if (mode && mode[0] === english) return mode[1];
  }
  if (field === 'aria-label') {
    if (english.startsWith('Working with ') && element.classList.contains('agent-squad-select')) {
      if (english === 'Working with Choose an agent' && !element.querySelector('.agent-squad-current > strong[title]')) return '选择协作的智能体';
      return '正在与 ' + english.slice(13) + ' 协作';
    }
    if (english.startsWith('Reopen ') && element.matches('.agent-history-list > button')) return '重新打开 ' + english.slice(7);
    if (english.startsWith('Following ') && element.matches('.agent-message-switcher ul')) return '跟随 ' + english.slice(10);
    if (element.matches('.agent-mcp-servers li > button')) {
      if (english.startsWith('Signing in to ')) return '正在登录 ' + english.slice(14);
      if (english.startsWith('Sign in to ')) return '登录 ' + english.slice(11);
    }
    if (element.matches('.agent-detail-shell') && english.endsWith(' details')) return english.slice(0,-8) + '的详情';
    if (english.startsWith('Manage ') && element.matches('.agent-action-menu,.ue-menu[role="menu"]:has(> div > .agent-action-menu)')) return '管理 ' + english.slice(7);
    if (element.matches('.merlin-skill-attach-remove') && english.startsWith('Detach ')) return '解除挂接：' + english.slice(7);
    if (element.matches('.agent-nav-identity button, .mini-agent-chat-compose [contenteditable="true"]') && english.startsWith('Message ')) return '发消息给 ' + english.slice(8);
    if (element.matches('.mini-agent-chat-compose [role="separator"]') && english.startsWith('Resize Message ')) return '调整给 ' + english.slice(15) + ' 的消息输入框大小';
    if (element.matches('.mini-agent-chat-skills') && english.startsWith('Skills: ')) {
      return skillSummary(english.slice(8));
    }
  }
  if (field === 'title' && element.matches('.agent-task-owner-input .agent-assignee-picker') && english.startsWith('Assign to: ')) {
    return '分派给：' + english.slice(11);
  }
  if (field === 'title' && english.startsWith('Following ') && element.matches('.agent-history-list > button')) return '跟随 ' + english.slice(10);
}
