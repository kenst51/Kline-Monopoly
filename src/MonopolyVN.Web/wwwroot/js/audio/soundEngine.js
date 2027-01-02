/**
 * soundEngine.js (window.klineAudio)
 * Web Audio 3-bus mixer (Master + Limiter, Music -> Warm EQ -> MusicDuck, SFX),
 * 12 multi-genre tracks (A/A'/B/A' sections, bass, chords, melody, light percussion),
 * auto-shuffling without repeating the 3 most recently selected tracks,
 * plus pitched/varied SFX with zero external 404 MP3 fetches.
 */
window.klineAudio = (() => {
    const STORAGE_KEY = 'kline_monopoly_audio_v3';
    const LOOKAHEAD_SEC = 0.14;
    const SCHED_INTERVAL_MS = 35;

    let ctx = null;
    let masterGain = null;
    let musicGain = null;
    let musicLowShelf = null;
    let musicLowPass = null;
    let duckGain = null;
    let sfxGain = null;
    let limiter = null;
    let noiseBuffer = null;

    let state = {
        masterVolume: 0.90,
        musicVolume: 0.80,
        sfxVolume: 0.85,
        masterMuted: false,
        musicMuted: false,
        sfxMuted: false
    };

    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            state = {
                masterVolume: clamp01(parsed.masterVolume ?? 0.90),
                musicVolume: clamp01(parsed.musicVolume ?? 0.80),
                sfxVolume: clamp01(parsed.sfxVolume ?? 0.85),
                masterMuted: !!parsed.masterMuted,
                musicMuted: !!parsed.musicMuted,
                sfxMuted: !!parsed.sfxMuted
            };
        } else if (localStorage.getItem('kline_monopoly_bgm') === '0') {
            state.musicMuted = true;
        }
    } catch { }

    // Musical helper: MIDI note to Hz
    const m2f = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
    const sliderToGain = (v, muted) => (muted || v <= 0.001) ? 0 : (v * v);

    // 12 tracks (each has 2 chord sections A & B, bass, melody motifs & percussion style)
    const TRACKS = [
        {
            name: 'Sài Gòn Nắng Sớm',
            bpm: 118,
            leadWave: 'triangle',
            chordWave: 'sine',
            percStyle: 'bossa',
            sectionA: { chords: [[60, 64, 67, 71], [57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 67]], bass: [48, 45, 50, 43] },
            sectionB: { chords: [[65, 69, 72, 76], [64, 67, 71, 74], [62, 65, 69, 72], [60, 64, 67, 71]], bass: [53, 52, 50, 48] },
            melodyA: [72, 0, 76, 79, 0, 76, 74, 72, 74, 0, 76, 0, 79, 81, 79, 0],
            melodyB: [81, 0, 79, 76, 74, 0, 76, 79, 84, 0, 81, 79, 76, 74, 72, 0]
        },
        {
            name: 'Phố Đi Bộ Rộn Ràng',
            bpm: 124,
            leadWave: 'sine',
            chordWave: 'triangle',
            percStyle: 'swing',
            sectionA: { chords: [[65, 69, 72, 76], [62, 65, 69, 72], [67, 70, 74, 77], [60, 64, 67, 70]], bass: [41, 50, 43, 48] },
            sectionB: { chords: [[70, 74, 77, 81], [69, 72, 76, 79], [67, 70, 74, 77], [65, 69, 72, 76]], bass: [46, 45, 43, 41] },
            melodyA: [77, 79, 81, 0, 77, 74, 72, 0, 74, 77, 79, 0, 81, 79, 76, 0],
            melodyB: [84, 0, 81, 77, 79, 81, 77, 0, 74, 76, 77, 79, 81, 0, 77, 0]
        },
        {
            name: 'Chợ Bến Thành Nhộn Nhịp',
            bpm: 116,
            leadWave: 'triangle',
            chordWave: 'sine',
            percStyle: 'pop',
            sectionA: { chords: [[67, 71, 74], [64, 67, 71], [60, 64, 67], [62, 66, 69]], bass: [43, 40, 48, 50] },
            sectionB: { chords: [[60, 64, 67], [62, 66, 69], [64, 67, 71], [67, 71, 74]], bass: [48, 50, 40, 43] },
            melodyA: [79, 0, 81, 83, 86, 0, 83, 81, 79, 76, 74, 0, 76, 79, 81, 0],
            melodyB: [83, 81, 79, 0, 76, 79, 81, 0, 83, 86, 88, 0, 86, 83, 79, 0]
        },
        {
            name: 'Cà Phê Bệt Chiều Vui',
            bpm: 114,
            leadWave: 'sine',
            chordWave: 'triangle',
            percStyle: 'groove',
            sectionA: { chords: [[62, 66, 69, 73], [59, 62, 66, 69], [55, 59, 62, 66], [57, 61, 64, 67]], bass: [50, 47, 43, 45] },
            sectionB: { chords: [[67, 71, 74, 78], [66, 69, 73, 76], [64, 67, 71, 74], [62, 66, 69, 73]], bass: [43, 42, 40, 50] },
            melodyA: [74, 0, 78, 0, 81, 78, 76, 74, 73, 74, 76, 0, 78, 0, 76, 0],
            melodyB: [81, 0, 78, 74, 76, 78, 81, 0, 83, 81, 78, 76, 74, 0, 74, 0]
        },
        {
            name: 'Du Ngoạn Sông Sài Gòn',
            bpm: 120,
            leadWave: 'triangle',
            chordWave: 'sine',
            percStyle: 'bossa',
            sectionA: { chords: [[58, 62, 65, 69], [67, 70, 74], [63, 67, 70, 74], [65, 69, 72, 75]], bass: [46, 43, 39, 41] },
            sectionB: { chords: [[63, 67, 70, 74], [65, 69, 72, 75], [62, 65, 69, 72], [58, 62, 65, 69]], bass: [39, 41, 50, 46] },
            melodyA: [77, 0, 74, 77, 82, 0, 79, 77, 74, 70, 74, 0, 77, 79, 77, 0],
            melodyB: [82, 79, 77, 0, 75, 77, 79, 0, 81, 79, 77, 74, 70, 0, 74, 0]
        },
        {
            name: 'Đêm Lễ Hội Bitexco',
            bpm: 126,
            leadWave: 'triangle',
            chordWave: 'triangle',
            percStyle: 'pop',
            sectionA: { chords: [[69, 73, 76], [66, 69, 73], [62, 66, 69], [64, 68, 71]], bass: [45, 42, 50, 52] },
            sectionB: { chords: [[62, 66, 69], [64, 68, 71], [66, 69, 73], [69, 73, 76]], bass: [50, 52, 42, 45] },
            melodyA: [81, 83, 85, 0, 81, 78, 76, 0, 78, 81, 85, 0, 88, 85, 81, 0],
            melodyB: [85, 0, 83, 81, 78, 81, 83, 0, 85, 88, 90, 0, 88, 85, 81, 0]
        },
        {
            name: 'Đêm Jazz Quận 1',
            bpm: 108,
            leadWave: 'sine',
            chordWave: 'triangle',
            percStyle: 'swing',
            sectionA: { chords: [[60, 63, 67, 70], [65, 68, 72, 75], [62, 65, 69, 72], [67, 71, 74, 77]], bass: [48, 41, 50, 43] },
            sectionB: { chords: [[63, 67, 70, 74], [60, 64, 67, 70], [65, 68, 72, 75], [67, 71, 74, 77]], bass: [39, 48, 41, 43] },
            melodyA: [72, 0, 75, 79, 0, 77, 75, 72, 74, 0, 77, 0, 79, 82, 79, 0],
            melodyB: [79, 0, 77, 75, 72, 0, 75, 77, 82, 0, 79, 77, 75, 74, 72, 0]
        },
        {
            name: 'Mưa Nhẹ Thảo Điền',
            bpm: 96,
            leadWave: 'sine',
            chordWave: 'sine',
            percStyle: 'lofi',
            sectionA: { chords: [[64, 67, 71, 74], [60, 64, 67, 71], [62, 66, 69, 73], [59, 62, 66, 69]], bass: [40, 48, 50, 47] },
            sectionB: { chords: [[60, 64, 67, 71], [59, 62, 66, 69], [57, 60, 64, 67], [62, 66, 69, 73]], bass: [48, 47, 45, 50] },
            melodyA: [76, 0, 74, 0, 71, 0, 74, 76, 78, 0, 74, 0, 71, 0, 69, 0],
            melodyB: [79, 0, 76, 74, 71, 0, 74, 0, 76, 74, 71, 69, 71, 0, 74, 0]
        },
        {
            name: 'Đường Đua Landmark',
            bpm: 128,
            leadWave: 'triangle',
            chordWave: 'triangle',
            percStyle: 'funk',
            sectionA: { chords: [[60, 64, 67, 70], [65, 69, 72, 75], [67, 71, 74, 77], [60, 64, 67, 70]], bass: [48, 41, 43, 48] },
            sectionB: { chords: [[63, 67, 70, 74], [65, 69, 72, 75], [67, 71, 74, 77], [70, 74, 77, 81]], bass: [39, 41, 43, 46] },
            melodyA: [72, 76, 79, 0, 82, 79, 76, 0, 77, 81, 84, 0, 82, 79, 76, 0],
            melodyB: [84, 0, 82, 79, 82, 0, 84, 86, 87, 0, 84, 82, 79, 77, 79, 0]
        },
        {
            name: 'Phố Tây Bùi Viện Sôi Động',
            bpm: 125,
            leadWave: 'triangle',
            chordWave: 'sine',
            percStyle: 'funk',
            sectionA: { chords: [[62, 66, 69, 72], [67, 71, 74, 77], [64, 67, 71, 74], [69, 73, 76, 79]], bass: [50, 43, 40, 45] },
            sectionB: { chords: [[67, 71, 74, 77], [69, 73, 76, 79], [66, 69, 73, 76], [62, 66, 69, 72]], bass: [43, 45, 42, 50] },
            melodyA: [74, 0, 78, 81, 78, 0, 76, 74, 79, 81, 83, 0, 81, 79, 76, 0],
            melodyB: [86, 83, 81, 0, 79, 81, 83, 0, 85, 83, 81, 78, 74, 0, 78, 0]
        },
        {
            name: 'Chợ Hoa Hồ Thị Kỷ',
            bpm: 112,
            leadWave: 'sine',
            chordWave: 'sine',
            percStyle: 'bossa',
            sectionA: { chords: [[60, 62, 67, 69], [57, 60, 64, 67], [62, 64, 67, 71], [60, 64, 67, 72]], bass: [48, 45, 50, 48] },
            sectionB: { chords: [[65, 67, 72, 74], [64, 67, 69, 72], [62, 64, 67, 71], [60, 62, 67, 72]], bass: [53, 52, 50, 48] },
            melodyA: [72, 74, 79, 0, 81, 79, 76, 74, 72, 0, 74, 76, 79, 0, 76, 0],
            melodyB: [84, 0, 81, 79, 76, 74, 76, 79, 81, 0, 79, 76, 74, 72, 74, 0]
        },
        {
            name: 'Hoàng Hôn Bến Bạch Đằng',
            bpm: 102,
            leadWave: 'sine',
            chordWave: 'triangle',
            percStyle: 'lofi',
            sectionA: { chords: [[67, 69, 74, 76], [64, 67, 71, 74], [60, 62, 67, 71], [62, 64, 69, 74]], bass: [43, 40, 48, 50] },
            sectionB: { chords: [[60, 64, 67, 71], [62, 66, 69, 74], [64, 67, 71, 74], [67, 71, 74, 79]], bass: [48, 50, 40, 43] },
            melodyA: [79, 0, 81, 83, 0, 79, 76, 74, 71, 0, 74, 76, 79, 0, 74, 0],
            melodyB: [83, 0, 81, 79, 76, 0, 74, 76, 79, 81, 83, 0, 79, 0, 76, 0]
        }
    ];

    let schedTimer = null;
    let isMusicPlaying = false;
    let currentTrackIdx = -1;
    let recentTracks = [];
    let nextNoteTime = 0;
    let stepInTrack = 0;
    const STEPS_PER_TRACK = 128; // A -> A' -> B -> A' (~32-44s per track before rotating)

    let stepCombo = 0;
    let lastStepMs = 0;

    function saveSettings() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { }
    }

    function ensureGraph() {
        if (!ctx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return null;
            ctx = new Ctx();

            masterGain = ctx.createGain();
            musicGain = ctx.createGain();
            duckGain = ctx.createGain();
            sfxGain = ctx.createGain();

            // Warm EQ shaping on music bus (richer body, smooth highs)
            musicLowShelf = ctx.createBiquadFilter();
            musicLowShelf.type = 'lowshelf';
            musicLowShelf.frequency.value = 180;
            musicLowShelf.gain.value = 2.5;

            musicLowPass = ctx.createBiquadFilter();
            musicLowPass.type = 'lowpass';
            musicLowPass.frequency.value = 6500;
            musicLowPass.Q.value = 0.6;

            limiter = ctx.createDynamicsCompressor();
            limiter.threshold.value = -3;
            limiter.knee.value = 6;
            limiter.ratio.value = 10;
            limiter.attack.value = 0.003;
            limiter.release.value = 0.12;

            musicGain.connect(musicLowShelf);
            musicLowShelf.connect(musicLowPass);
            musicLowPass.connect(duckGain);
            duckGain.connect(masterGain);
            sfxGain.connect(masterGain);
            masterGain.connect(limiter);
            limiter.connect(ctx.destination);

            duckGain.gain.value = 1.0;

            // Pre-build reusable white noise buffer for soft shakers & card whoosh
            const bufLen = Math.floor(ctx.sampleRate * 0.4);
            noiseBuffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
            const data = noiseBuffer.getChannelData(0);
            for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

            applyGains();
        }
        if (ctx.state === 'suspended') {
            ctx.resume().catch(() => { });
        }
        return ctx;
    }

    function applyGains() {
        if (!ctx) return;
        const now = ctx.currentTime;
        masterGain.gain.setTargetAtTime(sliderToGain(state.masterVolume, state.masterMuted), now, 0.02);
        musicGain.gain.setTargetAtTime(sliderToGain(state.musicVolume, state.musicMuted) * 1.28, now, 0.025);
        sfxGain.gain.setTargetAtTime(sliderToGain(state.sfxVolume, state.sfxMuted) * 0.95, now, 0.02);
    }

    function pickNextShuffleTrack() {
        if (TRACKS.length <= 1) return 0;
        const blocked = new Set(recentTracks);
        if (currentTrackIdx >= 0) blocked.add(currentTrackIdx);
        const candidates = [];
        for (let i = 0; i < TRACKS.length; i++) {
            if (!blocked.has(i)) candidates.push(i);
        }
        const pool = candidates.length > 0 ? candidates : TRACKS.map((_, i) => i).filter(i => i !== currentTrackIdx);
        const next = pool[Math.floor(Math.random() * pool.length)];
        recentTracks.push(next);
        if (recentTracks.length > 3) recentTracks.shift();
        return next;
    }

    function duckMusic(depth = 0.45, holdSec = 0.65) {
        if (!ctx || !duckGain) return;
        const now = ctx.currentTime;
        duckGain.gain.cancelScheduledValues(now);
        duckGain.gain.setTargetAtTime(depth, now, 0.03);
        duckGain.gain.setTargetAtTime(1.0, now + holdSec, 0.25);
    }

    function scheduleTone(bus, freq, startTime, duration, type, peakGain) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, startTime);
        g.gain.setValueAtTime(0.0001, startTime);
        g.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
        osc.connect(g);
        g.connect(bus);
        osc.start(startTime);
        osc.stop(startTime + duration + 0.03);
    }

    function scheduleNoise(bus, startTime, duration, filterFreq, peakGain) {
        if (!noiseBuffer) return;
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = filterFreq;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, startTime);
        g.gain.linearRampToValueAtTime(peakGain, startTime + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
        src.connect(filter);
        filter.connect(g);
        g.connect(bus);
        src.start(startTime);
        src.stop(startTime + duration + 0.02);
    }

    function scheduleKick(startTime) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(125, startTime);
        osc.frequency.exponentialRampToValueAtTime(46, startTime + 0.09);
        g.gain.setValueAtTime(0.0001, startTime);
        g.gain.linearRampToValueAtTime(0.14, startTime + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.14);
        osc.connect(g);
        g.connect(musicGain);
        osc.start(startTime);
        osc.stop(startTime + 0.16);
    }

    function scheduleMusicStep(step, t) {
        const track = TRACKS[currentTrackIdx] || TRACKS[0];
        const beatLen = 60 / track.bpm;
        const stepLen = beatLen / 2; // 8th-note grid

        const barGlobal = Math.floor(step / 8); // 0..15 (A -> A' -> B -> A')
        const inBar = step % 8; // 0..7
        const phase = Math.floor(barGlobal / 4) % 4; // 0=A, 1=A', 2=B, 3=A'
        const useB = phase === 2;
        const isVariation = phase === 1 || phase === 3;
        const section = useB ? track.sectionB : track.sectionA;
        const melody = useB ? track.melodyB : track.melodyA;
        const chordIdx = barGlobal % 4;
        const chord = section.chords[chordIdx];
        const bassMidi = section.bass[chordIdx];

        // Bouncy bass (root on 0, fifth on 3 or 4, octave pop on 6)
        if (inBar === 0) scheduleTone(musicGain, m2f(bassMidi), t, stepLen * 2.2, 'triangle', 0.22);
        if (inBar === 3) scheduleTone(musicGain, m2f(bassMidi + 7), t, stepLen * 1.4, 'sine', 0.15);
        if (inBar === 6) scheduleTone(musicGain, m2f(bassMidi + 12), t, stepLen * 1.1, 'sine', 0.12);

        // Cheerful off-beat comping chords
        if (inBar === 0 || inBar === 2 || inBar === 5) {
            chord.forEach((n, i) => {
                scheduleTone(musicGain, m2f(n), t + i * 0.01, stepLen * (inBar === 0 ? 1.8 : 1.15), track.chordWave, 0.058);
            });
        }

        // Delicate arpeggio pluck layer during variation & B sections
        if (isVariation || useB) {
            const arpNote = chord[inBar % chord.length];
            if (inBar % 2 === 1 && arpNote) {
                scheduleTone(musicGain, m2f(arpNote + 12), t, stepLen * 0.65, 'sine', 0.042);
            }
        }

        // Playful melody line with gentle octave variation on A'
        let melNote = melody[(step % 16)];
        if (melNote > 0) {
            if (phase === 3 && inBar === 4) melNote += 12;
            scheduleTone(musicGain, m2f(melNote), t, stepLen * 1.35, track.leadWave, 0.135);
            // Soft sparkle overtone
            scheduleTone(musicGain, m2f(melNote + 12), t, stepLen * 0.45, 'sine', 0.036);
        }

        // Light upbeat percussion (6 genre styles)
        if (track.percStyle === 'bossa') {
            if (inBar === 0 || inBar === 4) scheduleKick(t);
            if (inBar % 2 === 1 || inBar === 2) scheduleNoise(musicGain, t, 0.045, 5200, 0.032);
        } else if (track.percStyle === 'swing') {
            if (inBar === 0 || inBar === 4) scheduleKick(t);
            if (inBar === 2 || inBar === 6) scheduleNoise(musicGain, t, 0.06, 6500, 0.038);
            if (inBar === 5) scheduleNoise(musicGain, t, 0.035, 7000, 0.025);
        } else if (track.percStyle === 'funk') {
            if (inBar === 0 || inBar === 3 || inBar === 6) scheduleKick(t);
            if (inBar === 2 || inBar === 6) scheduleNoise(musicGain, t, 0.065, 2900, 0.046);
            if (inBar % 2 === 1) scheduleNoise(musicGain, t, 0.03, 7200, 0.024);
        } else if (track.percStyle === 'lofi') {
            if (inBar === 0 || inBar === 5) scheduleKick(t);
            if (inBar === 4) scheduleNoise(musicGain, t, 0.075, 2400, 0.03);
            if (inBar % 2 === 1) scheduleNoise(musicGain, t, 0.04, 4200, 0.02);
        } else if (track.percStyle === 'groove') {
            if (inBar === 0 || inBar === 5) scheduleKick(t);
            if (inBar === 2 || inBar === 6) scheduleNoise(musicGain, t, 0.05, 3800, 0.038);
        } else {
            if (inBar === 0 || inBar === 4) scheduleKick(t);
            if (inBar % 2 === 1) scheduleNoise(musicGain, t, 0.04, 5800, 0.032);
        }
    }

    function schedulerTick() {
        if (!isMusicPlaying || !ctx || ctx.state !== 'running') return;
        const track = TRACKS[currentTrackIdx] || TRACKS[0];
        const stepLen = (60 / track.bpm) / 2;

        while (nextNoteTime < ctx.currentTime + LOOKAHEAD_SEC) {
            scheduleMusicStep(stepInTrack, nextNoteTime);
            nextNoteTime += stepLen;
            stepInTrack++;
            if (stepInTrack >= STEPS_PER_TRACK) {
                stepInTrack = 0;
                currentTrackIdx = pickNextShuffleTrack();
            }
        }
    }

    function startMusic() {
        if (state.masterMuted || state.musicMuted) return;
        const c = ensureGraph();
        if (!c || isMusicPlaying) return;
        isMusicPlaying = true;
        if (currentTrackIdx < 0) currentTrackIdx = pickNextShuffleTrack();
        stepInTrack = 0;
        nextNoteTime = c.currentTime + 0.08;
        if (!schedTimer) schedTimer = setInterval(schedulerTick, SCHED_INTERVAL_MS);
    }

    function stopMusic() {
        isMusicPlaying = false;
        if (schedTimer) { clearInterval(schedTimer); schedTimer = null; }
    }

    function playToneSfx(freq, duration, type = 'sine', gain = 0.08, delay = 0, slideTo = null) {
        const c = ensureGraph();
        if (!c || state.masterMuted || state.sfxMuted) return;
        const now = c.currentTime + delay;
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(gain, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(g);
        g.connect(sfxGain);
        osc.start(now);
        osc.stop(now + duration + 0.03);
    }

    function playSfx(name) {
        if (state.masterMuted || state.sfxMuted) return;
        const c = ensureGraph();
        if (!c) return;
        const jitter = () => 1 + (Math.random() - 0.5) * 0.08;

        switch (name) {
            case 'tick':
                playToneSfx(820 * jitter(), 0.032, 'sine', 0.025, 0, 980);
                break;
            case 'roll':
                for (let i = 0; i < 4; i++) {
                    playToneSfx((190 + Math.random() * 140) * jitter(), 0.055, 'triangle', 0.08, i * 0.06, 120);
                }
                break;
            case 'step': {
                const nowMs = performance.now();
                stepCombo = (nowMs - lastStepMs < 650) ? Math.min(stepCombo + 1, 7) : 0;
                lastStepMs = nowMs;
                const pentatonic = [262, 294, 330, 392, 440, 523, 587, 659];
                const f = pentatonic[stepCombo] * jitter();
                playToneSfx(f, 0.07, 'sine', 0.065, 0, f * 1.18);
                break;
            }
            case 'coin':
                playToneSfx(988, 0.09, 'sine', 0.09, 0);
                playToneSfx(1319, 0.14, 'sine', 0.09, 0.065);
                playToneSfx(1568, 0.24, 'triangle', 0.08, 0.13);
                break;
            case 'pay':
                playToneSfx(370, 0.11, 'triangle', 0.08, 0, 220);
                playToneSfx(260, 0.16, 'triangle', 0.06, 0.08, 175);
                break;
            case 'build':
                duckMusic(0.55, 0.55);
                playToneSfx(262, 0.08, 'triangle', 0.09, 0);
                playToneSfx(392, 0.11, 'triangle', 0.09, 0.07);
                playToneSfx(523, 0.16, 'triangle', 0.09, 0.14);
                playToneSfx(784, 0.24, 'sine', 0.07, 0.21);
                break;
            case 'card':
                duckMusic(0.45, 0.75);
                scheduleNoise(sfxGain, c.currentTime, 0.16, 2400, 0.06);
                playToneSfx(523, 0.12, 'sine', 0.07, 0.05, 880);
                playToneSfx(1047, 0.22, 'triangle', 0.06, 0.12);
                break;
            case 'jail':
                duckMusic(0.35, 0.9);
                playToneSfx(220, 0.22, 'sawtooth', 0.055, 0, 145);
                playToneSfx(165, 0.34, 'sawtooth', 0.055, 0.18, 110);
                break;
            case 'win':
                duckMusic(0.3, 1.4);
                [523, 659, 784, 1047, 1319].forEach((f, idx) => playToneSfx(f, 0.32, 'triangle', 0.095, idx * 0.09));
                break;
            case 'chat':
                playToneSfx(660 * jitter(), 0.08, 'sine', 0.055, 0, 880);
                break;
            case 'jutsu_ninja_step':
                scheduleNoise(sfxGain, c.currentTime, 0.065, 3200, 0.045);
                playToneSfx(420 * jitter(), 0.05, 'triangle', 0.04, 0, 680);
                break;
            case 'jutsu_crow':
                scheduleNoise(sfxGain, c.currentTime, 0.14, 1800, 0.055);
                playToneSfx(640 * jitter(), 0.09, 'sawtooth', 0.032, 0.02, 420);
                playToneSfx(580 * jitter(), 0.08, 'sawtooth', 0.025, 0.11, 360);
                break;
            case 'jutsu_raijin':
                playToneSfx(1480, 0.06, 'triangle', 0.075, 0, 2240);
                playToneSfx(880, 0.12, 'sine', 0.065, 0.05, 1760);
                scheduleNoise(sfxGain, c.currentTime + 0.06, 0.08, 4800, 0.055);
                break;
            case 'jutsu_clone':
                scheduleNoise(sfxGain, c.currentTime, 0.18, 950, 0.085);
                playToneSfx(240, 0.09, 'triangle', 0.08, 0, 110);
                playToneSfx(520, 0.11, 'sine', 0.06, 0.08, 780);
                break;
            case 'jutsu_fireball':
                duckMusic(0.5, 0.7);
                scheduleNoise(sfxGain, c.currentTime, 0.42, 680, 0.09);
                playToneSfx(180, 0.34, 'sawtooth', 0.055, 0, 65);
                playToneSfx(320, 0.2, 'triangle', 0.045, 0.05, 110);
                break;
            case 'jutsu_toad':
                duckMusic(0.5, 0.8);
                scheduleNoise(sfxGain, c.currentTime, 0.24, 1050, 0.085);
                playToneSfx(150, 0.18, 'triangle', 0.085, 0.04, 290);
                playToneSfx(210, 0.16, 'sine', 0.075, 0.16, 130);
                break;
            case 'jutsu_rasengan':
                duckMusic(0.45, 0.85);
                scheduleNoise(sfxGain, c.currentTime, 0.48, 2800, 0.065);
                playToneSfx(360, 0.26, 'sine', 0.075, 0, 960);
                playToneSfx(540, 0.28, 'triangle', 0.055, 0.14, 1280);
                break;
            case 'jutsu_chidori':
                duckMusic(0.42, 0.85);
                scheduleNoise(sfxGain, c.currentTime, 0.44, 5200, 0.08);
                for (let i = 0; i < 4; i++) {
                    playToneSfx(900 + Math.random() * 900, 0.07, 'sawtooth', 0.032, i * 0.07, 420 + Math.random() * 400);
                }
                break;
            case 'jutsu_sharingan':
                duckMusic(0.35, 0.9);
                playToneSfx(880, 0.16, 'sine', 0.08, 0, 520);
                playToneSfx(1320, 0.22, 'triangle', 0.065, 0.08, 660);
                playToneSfx(220, 0.35, 'sawtooth', 0.042, 0.05, 165);
                break;
            case 'saiyan_transform':
                duckMusic(0.45, 0.85);
                scheduleNoise(sfxGain, c.currentTime, 0.36, 1400, 0.085);
                playToneSfx(260, 0.3, 'sawtooth', 0.05, 0, 780);
                playToneSfx(520, 0.25, 'triangle', 0.06, 0.12, 1120);
                break;
            case 'saiyan_fly':
                scheduleNoise(sfxGain, c.currentTime, 0.12, 2600, 0.055);
                playToneSfx(320 * jitter(), 0.09, 'sine', 0.045, 0, 620);
                break;
            case 'saiyan_beam':
                duckMusic(0.38, 1.0);
                scheduleNoise(sfxGain, c.currentTime, 0.65, 1900, 0.095);
                playToneSfx(220, 0.26, 'sine', 0.075, 0, 880);
                playToneSfx(440, 0.48, 'sawtooth', 0.048, 0.18, 180);
                break;
            case 'saiyan_genkidama':
                duckMusic(0.32, 1.2);
                playToneSfx(280, 0.55, 'sine', 0.085, 0, 660);
                playToneSfx(420, 0.55, 'triangle', 0.07, 0.1, 990);
                scheduleNoise(sfxGain, c.currentTime + 0.5, 0.45, 920, 0.11);
                break;
            case 'saiyan_dragon_fist':
                duckMusic(0.32, 1.15);
                scheduleNoise(sfxGain, c.currentTime, 0.55, 1100, 0.095);
                playToneSfx(196, 0.32, 'sawtooth', 0.06, 0, 587);
                playToneSfx(392, 0.42, 'triangle', 0.07, 0.16, 1175);
                break;
            case 'saiyan_explosion':
                duckMusic(0.3, 1.1);
                scheduleNoise(sfxGain, c.currentTime, 0.62, 620, 0.12);
                playToneSfx(140, 0.5, 'sawtooth', 0.07, 0, 52);
                break;
            case 'saiyan_sword':
                duckMusic(0.4, 0.95);
                playToneSfx(1180, 0.16, 'triangle', 0.08, 0, 460);
                scheduleNoise(sfxGain, c.currentTime + 0.14, 0.32, 3600, 0.09);
                playToneSfx(520, 0.28, 'sine', 0.065, 0.16, 220);
                break;
            case 'saiyan_makankosappo':
                duckMusic(0.38, 1.0);
                playToneSfx(660, 0.22, 'sawtooth', 0.048, 0, 1480);
                playToneSfx(990, 0.38, 'sine', 0.06, 0.12, 360);
                scheduleNoise(sfxGain, c.currentTime + 0.08, 0.42, 4200, 0.085);
                break;
            default:
                playToneSfx(480 * jitter(), 0.05, 'sine', 0.045);
                break;
        }
    }

    function setSettings(partial) {
        if (!partial) return getSettings();
        if (partial.masterVolume !== undefined) state.masterVolume = clamp01(partial.masterVolume);
        if (partial.musicVolume !== undefined) state.musicVolume = clamp01(partial.musicVolume);
        if (partial.sfxVolume !== undefined) state.sfxVolume = clamp01(partial.sfxVolume);
        if (partial.masterMuted !== undefined) state.masterMuted = !!partial.masterMuted;
        if (partial.musicMuted !== undefined) state.musicMuted = !!partial.musicMuted;
        if (partial.sfxMuted !== undefined) state.sfxMuted = !!partial.sfxMuted;
        saveSettings();
        applyGains();

        if (!state.masterMuted && !state.musicMuted) startMusic();
        else stopMusic();
        return getSettings();
    }

    function getSettings() {
        return {
            ...state,
            trackCount: TRACKS.length,
            isPlaying: isMusicPlaying,
            audioState: ctx ? ctx.state : 'idle'
        };
    }

    function setMusicEnabled(enabled) {
        setSettings({ musicMuted: !enabled });
    }

    function isMusicEnabled() {
        return !state.musicMuted && !state.masterMuted;
    }

    function setSfxMuted(muted) {
        setSettings({ sfxMuted: !!muted });
    }

    // Unlock audio smoothly on first user interaction
    window.addEventListener('pointerdown', () => {
        if (!state.masterMuted && !state.musicMuted && !isMusicPlaying) startMusic();
        else if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => { });
    }, { passive: true });
    window.addEventListener('keydown', () => {
        if (!state.masterMuted && !state.musicMuted && !isMusicPlaying) startMusic();
        else if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => { });
    }, { passive: true });

    return {
        startMusic,
        stopMusic,
        playSfx,
        setSettings,
        getSettings,
        setMusicEnabled,
        isMusicEnabled,
        setSfxMuted
    };
})();
