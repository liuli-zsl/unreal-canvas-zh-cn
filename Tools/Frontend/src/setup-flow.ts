const acp = /^(Gemini CLI|Cursor Agent|OpenCode|Antigravity) \(ACP\)$/;
const agentName = (name: string) => name === 'Custom ACP agent' ? '自定义 ACP 智能体'
  : name === 'LLM provider' ? '大语言模型服务商' : name;
const accountTypes = new Map([
  ['ChatGPT subscription', 'ChatGPT 订阅'], ['Subscription sign-in', '订阅账号'],
  ['API key', 'API 密钥'], ['Organization login', '组织账号'],
]);
const accountName = (name: string) => accountTypes.get(name) ?? name;

// setup-flow is shared by the agent and provider wizards. Status values and names
// belong to the host. Never rewrite an executable, account ID, command or API field.
export function translateSetupFlow(el: Element, field: string, source: string) {
  const flow = el.closest('.setup-flow');
  if (!flow) return;
  if (field === 'aria-label' && el.matches('.setup-progress[role="img"]')) {
    const step = /^Step (\d+) of (\d+)$/.exec(source);
    if (step) return '第 ' + step[1] + ' 步，共 ' + step[2] + ' 步';
  }
  if (field === 'placeholder' && el.matches('.setup-flow-path-row input')) {
    const path = /^Find (.+) automatically$/.exec(source);
    if (path) return '自动查找 ' + agentName(path[1]);
  }
  if (field !== 'text') return;
  if (el.matches('.setup-flow-content > p.setup-flow-lead')) {
    // React renders the reply, optional sign-in and chat hint as separate text nodes.
    const reply = /^(.+) replied\.$/s.exec(source);
    if (reply) return agentName(reply[1]) + ' 已回复。';
    const account = /^Signed in with (.+)\.$/s.exec(source);
    if (account) {
      const type = accountTypes.get(account[1]);
      if (!type) return '已使用 ' + account[1] + ' 登录。';
      return '已通过' + (/^[A-Z]/.test(type) ? ' ' : '') + type + '登录。';
    }
    const epic = /^Your Epic account can use (.+)\.$/s.exec(source);
    if (epic) return '你的 Epic 账号可以使用 ' + agentName(epic[1]) + '。';
  }
  if (el.matches('.setup-flow-check > p.setup-flow-fine,.setup-flow-content > p.setup-flow-fine')) {
    const textOnly = /^Keys for (.+) work only for text cards, not agents\.$/s.exec(source);
    if (textOnly) return textOnly[1] + ' 的密钥仅适用于文本卡片，不能用于智能体。';
  }
  if (el.matches('.setup-hero-copy h2,.setup-flow-content > h2')) {
    const connect = /^Connect (.+)$/s.exec(source);
    if (connect && source !== 'Connect an LLM provider') return '连接 ' + agentName(connect[1]);
  }
  if (el.matches('.onboarding-choice-copy > small')) {
    const local = /^Run (Gemini CLI|Cursor CLI|OpenCode|Antigravity CLI) over ACP on this computer$/.exec(source);
    if (local) return '在本机通过 ACP 运行 ' + local[1];
  }
  if (el.matches('.setup-step-title')) {
    if (source.startsWith('Install ')) return '安装 ' + agentName(source.slice(8));
    if (source.startsWith('Get an API key from ')) return '获取 ' + source.slice(20) + ' 的 API 密钥';
    if (source.startsWith('Sign in to ')) return '登录 ' + agentName(source.slice(11));
    const models = /^Models available · (.+)$/s.exec(source);
    if (models) return '模型可用 · ' + accountName(models[1]);
  }
  if (el.matches('.setup-step-actions button') && source.startsWith('Open ') && source !== 'Open setup guide') {
    return '打开 ' + source.slice(5);
  }
  if (el.matches('.setup-hero-status')) {
    // On the final agent step this slot displays the chosen model, even if named "Ready".
    if (flow.matches('[aria-label="Connect an agent"],[aria-label="连接智能体"]')
      && el.closest('.setup-hero')?.querySelector('.setup-hero-done')) return null;
    const state = /^(Signed in|Installed · approved|Installed · sign-in required|Installed|Ready) · (.+?)( · v[\w.-]+)?$/s.exec(source);
    if (state) {
      const status = state[1] === 'Signed in' ? '已登录' : state[1] === 'Ready' ? '就绪'
        : state[1] === 'Installed · sign-in required' ? '已安装 · 需要登录'
        : state[1] === 'Installed · approved' ? '已安装 · 已批准' : '已安装';
      return status + ' · ' + (state[1] === 'Signed in' ? accountName(state[2]) : state[2]) + (state[3] ?? '');
    }
    const count = /^Connected · (\d+) models?$/.exec(source);
    if (count) return '已连接 · ' + count[1] + ' 个模型';
    const outdated = /^Update required · v([\w.-]+), needs ([\w.-]+)\+$/.exec(source);
    if (outdated) return '需要更新 · 当前为 v' + outdated[1] + '，需要 ' + outdated[2] + ' 或更高版本';
  }
  if (el.matches('p.setup-text,.setup-step-detail')) {
    const missing = /^(.+) is not installed or (?:wasn't|was not) found on this computer\.$/.exec(source);
    if (missing) return '本机尚未安装或找不到 ' + missing[1] + '。';
    const install = /^Install (.+) or set its executable path under Advanced · local configuration\.$/.exec(source);
    if (install) return '请安装 ' + install[1] + '，或在“高级设置”的本地配置中指定可执行文件路径。';
    const looking = /^Looking for (.+) on this computer…$/.exec(source);
    if (looking) return '正在本机查找 ' + looking[1] + '…';
    // Commands inside <code> are separate text nodes. Only translate the sentence around them.
    if (source.endsWith(' (') && acp.test(source.slice(0, -2))) return source.slice(0, -2) + '（';
    if (source === ") is not installed or wasn't found on PATH.") return '）尚未安装或无法在 PATH 中找到。';
    if (source === 'Install Gemini CLI (') return '请安装 Gemini CLI（';
    if (source === 'Install the Cursor CLI (') return '请安装 Cursor CLI（';
    if (source === 'Install the OpenCode CLI (') return '请安装 OpenCode CLI（';
    if (source === 'Install the Antigravity CLI (') return '请安装 Antigravity CLI（';
    if (source === '), then sign in by running') return '），然后在终端中运行';
    if (source === 'in a terminal.') return '登录。';
    if (source === '), then configure your provider in OpenCode.') return '），然后在 OpenCode 中配置服务商。';
    if (source === '), then sign in in a terminal.') return '），然后在终端中登录。';
  }
}
