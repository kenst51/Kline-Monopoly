const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const vm = require('node:vm');
const source = readFileSync(resolve(__dirname, '../../src/MonopolyVN.Web/wwwroot/js/peerRoom.js'), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));

function harness(fetchOverride) {
    const peers = [], callbacks = [], timers = new Map(), storage = new Map();
    let timerId = 0, id = 0;
    class Emitter {
        handlers = new Map();
        on(event, fn) { const listeners = this.handlers.get(event) || []; listeners.push(fn); this.handlers.set(event, listeners); return this; }
        emit(event, ...args) { for (const fn of this.handlers.get(event) || []) fn(...args); }
    }
    class Connection extends Emitter {
        open = false;
        closed = false;
        sent = [];
        peerConnection = { iceConnectionState: 'new', addEventListener: (e, fn) => this.iceChanged = fn, getStats: async () => new Map() };
        constructor(peer) { super(); this.peer = peer; }
        close() { this.closed = true; this.open = false; this.emit('close'); }
        send(value) { this.sent.push(value); }
    }
    class Peer extends Emitter {
        destroyed = false;
        disconnected = false;
        reconnectCount = 0;
        constructor(id, options) { super(); this.id = id; this.options = options; peers.push(this); }
        connect(id) { return this.connection = new Connection(id); }
        destroy() { this.destroyed = true; this.connection?.close(); this.emit('close'); }
        reconnect() { this.reconnectCount++; this.disconnected = false; }
    }
    const context = {
        window: { Peer }, console, AbortController,
        crypto: { randomUUID: () => 'test-' + (++id) },
        sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
        fetch: fetchOverride || (async () => ({ ok: true, json: async () => ({}) })),
        setTimeout: (fn, ms) => { const key = ++timerId; timers.set(key, { fn, ms }); return key; },
        clearTimeout: key => timers.delete(key)
    };
    vm.runInNewContext(source, context, { filename: 'peerRoom.js' });
    const ref = { invokeMethodAsync: (method, ...args) => { callbacks.push({ method, args }); return Promise.resolve(); } };
    return {
        api: context.window.klinePeer, peers, callbacks, timers, ref, Connection,
        fire(ms) { const entry = [...timers].find(([, timer]) => timer.ms === ms); assert.ok(entry, 'Expected timer ' + ms); timers.delete(entry[0]); entry[1].fn(); }
    };
}

test('disposing while ICE configuration is loading cannot resurrect the room', async () => {
    let finish;
    const h = harness(() => new Promise(resolve => finish = resolve));
    const starting = h.api.createHost('SG1234', h.ref);
    h.api.dispose();
    finish({ ok: true, json: async () => ({}) });
    assert.equal(await starting, false);
    assert.equal(h.peers.length, 0);
    assert.equal(h.timers.size, 0);
});

test('optional ICE configuration timeout falls back to defaults instead of blocking startup', async () => {
    const h = harness((url, options) => new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    const starting = h.api.createHost('SG1234', h.ref);
    h.fire(4500);
    assert.equal(await starting, true);
    assert.equal(h.peers.length, 1);
    assert.ok(h.peers[0].options.config.iceServers.length >= 3);
});

test('host startup timeout recreates the signaling peer without changing its room ID', async () => {
    const h = harness();
    await h.api.createHost('SG1234', h.ref);
    const first = h.peers[0];
    h.fire(14000);
    h.fire(1500);
    await flush();
    assert.equal(first.destroyed, true);
    assert.equal(h.peers.length, 2);
    assert.equal(h.peers[1].id, first.id);
    h.api.dispose();
    assert.equal(h.timers.size, 0);
});

test('leaving a connected room does not schedule a reconnect from close handlers', async () => {
    const h = harness();
    await h.api.joinRoom('SG1234', h.ref);
    const peer = h.peers[0];
    peer.emit('open', peer.id);
    peer.connection.open = true;
    peer.connection.emit('open');
    const count = h.callbacks.length;
    h.api.dispose();
    peer.emit('error', { type: 'network' });
    assert.equal(h.callbacks.length, count);
    assert.equal(h.timers.size, 0);
    assert.equal(h.api.retryLast(), false);
});

test('callbacks from an obsolete peer cannot overwrite a newly created room', async () => {
    const h = harness();
    await h.api.createHost('SGOLD1', h.ref);
    const old = h.peers[0];
    await h.api.createHost('SGNEW1', h.ref);
    const count = h.callbacks.length;
    old.emit('error', { type: 'network' });
    old.emit('open', old.id);
    assert.equal(h.callbacks.length, count);
    h.peers[1].emit('open', h.peers[1].id);
    assert.equal(h.callbacks.at(-1).method, 'OnPeerReady');
    assert.equal(h.callbacks.at(-1).args[0], 'SGNEW1');
    assert.ok(h.callbacks.some(c => c.method === 'OnConnectionStateChanged' && c.args[1] === 'ready'));
});

test('host signaling loss retries once and preserves active data connections', async () => {
    const h = harness();
    await h.api.createHost('SG1234', h.ref);
    const peer = h.peers[0];
    peer.emit('open', peer.id);
    const guest = new h.Connection('guest');
    guest.open = true;
    peer.emit('connection', guest);
    peer.disconnected = true;
    peer.emit('error', { type: 'network' });
    peer.emit('disconnected');
    assert.equal([...h.timers.values()].filter(t => t.ms === 1500).length, 1);
    h.fire(1500);
    assert.equal(peer.reconnectCount, 1);
    assert.equal(guest.closed, false);
    assert.equal(h.api.sendToPeer('guest', '{"type":"lobby"}'), true);
    assert.equal(guest.sent[0].type, 'lobby');
    peer.emit('open', peer.id);
    assert.equal(h.timers.size, 0);
});

test('ICE connected does not cancel the timeout before data channel open', async () => {
    const h = harness();
    await h.api.joinRoom('SG1234', h.ref);
    h.peers[0].emit('open', h.peers[0].id);
    const conn = h.peers[0].connection;
    conn.peerConnection.iceConnectionState = 'connected';
    await conn.iceChanged();
    assert.ok([...h.timers.values()].some(t => t.ms === 14000));
    conn.open = true;
    conn.emit('open');
    assert.equal(h.timers.size, 0);
});

test('guest reconnect uses the same identity and retry attempts are bounded', async () => {
    const h = harness();
    await h.api.joinRoom('SG1234', h.ref);
    const firstId = h.peers[0].id;
    for (const delay of [1500, 3000, 5000]) {
        h.fire(14000);
        h.fire(delay);
        await flush();
    }
    assert.equal(h.peers.length, 4);
    assert.ok(h.peers.every(peer => peer.id === firstId));
    h.fire(14000);
    assert.equal(h.timers.size, 0);
    assert.ok(h.callbacks.some(c => c.method === 'OnPeerError'));
});

test('late close from a replaced guest connection cannot remove its replacement', async () => {
    const h = harness();
    await h.api.createHost('SG1234', h.ref);
    const old = new h.Connection('guest');
    old.open = true;
    h.peers[0].emit('connection', old);
    const next = new h.Connection('guest');
    next.open = true;
    h.peers[0].emit('connection', next);
    old.emit('close');
    assert.equal(h.api.sendToPeer('guest', '{"type":"lobby"}'), true);
    assert.equal(next.sent.length, 1);
    assert.equal(h.callbacks.filter(c => c.method === 'OnGuestDisconnected').length, 0);
});
