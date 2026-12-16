const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const vm = require('node:vm');

// Handwritten source: no Antigravity application files are shipped as fixtures.
const fixture = [
  'const B={createElement:(...args)=>args};const mEb=new Map();',
  'const I=false;const La=I?"Workspaces":\n"Projects";',
  'function selection(a){switch(a){case "standalone":return"No Project";case "project":return pb?.project?.name??bb;}}',
  'function IQ(a){return mEb.get(a)??a}',
  'const greetingA=a=>`Good to see you, ${a}. What\'s next?`;',
  'const greetingB=a=>`Welcome back, ${a}. Where should we pick up?`;',
  'const activeScreen="General";switch(activeScreen){case "Account":break;}',
  'const status="running";const event="Completed";',
  'const button=B.createElement("button",{"aria-label":"Cancel",title:"Settings"},"Cancel");',
  'const comparison="Cancel";const checked=comparison==="Cancel";',
].join('\n');

test('visible text changes while state, enum, and aria comparisons are preserved', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-translation-'));
  try {
    const input = path.join(directory, 'input.js');
    const output = path.join(directory, 'output.js');
    const audit = path.join(directory, 'audit.json');
    fs.writeFileSync(input, fixture);
    const result = spawnSync(process.execPath, [path.join(__dirname, '../scripts/translate.cjs'), input, output, audit], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const content = fs.readFileSync(output, 'utf8');
    assert(content.includes('title:"设置"'));
    assert(content.includes('},"取消")'));
    assert(content.includes('"aria-label":"Cancel"'));
    assert(content.includes('const activeScreen="General"'));
    assert(content.includes('case "Account":break'));
    assert(content.includes('const status="running"'));
    assert(content.includes('comparison==="Cancel"'));
    assert(content.includes('很高兴见到你，${a}'));
    assert(JSON.parse(fs.readFileSync(audit)).unchangedCodeTokensVerified > 50);
    fs.writeFileSync(input, fixture.replace('La=I?', 'La=!I?'));
    const changed = spawnSync(process.execPath, [path.join(__dirname, '../scripts/translate.cjs'), input, output, audit], { encoding: 'utf8' });
    assert.notEqual(changed.status, 0, 'An unfamiliar display context must be rejected');
  } finally {
    // directory is the exact task-owned path returned by mkdtempSync.
    fs.rmSync(directory, { recursive: true });
  }
});

test('2.33.0 applies its own display profile and preserves command IDs', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-translation-233-'));
  try {
    const input = path.join(directory, 'input.js');
    const output = path.join(directory, 'output.js');
    const audit = path.join(directory, 'audit.json');
    const updated = fixture.replace('La=I?', 'Qa=I?').replace('pb?.project?.name??bb', 'cb?.project?.name??tb')
      .replace('function IQ(a){return mEb.get(a)??a}', 'const MIb=new Map();function $S(a){return MIb.get(a)??a}');
    fs.writeFileSync(input, updated + '\nconst actions={"sshRemote.connectToHost":{label:"Connect to SSH Host…"}};');
    const args = [path.join(__dirname, '../scripts/translate.cjs'), input, output, audit];
    const result = spawnSync(process.execPath, [...args, '2.33.0'], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const content = fs.readFileSync(output, 'utf8');
    assert(content.includes('"sshRemote.connectToHost":{label:"连接到 SSH 主机…"}'));
    assert(content.includes('function $S(a){var b=MIb.get(a)??a;'));
    assert.notEqual(spawnSync(process.execPath, [...args, '2.32.1']).status, 0);
  } finally {
    for (const file of fs.readdirSync(directory)) fs.unlinkSync(path.join(directory, file));
    fs.rmdirSync(directory);
  }
});

test('2.37.0 preserves the settings rename option and translates model usage text', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-translation-237-'));
  try {
    const input = path.join(directory, 'input.js');
    const output = path.join(directory, 'output.js');
    const audit = path.join(directory, 'audit.json');
    const updated = fixture.replace('La=I?"Workspaces":\n"Projects"', 'wb=U?"Workspaces":"Projects"')
      .replace('const I=false', 'const U=false')
      .replace('pb?.project?.name??bb', 'Fb?.project?.name??Jc')
      .replace('function IQ(a){return mEb.get(a)??a}',
        'const i9b=new Map();function LW(a,{renameProjectsToWorkspaces:b=!1}={}){return b&&a==="Projects"?"Workspaces":i9b.get(a)??a}');
    fs.writeFileSync(input, updated + '\nconst plan={id:"g1-pro-tier",buttonText:"Upgrade to AI Ultra",accessText:"Upgrade for access"};');
    const args = [path.join(__dirname, '../scripts/translate.cjs'), input, output, audit, '2.37.0'];
    const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const content = fs.readFileSync(output, 'utf8');
    assert(content.includes('id:"g1-pro-tier",buttonText:"升级至 AI Ultra",accessText:"升级以使用"'));
    const resolverLine = content.split('\n').find(line => line.startsWith('const i9b='));
    const resolved = vm.runInNewContext(resolverLine + ';[LW("Projects"), LW("Projects", {renameProjectsToWorkspaces:true}), LW("custom-id")]');
    assert.deepEqual(Array.from(resolved), ['项目', '工作区', 'custom-id']);
  } finally {
    for (const file of fs.readdirSync(directory)) fs.unlinkSync(path.join(directory, file));
    fs.rmdirSync(directory);
  }
});

test('2.41.1 selects the native Chinese catalog only for a unique initializer', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-locale-'));
  try {
    const input = path.join(dir, 'input.js');
    const output = path.join(dir, 'output.js');
    const init = 'dRe({enabled:MQe(T,()=>Y.then(vb=>vb.storageService)),appConfigLocale:window.__APP_CONFIG__?.locale||void 0})';
    const run = () => spawnSync(process.execPath, [path.join(__dirname, '../scripts/translate.cjs'), input, output, path.join(dir, 'audit.json'), '2.41.1']);
    fs.writeFileSync(input, init);
    assert.equal(run().status, 0);
    assert.equal(fs.readFileSync(output, 'utf8'), 'dRe({enabled:true,appConfigLocale:"zh-CN"})');
    for (const bad of ['other()', init + ';' + init]) {
      fs.writeFileSync(input, bad);
      assert.notEqual(run().status, 0);
    }
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});
