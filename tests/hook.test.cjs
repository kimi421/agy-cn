const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const { Readable } = require('node:stream');
const source = Buffer.from('original synthetic UI');
const translated = Buffer.from('translated synthetic UI');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const template = fs.readFileSync(path.join(__dirname, '../patches/ui-hook.js'), 'utf8')
  .replaceAll('__APP_VERSION__', '2.33.0')
  .replace('__SOURCE_SHA__', hash(source)).replace('__TRANSLATED_SHA__', hash(translated));

function load({ version = '2.33.0', bundle = translated, responseBody = source, requestFails = false } = {}) {
  const state = { handlers: new Map(), fetches: 0 };
  const electron = {
    app: { getVersion: () => version, getPath: () => '/synthetic-profile' },
    protocol: { handle: (name, handler) => state.handlers.set(name, handler) },
    session: { defaultSession: { webRequest: { onBeforeRequest: (filter, handler) => {
      state.filter = filter; state.redirect = handler;
    } } } },
  };
  vm.runInNewContext(`(function(){${template}})()`, {
    electron_1: electron, URL, Response, console: { log() {}, error() {} },
    require(name) {
      if (name === 'fs') return { readFileSync() { if (bundle === null) throw new Error('missing'); return bundle; } };
      if (name === 'https') return { get(url, options, callback) {
        state.fetches++;
        assert.match(url, /^https:\/\/127\.0\.0\.1:\d+\/main\.js$/);
        const request = new EventEmitter();
        process.nextTick(() => {
          if (requestFails) { request.emit('error', new Error('offline')); return; }
          const response = Readable.from([responseBody]);
          response.statusCode = 200;
          callback(response);
        });
        return request;
      } };
      return require(name);
    },
  });
  return state;
}
const redirect = (state, url) => new Promise(resolve => state.redirect({ url }, resolve));
test('only a fingerprinted loopback main.js is redirected and served', async () => {
  const state = load();
  const url = 'https://127.0.0.1:12345/main.js';
  assert.equal((await redirect(state, url)).redirectURL, 'agy-ui://bundle/main.js');
  await redirect(state, url);
  assert.equal(state.fetches, 1);
  for (const other of ['https://example.com/main.js', 'http://127.0.0.1:12345/main.js', 'https://127.0.0.1:12345/api']) {
    assert.equal(Object.keys(await redirect(state, other)).length, 0);
  }
  const serve = state.handlers.get('agy-ui');
  const response = await serve({ method: 'GET', url: 'agy-ui://bundle/main.js' });
  assert.equal(await response.text(), translated.toString());
  assert.equal((await serve({ method: 'GET', url: 'agy-ui://bundle/elsewhere' })).status, 404);
  assert.equal((await serve({ method: 'POST', url: 'agy-ui://bundle/main.js' })).status, 404);
});
test('changed version, missing translation, or bad translation disables localization', () => {
  for (const options of [{ version: '2.32.1' }, { bundle: null }, { bundle: Buffer.from('modified') }]) {
    assert.equal(load(options).redirect, undefined);
  }
});
test('changed server content or network failure keeps original requests', async () => {
  for (const options of [{ responseBody: Buffer.from('updated') }, { requestFails: true }]) {
    assert.equal(Object.keys(await redirect(load(options), 'https://127.0.0.1:12345/main.js')).length, 0);
  }
});
