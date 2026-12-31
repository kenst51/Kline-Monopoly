window.klinePeer = (() => {
    let peer = null;
    let hostConn = null;
    let guestConns = new Map();
    let dotNetRef = null;

    const peerOptions = {
        config: {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' },
                { urls: 'stun:stun.cloudflare.com:3478' }
            ]
        }
    };

    function createHost(roomCode, ref) {
        dispose();
        dotNetRef = ref;
        if (!window.Peer) return false;
        const peerId = 'kline-monopoly-' + roomCode.toLowerCase();
        peer = new window.Peer(peerId, peerOptions);
        peer.on('open', () => {
            if (dotNetRef) dotNetRef.invokeMethodAsync('OnPeerReady', roomCode);
        });
        peer.on('connection', conn => {
            guestConns.set(conn.peer, conn);
            conn.on('data', data => {
                if (dotNetRef) dotNetRef.invokeMethodAsync('OnHostReceiveMessage', conn.peer, typeof data === 'string' ? data : JSON.stringify(data));
            });
            conn.on('close', () => {
                guestConns.delete(conn.peer);
                if (dotNetRef) dotNetRef.invokeMethodAsync('OnGuestDisconnected', conn.peer);
            });
        });
        peer.on('error', err => {
            if (dotNetRef) dotNetRef.invokeMethodAsync('OnPeerError', err?.message || 'Lỗi kết nối phòng');
        });
        return true;
    }

    function joinRoom(roomCode, ref) {
        dispose();
        dotNetRef = ref;
        if (!window.Peer) return false;
        peer = new window.Peer(undefined, peerOptions);
        peer.on('open', myId => {
            const targetId = 'kline-monopoly-' + roomCode.toLowerCase();
            hostConn = peer.connect(targetId, { reliable: true });
            hostConn.on('open', () => {
                if (dotNetRef) dotNetRef.invokeMethodAsync('OnGuestConnected', myId);
            });
            hostConn.on('data', data => {
                if (dotNetRef) dotNetRef.invokeMethodAsync('OnGuestReceiveMessage', typeof data === 'string' ? data : JSON.stringify(data));
            });
            hostConn.on('close', () => {
                if (dotNetRef) dotNetRef.invokeMethodAsync('OnPeerError', 'Mất kết nối với chủ phòng.');
            });
        });
        peer.on('error', err => {
            if (dotNetRef) dotNetRef.invokeMethodAsync('OnPeerError', err?.message || 'Không tìm thấy phòng');
        });
        return true;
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
        guestConns.forEach(c => { try { c.close(); } catch {} });
        guestConns.clear();
        if (hostConn) { try { hostConn.close(); } catch {} hostConn = null; }
        if (peer) { try { peer.destroy(); } catch {} peer = null; }
        dotNetRef = null;
    }

    return { createHost, joinRoom, broadcast, sendToPeer, sendToHost, dispose };
})();
