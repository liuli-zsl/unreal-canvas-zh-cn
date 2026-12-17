import { copyKey } from './copy-id';
import { resultFeedback } from './agent-results';
import feedback from './locales/agent-feedback.json';

const actions = new Map(Object.entries(feedback.actions));
const labels = new Map(Object.entries(feedback.labels));
const states = new Map(Object.entries(feedback.status));
const notes = new Map(Object.entries(feedback.notes));
const errors = new Map(Object.entries(feedback.errors));
function copy(table: Map<string, string>, text: string) {
  return table.get(text.length > 32 ? copyKey(text) : text);
}

// Feedback is displayed beside the work, in a viewer, or in a portal on a
// candidate card. Only the controls below are ours. Question labels, answers,
// review summaries, agent names and the work itself can contain any text.
export const feedbackScope = '.agent-review-dock,.agent-attention-preview,.agent-item-response,.agent-feedback-card,' +
  '.agent-feedback-form,.agent-check-in,.agent-delivery-receipt,.agent-response-composer,.agent-review-response';
const controls = '.agent-context-header-actions button,.agent-review-decisions > button,.agent-review-form > button,' +
  '.agent-review-submit-actions > button,.agent-preview-muted > button,.agent-feedback-error > button,' +
  '.agent-feedback-submit > button,.agent-feedback-form > fieldset > button,.agent-feedback-annotations button,' +
  '.agent-item-response > button,.agent-feedback-card > button,.agent-check-in button,.agent-delivery-receipt > button,' +
  '.agent-review-form > p > button,.agent-preview-rating button';
const notice = '.agent-response-hint,.agent-feedback-form > label,.agent-feedback-form > small,' +
  '.agent-feedback-form > fieldset > small,.agent-review-form > p,.agent-review-response > p,' +
  '.agent-preview-muted > p,.agent-attention-body > p[role="status"],.agent-feedback-annotations > small,.agent-delivery-receipt > p';

function receipt(text: string) {
  const sent = /^(Response|Feedback|Message) sent to (.+)\.$/s.exec(text);
  if (sent) return (sent[1] === 'Feedback' ? '反馈' : sent[1] === 'Message' ? '消息' : '回复') + '已发送给 ' + sent[2] + '。';
  const partial = /^Response sent\. (\d+) unanswered items? remain[s]? available here\.$/.exec(text);
  if (partial) return '回复已发送。仍可在这里回答其余 ' + partial[1] + ' 项。';
}

export function translateAgentFeedback(el: Element, field: string, text: string, node: Node) {
  const result = resultFeedback(el, field, text);
  if (result) return result;
  const first = node === el.firstChild;
  const last = node === el.lastChild;
  if (el.matches(controls)) {
    if (field === 'aria-label' && el.matches('.agent-feedback-pencil') && text.startsWith('Annotate ')) return '批注 ' + text.slice(9);
    if (field === 'aria-label' && el.matches('.agent-feedback-card button') && text.startsWith('Inspect ')) return '查看 ' + text.slice(8);
    return copy(actions, text);
  }
  if (field === 'aria-label') {
    if (el.matches('.agent-attention-preview')) {
      const title = /^(.+) (attention|question|feedback)$/s.exec(text);
      if (title) return title[1] + (title[2] === 'question' ? '的问题' : title[2] === 'feedback' ? '的反馈请求' : '的待处理事项');
    }
    if (el.matches('.agent-check-in') && text.startsWith('Check in with ')) return '查看智能体“' + text.slice(14) + '”的状态';
    if (el.matches('.agent-check-in textarea') && text.startsWith('Message ')) return '发消息给 ' + text.slice(8);
    if (el.matches('.agent-item-response') && text.startsWith('Respond to ')) return '回复“' + text.slice(11) + '”';
    if (el.matches('.agent-preview-rating') && text.startsWith('Rate ') && text !== 'Rate Unreal work') return '为“' + text.slice(5) + '”评分';
    if (el.matches('.agent-item-response .agent-review-form textarea') && text.startsWith('Optional feedback for ')) return '对“' + text.slice(22) + '”的反馈（可选）';
    if (el.matches('.agent-feedback-candidate [role="combobox"]') && text.endsWith(' frame')) return text.slice(0, -6) + '的帧';
    if (el.matches('.agent-feedback-card') && text.startsWith('Preferred result: ')) return '偏好结果：' + text.slice(18);
    if (el.matches('.agent-preview-rating,.agent-review-decisions,.agent-viewer-result-tabs,.agent-feedback-form > label > textarea,.agent-response-composer textarea')) return copy(labels, text);
  }
  if (field === 'placeholder' && el.matches('.agent-check-in textarea,.agent-response-composer textarea,.agent-review-form textarea')) return copy(labels, text);
  if (field === 'title' || field === 'data-title-tip') {
    if (el.matches('.agent-feedback-card > small') && text.endsWith(' · Preferred result')) return text.slice(0, -16) + '偏好结果';
    if (el.matches('.agent-viewer-result-tabs button') && text.endsWith(' · Current output')) return text.slice(0, -14) + '当前结果';
  }
  if (field !== 'text') return;
  if (el.matches('.agent-context-header small,.agent-preview-rating > span,.agent-target-summary > small,.agent-check-in-receipt')) {
    const items = /^· (\d+) items$/.exec(text);
    if (items) return '· ' + items[1] + ' 项';
    if (el.matches('.agent-check-in-receipt')) {
      if (text.startsWith('Queued for ')) return '已加入 ' + text.slice(11) + ' 的队列';
      if (text.startsWith('Sending to ') && text.endsWith('…')) return '正在发送给 ' + text.slice(11);
      const accepted = /^Accepted by (.+) · Follow progress in Messages$/s.exec(text);
      if (accepted) return accepted[1] + ' 已接收 · 可在“消息”中查看进度';
    }
    return states.get(text);
  }
  if (el.matches('.agent-check-in-context')) {
    if (first && text === 'About') return '关于';
    if (!first && !el.getAttribute('title') && text === 'this work') return '此作品';
  }
  if (el.matches('.agent-check-in-summary')) {
    if (text.startsWith('Working: ')) return '正在处理：' + text.slice(9);
    return copy(notes, text);
  }
  if (el.matches('.agent-feedback-card > small') && last && !first && text === 'Preferred result') return '偏好结果';
  if (el.matches('.agent-feedback-form legend') && text === 'Preferred result'
    && el.parentElement?.querySelector('.agent-feedback-candidate,:scope > button')) return '偏好结果';
  if (el.matches('.agent-feedback-candidate > button') && first) return actions.get(text);
  if (el.matches('.agent-feedback-candidate > label') && first && text === 'Frame') return '帧';
  if (el.matches('.agent-feedback-candidate option') && text === 'Choose a frame') return '选择帧';
  if (el.matches('.agent-feedback-annotations small')) {
    if (text === 'Attached') return '已附加';
    if (text === 'strokes') return '笔';
    if (/^· frame \d+$/.test(text)) return '· 第 ' + text.slice(8) + ' 帧';
  }
  if (el.matches('.agent-preview-location')) {
    if (first && text === 'In another canvas ·') return '位于其他画布 ·';
    if (first && text === 'Unreal Editor ·') return '虚幻编辑器 ·';
    if (last && node.previousSibling?.nodeValue?.includes('编辑器')) {
      if (text === 'Asset') return '资产';
      if (text === 'Scene') return '场景';
    }
  }
  if (el.matches('.agent-target-summary > span,.agent-item-response > .agent-preview-muted,.agent-preview-target-body > .agent-preview-muted')) {
    if (first && text === 'Viewing') return '正在查看';
    if (!first && last && text === 'Current output') return '当前结果';
    if (!first && last && text === 'this output') return '此结果';
  }
  if (el.matches('.agent-feedback-error,[role="alert"],.agent-check-in-receipt')) {
    const error = copy(errors, text);
    if (error) return error;
  }
  if (el.matches('.agent-delivery-receipt,[role="status"]')) {
    const sent = receipt(text);
    if (sent) return sent;
  }
  if (el.matches(notice)) {
    if (el.matches('.agent-review-form > p') && text.endsWith(' selected for development')) return '已选择继续完善“' + text.slice(0, -' selected for development'.length) + '”';
    const draft = /^Draft for (.+)\. The result changed or is unavailable; sending is blocked\.$/s.exec(text);
    if (draft) return '草稿对应' + (draft[1] === 'the previous output' ? '上一个结果' : '“' + draft[1] + '”') + '。结果已变更或不可用，暂时无法发送。';
    const selected = /^(\d+) chosen on the work$/.exec(text);
    if (selected) return '已在作品上选择 ' + selected[1] + ' 项';
    return copy(notes, text);
  }
}
