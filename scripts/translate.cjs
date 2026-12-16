const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const acorn = require('../vendor/acorn/acorn.cjs');
const [inputFile, outputFile, auditFile, version = '2.32.1'] = process.argv.slice(2);
if (!inputFile || !outputFile || !auditFile) throw new Error('Usage: node scripts/translate.cjs INPUT OUTPUT AUDIT [VERSION]');
// The reviewed 2.41.1 build ships its own locale catalogs and English fallback.
if (version === '2.41.1') {
  const source = fs.readFileSync(inputFile, 'utf8');
  const anchor = 'dRe({enabled:MQe(T,()=>Y.then(vb=>vb.storageService)),appConfigLocale:window.__APP_CONFIG__?.locale||void 0})';
  if (source.split(anchor).length !== 2) throw new Error('Expected a unique locale initializer');
  const localized = source.replace(anchor, 'dRe({enabled:true,appConfigLocale:"zh-CN"})');
  new (require('node:vm').Script)(localized);
  fs.writeFileSync(outputFile, localized);
  fs.writeFileSync(auditFile, JSON.stringify({version, locale: 'zh-CN', initializersChanged: 1}, null, 2));
  return;
}
const profiles = {
  '2.32.1': {
    projectHeader: 'La=I?"Workspaces":\n"Projects"',
    standaloneLabel: 'case "standalone":return"No Project";case "project":return pb?.project?.name??bb;',
    displayHelpers: ['KTc', 'KOb', 'LOb'],
    settingsResolver: 'IQ',
    settingsLabelMap: 'mEb',
  },
  '2.33.0': {
    projectHeader: 'Qa=I?"Workspaces":\n"Projects"',
    standaloneLabel: 'case "standalone":return"No Project";case "project":return cb?.project?.name??tb;',
    displayHelpers: ['g3c', 'xTb', 'yTb'],
    settingsResolver: '$S',
    settingsLabelMap: 'MIb',
  },
  '2.37.0': {
    projectHeader: 'wb=U?"Workspaces":"Projects"',
    standaloneLabel: 'case "standalone":return"No Project";case "project":return Fb?.project?.name??Jc;',
    displayHelpers: ['ppd', 'Xec', 'Yec'],
    settingsResolver: 'LW',
    settingsParameters: 'a,{renameProjectsToWorkspaces:b=!1}={}',
    settingsLabelExpression: 'b&&a==="Projects"?"Workspaces":i9b.get(a)??a',
  },
};
if (!Object.hasOwn(profiles, version)) throw new Error('Unsupported translation profile: ' + version);
const profile = profiles[version];
const source = fs.readFileSync(inputFile, 'utf8');
const dictionary = JSON.parse(fs.readFileSync(path.join(__dirname, '../translations/ui.json'), 'utf8'));
const translations = new Map();
for (const [from, to] of Object.entries(dictionary)) {
  if (/^(["']).*\1$/s.test(from) && /^(["']).*\1$/s.test(to)) {
    translations.set(from.slice(1, -1), to.slice(1, -1));
  }
}
for (const [from, to] of Object.entries({
  Automations: '自动化', Workspace: '工作区', View: '视图', Window: '窗口',
  'No Project': '未选择项目', 'New Workspace': '新建工作区', 'Last Workspace': '上次的工作区',
  Default: '默认', 'New Window': '新建窗口', 'Close Tab': '关闭标签页',
  'Toggle Fullscreen': '切换全屏', 'Toggle Overview Panel': '切换概览面板',
  'Zoom In': '放大', 'Zoom Out': '缩小', 'Reset Zoom': '重置缩放',
  'Toggle Developer Tools': '开发者工具', Minimize: '最小化', Maximize: '最大化',
  Close: '关闭', About: '关于', 'Check for Updates': '检查更新',
  'Search automations...': '搜索自动化...', 'Search tasks...': '搜索任务...',
  'No matching conversations': '没有匹配的对话', 'No archived conversations': '暂无归档对话',
  'Conversation Steps': '对话步骤', Chat: '聊天', 'Chat Layout': '聊天布局',
  Accessibility: '辅助功能', Execution: '执行', 'Chat Input': '聊天输入',
  'Conversation Width': '对话宽度', 'Artifact Width': '产物宽度',
  'Custom Context Menus': '自定义右键菜单', 'Screen Reader Mode': '屏幕阅读器模式',
  'Context Usage Indicator': '上下文用量指示器', 'Terminal Placement': '终端位置',
  Agents: '智能体', Environments: '环境', 'New Conversation Button': '新建对话按钮',
  'Which workspace the New Conversation button and keyboard shortcut start you in.': '新建对话按钮及快捷键默认使用的工作区。',
  'Ask before sensitive operations.': '执行敏感操作前询问。',
})) translations.set(from, to);
if (version === '2.33.0' || version === '2.37.0') {
  for (const [from, to] of Object.entries({
    Application: '应用', Contrast: '对比度', Font: '字体', 'Font Size': '字号',
    'Advanced Settings': '高级设置', 'Appears larger on mobile': '在移动设备上显示得更大',
    'Connect to SSH Host': '连接到 SSH 主机', 'Connect to SSH Host…': '连接到 SSH 主机…',
    'SSH Host': 'SSH 主机', 'SSH Host…': 'SSH 主机…', 'Open SSH Host': '打开 SSH 主机',
    'Stop SSH Server…': '停止 SSH 服务…', 'Switch to This Computer': '切换到本机',
    'Search Hosts…': '搜索主机…', 'Pull Requests': '拉取请求',
    'Create a project on a machine you reach over SSH. It opens in that host\'s own window.': '在通过 SSH 连接的机器上创建项目。项目会在该主机的独立窗口中打开。',
    Find: '查找', 'Previous Match (Shift+Enter)': '上一个匹配项（Shift+Enter）',
    'Next Match (Enter)': '下一个匹配项（Enter）',
    'Search or enter a URL': '搜索或输入网址', 'Search tabs, files and more': '搜索标签页、文件等',
    'Create a new workspace from your first message.': '根据第一条消息创建新工作区。',
    'Start without a workspace, for general questions.': '不使用工作区，直接提出一般问题。',
    'Reuse your last workspace.': '沿用上次的工作区。',
  })) translations.set(from, to);
}
if (version === '2.37.0') {
  for (const [from, to] of Object.entries({
    Usage: '用量', 'View Usage': '查看用量', 'View Plans': '查看套餐',
    'Upgrade for access': '升级以使用', 'Upgrade to AI Ultra': '升级至 AI Ultra',
    'Higher limits on AI Pro': 'AI Pro 提供更高用量上限',
    'Higher limits on AI Ultra': 'AI Ultra 提供更高用量上限',
    'Upgrade for highest rate limits': '升级以获得最高速率上限',
    'Start paid Pro for Argon & Neon': '订阅付费 Pro 即可使用 Argon 和 Neon',
    'Keybinding Scheme': '快捷键方案',
    'Manage your keybinding scheme and customize shortcuts in VS Code.': '管理快捷键方案，并在 VS Code 中自定义快捷键。',
    'Choose between non-colliding VS Code defaults or standalone Antigravity chords.': '选择不与现有按键冲突的 VS Code 默认方案，或 Antigravity 的独立组合键方案。',
    Marketplace: '市场', Installed: '已安装',
  })) translations.set(from, to);
}
const reviewedDisplayValues = new Set(['No conversations yet']);
const reviewedDisplaySnippets = [
  profile.projectHeader,
  profile.standaloneLabel,
];
const reviewedRanges = reviewedDisplaySnippets.map(snippet => {
  const start = source.indexOf(snippet);
  if (start < 0 || source.indexOf(snippet, start + 1) >= 0) throw new Error('Reviewed display context changed.');
  return [start, start + snippet.length];
});
const tree = acorn.parse(source, { ecmaVersion: 'latest' });
const edits = [];
const skipped = new Map();
const uiProperties = new Set([
  'label', 'title', 'description', 'placeholder', 'tooltip',
  'sidebarLabel', 'searchPlaceholder', 'emptyMessage', 'buttonLabel',
  'confirmLabel', 'cancelLabel', 'header', 'heading', 'alt',
  'noConversations', 'noMatches', 'noArchived', 'displayName', 'shortDisplayName', 'shortDescription',
]);
if (version === '2.37.0') {
  for (const property of ['buttonText', 'accessText', 'planSubtitle', 'subtitle']) uiProperties.add(property);
}
function isCreateElement(node) {
  return node?.type === 'CallExpression' && node.callee.type === 'MemberExpression' &&
    node.callee.property.name === 'createElement';
}
function isVisible(node, ancestors) {
  if (reviewedDisplayValues.has(node.value) || reviewedRanges.some(([start, end]) => node.start >= start && node.end <= end)) return true;
  let current = node;
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const parent = ancestors[i];
    if (parent.type === 'Property') {
      const key = parent.key.name ?? parent.key.value;
      if (parent.value === current && ['text', 'tooltipText', 'content'].includes(key)) {
        const object = ancestors[i - 1];
        const call = ancestors[i - 2];
        return isCreateElement(call) && call.arguments[1] === object;
      }
      return parent.value === current && !parent.computed && uiProperties.has(key);
    }
    if (isCreateElement(parent)) return parent.arguments.indexOf(current) >= 2;
    if (parent.type === 'ConditionalExpression') {
      if (parent.test === current) return false;
    } else if (parent.type === 'LogicalExpression' || parent.type === 'ArrayExpression') {
      // These can hold visible alternatives or lists of children.
    } else if (parent.type === 'BinaryExpression' && parent.operator === '+') {
      // A static part of a rendered string.
    } else if (parent.type === 'ReturnStatement' &&
      ancestors.some(ancestor => ancestor.type === 'FunctionDeclaration' && profile.displayHelpers.includes(ancestor.id.name))) {
      // The reviewed helpers return chat placeholders or workspace labels and descriptions.
      return true;
    } else {
      return false;
    }
    current = parent;
  }
  return false;
}
function visit(node, ancestors = []) {
  if (node.type === 'Literal' && typeof node.value === 'string' && translations.has(node.value)) {
    const translated = translations.get(node.value);
    if (translated !== node.value && isVisible(node, ancestors)) {
      edits.push({ start: node.start, end: node.end, from: node.value, to: translated });
    } else if (translated !== node.value) {
      const examples = skipped.get(node.value) ?? [];
      if (examples.length < 2) examples.push(source.slice(Math.max(0, node.start - 70), node.end + 70));
      skipped.set(node.value, examples);
    }
  }
  const next = [...ancestors, node];
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const child of value) if (child?.type) visit(child, next);
    } else if (value?.type) visit(value, next);
  }
}
visit(tree);
let translated = source;
for (const edit of [...edits].reverse()) {
  translated = translated.slice(0, edit.start) + JSON.stringify(edit.to) + translated.slice(edit.end);
}
// Parse again, then ensure that every token other than the approved string
// literals has exactly the same type and value as the original bundle.
acorn.parse(translated, { ecmaVersion: 'latest' });
const originalTokens = acorn.tokenizer(source, { ecmaVersion: 'latest' });
const translatedTokens = acorn.tokenizer(translated, { ecmaVersion: 'latest' });
const byStart = new Map(edits.map(edit => [edit.start, edit]));
let tokenCount = 0;
while (true) {
  const before = originalTokens.getToken();
  const after = translatedTokens.getToken();
  const expected = byStart.get(before.start)?.to ?? before.value;
  if (before.type.label !== after.type.label || !isDeepStrictEqual(expected, after.value)) {
    throw new Error(`Unexpected token change at ${before.start}`);
  }
  tokenCount++;
  if (before.type.label === 'eof') break;
}
const screenLabels = {
  General: '通用', Appearance: '外观', Account: '账户', Permissions: '权限',
  Customizations: '自定义', Browser: '浏览器', Notifications: '通知',
  App: '应用', Shortcuts: '快捷键', Models: '模型', Developer: '开发者',
  Running: '运行中', 'Project General': '项目常规', 'Project Folders': '项目文件夹',
  'Project Agent': '项目智能体', 'Give Feedback': '提供反馈',
};
if (version === '2.37.0') Object.assign(screenLabels, { Projects: '项目', Workspaces: '工作区' });
const resolverStart = 'function ' + profile.settingsResolver + '(' + (profile.settingsParameters ?? 'a') + '){';
const resolveLabel = profile.settingsLabelExpression ?? profile.settingsLabelMap + '.get(a)??a';
const labelVariable = profile.settingsParameters ? 'agyLabel' : 'b';
const originalResolver = resolverStart + 'return ' + resolveLabel + '}';
if (translated.split(originalResolver).length !== 2) throw new Error('Settings label resolver changed.');
translated = translated.replace(originalResolver,
  resolverStart + 'var ' + labelVariable + '=' + resolveLabel + ';return new Map(' +
  JSON.stringify(Object.entries(screenLabels)) + ').get(' + labelVariable + ')??' + labelVariable + '}');
const greetings = {
  '`Good to see you, ${a}. What\'s next?`': '`很高兴见到你，${a}。接下来做些什么？`',
  '`Welcome back, ${a}. Where should we pick up?`': '`欢迎回来，${a}。从哪里继续？`',
};
for (const [from, to] of Object.entries(greetings)) {
  if (translated.split(from).length !== 2) throw new Error('Reviewed greeting changed.');
  translated = translated.replace(from, to);
}
acorn.parse(translated, { ecmaVersion: 'latest' });
fs.writeFileSync(outputFile, translated);
const report = {
  replacements: edits.length,
  distinctTranslations: new Set(edits.map(edit => edit.from)).size,
  unchangedCodeTokensVerified: tokenCount,
  displayResolverTranslated: true,
  edits,
  skipped: Object.fromEntries(skipped),
};
fs.writeFileSync(auditFile, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ replacements: report.replacements,
  distinctTranslations: report.distinctTranslations, verifiedTokens: tokenCount }));
