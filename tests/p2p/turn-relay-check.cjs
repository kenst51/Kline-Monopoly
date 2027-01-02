// Usage: node tests/p2p/turn-relay-check.cjs PLAYWRIGHT_PACKAGE CHROMIUM_EXE OUTPUT_DIR
// Supplementary TURN allocation/data-channel check. Does NOT certify physical Wi-Fi/4G devices.
const { chromium } = require(process.argv[2]);
const fs = require('node:fs/promises');
const path = require('node:path');
const vm = require('node:vm');
const http = require('node:http');
const root = path.resolve(__dirname, '../..');
const out = process.argv[4];
const report = { scope: 'native WebRTC relay-only check on one computer; not a physical Wi-Fi/4G test', passed: false };
let browser;
let server;

(async () => {
    await fs.mkdir(out, { recursive: true });
    const source = await fs.readFile(path.join(root, 'src/MonopolyVN.Web/wwwroot/js/peerRoom.js'), 'utf8');
    const literal = source.match(/const DEFAULT_ICE_SERVERS = (\[[\s\S]*?\n    \]);/);
    if (!literal) throw new Error('Cannot locate application ICE defaults');
    // Evaluate only the trusted local application literal, never remote content.
    const iceServers = JSON.parse(JSON.stringify(vm.runInNewContext(literal[1])));
    const config = JSON.parse(await fs.readFile(path.join(root, 'src/MonopolyVN.Web/wwwroot/ice-config.json'), 'utf8'));
    if (Array.isArray(config.extraIceServers)) iceServers.unshift(...config.extraIceServers);
    if (config.meteredApiUrl) {
        const response = await fetch(config.meteredApiUrl, { signal: AbortSignal.timeout(4500) });
        if (response.ok) {
            const extra = await response.json();
            if (Array.isArray(extra)) iceServers.unshift(...extra);
        }
    }
    report.servers = iceServers.flatMap(server => [server.urls].flat()).filter(url => /^turns?:/.test(url));
    server = http.createServer((request, response) => {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end('<!doctype html><title>TURN connectivity diagnostic</title>');
    });
    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });
    browser = await chromium.launch({ headless: true, executablePath: process.argv[3] });
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    const result = await page.evaluate(async servers => {
        const errors = [];
        const a = new RTCPeerConnection({ iceServers: servers, iceTransportPolicy: 'relay' });
        const b = new RTCPeerConnection({ iceServers: servers, iceTransportPolicy: 'relay' });
        for (const pc of [a, b]) pc.onicecandidateerror = event => errors.push({ url: event.url, code: event.errorCode, text: event.errorText });
        async function gather(pc) {
            if (pc.iceGatheringState === 'complete') return;
            await new Promise(resolve => {
                const timer = setTimeout(resolve, 20000);
                pc.addEventListener('icegatheringstatechange', () => {
                    if (pc.iceGatheringState === 'complete') { clearTimeout(timer); resolve(); }
                });
            });
        }
        const sent = a.createDataChannel('turn-check');
        const received = new Promise(resolve => {
            b.ondatachannel = event => { event.channel.onmessage = message => resolve(message.data); };
        });
        try {
            await a.setLocalDescription(await a.createOffer());
            await gather(a);
            const relays = (a.localDescription?.sdp.match(/ typ relay/g) || []).length;
            if (!relays) return { passed: false, reason: 'No relay candidate allocated within 20 seconds', relayCandidates: 0, errors };
            await b.setRemoteDescription(a.localDescription);
            await b.setLocalDescription(await b.createAnswer());
            await gather(b);
            await a.setRemoteDescription(b.localDescription);
            const outcome = await Promise.race([
                new Promise(resolve => setTimeout(() => resolve({ passed: false, reason: 'Relay data channel did not open within 20 seconds' }), 20000)),
                (async () => {
                    if (sent.readyState !== 'open') await new Promise(resolve => sent.addEventListener('open', resolve, { once: true }));
                    sent.send('monopoly-turn-check');
                    const payload = await received;
                    let selectedPair = null;
                    const stats = await a.getStats();
                    stats.forEach(entry => {
                        if (entry.type === 'candidate-pair' && entry.state === 'succeeded' && entry.nominated) {
                            selectedPair = {
                                localType: stats.get(entry.localCandidateId)?.candidateType,
                                remoteType: stats.get(entry.remoteCandidateId)?.candidateType,
                                protocol: stats.get(entry.localCandidateId)?.protocol
                            };
                        }
                    });
                    return { passed: payload === 'monopoly-turn-check' && selectedPair?.localType === 'relay', selectedPair };
                })()
            ]);
            return { ...outcome, relayCandidates: relays, errors };
        } finally { a.close(); b.close(); }
    }, iceServers);
    Object.assign(report, result);
    if (!report.passed) process.exitCode = 1;
})().catch(error => {
    report.failure = error.message;
    process.exitCode = 1;
}).finally(async () => {
    if (browser) await browser.close();
    if (server) await new Promise(resolve => server.close(resolve));
    await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
});
