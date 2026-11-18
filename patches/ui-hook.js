    // Local Chinese UI patch for the reviewed __APP_VERSION__ bundle only.
    if (electron_1.app.getVersion() !== '__APP_VERSION__') return;
    const zhFs = require('fs');
    const zhCrypto = require('crypto');
    const zhPath = require('path').join(electron_1.app.getPath('userData'), 'zh_cn_ui_main.js');
    let zhContent;
    try {
        zhContent = zhFs.readFileSync(zhPath);
        if (zhCrypto.createHash('sha256').update(zhContent).digest('hex') !== '__TRANSLATED_SHA__') return;
    } catch (error) {
        console.error('[AGY-ZH] Translation unavailable; using the original UI.');
        return;
    }
    electron_1.protocol.handle('agy-ui', async (request) => {
        const url = new URL(request.url);
        if (request.method !== 'GET' || url.hostname !== 'bundle' || url.pathname !== '/main.js') {
            return new Response(null, { status: 404 });
        }
        console.log('Serving translated AI UI bundle:', zhPath);
        return new Response(zhContent, {
            headers: {
                'Content-Type': 'application/javascript; charset=utf-8',
                'Access-Control-Allow-Origin': '*',
                'Cache-Control': 'no-store',
            },
        });
    });
    const zhSourceChecks = new Map();
    function zhSourceMatches(url) {
        if (!zhSourceChecks.has(url)) {
            zhSourceChecks.set(url, new Promise(resolve => {
                const request = require('https').get(url, { rejectUnauthorized: false, timeout: 5000 }, response => {
                    if (response.statusCode !== 200) {
                        response.resume();
                        resolve(false);
                        return;
                    }
                    const hash = zhCrypto.createHash('sha256');
                    response.on('data', chunk => hash.update(chunk));
                    response.on('error', () => resolve(false));
                    response.on('end', () => resolve(hash.digest('hex') === '__SOURCE_SHA__'));
                });
                request.on('timeout', () => request.destroy());
                request.on('error', () => resolve(false));
            }));
        }
        return zhSourceChecks.get(url);
    }
    electron_1.session.defaultSession.webRequest.onBeforeRequest(
        { urls: ['https://127.0.0.1:*/main.js'] },
        (details, callback) => {
            if (!/^https:\/\/127\.0\.0\.1:\d+\/main\.js$/.test(details.url)) {
                callback({});
                return;
            }
            zhSourceMatches(details.url).then(matches => {
                callback(matches ? { redirectURL: 'agy-ui://bundle/main.js' } : {});
            }).catch(() => callback({}));
        }
    );
