import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

const compiled = await build({
  stdin: {
    contents: "export {localize} from './src/translate'; export {dictionary} from './src/dictionary';",
    resolveDir: process.cwd(),
  },
  write: false, bundle: true, format: 'esm', platform: 'node',
});
const { localize, dictionary } = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].contents).toString('base64'));
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('close confirmation keeps the agent name and server error, including when the same title closes a canvas', async t => {
  const { window } = new JSDOM('<main></main>');
  t.after(() => window.close());
  const doc = window.document;
  const name = 'Agent 17 · QA. Close agent?';
  const original = 'Close ' + name + '?';
  const makeDialog = (message, action) => {
    const dialog = doc.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', original);
    dialog.innerHTML = '<div></div><div data-confirm-body="true"></div><div data-confirm-actions="true"><button>Cancel</button></div>';
    const [heading, body, buttons] = dialog.children;
    heading.textContent = original;
    body.textContent = message;
    if (action) {
      const button = doc.createElement('button');
      button.textContent = action;
      buttons.append(button);
    }
    doc.body.append(dialog);
    return {dialog, heading, body, buttons};
  };
  const other = makeDialog('Unsaved canvas', 'Close canvas');
  const untouched = other.dialog.outerHTML;
  const stop = localize(doc, dictionary);
  const agent = makeDialog('You can reopen this agent later. Its conversation, task history and created cards are kept.', 'Close agent');
  const busy = makeDialog('Wait for this agent and its subagents to finish before closing.');
  const before = busy.dialog.outerHTML;
  await tick();
  for (const {dialog, heading, buttons} of [agent, busy]) {
    assert.equal(heading.textContent, '要关闭“' + name + '”吗？');
    assert.equal(dialog.getAttribute('aria-label'), heading.textContent);
    assert.equal(buttons.firstChild.textContent, '取消');
  }
  assert.equal(agent.body.textContent, '稍后可以重新打开此智能体。对话、任务历史和已创建的卡片都会保留。');
  assert.equal(agent.buttons.lastChild.textContent, '关闭智能体');
  assert.equal(busy.body.textContent, '请等此智能体及其子智能体完成任务后再关闭。');
  assert.equal(busy.buttons.childElementCount, 1);
  assert.equal(other.dialog.outerHTML, untouched);
  const failure = "Couldn't close " + name + '. Error QA-42: keep me';
  agent.body.textContent = failure;
  await tick();
  assert.equal(agent.body.textContent, '无法关闭“' + name + '”。Error QA-42: keep me');
  stop();
  assert.equal(agent.dialog.getAttribute('aria-label'), original);
  assert.equal(agent.heading.textContent, original);
  assert.equal(agent.body.textContent, failure);
  assert.equal(agent.buttons.lastChild.textContent, 'Close agent');
  assert.equal(busy.dialog.outerHTML, before);
});

test('the agent action menu and connected welcome controls do not rewrite names or messages', t => {
  const { window } = new JSDOM(`<div class="ue-menu" role="menu" aria-label="Manage Close agent"><div><div class="agent-action-menu">
    <button role="menuitem" title="Start a new agent that reads Close agent's conversation and cards first">
      <span class="ue-menu-label">Continue in new agent</span></button></div></div></div>
    <li class="agent-welcome-check-row"><button class="ui-btn" aria-label="Manage agent">Manage</button></li>
    <div class="agent-chat-message">Close agent</div>`);
  t.after(() => window.close());
  const doc = window.document;
  const original = doc.body.innerHTML;
  const stop = localize(doc, dictionary);
  assert.equal(doc.querySelector('[role="menu"]').getAttribute('aria-label'), '管理 Close agent');
  assert.equal(doc.querySelector('button').title, '新智能体会先读取“Close agent”的对话和卡片。');
  assert.equal(doc.querySelector('.ue-menu-label').textContent, '在新智能体中继续');
  assert.equal(doc.querySelector('.ui-btn').getAttribute('aria-label'), '管理智能体');
  assert.equal(doc.querySelector('.ui-btn').textContent, '管理');
  assert.equal(doc.querySelector('.agent-chat-message').textContent, 'Close agent');
  stop();
  assert.equal(doc.body.innerHTML, original);
});

test('card request labels preserve agent names and summaries when they match a status', () => {
  const dom = new JSDOM(`<div class="node-agent-head-position">
    <button class="node-agent-head" data-agent-preview-trigger="qa"
      aria-label="Check in with QA · Ready to look at" aria-describedby="qa-info"></button><span id="qa-info" hidden></span>
  </div><div class="node-agent-head-position">
    <button class="node-agent-head" data-agent-preview-trigger="codex"
      aria-label="Check in with Codex · Ready to look at" aria-describedby="codex-info"><span class="node-agent-request-label">Ready to look at</span></button><span id="codex-info" hidden></span>
  </div>`);
  try {
    const doc = dom.window.document;
    doc.querySelector('#qa-info').append('QA · Ready to look at', ' ', 'Ready to look at');
    doc.querySelector('#codex-info').append('Check in with Codex', ' ', 'Ready to look at');
    const before = doc.body.innerHTML;
    const stop = localize(doc, dictionary);
    const [plain, request] = doc.querySelectorAll('button');
    assert.equal(plain.getAttribute('aria-label'), '查看智能体“QA · Ready to look at”的状态');
    assert.equal(request.getAttribute('aria-label'), 'Check in with Codex · 待查看');
    assert.equal(request.textContent, '待查看');
    assert.equal(doc.querySelector('#qa-info').textContent, 'QA · Ready to look at Ready to look at');
    stop();
    assert.equal(doc.body.innerHTML, before);
  } finally {
    dom.window.close();
  }
});

test('the connected welcome panel and disconnected chat expose their actions in Chinese', () => {
  const dom = new JSDOM(`<section>
    <div class="agent-welcome-actions"><button class="agent-welcome-primary" title="Start a chat" aria-label="Start a chat"><span class="new-agent-glyph" aria-hidden="true"></span>Start a chat</button><button>Manage connections</button></div>
    <p class="agent-welcome-start">Choose Start a chat to get started.</p>
    <header class="agent-detail-header"><div><h2>Reconnect</h2></div><div class="agent-detail-actions"><button>Reconnect</button><button>Resume task</button><button>View lead</button></div></header>
    <div class="agent-chat-message" data-role="user"><div class="agent-chat-message-bubble">Start a chat</div></div>
  </section>`);
  try {
    const doc = dom.window.document;
    const before = doc.body.innerHTML;
    const stop = localize(doc, dictionary);
    const start = doc.querySelector('.agent-welcome-primary');
    assert.equal(start.textContent, '开始对话');
    assert.equal(start.title, '开始对话');
    assert.equal(start.getAttribute('aria-label'), '开始对话');
    assert.equal(start.nextElementSibling.textContent, '管理连接');
    assert.equal(doc.querySelector('.agent-welcome-start').textContent, '选择「开始对话」以发送第一条消息。');
    assert.deepEqual([...doc.querySelectorAll('.agent-detail-actions > button')].map(btn => btn.textContent),
      ['重新连接', '继续任务', '查看负责人']);
    assert.equal(doc.querySelector('h2').textContent, 'Reconnect');
    assert.equal(doc.querySelector('.agent-chat-message-bubble').textContent, 'Start a chat');
    stop();
    assert.equal(doc.body.innerHTML, before);
  } finally {
    dom.window.close();
  }
});

test('the connected chat localizes status changes and fixed skill notices while preserving skill titles and free-form data', async () => {
  const originalNotice = 'Skills for this prompt: None. Skill selection: Suggest.';
  const dom = new JSDOM(`<div class="mini-agent-chat">
    <div class="agent-chat-status" data-tone="idle"><span class="agent-status"><span class="agent-status-dot"></span><span class="agent-status-text">Ready</span></span></div>
    <div class="generation-shelf-conversation" role="log">
      <div class="shelf-skills-notice" role="note">${originalNotice}</div>
      <div class="generation-shelf-activity-entry">Ready</div>
      <div class="agent-chat-message" data-role="user"><span class="agent-chat-message-author">You</span><div class="agent-chat-message-bubble">Ready</div></div>
      <div class="agent-chat-message" data-role="assistant"><span class="agent-chat-message-author">You</span><div class="agent-chat-message-bubble">${originalNotice}</div></div>
    </div>
    <form class="mini-agent-chat-compose"><div contenteditable="true">Working with local Codex</div></form>
  </div>`);
  try {
    const doc = dom.window.document;
    const get = selector => doc.querySelector(selector);
    const status = get('.agent-status-text');
    const note = get('.shelf-skills-notice');
    const user = get('[data-role=user]');
    const author = user.firstElementChild;
    const stop = localize(doc, dictionary);
    assert.equal(status.textContent, '就绪');
    assert.equal(note.textContent, '本次提示词使用的技能：无。技能选择：建议启用。');
    assert.equal(author.textContent, '你');
    assert.equal(get('[data-role=assistant] .agent-chat-message-author').textContent, 'You');
    assert.equal(get('[data-role=assistant] .agent-chat-message-bubble').textContent, originalNotice);
    assert.equal(get('[data-role=user] .agent-chat-message-bubble').textContent, 'Ready');
    assert.equal(get('.generation-shelf-activity-entry').textContent, 'Ready');
    assert.equal(get('[contenteditable]').textContent, 'Working with local Codex');

    const nextNotice = 'Skills for this prompt: Ready, Agent 1, paper.v2. Skill selection: Add automatically. Unavailable: my.other-skill.';
    status.firstChild.data = 'Working with local Codex';
    note.textContent = nextNotice;
    user.setAttribute('data-role', 'assistant');
    await tick();
    assert.equal(status.textContent, '本地 Codex 正在处理');
    assert.equal(note.textContent, '本次提示词使用的技能：Ready, Agent 1, paper.v2。技能选择：自动添加。不可用的技能：my.other-skill。');
    assert.equal(author.textContent, 'You');
    user.setAttribute('data-role', 'user');
    await tick();
    assert.equal(author.textContent, '你');

    stop();
    assert.equal(status.textContent, 'Working with local Codex');
    assert.equal(note.textContent, nextNotice);
    assert.equal(author.textContent, 'You');
  } finally {
    dom.window.close();
  }
});

test('role labels preserve recipient names and chat names that coincide with system labels', () => {
  const dom = new JSDOM(`<div class="mini-agent-chat">
    <div class="agent-chat-message" data-role="user"><span class="agent-chat-message-author">You → Agent 1 · Queued</span></div>
    <div class="agent-chat-message" data-role="user"><span class="agent-chat-message-author">You · Queued</span></div>
    <div class="agent-chat-message" data-role="assistant"><span class="agent-chat-message-author">Agent 1</span></div>
    <div class="shelf-skills-notice" role="note">Agent reported using: Ready, None.</div>
    <div class="shelf-skills-notice" role="note">Added skill: Suggest — My reason in English.</div>
  </div>`);
  try {
    const doc = dom.window.document;
    const before = doc.body.innerHTML;
    const stop = localize(doc, dictionary);
    assert.deepEqual([...doc.querySelectorAll('.agent-chat-message-author')].map(e => e.textContent),
      ['你 → Agent 1 · Queued', '你 · 已排队', 'Agent 1']);
    assert.deepEqual([...doc.querySelectorAll('.shelf-skills-notice')].map(e => e.textContent),
      ['智能体报告使用了以下技能：Ready, None。', '已添加技能：Suggest — My reason in English.']);
    stop();
    assert.equal(doc.body.innerHTML, before);
  } finally {
    dom.window.close();
  }
});
