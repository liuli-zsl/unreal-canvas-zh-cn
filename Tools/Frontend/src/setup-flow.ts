const acp = /^(Gemini CLI|Cursor Agent|OpenCode|Antigravity) \(ACP\)$/;
const agentName = (name: string) => name === 'Custom ACP agent' ? '自定义 ACP 智能体' : name;

// setup-flow is shared by the agent and provider wizards. Status values and names
// belong to the host. Never rewrite an executable, account ID, command or API field.
export function translateSetupFlow(el: Element, field: string, source: string) {
  if (!el.closest('.setup-flow')) return;
  if (field === 'aria-label' && el.matches('.setup-progress[role="img"]')) {
    const step = /^Step (\d+) of (\d+)$/.exec(source);
    if (step) return '第 ' + step[1] + ' 步，共 ' + step[2] + ' 步';
  }
  if (field === 'placeholder' && el.matches('.setup-flow-path-row input')) {
    const path = /^Find (.+) automatically$/.exec(source);
    if (path) return '自动查找 ' + agentName(path[1]);
  }
  if (field !== 'text') return;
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
  }
  if (el.matches('.setup-step-actions button') && source.startsWith('Open ') && source !== 'Open setup guide') {
    return '打开 ' + source.slice(5);
  }
  if (el.matches('.setup-hero-status')) {
    const state = /^(Signed in|Installed · approved|Installed · sign-in required|Installed|Ready) · (.+)$/s.exec(source);
    if (state) {
      const status = state[1] === 'Signed in' ? '已登录' : state[1] === 'Ready' ? '就绪'
        : state[1] === 'Installed · sign-in required' ? '已安装 · 需要登录'
        : state[1] === 'Installed · approved' ? '已安装 · 已批准' : '已安装';
      return status + ' · ' + state[2].replace(/^ChatGPT subscription(?= · |$)/, 'ChatGPT 订阅');
    }
    const count = /^Connected · (\d+) models?$/.exec(source);
    if (count) return '已连接 · ' + count[1] + ' 个模型';
    const outdated = /^Update required · v([\w.-]+), needs ([\w.-]+)\+$/.exec(source);
    if (outdated) return '需要更新 · 当前为 v' + outdated[1] + '，需要 ' + outdated[2] + ' 或更高版本';
  }
  if (el.matches('p.setup-text,.setup-step-detail')) {
    const missing = /^(.+) is not installed or wasn't found on this computer\.$/.exec(source);
    if (missing) return '本机尚未安装或找不到 ' + missing[1] + '。';
    const install = /^Install (.+) or set its executable path under Advanced · local configuration\.$/.exec(source);
    if (install) return '请安装 ' + install[1] + '，或在“高级设置”的本地配置中指定可执行文件路径。';
    const looking = /^Looking for (.+) on this computer…$/.exec(source);
    if (looking) return '正在本机查找 ' + looking[1] + '…';
    // Commands inside <code> are separate text nodes. Only translate the sentence around them.
    if (source.endsWith(' (') && acp.test(source.slice(0, -2))) return source.slice(0, -2) + '（';
    if (source === ") is not installed or wasn't found on PATH.") return '）尚未安装或无法在 PATH 中找到。';
    if (source === 'Install Gemini CLI (') return '请安装 Gemini CLI（';
    if (source === 'Install the OpenCode CLI (') return '请安装 OpenCode CLI（';
    if (source === 'Install the Antigravity CLI (') return '请安装 Antigravity CLI（';
    if (source === '), then sign in by running') return '），然后在终端中运行';
    if (source === 'in a terminal.') return '登录。';
    if (source === '), then configure your provider in OpenCode.') return '），然后在 OpenCode 中配置服务商。';
    if (source === '), then sign in in a terminal.') return '），然后在终端中登录。';
  }
}
