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

function fixture(t, html, prepare, readCanvas) {
  const { window } = new JSDOM(html);
  t.after(() => window.close());
  const doc = window.document;
  const find = selector => doc.querySelector(selector);
  prepare?.(find);
  const original = doc.body.innerHTML;
  const stop = localize(doc, dictionary, readCanvas);
  const restore = () => {
    stop();
    assert.equal(doc.body.innerHTML, original);
  };
  return { find, restore, stop };
}

function mounted(el, props) {
  const live = el.__reactProps$qa = {};
  el.__reactFiber$qa = {memoizedProps: {}, alternate: {memoizedProps: live, return: {memoizedProps: props}}};
}

test('model reasoning uses its own portal and leaves the raw value, model names and external tools intact', async t => {
  const {find, stop} = fixture(t, `<div class="agent-setup-strip"><div class="agent-setup-body">
    <button class="agent-model-setting-select" role="combobox" aria-label="Reasoning" aria-controls="levels" data-value="default"><span>Default (Medium)</span></button>
    <label>Effort</label><span class="agent-model-name">High</span>
    <div class="personality-tool-list"><label><span>Find Control<code>find_control</code></span></label>
    <label><span>Find Control<code>external</code></span></label></div>
    </div></div><div id="levels" role="listbox"><div role="option" data-value="xhigh">Extra high</div></div>
    <div role="listbox" id="other"><div role="option">Extra high</div></div>`);
  const control = find('button');
  assert.equal(control.getAttribute('aria-label'), '推理强度');
  assert.equal(control.textContent, '默认（中）');
  assert.equal(find('label').textContent, '复核力度');
  assert.equal(find('#levels div').textContent, '极高');
  assert.equal(find('#other div').textContent, 'Extra high');
  assert.equal(find('.agent-model-name').textContent, 'High');
  assert.equal(find('.personality-tool-list span').firstChild.nodeValue, '查找控件');
  assert.equal(find('.personality-tool-list label:last-child span').firstChild.nodeValue, 'Find Control');
  control.dataset.value = find('#levels div').dataset.value;
  control.querySelector('span').firstChild.nodeValue = 'Extra high';
  await tick();
  assert.equal(control.dataset.value, 'xhigh');
  assert.equal(control.textContent, '极高');
  stop();
  assert.equal(control.textContent, 'Extra high');
  assert.equal(control.getAttribute('aria-label'), 'Reasoning');
  assert.equal(control.dataset.value, 'xhigh');
});

test('task actions and the new owner placeholder are distinct from names, status and dependencies', t => {
  const {find,restore} = fixture(t, `<div class="agent-tasks-view">
    <div class="agent-task-owner-input"><button class="agent-assignee-picker" title="Assign to: New agent…"><span class="agent-assignee-name">New agent…</span><svg></svg></button>
    <button class="agent-assignee-picker" title="Assign to: New agent…"><span></span><span class="agent-assignee-name">New agent…</span><svg></svg></button></div>
    <div class="agent-task-group" aria-label="To do tasks"><h3>To do</h3><button class="agent-task-toggle" aria-label="Expand task: To do"></button>
    <div class="agent-task-copy"><strong>To do</strong><small>· After Added</small></div></div>
    <section class="agent-task-detail"><p>Reassigned by you from To do. Not started. Previous checkpoint: Added by you · not started</p>
    <div class="agent-task-primary-actions"><button></button></div></section></div>
    <section class="agent-current-task"><button class="agent-current-task-title" title="Task · Owner: Added" aria-label="View task: Task"><span>Task</span><strong>Task</strong><span class="agent-task-status">To do</span></button></section>`,
    find => find('.agent-task-primary-actions button').append('Message ', 'To do'));
  assert.equal(find('button').title, '分派给：新建智能体…');
  assert.equal(find('.agent-assignee-name').textContent, '新建智能体…');
  assert.equal(find('button:nth-child(2)').title, '分派给：New agent…');
  assert.equal(find('button:nth-child(2) .agent-assignee-name').textContent, 'New agent…');
  assert.equal(find('h3').textContent, '待办');
  assert.equal(find('.agent-task-toggle').getAttribute('aria-label'), '展开任务：To do');
  assert.equal(find('strong').textContent, 'To do');
  assert.equal(find('small').textContent, '· 前置任务：Added');
  assert.match(find('p').textContent, /从 To do 转交.+由你添加 · 尚未开始/);
  assert.equal(find('.agent-task-primary-actions button').textContent, '发消息给 To do');
  assert.equal(find('.agent-current-task-title').title, 'Task · 负责人：Added');
  assert.equal(find('.agent-current-task-title').textContent, '任务Task待办');
  restore();
});

test('activity translation needs a task event key and a matching title source for team subtitles', t => {
  const {find,restore} = fixture(t, `<div class="agent-processes-view">
    <article class="agent-activity-entry" id="task"><div><p>Added “Review” to the plan.</p></div></article>
    <article class="agent-activity-entry" id="message"><div><p>Added “Review” to the plan.</p></div></article></div>
    <header class="agent-detail-header"><div><p id="count">1 teammate</p><p id="custom">1 teammate</p><p id="unknown">1 teammate</p></div></header>`, find => {
    find('#task').__reactFiber$qa = {key:'task:42'};
    find('#message').__reactFiber$qa = {key:'message:42'};
    for (const id of ['count','custom']) {
      const p = find('#' + id);
      p.__reactProps$qa = {};
      p.__reactFiber$qa = {memoizedProps:{},alternate:{memoizedProps:p.__reactProps$qa,
        return:{memoizedProps:{chats:{},chat:{agentName:'Review',title:id === 'count' ? 'Review' : '1 teammate'}}}}};
    }
  });
  assert.equal(find('#task p').textContent, '已将“Review”加入计划。');
  assert.equal(find('#message p').textContent, 'Added “Review” to the plan.');
  assert.equal(find('#count').textContent, '1 名队友');
  assert.equal(find('#custom').textContent, '1 teammate');
  assert.equal(find('#unknown').textContent, '1 teammate');
  restore();
});

test('review buttons translate while questions, candidate titles and answers keep their wording', t => {
  const {find,restore} = fixture(t, `<section class="agent-attention-preview" aria-label="Review feedback">
    <div class="agent-context-header"><strong>Review</strong><small>Feedback requested</small></div>
    <form class="agent-feedback-form" aria-label="Send"><h3>Send</h3><fieldset><legend>Reject</legend>
    <div class="agent-feedback-options"><label><input type="radio"><span>Review</span></label></div></fieldset>
    <label>Anything else (optional)<textarea aria-label="Message to agent">Approve</textarea></label>
    <div class="agent-feedback-submit"><button>Dismiss request</button><button>Send</button></div></form>
    <div class="agent-review-decisions"><button>Request changes</button></div><p>Ready</p>
    <button>Cancel</button></section>
    <div class="agent-feedback-card" aria-label="Preferred result: Choose"><button>Choose</button><strong>Choose</strong></div>
    <section class="agent-check-in" aria-label="Check in with Send"><textarea aria-label="Message Send">Send</textarea><footer><button>Messages</button></footer></section>`);
  assert.equal(find('section').getAttribute('aria-label'), 'Review的反馈请求');
  assert.equal(find('strong').textContent, 'Review');
  assert.equal(find('small').textContent, '待反馈');
  assert.equal(find('form').getAttribute('aria-label'), 'Send');
  assert.equal(find('h3').textContent, 'Send');
  assert.equal(find('legend').textContent, 'Reject');
  assert.equal(find('label span').textContent, 'Review');
  assert.equal(find('textarea').value, 'Approve');
  assert.equal(find('textarea').getAttribute('aria-label'), '给智能体的消息');
  assert.equal(find('.agent-feedback-submit').textContent, '忽略请求发送');
  assert.equal(find('.agent-review-decisions').textContent, '要求修改');
  assert.equal(find('p').textContent, 'Ready');
  assert.equal(find('section > button').textContent, 'Cancel');
  assert.equal(find('.agent-feedback-card').textContent, '选择Choose');
  assert.equal(find('.agent-feedback-card').getAttribute('aria-label'), '偏好结果：Choose');
  assert.equal(find('.agent-check-in').getAttribute('aria-label'), '查看智能体“Send”的状态');
  assert.equal(find('.agent-check-in textarea').getAttribute('aria-label'), '发消息给 Send');
  assert.equal(find('footer').textContent, '消息');
  restore();
});

const partial = 'Some results available · quality not verified';
const translatedPartial = '部分结果可用 · 质量尚未验证';

function reviewForm() {
  const components = [
    {kind:'choice', label:'Your reaction', optional:true, multiple:false, options:[
      {label:'Approve',decision:'approved'}, {label:'Disapprove',decision:'rejected'}]},
    {kind:'scale', label:'Rating', optional:true, style:'stars', options:['1','2','3','4','5'].map(label => ({label}))},
  ];
  const defaults = {purpose:'review', optional:true, components, question:partial};
  const form = id => `<form class="agent-feedback-form" id="${id}" aria-label="${partial}"><h3>${partial}</h3>
    <fieldset><legend>Your reaction</legend><div class="agent-feedback-options">
      <label><input type="radio" name="decision" value="approved"><span>Approve</span></label>
      <label><input type="radio" name="decision" value="rejected"><span>Disapprove</span></label></div></fieldset>
    <fieldset><legend>Rating</legend><div class="agent-feedback-options" role="group" aria-label="Rating">
      ${[1,2,3,4,5].map(i => `<button type="button" aria-label="${i}" title="${i}" aria-pressed="${i === 5}">${i}</button>`).join('')}</div></fieldset>
    <label>In your own words<textarea>Approve</textarea></label></form>`;
  return {form,defaults,components};
}

test('optional review defaults require the host decisions and scale; only completion owns the question', t => {
  const {form,defaults,components} = reviewForm();
  const {find,restore} = fixture(t, ['auto','review','custom','unknown'].map(form).join(''), find => {
    mounted(find('#auto'), {request:{...defaults,source:'completion'}});
    mounted(find('#review'), {request:defaults});
    mounted(find('#custom'), {request:{...defaults,components:[
      {...components[0],options:[{label:'Approve'},{label:'Disapprove'}]},components[1]]}});
  });
  for (const id of ['auto','review','custom','unknown']) {
    const el = find('#' + id);
    const builtIn = id === 'auto' || id === 'review';
    assert.equal(el.getAttribute('aria-label'), id === 'auto' ? translatedPartial : partial);
    assert.equal(el.querySelector('h3').textContent, id === 'auto' ? translatedPartial : partial);
    assert.deepEqual([...el.querySelectorAll('legend,label span')].map(n => n.textContent),
      builtIn ? ['你的评价','认可','不认可','评分'] : ['Your reaction','Approve','Disapprove','Rating']);
    assert.equal(el.querySelector('[role=group]').getAttribute('aria-label'), builtIn ? '评分' : 'Rating');
    const star = el.querySelector('button[aria-pressed=true]');
    assert.equal(star.title, builtIn ? '评为 5 星' : '5');
    assert.equal(star.getAttribute('aria-label'), star.title);
    assert.equal(star.getAttribute('aria-pressed'), 'true');
    assert.equal(star.textContent, '5');
    assert.equal(el.querySelector('input').value, 'approved');
    assert.equal(el.querySelector('textarea').value, 'Approve');
  }
  restore();
});

test('a submitted review translates only verified trailing labels without changing the message or earlier identical lines', async t => {
  const {form,defaults} = reviewForm();
  const chat = {id:'a', session:{events:[]}};
  const {find,stop} = fixture(t, form('auto') + `<div class="agent-chat-message" data-role="user">
    <div class="agent-chat-message-bubble"><div class="merlin-chat-md"></div></div></div>`,
    find => mounted(find('form'), {chat,request:{...defaults,source:'completion'}}));
  const doc = find('form').ownerDocument;
  const note = 'Your reaction: Approve\nRating: 5';
  const event = {role:'user', text:note + '\n' + note};
  find('textarea').value = note;
  find('input').checked = true;
  find('form').dispatchEvent(new doc.defaultView.Event('submit', {bubbles:true}));
  chat.session.events.push(event);
  const p = doc.createElement('p');
  mounted(p, {event,chat});
  for (const line of event.text.split('\n')) {
    if (p.childNodes.length) p.append(doc.createElement('br'), '\n');
    p.append(line);
  }
  find('.merlin-chat-md').append(p);
  await tick();
  assert.equal(p.textContent, note + '\n你的评价：认可\n评分：5 星');
  assert.equal(event.text, note + '\n' + note);
  assert.equal(find('textarea').value, note);
  const other = p.cloneNode();
  other.innerHTML = 'Your reaction: Approve<br>\nRating: 5';
  mounted(other, {event:{role:'user', text:note},chat});
  p.replaceWith(other);
  await tick();
  assert.equal(other.textContent, note);
  assert.equal(p.textContent, event.text);
  stop();
});

test('completion states update with the live request and stay scoped to the right chat and card', async t => {
  const feedback = {source:'completion', question:partial};
  const chat = {pendingPresentation:{feedback}};
  const {find,stop} = fixture(t, `<div class="agent-chat-status"><div class="agent-status"><span class="agent-status-text">${partial}</span></div></div>
    <div class="agent-review-message" data-agent-preview-trigger="a"><div class="agent-chat-message">
      <div class="agent-review-context">${partial}</div></div></div>
    <button class="node-agent-head" data-agent-preview-trigger="a" aria-describedby="tip" aria-label="Review · Ready to look at"></button><span id="tip" hidden></span>
    <button class="node-agent-head" data-agent-preview-trigger="b" aria-describedby="other" aria-label="Review · Ready to look at"></button><span id="other" hidden></span>
    <div class="agent-chat-message" data-role="user"><p>${partial}</p></div>`, find => {
    mounted(find('.agent-status-text'), {chat});
    mounted(find('.agent-review-message'), {chat});
    mounted(find('.agent-review-context'), {message:{request:{feedback}}});
    for (const id of ['#tip','#other']) find(id).append('Review', ' ', 'Review when ready: ' + partial);
  });
  assert.equal(find('.agent-review-context').textContent, translatedPartial);
  assert.equal(find('#tip').textContent, 'Review 请你评审：' + translatedPartial);
  assert.equal(find('#other').textContent, 'Review 请你评审：' + partial);
  assert.equal(find('p').textContent, partial);
  const status = find('.agent-status-text');
  assert.equal(status.textContent, translatedPartial);
  for (const [original, zh] of [
    ['Results available · checking','结果可用 · 正在检查'],
    ['Some results available · checks failed','部分结果可用 · 检查未通过'],
    ['Results available · work in progress','结果可用 · 仍在处理'],
    ['Some results available','部分结果可用'], ['Results ready','结果已就绪'],
  ]) {
    status.textContent = feedback.question = original;
    await tick();
    assert.equal(status.textContent, zh);
  }
  delete feedback.source;
  status.textContent = feedback.question = partial;
  await tick();
  assert.equal(status.textContent, partial);
  stop();
  assert.equal(find('#tip').textContent, 'Review Review when ready: ' + partial);
  assert.equal(find('.agent-review-context').textContent, partial);
});

test('only the exact standalone late-result event is treated as an assistant notice', t => {
  const late = "This result finished after the agent's check of the request ended, so it has not been checked. Send a message if you want the agent to check it.";
  const row = (id, role, body) => `<div class="agent-chat-message" data-role="${role}" id="${id}">
    <div class="agent-chat-message-bubble"><div class="merlin-chat-md"><p>${body}</p></div></div></div>`;
  const {find,restore} = fixture(t, row('notice','assistant',late) + row('user','user',late) +
    row('quote','assistant','<em>' + late + '</em>') + row('unverified','assistant',late) +
    row('other','assistant',late + ' Done.'), find => {
    for (const id of ['notice','quote','other','user']) mounted(find('#' + id + ' p'), {event:{role:'assistant',text:late}});
  });
  assert.match(find('#notice p').textContent, /^这个结果在智能体结束检查后才生成/);
  for (const id of ['user','quote','unverified']) assert.equal(find('#' + id + ' p').textContent, late);
  assert.equal(find('#other p').textContent, late + ' Done.');
  restore();
});

test('gallery versions and preview tooltips need the matching canvas, result, name and version', t => {
  const name = 'Review · Version 1';
  const label = name + ' · Version 2';
  const expected = name + ' · 版本 2';
  const node = {id:'n', name, versions:[{id:'old'}, {id:'new'}]};
  const result = {canvasId:'canvas',nodeId:'n',versionId:'new'};
  const {find,restore} = fixture(t, `<div class="agent-chat-message">
    <div class="generation-shelf-results"><span><button class="generation-shelf-result" aria-label="Show ${label} on canvas">
      <span class="generation-shelf-result-name" id="match">${label}</span>
      <span class="generation-shelf-result-name" id="pending">${label}</span>
      <span class="generation-shelf-result-name" id="stale">${label}</span>
      <span class="generation-shelf-result-name" id="own">${name}</span>
      <span class="generation-shelf-result-status">Generating…</span>
    </button></span></div></div>
    <div role="tooltip" data-menu-layer><div class="thumbnail-tooltip-body">
      <div class="thumbnail-tooltip-media"><img alt="${label}"></div>
      <div><div id="tip">${label}</div><div id="action">Click to review</div></div></div></div>`, find => {
    for (const selector of ['button','#match','#own','img','#tip','#action']) mounted(find(selector), {result,review:{label:'Review'}});
    mounted(find('#stale'), {result:{...result,versionId:'old'}});
    mounted(find('#pending'), {result:{...result,versionId:undefined,pendingVersionIds:['old']}});
  }, () => ({canvases:{canvas:{nodes:[node]}}}));
  assert.equal(find('button').getAttribute('aria-label'), '在画布上显示“' + expected + '”');
  for (const selector of ['#match','#pending','#tip']) assert.equal(find(selector).textContent, expected);
  assert.equal(find('#stale').textContent, label);
  assert.equal(find('#own').textContent, name);
  assert.equal(find('.generation-shelf-result-status').textContent, '正在生成…');
  assert.equal(find('img').alt, expected);
  assert.equal(find('#action').textContent, '单击评审');
  restore();
});

test('memory controls and the status of the local server leave entered names and sources intact', t => {
  const {find,restore} = fixture(t, `<div class="settings-window-body"><main>
    <div class="settings-row"><label>Remembered preference</label><div class="settings-row-value">
      <textarea maxlength="400" aria-label="Preference">Forget</textarea><button>Forget</button></div></div>
    <div class="settings-row"><label id="entry">style: Review</label><div class="settings-row-value">
      <div>Defined by you</div><input aria-label="Concept name" value="Review"><textarea maxlength="1200" aria-label="Meaning">Save meaning</textarea>
      <button id="save">Save meaning</button><button aria-label="Remove reference Approve">Remove link</button></div></div>
    <div class="settings-row-value"><div role="alert">Can't reach the Unreal Canvas server at http://localhost:14444. It may have stopped or be restarting.</div></div>
    </main></div><div data-menu-layer role="tooltip">Learned from: Review</div>`);
  assert.equal(find('label').textContent, '已记住的偏好');
  assert.equal(find('textarea').value, 'Forget');
  assert.equal(find('button').textContent, '忘记此偏好');
  assert.equal(find('#entry').textContent, '风格：Review');
  assert.equal(find('input').value, 'Review');
  assert.equal(find('input').getAttribute('aria-label'), '概念名称');
  assert.equal(find('textarea[maxlength="1200"]').value, 'Save meaning');
  assert.equal(find('#save').textContent, '保存含义');
  assert.equal(find('#save + button').getAttribute('aria-label'), '移除参考“Approve”');
  assert.equal(find('[role="tooltip"]').textContent, '学习来源：Review');
  assert.match(find('[role="alert"]').textContent, /^无法连接到 http:\/\/localhost:14444 /);
  restore();
});

test('local approval preserves a multi-line command, path, native arguments and free-form descriptions', t => {
  const command = 'echo Review\nIn: this line belongs to the command';
  const cwd = 'D:/My Projects/Review';
  const input = JSON.stringify({command,cwd,reason:'Approve'});
  const {find,restore} = fixture(t, `<section class="generation-shelf-approval">
    <div role="status"><strong>Approval needed</strong></div>
    <p></p><small>Local CLI action on the server computer</small><details><summary>Tool arguments</summary><pre></pre></details>
    </section><section class="generation-shelf-approval"><p id="other">Run Review</p><small></small><details><pre>{}</pre></details></section>`,
    find => {
      find('div').append(' · ', 'Run command');
      find('p').textContent = 'Approve\nRun ' + command + '\nIn: ' + cwd;
      find('pre').textContent = input;
    });
  assert.equal(find('div').textContent, '需要授权 · 运行命令');
  assert.equal(find('p').textContent, 'Approve\n运行命令：' + command + '\n工作目录：' + cwd);
  assert.equal(find('pre').textContent, input);
  assert.equal(find('#other').textContent, 'Run Review');
  restore();
});

test('floating chat and result controls do not translate the agent name, its message or card titles', t => {
  const {find,restore} = fixture(t, `<aside class="agent-squad-roster"><span aria-describedby="bubble"><button class="agent-squad-launcher"></button></span>
    <button class="agent-shelf-head" aria-label="Select Ready agent"><span class="agent-shelf-person-copy"><strong>Ready</strong><small>Working · 2 planned tasks · 1 pending handoff</small></span></button>
    <button class="agent-shelf-locate" aria-label="Locate Ready"></button></aside>
    <div role="tooltip" id="bubble" data-menu-layer>Working with: Ready</div>
    <div class="agent-shelf-tooltip"><div><div>Ready</div><div>New · 2 planned tasks</div><div>Subagent of Agent 1 · Double-click to show latest outputs · Click to open chat</div></div></div>
    <div class="agent-chat-message"><p>Working · 2 planned tasks</p><div role="group" aria-label="Agent results" class="generation-shelf-results"><span>
      <button class="generation-shelf-result" title="Show Ready on canvas"><span>Ready</span></button></span></div></div>
    <div role="tooltip" data-menu-layer><div><div>Tool (Text)</div><div><span>Card type</span><span>Tool (Text)</span></div></div></div>`);
  assert.equal(find('strong').textContent, 'Ready');
  assert.equal(find('.agent-shelf-head').getAttribute('aria-label'), '选择智能体“Ready”');
  assert.equal(find('small').textContent, '正在处理 · 2 项计划任务 · 1 项待交接');
  assert.equal(find('#bubble').textContent, '正在协作的智能体：Ready');
  assert.equal(find('.agent-shelf-tooltip > div > div').textContent, 'Ready');
  assert.equal(find('.agent-shelf-tooltip > div > div:last-child').textContent, 'Agent 1 的子智能体 · 双击查看最新结果 · 单击打开对话');
  assert.equal(find('p').textContent, 'Working · 2 planned tasks');
  assert.equal(find('[role=group]').getAttribute('aria-label'), '智能体结果');
  assert.equal(find('.generation-shelf-result').title, '在画布上显示“Ready”');
  assert.equal(find('.generation-shelf-result').textContent, 'Ready');
  assert.equal(find('[role="tooltip"] > div').textContent, 'Tool (Text)卡片类型工具（文本）');
  restore();
});

test('the card request, viewer and tooltip use the same agent name and keep the original question', t => {
  const {find,restore} = fixture(t, `<button class="node-agent-head" data-agent-preview-trigger="42" aria-label="Review · Feedback requested" aria-describedby="qa"></button><span hidden id="qa"></span>
    <div role="tooltip" data-menu-layer><div><div>Review</div><div>Needs your input: Send</div></div></div>
    <div role="tooltip" data-menu-layer id="other"><div><div>Other</div><div>Needs your input: Send</div></div></div>
    <div class="viewer-agent-requests" role="group" aria-label="Agent requests for this work">
      <button class="viewer-agent-request" title="Review" aria-label="Review · Open feedback request"><span>Review</span><small>Review</small></button></div>
    <div class="merlin-inspector-prompt" data-role="agent-message"><span class="merlin-inspector-prompt-label">Agent message</span>
      <div class="merlin-inspector-prompt-text">Agent message</div></div>`,
    find => find('#qa').append('Review', ' ', 'Needs your input: Send'));
  assert.equal(find('#qa').textContent, 'Review 需要你回复：Send');
  assert.equal(find('[role=tooltip] div div:last-child').textContent, '需要你回复：Send');
  assert.equal(find('#other div div:last-child').textContent, 'Needs your input: Send');
  assert.equal(find('.viewer-agent-request').getAttribute('aria-label'), 'Review · 打开反馈请求');
  assert.equal(find('.viewer-agent-request').textContent, 'Review评审');
  assert.equal(find('.viewer-agent-request').title, 'Review');
  assert.equal(find('.merlin-inspector-prompt-label').textContent, '智能体消息');
  assert.equal(find('.merlin-inspector-prompt-text').textContent, 'Agent message');
  restore();
});
