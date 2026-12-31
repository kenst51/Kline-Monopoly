import * as THREE from 'three';

/**
 * TextureFactory: generates & caches HiDPI CanvasTextures (SRGBColorSpace)
 * for board tiles, wood plinth, plaza medallion, card decks, and dice faces.
 */
export class TextureFactory {
    constructor(maxAnisotropy = 4) {
        this.maxAnisotropy = Math.min(maxAnisotropy || 4, 8);
        this._cache = new Map();
    }

    _configure(canvas, repeatX = 1, repeatY = 1) {
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = this.maxAnisotropy;
        if (repeatX > 1 || repeatY > 1) {
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(repeatX, repeatY);
        }
        tex.needsUpdate = true;
        return tex;
    }

    _wrapText(ctx, text, maxWidth, maxLines = 3) {
        const words = String(text || '').split(/\s+/).filter(Boolean);
        const lines = [];
        let current = '';
        for (const w of words) {
            const test = current ? `${current} ${w}` : w;
            if (ctx.measureText(test).width <= maxWidth) {
                current = test;
            } else {
                if (current) lines.push(current);
                current = w;
                if (lines.length >= maxLines - 1) break;
            }
        }
        if (current && lines.length < maxLines) lines.push(current);
        return lines;
    }

    _formatPrice(price) {
        if (!price || price <= 0) return '';
        return `${Number(price).toLocaleString('vi-VN')}K`;
    }

    getTileTexture(tile, theme = 'light') {
        const isDark = theme === 'dark';
        const key = `tile:${tile.index}:${tile.type}:${tile.name}:${tile.price}:${tile.groupColor || ''}:${isDark ? 'd' : 'l'}`;
        if (this._cache.has(key)) return this._cache.get(key);

        const isCorner = tile.type === 'Go' || tile.type === 'Jail' || tile.type === 'FreeParking' || tile.type === 'GoToJail';
        const w = 384;
        const h = isCorner ? 384 : 480;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');

        // Base paper/stone surface
        const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
        if (isDark) {
            bgGrad.addColorStop(0, '#1f2940');
            bgGrad.addColorStop(1, '#161e31');
        } else {
            bgGrad.addColorStop(0, '#fffdf7');
            bgGrad.addColorStop(1, '#f3ebd8');
        }
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Subtle inner border
        ctx.strokeStyle = isDark ? 'rgba(245, 166, 35, 0.25)' : 'rgba(120, 92, 54, 0.28)';
        ctx.lineWidth = 8;
        ctx.strokeRect(10, 10, w - 20, h - 20);

        const textColor = isDark ? '#f3f6fc' : '#1f2937';
        const mutedColor = isDark ? '#a9b8d4' : '#5e5548';

        if (isCorner) {
            this._drawCornerTile(ctx, tile, w, h, isDark, textColor);
        } else if (tile.type === 'Property') {
            const barH = 104;
            ctx.fillStyle = tile.groupColor || '#8b5a2b';
            ctx.fillRect(14, 14, w - 28, barH);
            // Subtle highlight stripe on color bar
            ctx.fillStyle = 'rgba(255,255,255,0.2)';
            ctx.fillRect(14, 14, w - 28, 22);
            ctx.strokeStyle = 'rgba(0,0,0,0.18)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(14, 14 + barH);
            ctx.lineTo(w - 14, 14 + barH);
            ctx.stroke();

            ctx.fillStyle = textColor;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = '700 40px "Be Vietnam Pro", "Segoe UI", sans-serif';
            const lines = this._wrapText(ctx, tile.name, w - 52, 3);
            const startY = 230 - (lines.length - 1) * 24;
            lines.forEach((line, idx) => ctx.fillText(line, w / 2, startY + idx * 48));

            if (tile.district) {
                ctx.fillStyle = mutedColor;
                ctx.font = '600 24px "Be Vietnam Pro", "Segoe UI", sans-serif';
                ctx.fillText(tile.district, w / 2, 344);
            }

            // Price pill at bottom
            const priceLabel = this._formatPrice(tile.price);
            if (priceLabel) {
                ctx.fillStyle = isDark ? 'rgba(245, 166, 35, 0.18)' : 'rgba(217, 119, 6, 0.13)';
                ctx.beginPath();
                ctx.roundRect(w / 2 - 110, h - 98, 220, 62, 16);
                ctx.fill();
                ctx.fillStyle = isDark ? '#fbbf24' : '#b45309';
                ctx.font = '800 36px "Baloo 2", "Segoe UI", sans-serif';
                ctx.fillText(priceLabel, w / 2, h - 66);
            }
        } else {
            // Non-property edge tiles (Transport, Utility, Chance, CommunityChest, Tax)
            const accentMap = {
                Transport: '#0284c7',
                Utility: '#d97706',
                Chance: '#ea580c',
                CommunityChest: '#16a34a',
                Tax: '#dc2626'
            };
            const glyphMap = {
                Transport: 'TRẠM',
                Utility: 'TIỆN ÍCH',
                Chance: '?',
                CommunityChest: '★',
                Tax: 'THUẾ'
            };
            const accent = accentMap[tile.type] || '#64748b';

            // Top badge ribbon
            ctx.fillStyle = accent;
            ctx.fillRect(14, 14, w - 28, 74);
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = '800 30px "Be Vietnam Pro", "Segoe UI", sans-serif';
            const tag = glyphMap[tile.type] || tile.type;
            if (tile.type === 'Chance' || tile.type === 'CommunityChest') {
                ctx.fillText(tile.type === 'Chance' ? 'CƠ HỘI' : 'KHÍ VẬN', w / 2, 52);
                ctx.fillStyle = accent;
                ctx.beginPath();
                ctx.arc(w / 2, 225, 84, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#fffaf0';
                ctx.font = '800 104px "Baloo 2", "Segoe UI", sans-serif';
                ctx.fillText(tag, w / 2, 232);
            } else {
                ctx.fillText(tag, w / 2, 52);
                ctx.fillStyle = textColor;
                ctx.font = '700 38px "Be Vietnam Pro", "Segoe UI", sans-serif';
                const lines = this._wrapText(ctx, tile.name, w - 48, 3);
                const startY = 215 - (lines.length - 1) * 24;
                lines.forEach((line, idx) => ctx.fillText(line, w / 2, startY + idx * 48));
            }

            const priceLabel = tile.type === 'Tax'
                ? `-${this._formatPrice(tile.taxAmount || tile.price || 1000)}`
                : this._formatPrice(tile.price);
            if (priceLabel) {
                ctx.fillStyle = tile.type === 'Tax' ? '#dc2626' : (isDark ? '#fbbf24' : '#0369a1');
                ctx.font = '800 38px "Baloo 2", "Segoe UI", sans-serif';
                ctx.fillText(priceLabel, w / 2, h - 66);
            }
        }

        const tex = this._configure(canvas);
        this._cache.set(key, tex);
        return tex;
    }

    _drawCornerTile(ctx, tile, w, h, isDark, textColor) {
        const meta = {
            Go: { color: '#16a34a', title: 'XUẤT PHÁT', sub: '+2.000K', icon: '→' },
            Jail: { color: '#ea580c', title: 'TRẠI GIAM', sub: 'THĂM TÙ', icon: '⊞' },
            FreeParking: { color: '#0284c7', title: 'BÃI ĐẬU XE', sub: 'MIỄN PHÍ', icon: 'P' },
            GoToJail: { color: '#dc2626', title: 'VÀO TÙ', sub: 'ĐI THẲNG', icon: '!' }
        }[tile.type] || { color: '#d97706', title: tile.name, sub: '', icon: '◆' };

        ctx.fillStyle = isDark ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.4)';
        ctx.fillRect(16, 16, w - 32, h - 32);

        ctx.fillStyle = meta.color;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2 - 22, 88, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fffdf7';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 88px "Baloo 2", "Segoe UI", sans-serif';
        ctx.fillText(meta.icon, w / 2, h / 2 - 18);

        ctx.fillStyle = textColor;
        ctx.font = '800 40px "Baloo 2", "Segoe UI", sans-serif';
        ctx.fillText(meta.title, w / 2, h - 98);
        ctx.fillStyle = meta.color;
        ctx.font = '700 28px "Be Vietnam Pro", "Segoe UI", sans-serif';
        ctx.fillText(meta.sub, w / 2, h - 54);
    }

    getWoodTexture(theme = 'light') {
        const key = `wood:${theme}`;
        if (this._cache.has(key)) return this._cache.get(key);

        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');
        const isDark = theme === 'dark';

        ctx.fillStyle = isDark ? '#543b27' : '#b7824f';
        ctx.fillRect(0, 0, 512, 512);

        for (let i = 0; i < 64; i++) {
            const y = i * 8;
            ctx.fillStyle = i % 2 === 0
                ? (isDark ? 'rgba(255, 220, 180, 0.05)' : 'rgba(255, 236, 200, 0.1)')
                : (isDark ? 'rgba(20, 10, 4, 0.16)' : 'rgba(92, 52, 20, 0.11)');
            ctx.fillRect(0, y, 512, 4 + (i % 3));
        }

        const tex = this._configure(canvas, 2, 2);
        this._cache.set(key, tex);
        return tex;
    }

    getPlazaTexture(theme = 'light') {
        const key = `plaza:${theme}`;
        if (this._cache.has(key)) return this._cache.get(key);

        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 1024;
        const ctx = canvas.getContext('2d');
        const isDark = theme === 'dark';

        const rad = ctx.createRadialGradient(512, 512, 60, 512, 512, 512);
        if (isDark) {
            rad.addColorStop(0, '#2a3550');
            rad.addColorStop(1, '#1a2338');
        } else {
            rad.addColorStop(0, '#fffaf0');
            rad.addColorStop(1, '#e8dcc3');
        }
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, 1024, 1024);

        // Radial cobblestone rings
        ctx.strokeStyle = isDark ? 'rgba(245, 166, 35, 0.18)' : 'rgba(138, 102, 50, 0.18)';
        ctx.lineWidth = 4;
        for (const r of [140, 260, 380, 470]) {
            ctx.beginPath();
            ctx.arc(512, 512, r, 0, Math.PI * 2);
            ctx.stroke();
        }

        // Compass ticks
        for (let i = 0; i < 16; i++) {
            const a = (i * Math.PI) / 8;
            ctx.beginPath();
            ctx.moveTo(512 + Math.cos(a) * 140, 512 + Math.sin(a) * 140);
            ctx.lineTo(512 + Math.cos(a) * 470, 512 + Math.sin(a) * 470);
            ctx.stroke();
        }

        // Brand text ring positioned cleanly in the open top arc
        ctx.fillStyle = isDark ? '#f5a623' : '#b45309';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 54px "Baloo 2", "Segoe UI", sans-serif';
        ctx.fillText('KLINE MONOPOLY', 512, 188);
        ctx.font = '600 26px "Be Vietnam Pro", "Segoe UI", sans-serif';
        ctx.fillStyle = isDark ? '#cbd5e1' : '#6b5e4b';
        ctx.fillText('SAIGON DIORAMA EDITION', 512, 240);

        const tex = this._configure(canvas);
        this._cache.set(key, tex);
        return tex;
    }

    getDeckTopTexture(deckKind = 'chance') {
        const key = `deck:${deckKind}`;
        if (this._cache.has(key)) return this._cache.get(key);

        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 384;
        const ctx = canvas.getContext('2d');
        const isChance = deckKind === 'chance';

        ctx.fillStyle = isChance ? '#ea580c' : '#15803d';
        ctx.fillRect(0, 0, 256, 384);
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 10;
        ctx.strokeRect(14, 14, 228, 356);

        ctx.fillStyle = '#fffdf7';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 132px "Baloo 2", "Segoe UI", sans-serif';
        ctx.fillText(isChance ? '?' : '★', 128, 172);
        ctx.font = '800 32px "Be Vietnam Pro", "Segoe UI", sans-serif';
        ctx.fillText(isChance ? 'CƠ HỘI' : 'KHÍ VẬN', 128, 290);

        const tex = this._configure(canvas);
        this._cache.set(key, tex);
        return tex;
    }

    getMortgageTexture() {
        const key = 'mortgage';
        if (this._cache.has(key)) return this._cache.get(key);

        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'rgba(185, 28, 28, 0.92)';
        ctx.fillRect(6, 16, 244, 96);
        ctx.strokeStyle = '#fef2f2';
        ctx.lineWidth = 6;
        ctx.strokeRect(14, 24, 228, 80);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 34px "Be Vietnam Pro", "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('THẾ CHẤP', 128, 66);

        const tex = this._configure(canvas);
        this._cache.set(key, tex);
        return tex;
    }

    getDiceFaceTexture(value) {
        const key = `die:${value}`;
        if (this._cache.has(key)) return this._cache.get(key);

        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#fffaf0';
        ctx.fillRect(0, 0, 256, 256);
        ctx.strokeStyle = '#d6c7a9';
        ctx.lineWidth = 10;
        ctx.strokeRect(8, 8, 240, 240);

        const pips = {
            1: [[128, 128]],
            2: [[72, 72], [184, 184]],
            3: [[72, 72], [128, 128], [184, 184]],
            4: [[72, 72], [184, 72], [72, 184], [184, 184]],
            5: [[72, 72], [184, 72], [128, 128], [72, 184], [184, 184]],
            6: [[72, 64], [184, 64], [72, 128], [184, 128], [72, 192], [184, 192]]
        }[value] || [[128, 128]];

        ctx.fillStyle = value === 1 ? '#dc2626' : '#1e293b';
        for (const [x, y] of pips) {
            ctx.beginPath();
            ctx.arc(x, y, value === 1 ? 26 : 21, 0, Math.PI * 2);
            ctx.fill();
        }

        const tex = this._configure(canvas);
        this._cache.set(key, tex);
        return tex;
    }

    dispose() {
        for (const tex of this._cache.values()) {
            tex.dispose();
        }
        this._cache.clear();
    }
}
