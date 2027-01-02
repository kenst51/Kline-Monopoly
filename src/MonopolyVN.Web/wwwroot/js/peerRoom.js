window.klinePeer = (() => {
    let peer = null;
    let hostConn = null;
    let guestConns = new Map();
    let dotNetRef = null;
    let lastMode = null;
    let lastRoomCode = '';
    let guestId = null;
    let generation = 0;
    let reconnectTimer = null;
    let connectTimeoutTimer = null;
    let retryCount = 0;
    let cachedIceServers = null;
    const MAX_RETRIES = 3;
    const CONNECT_TIMEOUT_MS = 14000;
    const RETRY_DELAYS_MS = [1500, 3000, 5000];
    const DEFAULT_ICE_SERVERS = [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun.cloudflare.com:3478' },
        {
            urls: [
                'turn:openrelay.metered.ca:80',
                'turn:openrelay.metered.ca:443',
                'turn:openrelay.metered.ca:443?transport=tcp'
            ],
            username: 'openrelayproject',
            credential: 'openrelayproject'
        }
    ];

    // A disposed .NET reference rejects asynchronously, rather than throwing here.
    function notify(method, ...args) {
        const ref = dotNetRef;
        if (ref) {
            try { Promise.resolve(ref.invokeMethodAsync(method, ...args)).catch(() => {}); } catch {}
        }
    }
    const emitState = (text, mode) => notify('OnConnectionStateChanged', text, mode);
    const emitError = text => notify('OnPeerError', text);
    const emitWarning = text => notify('OnPeerWarning', text);
    const current = token => token === generation && dotNetRef !== null;

    async function fetchJson(url) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        try {
            const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
            return response.ok ? await response.json() : null;
        } finally { clearTimeout(timer); }
    }

    async function loadIceServersAsync() {
        if (cachedIceServers) return cachedIceServers;
        const servers = [...DEFAULT_ICE_SERVERS];
        try {
            const cfg = await fetchJson('ice-config.json');
            if (Array.isArray(cfg?.extraIceServers)) servers.unshift(...cfg.extraIceServers);
            if (typeof cfg?.meteredApiUrl === 'string' && cfg.meteredApiUrl.startsWith('http')) {
                try {
                    const dynamic = await fetchJson(cfg.meteredApiUrl);
                    if (Array.isArray(dynamic)) servers.unshift(...dynamic);
                } catch { /* Keep static TURN and STUN when the credential endpoint is unavailable. */ }
            }
        } catch { /* Keep defaults when the optional configuration is unavailable. */ }
        cachedIceServers = servers;
        return servers;
    }

    function clearConnectTimeout() {
        if (connectTimeoutTimer !== null) clearTimeout(connectTimeoutTimer);
        connectTimeoutTimer = null;
    }
    function clearTimers() {
        clearConnectTimeout();
        if (reconnectTimer !== null) clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }

    function destroyPeerOnly() {
        // Invalidate handlers BEFORE closing transports: close events can be synchronous.
        generation++;
        clearTimers();
        const oldPeer = peer;
        const oldHost = hostConn;
        const oldGuests = guestConns;
        peer = null;
        hostConn = null;
        guestConns = new Map();
        oldGuests.forEach(conn => { try { conn.close(); } catch {} });
        if (oldHost) { try { oldHost.close(); } catch {} }
        if (oldPeer) { try { oldPeer.destroy(); } catch {} }
    }

    function mapPeerError(err) {
        const type = err?.type || '';
        if (type === 'peer-unavailable') return 'Không tìm thấy phòng. Kiểm tra mã phòng và đảm bảo chủ phòng còn mở.';
        if (type === 'unavailable-id') return 'Mã kết nối đang được sử dụng. Đóng phiên trùng hoặc thử kết nối lại.';
        if (type === 'browser-incompatible') return 'Trình duyệt này không hỗ trợ kết nối WebRTC.';
        if (['network', 'disconnected', 'socket-error', 'socket-closed', 'server-error'].includes(type))
            return 'Không liên lạc được máy chủ báo hiệu PeerJS. Kiểm tra kết nối Internet rồi thử lại.';
        return err?.message || 'Không thể kết nối phòng.';
    }

    function scheduleReconnect(reason) {
        if (!lastMode || !lastRoomCode || reconnectTimer !== null) return;
        clearConnectTimeout();
        if (retryCount >= MAX_RETRIES) {
            emitState('Không thể kết nối sau 3 lần thử.', 'error');
            emitError(reason + ' Vui lòng bấm Thử lại hoặc kiểm tra mạng.');
            return;
        }
        const token = generation;
        const delay = RETRY_DELAYS_MS[retryCount++];
        emitState('Đang thử kết nối lại (' + retryCount + '/' + MAX_RETRIES + ')...', 'connecting');
        emitWarning(reason + ' Tự thử lại sau ' + Math.round(delay / 1000) + 's.');
        reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            if (!current(token)) return;
            if (lastMode === 'host' && peer && !peer.destroyed && peer.disconnected) {
                // Signaling reconnect keeps existing data channels and the room ID alive.
                try {
                    if (peer.disconnected) peer.reconnect();
                    armTimeout(token, 'Máy chủ báo hiệu chưa phản hồi.');
                } catch { scheduleReconnect('Chưa thể khôi phục máy chủ báo hiệu.'); }
            } else {
                void start(lastMode, lastRoomCode, dotNetRef, true);
            }
        }, delay);
    }

    function armTimeout(token, reason) {
        clearConnectTimeout();
        connectTimeoutTimer = setTimeout(() => {
            connectTimeoutTimer = null;
            if (current(token)) scheduleReconnect(reason);
        }, CONNECT_TIMEOUT_MS);
    }

    function monitorIceState(conn, token, isGuest) {
        const pc = conn?.peerConnection;
        if (!pc) return;
        const active = () => current(token) && (isGuest ? hostConn === conn : guestConns.get(conn.peer) === conn);
        const onChange = async () => {
            if (!active()) return;
            const state = pc.iceConnectionState;
            if (state === 'checking') emitState('Đang dò đường kết nối P2P / Relay...', 'connecting');
            if (state === 'connected' || state === 'completed') {
                // ICE readiness is not data-channel readiness; leave its open timeout armed.
                let mode = 'direct';
                try {
                    const stats = await pc.getStats();
                    stats.forEach(report => {
                        if (report.type === 'candidate-pair' && report.state === 'succeeded' && report.nominated) {
                            const local = stats.get(report.localCandidateId);
                            const remote = stats.get(report.remoteCandidateId);
                            if (local?.candidateType === 'relay' || remote?.candidateType === 'relay') mode = 'relay';
                        }
                    });
                } catch {}
                if (active()) emitState(mode === 'relay' ? 'Đã kết nối qua Relay.' : 'Đã kết nối trực tiếp (P2P).', mode);
            } else if (state === 'failed' && isGuest) {
                scheduleReconnect('Không thiết lập được đường truyền P2P / Relay.');
            }
            // A brief ICE "disconnected" is allowed to recover without destroying the channel.
        };
        pc.addEventListener('iceconnectionstatechange', onChange);
        void onChange();
    }

    function stableGuestId(roomCode) {
        const key = 'kline_peer_guest_' + roomCode;
        try {
            const saved = sessionStorage.getItem(key);
            if (saved && /^kline-guest-[a-z0-9-]+$/i.test(saved)) return saved;
        } catch {}
        const random = typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
        const id = 'kline-guest-' + random;
        try { sessionStorage.setItem(key, id); } catch {}
        return id;
    }

    async function start(mode, roomCode, ref, isRetry = false) {
        if (lastMode === 'host' && dotNetRef === ref) {
            guestConns.forEach((_, id) => notify('OnGuestDisconnected', id));
        }
        destroyPeerOnly();
        const token = generation;
        dotNetRef = ref;
        lastMode = mode;
        lastRoomCode = roomCode;
        if (!isRetry) retryCount = 0;
        if (!window.Peer) {
            emitState('Chưa tải được thư viện kết nối.', 'error');
            emitError('Không tải được PeerJS. Kiểm tra kết nối Internet rồi tải lại trang.');
            return false;
        }
        emitState(mode === 'host' ? 'Đang đăng ký phòng với máy chủ báo hiệu...' : 'Đang kết nối tới chủ phòng...', 'connecting');
        const iceServers = await loadIceServersAsync();
        if (!current(token)) return false;
        if (mode === 'join' && !guestId) guestId = stableGuestId(roomCode);
        const id = mode === 'host' ? 'kline-monopoly-' + roomCode.toLowerCase() : guestId;
        try {
            const instance = new window.Peer(id, { secure: true, config: { iceServers, iceCandidatePoolSize: 6 } });
            peer = instance;
            armTimeout(token, mode === 'host' ? 'Máy chủ báo hiệu chưa phản hồi.' : 'Chưa nhận được kết nối từ chủ phòng.');
            instance.on('open', myId => {
                if (!current(token)) return;
                if (mode === 'host') {
                    clearTimers();
                    retryCount = 0;
                    emitState('Phòng đã sẵn sàng.', 'ready');
                    notify('OnPeerReady', roomCode);
                    return;
                }
                const conn = instance.connect('kline-monopoly-' + roomCode.toLowerCase(), { reliable: true });
                hostConn = conn;
                const active = () => current(token) && hostConn === conn;
                monitorIceState(conn, token, true);
                conn.on('open', () => {
                    if (!active()) return;
                    clearTimers();
                    retryCount = 0;
                    notify('OnGuestConnected', myId);
                });
                conn.on('data', data => {
                    if (active()) notify('OnGuestReceiveMessage', typeof data === 'string' ? data : JSON.stringify(data));
                });
                conn.on('close', () => {
                    if (active()) scheduleReconnect('Mất kết nối với chủ phòng.');
                });
                conn.on('error', () => {
                    if (active()) scheduleReconnect('Lỗi kênh dữ liệu tới chủ phòng.');
                });
            });
            instance.on('connection', conn => {
                if (!current(token) || mode !== 'host') { try { conn.close(); } catch {} return; }
                const old = guestConns.get(conn.peer);
                guestConns.set(conn.peer, conn);
                if (old) { try { old.close(); } catch {} }
                const active = () => current(token) && guestConns.get(conn.peer) === conn;
                monitorIceState(conn, token, false);
                conn.on('data', data => {
                    if (active()) notify('OnHostReceiveMessage', conn.peer, typeof data === 'string' ? data : JSON.stringify(data));
                });
                conn.on('close', () => {
                    if (!active()) return;
                    guestConns.delete(conn.peer);
                    notify('OnGuestDisconnected', conn.peer);
                });
                conn.on('error', () => {
                    if (active()) emitWarning('Một người chơi bị gián đoạn kết nối.');
                });
            });
            instance.on('disconnected', () => {
                if (current(token)) scheduleReconnect('Mất liên lạc với máy chủ báo hiệu.');
            });
            instance.on('close', () => {
                if (current(token)) scheduleReconnect('Kết nối báo hiệu đã đóng.');
            });
            instance.on('error', err => {
                if (!current(token)) return;
                const mapped = mapPeerError(err);
                if (['network', 'disconnected', 'socket-error', 'socket-closed', 'server-error'].includes(err?.type)) {
                    scheduleReconnect(mapped);
                } else {
                    clearTimers();
                    emitState('Không thể kết nối phòng.', 'error');
                    emitError(mapped);
                }
            });
            return true;
        } catch (err) {
            if (current(token)) {
                emitState('Không thể khởi tạo kết nối.', 'error');
                emitError(mapPeerError(err));
            }
            return false;
        }
    }

    function createHost(roomCode, ref) {
        guestId = null;
        return start('host', roomCode, ref);
    }
    function joinRoom(roomCode, ref) {
        if (lastRoomCode !== roomCode || lastMode !== 'join') guestId = null;
        return start('join', roomCode, ref);
    }
    function retryLast() {
        if (!dotNetRef || !lastRoomCode) return false;
        retryCount = 0;
        cachedIceServers = null;
        if (lastMode === 'host' && peer && !peer.destroyed && peer.disconnected) {
            scheduleReconnect('Đang khôi phục máy chủ báo hiệu.');
            return true;
        }
        return start(lastMode, lastRoomCode, dotNetRef);
    }
    function parsePayload(value) {
        try { return JSON.parse(value); } catch { return value; }
    }
    function send(conn, value) {
        if (!conn?.open) return false;
        try { conn.send(parsePayload(value)); return true; }
        catch { return false; }
    }
    function broadcast(value) { guestConns.forEach(conn => send(conn, value)); }
    function sendToPeer(id, value) { return send(guestConns.get(id), value); }
    function sendToHost(value) { return send(hostConn, value); }
    function dispose() {
        destroyPeerOnly();
        dotNetRef = null;
        lastMode = null;
        lastRoomCode = '';
        guestId = null;
        retryCount = 0;
    }
    return { createHost, joinRoom, retryLast, broadcast, sendToPeer, sendToHost, dispose };
})();
