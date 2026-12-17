import type { ReadonlyCanvasState } from '@merlin/plugin-api';
import { currentFiber } from './host-fiber';

type FeedbackComponent = {
  kind: string; label: string; optional?: boolean; multiple?: boolean; style?: string;
  options?: { label: string; decision?: string }[];
};
type Feedback = {
  source?: string; purpose?: string; optional?: boolean; question?: string; components?: FeedbackComponent[];
};
type Presentation = { feedback?: Feedback };
type ChatEvent = { role?: string; text?: string };
type ResultProps = {
  request?: Feedback;
  message?: { request?: Presentation };
  chat?: { id?: string; pendingPresentation?: Presentation; session?: { events: ChatEvent[] } };
  event?: ChatEvent;
};

const checks = new Map([
  ['checks failed', '检查未通过'], ['checking', '正在检查'],
  ['work in progress', '仍在处理'], ['quality not verified', '质量尚未验证'],
]);

// Canvas can also display an arbitrary question in each of these places.
// Only the completion presenter creates a question from the task's check status.
function resultSummary(text: string) {
  if (text === 'Results ready') return '结果已就绪';
  const match = /^(Some results available|Results available)(?: · (.+))?$/.exec(text);
  if (!match) return;
  const result = match[1] === 'Some results available' ? '部分结果可用' : '结果可用';
  if (!match[2]) return result;
  const check = checks.get(match[2]);
  if (check) return result + ' · ' + check;
}

function isCompletion(request: Feedback | undefined, text: string) {
  return request?.source === 'completion' && request.question === text;
}

export function completionStatus(el: Element, text: string) {
  const translation = resultSummary(text);
  if (!translation) return;
  for (let owner = currentFiber<ResultProps>(el); owner; owner = owner.return) {
    const props = owner.memoizedProps;
    const review = props?.message?.request ?? props?.chat?.pendingPresentation;
    if (review) return isCompletion(review.feedback, text) ? translation : undefined;
  }
}

// The card badge is outside the chat and has only an agent ID. Resolve its
// active review without matching on a possibly duplicated agent name.
export function cardCompletionStatus(button: Element, text: string) {
  const id = button.getAttribute('data-agent-preview-trigger');
  if (!id || !resultSummary(text)) return;
  for (const el of button.ownerDocument.querySelectorAll('.agent-review-message[data-agent-preview-trigger],.agent-shelf-head[data-agent-preview-trigger]')) {
    if (el.getAttribute('data-agent-preview-trigger') === id) {
      const status = completionStatus(el, text);
      if (status) return status;
    }
  }
}

// An optional review without custom components gets these two controls, even
// when the question itself came from an agent. Never key off a legend alone.
function defaultReview(request: Feedback) {
  if (request.purpose !== 'review' || !request.optional || request.components?.length !== 2) return false;
  const [choice, scale] = request.components;
  return choice.kind === 'choice' && choice.optional && !choice.multiple && choice.label === 'Your reaction'
    && choice.options?.length === 2 && choice.options[0].label === 'Approve' && choice.options[0].decision === 'approved'
    && choice.options[1].label === 'Disapprove' && choice.options[1].decision === 'rejected'
    && scale.kind === 'scale' && scale.optional && scale.style === 'stars' && scale.label === 'Rating'
    && scale.options?.length === 5 && scale.options.every((option, i) => option.label === String(i + 1));
}

function formRequest(form: Element) {
  for (let owner = currentFiber<ResultProps>(form); owner; owner = owner.return) {
    if (owner.memoizedProps?.request) return owner.memoizedProps.request;
  }
}

type ReplyLine = [original: string, translated: string];
type PendingReply = { chatId: string; index: number; lines: ReplyLine[]; expires: number };

// The host appends its choice labels to a plain user message. Record only the
// controls submitted here, never the note. Older messages have no such proof.
function submittedReview(form: Element): PendingReply | undefined {
  const request = formRequest(form);
  if (!request || !defaultReview(request)) return;
  const lines: ReplyLine[] = [];
  const choice = [...form.querySelectorAll('.agent-feedback-options input[type="radio"]')].findIndex(el => el.matches(':checked'));
  if (choice === 0) lines.push(['Your reaction: Approve', '你的评价：认可']);
  if (choice === 1) lines.push(['Your reaction: Disapprove', '你的评价：不认可']);
  const stars = [...form.querySelectorAll('.agent-feedback-options button')].findIndex(el => el.getAttribute('aria-pressed') === 'true') + 1;
  if (stars) lines.push(['Rating: ' + stars, '评分：' + stars + ' 星']);
  if (!lines.length) return;
  for (let owner = currentFiber<ResultProps>(form); owner; owner = owner.return) {
    const chat = owner.memoizedProps?.chat;
    if (chat?.id && chat.session?.events) {
      return {chatId: chat.id, index: chat.session.events.length, lines, expires: Date.now() + 5000};
    }
  }
}

export function watchReviewReplies(doc: Document) {
  const confirmed = new WeakMap<ChatEvent, ReplyLine[]>();
  let pending: PendingReply | undefined;
  function onSubmit(e: Event) {
    const form = e.target;
    if (form instanceof doc.defaultView!.HTMLFormElement && form.matches('.agent-feedback-form')) pending = submittedReview(form);
  }
  doc.addEventListener('submit', onSubmit, true);

  function translate(el: Element, node: Node, text: string) {
    if (!/^(Your reaction: (?:Approve|Disapprove)|Rating: [1-5])$/.test(text) ||
        !el.matches('.agent-chat-message[data-role="user"] > .agent-chat-message-bubble > .merlin-chat-md > p:last-child')) return;
    let event: ChatEvent | undefined;
    for (let owner = currentFiber<ResultProps>(el); owner; owner = owner.return) {
      event ??= owner.memoizedProps?.event;
      if (event?.role !== 'user' || !event.text) continue;
      let lines = confirmed.get(event);
      if (!lines) {
        if (!pending || Date.now() > pending.expires) return;
        const chat = owner.memoizedProps?.chat;
        if (chat?.id !== pending.chatId || chat.session?.events[pending.index] !== event) continue;
        lines = pending.lines;
        pending = undefined;
        const suffix = lines.map(line => line[0]).join('\n');
        if (event.text !== suffix && !event.text.endsWith('\n' + suffix)) return;
        confirmed.set(event, lines);
      }
      // The same words can also occur earlier in the author's own reply.
      const lastBreak = el.lastElementChild;
      const beforeRating = lines.length === 2 && lastBreak?.tagName === 'BR' && node.nextSibling === lastBreak;
      const line = node === el.lastChild ? lines[lines.length - 1] : beforeRating ? lines[0] : undefined;
      if (line?.[0] === text) return line[1];
      return;
    }
  }
  return {translate, stop: () => doc.removeEventListener('submit', onSubmit, true)};
}

export function resultFeedback(el: Element, field: string, text: string) {
  const form = el.closest('.agent-feedback-form');
  if (!form) return;
  if ((field === 'aria-label' && el === form) || (field === 'text' && el.matches('.agent-feedback-form > h3'))) {
    if (isCompletion(formRequest(form), text)) return resultSummary(text);
    return;
  }
  if (!el.closest('fieldset') || !/^(Your reaction|Approve|Disapprove|Rating|[1-5])$/.test(text)) return;
  const request = formRequest(form);
  if (!request || !defaultReview(request)) return;
  if (field === 'text' && el.matches('fieldset > legend')) {
    if (text === 'Your reaction') return '你的评价';
    if (text === 'Rating') return '评分';
  }
  if (field === 'text' && el.matches('.agent-feedback-options > label > input[type="radio"] + span')) {
    if (text === 'Approve') return '认可';
    if (text === 'Disapprove') return '不认可';
  }
  if (field === 'aria-label' && el.matches('.agent-feedback-options[role="group"]') && text === 'Rating') return '评分';
  if ((field === 'aria-label' || field === 'title' || field === 'data-title-tip') &&
      el.matches('.agent-feedback-options[role="group"] > button[aria-pressed]') && /^[1-5]$/.test(text)) {
    return '评为 ' + text + ' 星';
  }
}

type GalleryProps = {
  result?: { nodeId: string; canvasId: string; versionId?: string; pendingVersionIds?: string[] };
  review?: { label?: string };
};

function galleryOwner(el: Element) {
  for (let owner = currentFiber<GalleryProps>(el); owner; owner = owner.return) {
    if (owner.memoizedProps?.result?.nodeId) return owner.memoizedProps;
  }
}

// A card may itself be named "… · Version 1". Verify the exact name and
// version against the read-only store before localizing a generated suffix.
export function resultVersion(el: Element, text: string, readCanvas?: () => ReadonlyCanvasState) {
  const suffix = / · Version ([1-9]\d*)$/.exec(text);
  if (!suffix || !readCanvas) return;
  const result = galleryOwner(el)?.result;
  if (!result || (!result.versionId && !result.pendingVersionIds)) return;
  const node = readCanvas().canvases[result.canvasId]?.nodes.find(n => n.id === result.nodeId);
  const version = node?.versions?.[Number(suffix[1]) - 1];
  if (!version || node?.name !== text.slice(0, suffix.index)) return;
  if (result.versionId ? version.id !== result.versionId : result.pendingVersionIds?.includes(version.id)) return;
  return node.name + ' · 版本 ' + suffix[1];
}

// Thumbnail previews are portaled outside the conversation. Their owner still
// carries the original gallery result and whether clicking opens a review.
export function resultTooltip(el: Element, field: string, text: string, readCanvas?: () => ReadonlyCanvasState) {
  if (!el.closest('[role="tooltip"][data-menu-layer] .thumbnail-tooltip-body')) return;
  if ((field === 'text' && el.matches('.thumbnail-tooltip-body > div:last-child > div:first-child')) ||
      (field === 'alt' && el.matches('.thumbnail-tooltip-media > img'))) return resultVersion(el, text, readCanvas);
  if (field === 'text' && el.matches('.thumbnail-tooltip-body > div:last-child > div:last-child')) {
    const owner = galleryOwner(el);
    if (!owner) return;
    if (owner.review?.label && text === 'Click to review') return '单击评审';
    if (!owner.review?.label && text === 'Click to show on canvas') return '单击在画布上显示';
  }
}
