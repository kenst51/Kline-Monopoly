window.klinePeer = (() => {
    let peer = null;
    let hostConn = null;
    let guestConns = new Map();
    let dotNetRef = null;
    let lastMode = null; // 'host' | 'join'
    let lastRoomCode = '';
    let reconnectTimer = null;
    let connectTimeoutTimer = null;
    let retryCount = 0;
    const MAX_RETRIES = 3;
    const CONNECT_TIMEOUT_MS = 14000;
    const RETRY_DELAYS_MS = [1500, 3000, 5000];

    const DEFAULT_ICE_SERVERS = [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun.cloudflare.com:3478' },
        // Public OpenRelay TURN fallback (UDP/TCP 80 & 443) for 4G/5G Symmetric NAT / CGNAT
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

    let cachedIceServers = null;

    async function loadIceServersAsync() {
        if (cachedIceServers) return cachedIceServers;
        const servers = [...DEFAULT_ICE_SERVERS];
        try {
            const resp = await fetch('ice-config.json', { cache: 'no-store' });
            if (resp.ok) {
                const cfg = await resp.json();
                if (Array.isArray(cfg?.extraIceServers) && cfg.extraIceServers.length > 0) {
                    servers.unshift(...cfg.extraIceServers);
                }
                if (cfg?.meteredApiUrl && typeof cfg.meteredApiUrl === 'string' && cfg.meteredApiUrl.startsWith('http')) {
                    const mResp = await fetch(cfg.meteredApiUrl, { cache: 'no-store' });
                    if (mResp.ok) {
                        const dynamic = await mResp.json();
                        if (Array.isArray(dynamic) && dynamic.length > 0) {
                            servers.unshift(...dynamic);
                        }
                    }
                }
            }
        } catch {
            // Silently keep default STUN + OpenRelay TURN pool
        }
        cachedIceServers = servers;
        return servers;
    }

    function clearTimers() {
        if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
        if (connectTimeoutTimer) { clearTimeout(connectTimeoutTimer); connectTimeoutTimer = null; }
    }

    function emitState(statusText, mode) {
        if (!dotNetRef) return;
        try { dotNetRef.invokeMethodAsync('OnConnectionStateChanged', statusText, mode); } catch {}
    }

    function emitError(message) {
        if (!dotNetRef) return;
        try { dotNetRef.invokeMethodAsync('OnPeerError', message); } catch {}
    }

    function emitWarning(message) {
        if (!dotNetRef) return;
        try { dotNetRef.invokeMethodAsync('OnPeerWarning', message); } catch {}
    }

    function mapPeerError(err) {
        const type = err?.type || '';
        const msg = err?.message || '';
        if (type === 'peer-unavailable' || msg.includes('Could not connect to peer')) {
            return 'Không tìm thấy phòng này. Hãy kiểm tra lại mã phòng hoặc đảm bảo Chủ phòng đang mở.';
        }
        if (type === 'network' || type === 'disconnected') {
            return 'Kết nối mạng bị gián đoạn (4G/5G hoặc Wi-Fi). Đang thử kết nối lại...';
        }
        if (type === 'unavailable-id') {
            return 'Mã phòng đang được sử dụng. Vui lòng tạo phòng mới.';
        }
        return msg || 'Lỗi kết nối phòng (kiểm tra lại mạng 4G/5G hoặc Wi-Fi).';
    }

    function monitorIceState(conn, isGuestSide) {
        const pc = conn?.peerConnection;
        if (!pc) return;
        const onIceChange = async () => {
            const st = pc.iceConnectionState;
            if (st === 'checking') {
                emitState('Đang dò đường mạng (P2P / Relay)...', 'connecting');
            } else if (st === 'connected' || st === 'completed') {
                clearTimers();
                retryCount = 0;
                let mode = 'direct';
                let label = 'Đã kết nối trực tiếp (P2P)';
                try {
                    const stats = await pc.getStats();
                    stats.forEach(report => {
                        if (report.type === 'candidate-pair' && report.state === 'succeeded' && report.nominated) {
                            const local = stats.get(report.localCandidateId);
                            const remote = stats.get(report.remoteCandidateId);
                            if (local?.candidateType === 'relay' || remote?.candidateType === 'relay') {
                                mode = 'relay';
                                label = 'Đã kết nối qua máy chủ chuyển tiếp (Relay 4G/5G)';
                            }
                        }
                    });
                } catch {}
                emitState(label, mode);
            } else if (st === 'failed' || st === 'disconnected') {
                if (isGuestSide) {
                    scheduleReconnect('Kết nối 4G/5G tạm thời bị gián đoạn.');
                }
            }
        };
        pc.addEventListener('iceconnectionstatechange', onIceChange);
    }

    function scheduleReconnect(reason) {
        if (lastMode !== 'join' || !lastRoomCode) {
            emitError(reason + ' Vui lòng bấm "Thử lại".');
            return;
        }
        if (retryCount >= MAX_RETRIES) {
            emitState('Không thể xuyên mạng 4G/5G', 'error');
            emitError('Không thể kết nối qua mạng hiện tại sau 3 lần thử. Hãy thử bấm "Thử lại", chuyển sang Wi-Fi ổn định hoặc cấu hình TURN riêng trong ice-config.json.');
            return;
        }
        const delay = RETRY_DELAYS_MS[retryCount] || 5000;
        retryCount++;
        clearTimers();
        emitState(`Đang thử kết nối lại (${retryCount}/${MAX_RETRIES})...`, 'connecting');
        emitWarning(`${reason} Tự thử lại sau ${Math.round(delay / 1000)}s...`);
        reconnectTimer = setTimeout(() => {
            const savedRef = dotNetRef;
            const savedCode = lastRoomCode;
            destroyPeerOnly();
            joinRoomInternal(savedCode, savedRef, true);
        }, delay);
    }

    function destroyPeerOnly() {
        clearTimers();
        guestConns.forEach(c => { try { c.close(); } catch {} });
        guestConns.clear();
        if (hostConn) { try { hostConn.close(); } catch {} hostConn = null; }
        if (peer) { try { peer.destroy(); } catch {} peer = null; }
    }

    async function createHostInternal(roomCode, ref, isRetry = false) {
        destroyPeerOnly();
        dotNetRef = ref;
        lastMode = 'host';
        lastRoomCode = roomCode;
        if (!isRetry) retryCount = 0;
        if (!window.Peer) return false;

        emitState('Đang chuẩn bị phòng & máy chủ chuyển tiếp 4G/5G...', 'connecting');
        const iceServers = await loadIceServersAsync();
        const peerOptions = {
            config: {
                iceServers,
                iceCandidatePoolSize: 6
            }
        };
        const peerId = 'kline-monopoly-' + roomCode.toLowerCase();
        peer = new window.Peer(peerId, peerOptions);
        peer.on('open', () => {
            retryCount = 0;
            emitState('Phòng đã sẵn sàng (hỗ trợ cả Wi-Fi & 4G/5G)', 'direct');
            if (dotNetRef) dotNetRef.invokeMethodAsync('OnPeerReady', roomCode);
        });
        peer.on('connection', conn => {
            guestConns.set(conn.peer, conn);
            monitorIceState(conn, false);
            conn.on('data', data => {
                if (dotNetRef) dotNetRef.invokeMethodAsync('OnHostReceiveMessage', conn.peer, typeof data === 'string' ? data : JSON.stringify(data));
            });
            conn.on('close', () => {
                guestConns.delete(conn.peer);
                if (dotNetRef) dotNetRef.invokeMethodAsync('OnGuestDisconnected', conn.peer);
            });
        });
        peer.on('error', err => {
            emitState('Lỗi kết nối phòng', 'error');
            emitError(mapPeerError(err));
        });
        return true;
    }

    async function joinRoomInternal(roomCode, ref, isRetry = false) {
        destroyPeerOnly();
        dotNetRef = ref;
        lastMode = 'join';
        lastRoomCode = roomCode;
        if (!isRetry) retryCount = 0;
        if (!window.Peer) return false;

        emitState(isRetry ? `Đang kết nối lại (${retryCount}/${MAX_RETRIES})...` : 'Đang dò mạng & kết nối tới chủ phòng...', 'connecting');
        const iceServers = await loadIceServersAsync();
        const peerOptions = {
            config: {
                iceServers,
                iceCandidatePoolSize: 6
            }
        };

        connectTimeoutTimer = setTimeout(() => {
            if (!hostConn || !hostConn.open) {
                scheduleReconnect('Quá thời gian chờ phản hồi từ chủ phòng.');
            }
        }, CONNECT_TIMEOUT_MS);

        peer = new window.Peer(undefined, peerOptions);
        peer.on('open', myId => {
            const targetId = 'kline-monopoly-' + roomCode.toLowerCase();
            hostConn = peer.connect(targetId, { reliable: true });
            monitorIceState(hostConn, true);
            hostConn.on('open', () => {
                clearTimers();
                retryCount = 0;
                if (dotNetRef) dotNetRef.invokeMethodAsync('OnGuestConnected', myId);
            });
            hostConn.on('data', data => {
                if (dotNetRef) dotNetRef.invokeMethodAsync('OnGuestReceiveMessage', typeof data === 'string' ? data : JSON.stringify(data));
            });
            hostConn.on('close', () => {
                scheduleReconnect('Mất kết nối với chủ phòng.');
            });
        });
        peer.on('error', err => {
            const mapped = mapPeerError(err);
            if (err?.type === 'network' || err?.type === 'disconnected') {
                scheduleReconnect('Mạng không ổn định.');
            } else {
                clearTimers();
                emitState('Lỗi kết nối phòng', 'error');
                emitError(mapped);
            }
        });
        return true;
    }

    function createHost(roomCode, ref) {
        void createHostInternal(roomCode, ref, false);
        return !!window.Peer;
    }

    function joinRoom(roomCode, ref) {
        void joinRoomInternal(roomCode, ref, false);
        return !!window.Peer;
    }

    function retryLast() {
        if (!dotNetRef || !lastRoomCode) return false;
        retryCount = 0;
        if (lastMode === 'host') {
            void createHostInternal(lastRoomCode, dotNetRef, false);
            return true;
        }
        if (lastMode === 'join') {
            void joinRoomInternal(lastRoomCode, dotNetRef, false);
            return true;
        }
        return false;
    }

    function broadcast(jsonString) {
        let obj = jsonString;
        try { obj = JSON.parse(jsonString); } catch {}
        guestConns.forEach(conn => {
            if (conn.open) conn.send(obj);
        });
    }

    function sendToPeer(peerId, jsonString) {
        const conn = guestConns.get(peerId);
        if (!conn || !conn.open) return false;
        let obj = jsonString;
        try { obj = JSON.parse(jsonString); } catch {}
        conn.send(obj);
        return true;
    }

    function sendToHost(jsonString) {
        if (!hostConn || !hostConn.open) return false;
        let obj = jsonString;
        try { obj = JSON.parse(jsonString); } catch {}
        hostConn.send(obj);
        return true;
    }

    function dispose() {
        destroyPeerOnly();
        dotNetRef = null;
        lastMode = null;
        lastRoomCode = '';
        retryCount = 0;
    }

    return { createHost, joinRoom, retryLast, broadcast, sendToPeer, sendToHost, dispose };
})();
