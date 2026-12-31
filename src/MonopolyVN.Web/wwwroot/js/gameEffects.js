window.klineFx = (() => {
    function startBgm() {
        window.klineAudio?.startMusic();
    }

    function stopBgm() {
        window.klineAudio?.stopMusic();
    }

    function setMusicEnabled(enabled) {
        window.klineAudio?.setMusicEnabled(enabled);
    }

    function isMusicEnabled() {
        return window.klineAudio ? window.klineAudio.isMusicEnabled() : true;
    }

    function playSfx(name) {
        window.klineAudio?.playSfx(name);
    }

    function setMuted(isMuted) {
        window.klineAudio?.setSfxMuted(isMuted);
    }

    function setTheme(theme) {
        const value = theme === 'light' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', value);
        try { localStorage.setItem('kline_monopoly_theme', value); } catch { }
    }

    function getTheme() {
        try { return localStorage.getItem('kline_monopoly_theme') || 'light'; } catch { return 'light'; }
    }

    function saveStorage(key, value) {
        try { localStorage.setItem(key, value); return true; } catch { return false; }
    }

    function loadStorage(key) {
        try { return localStorage.getItem(key); } catch { return null; }
    }

    function removeStorage(key) {
        try { localStorage.removeItem(key); } catch { }
    }

    function shakeScreen() {
        const el = document.querySelector('.game-3d-root') || document.querySelector('.game-shell');
        if (!el) return;
        el.classList.remove('fx-shake');
        void el.offsetWidth;
        el.classList.add('fx-shake');
        setTimeout(() => el.classList.remove('fx-shake'), 420);
    }

    function burstConfetti() {
        const canvas = document.getElementById('fx-confetti');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        const colors = ['#F5A623', '#FFB800', '#FFFFFF', '#22C55E', '#38BDF8'];
        const particles = Array.from({ length: 90 }, () => ({
            x: Math.random() * canvas.width,
            y: -20 - Math.random() * 140,
            r: 4 + Math.random() * 5,
            vx: (Math.random() - 0.5) * 4.5,
            vy: 3 + Math.random() * 4.5,
            color: colors[Math.floor(Math.random() * colors.length)],
            rot: Math.random() * Math.PI,
            vr: (Math.random() - 0.5) * 0.2
        }));
        let frames = 0;
        function tick() {
            frames++;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            particles.forEach((p) => {
                p.x += p.vx;
                p.y += p.vy;
                p.rot += p.vr;
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 0.65);
                ctx.restore();
            });
            if (frames < 140) requestAnimationFrame(tick);
            else ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
        requestAnimationFrame(tick);
    }

    function scrollToBottom(elementId) {
        const el = document.getElementById(elementId);
        if (el) el.scrollTop = el.scrollHeight;
    }

    function getElementFitScale(boardWidthUnits, tilePx, boardHeightUnits) {
        const vp = document.getElementById('boardViewport');
        if (!vp) return 0.85;
        const w = Math.max(260, vp.clientWidth - 28);
        const h = Math.max(260, vp.clientHeight - 28);
        const bw = boardWidthUnits * tilePx;
        const bh = (boardHeightUnits || boardWidthUnits) * tilePx;
        return Math.max(0.32, Math.min(1.25, Math.min(w / bw, h / bh)));
    }

    function getViewportFitScale(boardWidthUnits, tilePx, boardHeightUnits) {
        return getElementFitScale(boardWidthUnits, tilePx, boardHeightUnits);
    }

    function triggerSharinganOverlay() {
        let el = document.getElementById('fx-sharingan-overlay');
        if (!el) {
            el = document.createElement('div');
            el.id = 'fx-sharingan-overlay';
            el.className = 'fx-sharingan-overlay';
            el.innerHTML = `<svg viewBox="0 0 200 200" width="220" height="220" aria-hidden="true">
                <circle cx="100" cy="100" r="92" fill="#b91c1c" stroke="#09090b" stroke-width="10"/>
                <circle cx="100" cy="100" r="54" fill="none" stroke="#09090b" stroke-width="5"/>
                <circle cx="100" cy="100" r="18" fill="#09090b"/>
                <g fill="#09090b">
                    <circle cx="100" cy="46" r="12"/>
                    <path d="M100,36 C122,30 128,50 112,56 Z"/>
                    <g transform="rotate(120 100 100)">
                        <circle cx="100" cy="46" r="12"/>
                        <path d="M100,36 C122,30 128,50 112,56 Z"/>
                    </g>
                    <g transform="rotate(240 100 100)">
                        <circle cx="100" cy="46" r="12"/>
                        <path d="M100,36 C122,30 128,50 112,56 Z"/>
                    </g>
                </g>
            </svg>`;
            document.body.appendChild(el);
        }
        el.classList.remove('active');
        void el.offsetWidth;
        el.classList.add('active');
        clearTimeout(el._hideTimer);
        el._hideTimer = setTimeout(() => el.classList.remove('active'), 880);
    }

    return {
        startBgm,
        stopBgm,
        setMusicEnabled,
        isMusicEnabled,
        playSfx,
        setMuted,
        setTheme,
        getTheme,
        saveStorage,
        loadStorage,
        removeStorage,
        shakeScreen,
        burstConfetti,
        triggerSharinganOverlay,
        scrollToBottom,
        getElementFitScale,
        getViewportFitScale
    };
})();
