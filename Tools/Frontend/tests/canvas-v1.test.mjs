import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

const compiled = await build({
  stdin: { contents: "export { localize } from './src/translate'; export { dictionary } from './src/dictionary';", resolveDir: process.cwd() },
  write: false, bundle: true, platform: 'node', format: 'esm',
});
const { localize, dictionary } = await import('data:text/javascript;base64,' +
  Buffer.from(compiled.outputFiles[0].contents).toString('base64'));

function fixture(t, html) {
  const { window } = new JSDOM(html);
  t.after(() => window.close());
  const doc = window.document;
  return { doc, get: selector => doc.querySelector(selector), flush: () => new Promise(resolve => window.setTimeout(resolve, 0)) };
}

test('setup progress and account state keep executable paths, account names and command text intact', t => {
  const { doc, get } = fixture(t, `<section class="setup-flow">
    <div class="setup-progress" role="img" aria-label="Step 2 of 3"></div>
    <div class="setup-hero-copy"><h2>Connect Codex</h2></div>
    <div class="setup-hero-status">Signed in · Team 中文 · v2.5</div>
    <div class="setup-step-title">Get an API key from Test Lab</div>
    <div class="setup-flow-path-row"><input placeholder="Find Codex automatically" value="C:/Test 中文/codex.exe"></div>
    <p class="setup-text">Install Gemini CLI (<code>npm install -g sample</code>), then sign in by running <code>gemini</code> in a terminal.</p>
  </section><div class="agent-chat-message">Connect Codex</div>`);
  const original = doc.body.innerHTML;
  const stop = localize(doc, dictionary);
  assert.equal(get('[role="img"]').getAttribute('aria-label'), '第 2 步，共 3 步');
  assert.equal(get('h2').textContent, '连接 Codex');
  assert.equal(get('.setup-hero-status').textContent, '已登录 · Team 中文 · v2.5');
  assert.equal(get('.setup-step-title').textContent, '获取 Test Lab 的 API 密钥');
  assert.equal(get('input').placeholder, '自动查找 Codex');
  assert.equal(get('input').value, 'C:/Test 中文/codex.exe');
  assert.equal(get('code').textContent, 'npm install -g sample');
  assert.match(get('p').textContent, /请安装 Gemini CLI.*运行 gemini 登录。/);
  assert.equal(get('.agent-chat-message').textContent, 'Connect Codex');
  stop();
  assert.equal(doc.body.innerHTML, original);
});

test('agent completion translates the separate reply, sign-in, media and action nodes and restores them', async t => {
  const { doc, get, flush } = fixture(t, `<section class="setup-flow" aria-label="Connect an agent"><div class="setup-flow-content">
    <div class="setup-hero"><span class="setup-hero-mark"><span class="setup-hero-done"></span></span>
      <div class="setup-hero-copy"><h2>You’re connected</h2><span class="setup-hero-status"><span class="setup-dot"></span>GPT-6.3-Astra</span></div></div>
    <p class="setup-flow-lead"></p>
    <div class="setup-flow-media" data-connected="true"><div><strong>Media generation is ready</strong>
      <span>Your agent can make images, video, audio and 3D.</span></div></div>
    <div class="setup-flow-actions"><button class="ui-btn">Start chatting</button><button class="ui-btn">Set up another agent</button></div>
    <p class="setup-flow-fine">Change or add agents any time in Settings ▸ Agent.</p>
  </div></section><div class="agent-chat-message"><p class="setup-flow-lead">Codex replied.</p>Start chatting</div>`);
  const lead = get('p');
  lead.append('Codex replied.', ' Signed in with ChatGPT subscription.', ' ', 'Change the model, permissions and effort in the chat at any time.');
  const original = doc.body.innerHTML;
  const stop = localize(doc, dictionary);
  assert.equal(lead.textContent, 'Codex 已回复。 已通过 ChatGPT 订阅登录。 随时可以在对话中更改模型、权限和推理强度。');
  assert.equal(get('.setup-hero-status').textContent, 'GPT-6.3-Astra');
  assert.equal(get('strong').textContent, '媒体生成已就绪');
  assert.equal(get('.setup-flow-media span').textContent, '智能体可以生成图像、视频、音频和三维模型。');
  assert.equal(get('button').textContent, '开始对话');
  assert.equal(get('button + button').textContent, '配置其他智能体');
  assert.equal(get('.setup-flow-fine').textContent, '可以随时在“设置 → 智能体”中更改或添加智能体。');
  assert.equal(get('.agent-chat-message').textContent, 'Codex replied.Start chatting');
  stop();
  assert.equal(doc.body.innerHTML, original);
  const again = localize(doc, dictionary);
  lead.firstChild.data = 'Studio 中文 replied.';
  lead.childNodes[1].data = ' Signed in with Team A · 中文.';
  get('.setup-hero-status').lastChild.data = 'Ready';
  get('strong').textContent = 'Media generation isn’t set up';
  get('.setup-flow-media span').textContent = 'Connect a media provider so your agent can make images, video, audio and 3D.';
  get('button').textContent = 'Return to provider setup';
  await flush();
  assert.equal(lead.firstChild.data, 'Studio 中文 已回复。');
  assert.equal(lead.childNodes[1].data, ' 已使用 Team A · 中文 登录。');
  assert.equal(get('.setup-hero-status').textContent, 'Ready');
  assert.equal(get('strong').textContent, '尚未配置媒体生成');
  assert.equal(get('.setup-flow-media span').textContent, '连接媒体服务商后，智能体就能生成图像、视频、音频和三维模型。');
  assert.equal(get('button').textContent, '返回服务商设置');
  again();
  assert.equal(lead.firstChild.data, 'Studio 中文 replied.');
  assert.equal(lead.childNodes[1].data, ' Signed in with Team A · 中文.');
  assert.equal(get('button').textContent, 'Return to provider setup');
});

test('connection checks preserve model labels even when they match setup options', t => {
  const { doc, get } = fixture(t, `<section class="setup-flow"><div class="setup-flow-content">
    <div class="setup-hero-status">Signed in · Organization login · v2.5</div>
    <span class="setup-step-title">Local runtime connected</span>
    <span class="setup-step-title">Models available · ChatGPT subscription</span>
    <div class="setup-step-detail"><label>Model for your first chat
      <button role="combobox" class="setup-flow-select" aria-controls="models" aria-label="Model for your first chat" data-value="qa-1">
        <span><span>API key</span></span></button></label>
      <p>Open a canvas to test this connection.</p></div>
    <div class="setup-step-actions"><button class="ui-btn">Send test message</button></div>
  </div></section><div role="listbox" id="models"><div role="option" data-value="qa-1">API key</div></div>`);
  const original = doc.body.innerHTML;
  const stop = localize(doc, dictionary);
  assert.equal(get('.setup-hero-status').textContent, '已登录 · 组织账号 · v2.5');
  assert.equal(get('.setup-step-title').textContent, '已连接本地运行环境');
  assert.equal(get('.setup-step-title + span').textContent, '模型可用 · ChatGPT 订阅');
  assert.equal(get('label').firstChild.data.trim(), '首次对话使用的模型');
  assert.equal(get('button').getAttribute('aria-label'), '首次对话使用的模型');
  assert.equal(get('button').textContent.trim(), 'API key');
  assert.equal(get('[role="option"]').textContent, 'API key');
  assert.equal(get('button').dataset.value, 'qa-1');
  assert.equal(get('p').textContent, '请先打开画布，再测试连接。');
  assert.equal(get('.ui-btn').textContent, '发送测试消息');
  stop();
  assert.equal(doc.body.innerHTML, original);
});

test('account-only and API checks leave external error details and unrelated content alone', t => {
  const { doc, get } = fixture(t, `<section class="setup-flow" aria-label="Connect an agent"><div class="setup-flow-content">
    <p class="setup-flow-lead">Your Epic account can use Unreal Assistant.</p>
    <div class="setup-failure" role="alert"><p>Codex replied.</p></div>
    <div class="setup-flow-actions"><button class="ui-btn">Done</button></div>
    <p class="setup-flow-fine">Keys for Studio A and Lab B work only for text cards, not agents.</p>
  </div></section><p class="setup-flow-lead">Signed in with API key.</p><button>Start chatting</button>`);
  const original = doc.body.innerHTML;
  const stop = localize(doc, dictionary);
  assert.equal(get('p').textContent, '你的 Epic 账号可以使用 Unreal Assistant。');
  assert.equal(get('.setup-failure p').textContent, 'Codex replied.');
  assert.equal(get('button').textContent, '完成');
  assert.equal(get('.setup-flow-fine').textContent, 'Studio A and Lab B 的密钥仅适用于文本卡片，不能用于智能体。');
  assert.equal(get('body > p').textContent, 'Signed in with API key.');
  assert.equal(get('body > button').textContent, 'Start chatting');
  stop();
  assert.equal(doc.body.innerHTML, original);
});

test('catalog and import counters update independently of free-form names and search text', async t => {
  const { doc, get, flush } = fixture(t, `<div class="settings-window-body"><main><div>
    <div id="count">2 of 14 models · 1 ready to use · 2 pinned</div>
    <div id="result">No models match "Save 中文".</div>
    <div class="model-catalog-name"><div>Default</div><div id="routes">model_test</div></div>
    <div data-testid="model-state" title='Approval status: Approved&#10;no provider is allowed to run "My Model 中文"'></div>
    <section><div id="selected">Canvases to import (1 of 8)</div>
      <label><span title="My Canvas">My Canvas</span><span>4 nodes</span></label></section>
    <div class="merlin-panel-search"><input value="Save 中文" placeholder="Search models, providers or route IDs…"></div>
  </div></main></div>`);
  get('#routes').append(' · ', 'Image', ' · ', '2 routes');
  const stop = localize(doc, dictionary);
  assert.equal(get('#count').textContent, '显示 2 个，共 14 个模型 · 1 个可用 · 2 个已置顶');
  assert.equal(get('#result').textContent, '没有与“Save 中文”匹配的模型。');
  assert.equal(get('.model-catalog-name > div').textContent, 'Default');
  assert.match(get('#routes').textContent, /^model_test.*2 条路由$/);
  assert.equal(get('[data-testid]').title, '审批状态：已批准\n没有获准运行“My Model 中文”的服务商。');
  assert.equal(get('#selected').textContent, '待导入画布（已选 1 张，共 8 张）');
  assert.equal(get('label > span:last-child').textContent, '4 个节点');
  assert.equal(get('input').value, 'Save 中文');
  get('#count').textContent = '1 model · 0 ready to use';
  await flush();
  assert.equal(get('#count').textContent, '1 个模型 · 0 个可用');
  stop();
  assert.equal(get('#count').textContent, '1 model · 0 ready to use');
  assert.equal(get('#routes').textContent, 'model_test · Image · 2 routes');
});

test('dynamic shelf and tab labels preserve a user-created agent called Solo and real card names', async t => {
  const { doc, get, flush } = fixture(t, `<div class="merlin-canvas-tab"><span aria-description="Double-click to rename">Save</span></div>
    <div class="generation-shelf-agent-choice" data-solo="true"><span class="generation-shelf-agent-name">Solo</span></div>
    <button class="generation-shelf-type-trigger" aria-label="Output type: Image"></button>
    <button class="generation-shelf-selection-toggle" aria-label="Remove Save 中文"></button>
    <div class="canvas-card-header"><button class="canvas-card-deck-action" aria-label="Expand Save 中文 · 12 cards"></button></div>`);
  const stop = localize(doc, dictionary);
  assert.equal(get('.merlin-canvas-tab span').textContent, 'Save');
  assert.equal(get('.merlin-canvas-tab span').getAttribute('aria-description'), '双击重命名');
  assert.equal(get('.generation-shelf-agent-name').textContent, '独立创作');
  assert.equal(get('button').getAttribute('aria-label'), '输出类型：图像');
  assert.equal(get('.generation-shelf-selection-toggle').getAttribute('aria-label'), '移除“Save 中文”');
  assert.equal(get('.canvas-card-deck-action').getAttribute('aria-label'), '展开“Save 中文” · 12 张卡片');
  get('[data-solo]').dataset.solo = 'false';
  await flush();
  assert.equal(get('.generation-shelf-agent-name').textContent, 'Solo');
  stop();
  assert.equal(get('button').getAttribute('aria-label'), 'Output type: Image');
  assert.equal(get('.canvas-card-deck-action').getAttribute('aria-label'), 'Expand Save 中文 · 12 cards');
});

test('shelf generation and reserved route choices keep provider names and underlying values', async t => {
  const { doc, get, flush } = fixture(t, `<div class="generation-shelf-fields"><div class="merlin-param-row">
    <span class="merlin-param-label">Route</span><div class="merlin-param-control">
      <button role="combobox" class="custom-select" aria-label="Route" aria-controls="choices" data-value="provider">
        <span><span>Auto (Team 中文)</span><span>Auto (Team 中文)</span></span></button>
      <div id="choices" role="listbox" aria-label="Route">
        <div role="option" id="auto"><span>Auto (Team 中文)</span></div>
        <div role="option" data-value="provider" aria-selected="true"><span>Auto (Team 中文)</span></div>
        <div role="option" data-value="order"><span>Route order…</span></div>
        <div role="option" id="always"><span>Always use Auto (Team 中文) for Image for Studio</span></div>
        <div role="option" id="order"><span>Route order…</span></div></div>
    </div></div></div>
    <button class="generation-shelf-generate" aria-label="Generate Image"><span class="generation-shelf-generate-label">Generate Image</span></button>
    <div class="agent-chat-message">Generate Image</div>`);
  get('#auto').dataset.value = '\0auto';
  get('#always').dataset.value = '\0footer-action-0';
  get('#order').dataset.value = '\0footer-action-1';
  const original = doc.body.innerHTML;
  const stop = localize(doc, dictionary);
  assert.equal(get('.merlin-param-label').textContent, '路由');
  assert.equal(get('button').getAttribute('aria-label'), '路由');
  assert.equal(get('#choices').getAttribute('aria-label'), '路由');
  assert.equal(get('#auto').textContent, '自动（Team 中文）');
  assert.equal(get('#auto').dataset.value, '\0auto');
  assert.equal(get('button').dataset.value, 'provider');
  assert.equal(get('button span > span + span').textContent, 'Auto (Team 中文)');
  assert.equal(get('#auto + div').textContent, 'Auto (Team 中文)');
  assert.equal(get('[data-value="order"]').textContent, 'Route order…');
  assert.equal(get('#always').textContent, '始终使用 Auto (Team 中文) 运行 Image for Studio');
  assert.equal(get('#order').textContent, '路由顺序…');
  const generate = get('.generation-shelf-generate');
  assert.equal(generate.textContent, '生成图像');
  assert.equal(generate.getAttribute('aria-label'), '生成图像');
  assert.equal(get('.agent-chat-message').textContent, 'Generate Image');
  generate.firstChild.textContent = 'Generate Video';
  await flush();
  assert.equal(generate.textContent, '生成视频');
  stop();
  assert.equal(doc.body.innerHTML, original.replace('>Generate Image</span>', '>Generate Video</span>'));
});

test('focused actions and saved layouts with identical labels keep separate identities', t => {
  const { doc } = fixture(t, '<div class="focused-context-row"></div><div class="ue-menu generation-shelf-menu"></div>');
  function row(id, label, layout = false) {
    const el = doc.createElement('button');
    el.className = layout ? 'generation-shelf-menu-option' : 'focused-context-action';
    el.setAttribute('aria-label', label);
    el.innerHTML = layout ? '<span class="generation-shelf-menu-copy"><span></span></span>' :
      '<span class="ue-menu-label"><span class="feature-hint-menu-label"></span></span>';
    el.querySelector('span > span').textContent = label;
    el.__reactFiber$test = { return: { key: id, memoizedProps: { [layout ? 'option' : 'action']: {id, label} } } };
    doc.querySelector(layout ? '.generation-shelf-menu' : '.focused-context-row').append(el);
    return el;
  }
  const graphId = 'b7f96a53-c341-4f12-a3de-a8801e610c7c';
  const builtin = row('shelf:image-generator:' + graphId, 'Viewport Render');
  const custom = row('shelf:image-generator:python:custom', 'Viewport Render');
  const action = row('create-text-card', 'Text card');
  const script = row('shelf:text-generator:custom', 'Text card');
  const command = row('preset:core.default', 'Reset layout', true);
  const saved = row('saved:user', 'Reset layout', true);
  const original = doc.body.innerHTML;
  const graph = {id: graphId, name: 'Viewport Render', params: {builtinGraph: true}};
  const state = () => ({canvases: {'graph-library': {nodes: [graph]}}});
  const stop = localize(doc, dictionary, state);
  assert.equal(builtin.textContent, '视口渲染');
  assert.equal(builtin.getAttribute('aria-label'), '视口渲染');
  assert.equal(custom.textContent, 'Viewport Render');
  assert.equal(action.textContent, '文本卡片');
  assert.equal(script.textContent, 'Text card');
  assert.equal(command.textContent, '重置布局');
  assert.equal(saved.textContent, 'Reset layout');
  stop();
  assert.equal(doc.body.innerHTML, original);
  graph.params.builtinGraph = false;
  const again = localize(doc, dictionary, state);
  assert.equal(builtin.textContent, 'Viewport Render');
  again();
});

test('only the associated setup or language picker owns its detached options', t => {
  const { doc, get } = fixture(t, `<div class="setup-flow"><button aria-controls="mode" role="combobox"></button></div>
    <div class="settings-row-value"><button aria-controls="lang" role="combobox"></button></div>
    <div role="listbox" id="mode"><div role="option" data-value="clean">Clean context</div></div>
    <div role="listbox" id="lang"><div role="option" data-value="auto">Match system language (English)</div></div>
    <div role="listbox" id="custom"><div role="option">Clean context</div></div>`);
  const original = doc.body.innerHTML;
  const stop = localize(doc, dictionary);
  assert.equal(get('#mode').textContent, '空白上下文');
  assert.equal(get('#mode > div').dataset.value, 'clean');
  assert.equal(get('#lang').textContent, '跟随系统语言（English）');
  assert.equal(get('#custom').textContent, 'Clean context');
  stop();
  assert.equal(doc.body.innerHTML, original);
});

test('both single-node and split empty settings messages preserve the full search query', async t => {
  const { doc, get, flush } = fixture(t, '<div class="settings-window-body"><main><p id="single"></p><p id="split"></p></main></div>');
  const before = 'No settings in this category match “';
  const after = '”. Other categories are not searched — pick one on the left to search it.';
  const query = 'Save “测试” · Provider';
  get('#single').textContent = before + query + after;
  get('#split').append(before, query, after);
  const stop = localize(doc, dictionary);
  for (const el of doc.querySelectorAll('p')) assert.equal(el.textContent, '当前分类没有与“' + query + '”匹配的设置。要搜索其他分类，请先在左侧选择。');
  get('#single').textContent = before + 'New' + after;
  await flush();
  assert.match(get('#single').textContent, /^当前分类没有与“New”/);
  stop();
  assert.equal(get('#single').textContent, before + 'New' + after);
  assert.equal(get('#split').textContent, before + query + after);
});

test('filter choices verify the host key and leave a user label with the same spelling alone', t => {
  const { doc, get } = fixture(t, `<div class="nodrag nowheel" role="dialog" aria-label="筛选卡片"><div class="ue-menu">
    <div><button id="system" class="ue-menu-item"><span class="ue-menu-label">No team</span></button></div>
    <div><button id="team" class="ue-menu-item"><span class="ue-menu-label">No team</span></button></div>
    <div><button id="rating" class="ue-menu-item"><span class="ue-menu-label">3★ (avg)</span></button></div>
    </div></div><div class="nodrag nowheel" role="dialog" aria-label="模型筛选"><div class="ue-menu">
    <div><button id="approval" class="ue-menu-item" aria-label="Approved"><span class="ue-menu-label">Approved</span></button></div>
    <div><button id="provider" class="ue-menu-item" aria-label="Approved"><span class="ue-menu-label">Approved</span></button></div>
    </div></div>`);
  for (const [id, key] of Object.entries({system:'none',team:'custom-team',rating:'3',approval:'Approved',provider:'user-provider'})) {
    get('#' + id).__reactFiber$test = {key};
  }
  const original = doc.body.innerHTML;
  const stop = localize(doc, dictionary);
  assert.equal(get('#system').textContent, '无团队');
  assert.equal(get('#team').textContent, 'No team');
  assert.equal(get('#rating').textContent, '3★（平均）');
  assert.equal(get('#approval').getAttribute('aria-label'), '已批准');
  assert.equal(get('#provider').textContent, 'Approved');
  stop();
  assert.equal(doc.body.innerHTML, original);
});

test('frame actions retain the color code and the editable card title and restore the disabled cue', t => {
  const { doc, get } = fixture(t, `<div class="frame-color-picker"><div class="frame-color-presets">
    <button aria-label="Preset #2d3f4a"></button></div></div>
    <div class="canvas-card-body"><div class="canvas-card-header"><div><div class="nopan">
    <span title="Save 中文 — Double-click to rename">Save 中文</span></div></div></div></div>
    <div class="focused-context-row"><button disabled class="focused-context-action" title="Needs at least two cards inside">
    <span class="ue-menu-label"><span class="feature-hint-menu-label">Tidy cards into grid</span></span></button></div>`);
  const btn = get('.focused-context-action');
  btn.__reactFiber$test = {key:'frame-tidy',memoizedProps:{action:{id:'frame-tidy',label:'Tidy cards into grid'}}};
  const original = doc.body.innerHTML;
  const stop = localize(doc, dictionary);
  assert.equal(get('.frame-color-presets button').getAttribute('aria-label'), '预设颜色 #2d3f4a');
  assert.equal(get('.nopan span').textContent, 'Save 中文');
  assert.equal(get('.nopan span').title, 'Save 中文 — 双击重命名');
  assert.equal(btn.title, '框架中至少需要两张卡片。');
  assert.equal(btn.textContent.trim(), '将卡片整理成网格');
  assert.ok(btn.disabled);
  stop();
  assert.equal(doc.body.innerHTML, original);
});

test('schema review translates explanatory labels and counts without touching definition values or JSON', t => {
  const { doc, get } = fixture(t, `<div class="app-shell"><div><div role="dialog" aria-label="Save this schema?">
    <div><h3>Save this schema?</h3></div>
    <div role="group" aria-label="What it adds"><div><section aria-label="Model route">
      <div><h4>Model route</h4><div><div><div>
        <div id="summary">Inputs it takes (13)</div><div id="field">Returns</div>
        <ol><li><span id="value">Returns</span></li></ol>
      </div></div></div></div>
      <pre>{"name":"Model route"}</pre>
    </section></div></div>
    <div><button>Save to user schemas</button></div>
    </div></div></div>`);
  const original = doc.body.innerHTML;
  const stop = localize(doc, dictionary);
  assert.equal(get('h3').textContent, '保存此定义？');
  assert.equal(get('h4').textContent, '模型路由');
  assert.equal(get('#summary').textContent, '接受的输入（13）');
  assert.equal(get('#field').textContent, '返回内容');
  assert.equal(get('#value').textContent, 'Returns');
  assert.equal(get('pre').textContent, '{"name":"Model route"}');
  assert.equal(get('button').textContent, '保存到用户定义');
  stop();
  assert.equal(doc.body.innerHTML, original);
});
