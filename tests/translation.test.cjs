const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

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
