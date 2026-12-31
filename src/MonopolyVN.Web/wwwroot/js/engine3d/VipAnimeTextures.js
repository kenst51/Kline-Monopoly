import * as THREE from 'three';

/**
 * VipAnimeTextures: generates crisp 512x512 sRGB CanvasTextures for anime faces
 * (expressive eyes with sclera, gradient iris, highlights, brows, whiskers,
 * Sharingan tomoe, Vegeta widow's peak) and character-specific outfits, plus
 * a shared 3-band DataTexture toon gradient map for MeshToonMaterial.
 */
const _faceCache = new Map();
const _outfitCache = new Map();
let _toonGradient = null;

export function getToonGradientMap() {
    if (_toonGradient) return _toonGradient;
    // Crisp 3-step anime cel-shading ramp: shadow -> mid -> lit
    const colors = new Uint8Array([
        118, 118, 132, 255,
        196, 196, 206, 255,
        255, 255, 255, 255
    ]);
    const tex = new THREE.DataTexture(colors, 3, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    _toonGradient = tex;
    return tex;
}

function drawAnimeEye(ctx, cx, cy, opts) {
    const {
        w = 56, h = 44, irisColor = '#2563eb', irisDark = '#1e3a8a',
        sharingan = false, fierce = false, dir = 1
    } = opts;

    ctx.save();
    ctx.translate(cx, cy);

    // Sclera shape
    ctx.beginPath();
    ctx.moveTo(-w * 0.52, fierce ? -h * 0.08 * dir : 0);
    ctx.quadraticCurveTo(0, -h * 0.62, w * 0.52, fierce ? h * 0.08 * dir : -h * 0.05);
    ctx.quadraticCurveTo(0, h * 0.54, -w * 0.52, fierce ? -h * 0.08 * dir : 0);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Clip iris inside sclera
    ctx.save();
    ctx.clip();

    // Soft upper eyelid shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.fillRect(-w, -h, w * 2, h * 0.7);

    // Iris gradient
    const r = h * 0.48;
    const grad = ctx.createRadialGradient(0, 2, r * 0.1, 0, 2, r);
    if (sharingan) {
        grad.addColorStop(0, '#7f1d1d');
        grad.addColorStop(0.58, '#dc2626');
        grad.addColorStop(1, '#450a0a');
    } else {
        grad.addColorStop(0, irisColor);
        grad.addColorStop(0.7, irisColor);
        grad.addColorStop(1, irisDark);
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 2, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    if (sharingan) {
        ctx.strokeStyle = 'rgba(9,9,11,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 2, r * 0.58, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 3; i++) {
            const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
            ctx.fillStyle = '#09090b';
            ctx.beginPath();
            ctx.arc(Math.cos(a) * r * 0.58, 2 + Math.sin(a) * r * 0.58, 3.6, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // Pupil
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(0, 2, r * 0.38, 0, Math.PI * 2);
    ctx.fill();

    // Specular highlights (double anime catchlight)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-r * 0.34, -r * 0.28, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(r * 0.32, r * 0.36, r * 0.13, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Thick anime upper lash line
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-w * 0.56, fierce ? -h * 0.08 * dir : 0);
    ctx.quadraticCurveTo(0, -h * 0.68, w * 0.56, fierce ? h * 0.08 * dir : -h * 0.04);
    ctx.stroke();

    // Lower lash hint
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = 'rgba(15,23,42,0.75)';
    ctx.beginPath();
    ctx.moveTo(-w * 0.36, h * 0.32);
    ctx.quadraticCurveTo(0, h * 0.48, w * 0.36, h * 0.32);
    ctx.stroke();

    ctx.restore();
}

function getEyeSpec(skinId, formId = 'base') {
    const f = (formId || 'base').toLowerCase();
    if (f === 'ssj1' || f === 'ssj2') return { irisColor: '#22d3ee', irisDark: '#0e7490', sharingan: false };
    if (f === 'ssjblue') return { irisColor: '#38bdf8', irisDark: '#0369a1', sharingan: false };
    if (f === 'ssjgod' || f === 'beast') return { irisColor: '#ef4444', irisDark: '#991b1b', sharingan: false };
    if (f === 'ssj_rage') return { irisColor: '#e2e8f0', irisDark: '#94a3b8', sharingan: false };
    if (f === 'ssj4') return { irisColor: '#facc15', irisDark: '#b45309', sharingan: false };

    switch ((skinId || '').toLowerCase()) {
        case 'naruto': return { irisColor: '#3b82f6', irisDark: '#1d4ed8', sharingan: false };
        case 'sasuke': return { irisColor: '#1e293b', irisDark: '#09090b', rightSharingan: true };
        case 'itachi': return { irisColor: '#dc2626', irisDark: '#7f1d1d', sharingan: true };
        case 'minato': return { irisColor: '#0ea5e9', irisDark: '#0369a1', sharingan: false };
        case 'trunks': return { irisColor: '#0284c7', irisDark: '#0c4a6e', sharingan: false };
        default: return { irisColor: '#1f2937', irisDark: '#09090b', sharingan: false };
    }
}

export function getFaceTexture(skinId, formId = 'base') {
    const key = `${(skinId || '').toLowerCase()}_${(formId || 'base').toLowerCase()}`;
    if (_faceCache.has(key)) return _faceCache.get(key);

    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Warm anime skin base with subtle blush
    ctx.fillStyle = '#fde2c4';
    ctx.fillRect(0, 0, size, size);

    // Subtle forehead shadow + warm cheek blush
    const cheekGrad = (x, y) => {
        const g = ctx.createRadialGradient(x, y, 4, x, y, 46);
        g.addColorStop(0, 'rgba(244, 114, 182, 0.28)');
        g.addColorStop(1, 'rgba(244, 114, 182, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, 46, 0, Math.PI * 2);
        ctx.fill();
    };
    cheekGrad(148, 306);
    cheekGrad(364, 306);

    const eyeSpec = getEyeSpec(skinId, formId);
    const id = (skinId || '').toLowerCase();
    const fierce = ['vegeta', 'sasuke', 'itachi', 'trunks'].includes(id) || (formId && formId !== 'base');

    // Brows
    const browColor = formId === 'ssj1' || formId === 'ssj2' || formId === 'ssj_rage' ? '#eab308'
        : formId === 'ssjblue' ? '#0284c7'
        : formId === 'ssjgod' ? '#dc2626'
        : formId === 'beast' ? '#e2e8f0'
        : id === 'naruto' || id === 'minato' ? '#eab308'
        : id === 'trunks' ? '#7c3aed'
        : '#0f172a';

    ctx.strokeStyle = browColor;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    // Left brow
    ctx.beginPath();
    ctx.moveTo(128, fierce ? 200 : 196);
    ctx.quadraticCurveTo(176, fierce ? 190 : 182, 222, fierce ? 216 : 200);
    ctx.stroke();
    // Right brow
    ctx.beginPath();
    ctx.moveTo(384, fierce ? 200 : 196);
    ctx.quadraticCurveTo(336, fierce ? 190 : 182, 290, fierce ? 216 : 200);
    ctx.stroke();

    // Eyes
    drawAnimeEye(ctx, 180, 250, {
        w: 78, h: fierce ? 56 : 64,
        irisColor: eyeSpec.irisColor,
        irisDark: eyeSpec.irisDark,
        sharingan: !!eyeSpec.sharingan,
        fierce,
        dir: 1
    });
    drawAnimeEye(ctx, 332, 250, {
        w: 78, h: fierce ? 56 : 64,
        irisColor: eyeSpec.rightSharingan ? '#dc2626' : eyeSpec.irisColor,
        irisDark: eyeSpec.rightSharingan ? '#7f1d1d' : eyeSpec.irisDark,
        sharingan: !!eyeSpec.sharingan || !!eyeSpec.rightSharingan,
        fierce,
        dir: -1
    });

    // Naruto whisker marks
    if (id === 'naruto') {
        ctx.strokeStyle = '#9a3412';
        ctx.lineWidth = 4;
        for (const row of [-14, 0, 14]) {
            ctx.beginPath();
            ctx.moveTo(110, 304 + row);
            ctx.lineTo(164, 300 + row * 0.7);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(402, 304 + row);
            ctx.lineTo(348, 300 + row * 0.7);
            ctx.stroke();
        }
    }

    // Itachi subtle tear-trough lines
    if (id === 'itachi') {
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(192, 286);
        ctx.lineTo(166, 336);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(320, 286);
        ctx.lineTo(346, 336);
        ctx.stroke();
    }

    // Vegeta widow's peak hairline
    if (id === 'vegeta') {
        ctx.fillStyle = formId === 'ssj1' || formId === 'ssj2' ? '#fde047'
            : formId === 'ssjblue' ? '#38bdf8'
            : formId === 'ssjgod' ? '#ef4444' : '#0f172a';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(512, 0);
        ctx.lineTo(512, 125);
        ctx.lineTo(368, 125);
        ctx.lineTo(256, 178);
        ctx.lineTo(144, 125);
        ctx.lineTo(0, 125);
        ctx.closePath();
        ctx.fill();
    }

    // Nose hint (classic anime wedge shadow)
    ctx.fillStyle = 'rgba(180, 118, 72, 0.45)';
    ctx.beginPath();
    ctx.moveTo(256, 294);
    ctx.lineTo(246, 318);
    ctx.lineTo(260, 322);
    ctx.closePath();
    ctx.fill();

    // Mouth expression
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (id === 'naruto' || id === 'goku' || id === 'minato' || id === 'gohan') {
        ctx.moveTo(214, 360);
        ctx.quadraticCurveTo(256, 386, 298, 360);
    } else if (id === 'vegeta') {
        ctx.moveTo(222, 368);
        ctx.quadraticCurveTo(264, 372, 296, 354);
    } else {
        ctx.moveTo(224, 366);
        ctx.quadraticCurveTo(256, 364, 288, 366);
    }
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    _faceCache.set(key, tex);
    return tex;
}

export function getOutfitTexture(skinId) {
    const id = (skinId || '').toLowerCase();
    if (_outfitCache.has(id)) return _outfitCache.get(id);

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    if (id === 'naruto') {
        ctx.fillStyle = '#f97316';
        ctx.fillRect(0, 0, size, size);
        // Black shoulder band
        ctx.fillStyle = '#111827';
        ctx.fillRect(0, 0, size, 78);
        // Center zipper
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(122, 0, 12, size);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(126, 24, 4, 22);
        // Red Uzumaki swirl crest
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(198, 126, 20, 0, Math.PI * 2);
        ctx.stroke();
    } else if (id === 'sasuke') {
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(0, 0, size, size);
        // V-neck shadow & dark trim
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.moveTo(92, 0);
        ctx.lineTo(128, 92);
        ctx.lineTo(164, 0);
        ctx.closePath();
        ctx.fill();
        // Purple rope sash hint at waist
        ctx.fillStyle = '#7c3aed';
        ctx.fillRect(0, 198, size, 34);
    } else if (id === 'itachi') {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, size, size);
        // Iconic red Akatsuki clouds with crisp white border
        const drawCloud = (x, y, s) => {
            ctx.save();
            ctx.translate(x, y);
            ctx.scale(s, s);
            ctx.fillStyle = '#dc2626';
            ctx.strokeStyle = '#f8fafc';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(-14, 4, 14, 0, Math.PI * 2);
            ctx.arc(4, -6, 17, 0, Math.PI * 2);
            ctx.arc(20, 6, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        };
        drawCloud(72, 110, 0.9);
        drawCloud(186, 170, 0.85);
        // Center crimson line
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(125, 0, 6, size);
    } else if (id === 'minato') {
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(0, 0, size, size);
        // Jonin vest pockets
        ctx.fillStyle = '#172554';
        ctx.fillRect(28, 60, 74, 44);
        ctx.fillRect(154, 60, 74, 44);
        // White front edges & red flame trim preview
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, 26, size);
        ctx.fillRect(size - 26, 0, 26, size);
    } else if (id === 'goku') {
        ctx.fillStyle = '#f97316';
        ctx.fillRect(0, 0, size, size);
        // Cross-over gi lines + blue inner shirt
        ctx.fillStyle = '#1e3a8a';
        ctx.beginPath();
        ctx.moveTo(82, 0);
        ctx.lineTo(128, 86);
        ctx.lineTo(174, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#9a3412';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(78, 0);
        ctx.lineTo(148, 170);
        ctx.stroke();
        // Turtle school emblem
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(178, 112, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('悟', 178, 113);
    } else if (id === 'vegeta') {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, size, size);
        // Gold Saiyan armor abdominal ribs
        ctx.fillStyle = '#d97706';
        ctx.fillRect(62, 134, 132, 96);
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 4;
        for (let y = 158; y <= 214; y += 26) {
            ctx.beginPath();
            ctx.moveTo(64, y);
            ctx.lineTo(192, y);
            ctx.stroke();
        }
        // Chest armor seams
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 5;
        ctx.strokeRect(18, 22, 220, 108);
    } else if (id === 'gohan') {
        ctx.fillStyle = '#6d28d9';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.moveTo(86, 0);
        ctx.lineTo(128, 86);
        ctx.lineTo(170, 0);
        ctx.closePath();
        ctx.fill();
        // Crimson belt sash
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(0, 198, size, 38);
    } else if (id === 'trunks') {
        ctx.fillStyle = '#3b82f6';
        ctx.fillRect(0, 0, size, size);
        // Black inner tank top
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(92, 0, 72, size);
        // Jacket chest pockets
        ctx.strokeStyle = '#1d4ed8';
        ctx.lineWidth = 4;
        ctx.strokeRect(16, 72, 62, 46);
        ctx.strokeRect(178, 72, 62, 46);
        // Diagonal red sword strap
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(30, 0);
        ctx.lineTo(226, 256);
        ctx.stroke();
    } else {
        ctx.fillStyle = '#64748b';
        ctx.fillRect(0, 0, size, size);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    _outfitCache.set(id, tex);
    return tex;
}
