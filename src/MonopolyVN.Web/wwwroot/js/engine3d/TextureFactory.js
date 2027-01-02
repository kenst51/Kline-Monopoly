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

    _contrastText(hex) {
        const m = String(hex || '').replace('#', '');
        if (m.length !== 6) return '#ffffff';
        const r = parseInt(m.slice(0, 2), 16);
        const g = parseInt(m.slice(2, 4), 16);
        const b = parseInt(m.slice(4, 6), 16);
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        return lum > 0.62 ? '#0f172a' : '#ffffff';
    }

    _shortName(name, maxLen = 10) {
        const s = String(name || '').trim();
        if (!s) return 'ĐÃ MUA';
        if (s.length <= maxLen) return s;
        return `${s.slice(0, maxLen - 1)}…`;
    }

    _drawOwnerFooter(ctx, tile, w, h, isDark) {
        const ownerColor = tile.ownerColor || '';
        const levels = Number(tile.houses || 0);
        if (!ownerColor) return false;

        // Owner color ribbon replacing the buy price pill
        const padX = 24;
        const boxH = 88;
        const boxY = h - 114;
        ctx.fillStyle = ownerColor;
        ctx.beginPath();
        ctx.roundRect(padX, boxY, w - padX * 2, boxH, 18);
        ctx.fill();
        ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.55)' : 'rgba(15,23,42,0.42)';
        ctx.lineWidth = 5;
        ctx.stroke();

        const fg = this._contrastText(ownerColor);
        ctx.fillStyle = fg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (levels >= 5) {
            ctx.font = '800 32px "Be Vietnam Pro", "Segoe UI", sans-serif';
            ctx.fillText(`♛ ${this._shortName(tile.ownerName, 9)}`, w / 2, boxY + boxH * 0.52);
        } else if (levels > 0) {
            ctx.font = '800 28px "Be Vietnam Pro", "Segoe UI", sans-serif';
            ctx.fillText(this._shortName(tile.ownerName, 11), w / 2, boxY + 28);
            ctx.fillStyle = '#fde047';
            ctx.strokeStyle = 'rgba(0,0,0,0.45)';
            ctx.lineWidth = 3;
            const stars = '★'.repeat(Math.min(4, levels));
            ctx.font = '900 30px "Segoe UI", sans-serif';
            ctx.strokeText(stars, w / 2, boxY + 62);
            ctx.fillText(stars, w / 2, boxY + 62);
        } else {
            ctx.font = '800 36px "Be Vietnam Pro", "Segoe UI", sans-serif';
            ctx.fillText(this._shortName(tile.ownerName, 11), w / 2, boxY + boxH * 0.52);
        }
        return true;
    }

    _drawSpecialIcon(ctx, kind, cx, cy, r) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        if (kind === 'bus') {
            // Saigon Bus icon
            ctx.fillStyle = '#0284c7';
            ctx.beginPath();
            ctx.roundRect(-r * 0.72, -r * 0.42, r * 1.44, r * 0.74, 14);
            ctx.fill();
            ctx.fillStyle = '#e0f2fe';
            for (const wx of [-0.46, -0.06, 0.34]) {
                ctx.fillRect(r * wx, -r * 0.28, r * 0.28, r * 0.28);
            }
            ctx.fillStyle = '#facc15';
            ctx.fillRect(-r * 0.72, r * 0.14, r * 1.44, r * 0.1);
            ctx.fillStyle = '#0f172a';
            for (const lx of [-0.42, 0.42]) {
                ctx.beginPath();
                ctx.arc(r * lx, r * 0.34, r * 0.16, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (kind === 'plane') {
            ctx.fillStyle = '#0369a1';
            ctx.beginPath();
            ctx.moveTo(0, -r * 0.78);
            ctx.lineTo(r * 0.16, -r * 0.18);
            ctx.lineTo(r * 0.78, r * 0.16);
            ctx.lineTo(r * 0.78, r * 0.34);
            ctx.lineTo(r * 0.14, r * 0.16);
            ctx.lineTo(r * 0.1, r * 0.56);
            ctx.lineTo(r * 0.32, r * 0.72);
            ctx.lineTo(r * 0.32, r * 0.84);
            ctx.lineTo(0, r * 0.7);
            ctx.lineTo(-r * 0.32, r * 0.84);
            ctx.lineTo(-r * 0.32, r * 0.72);
            ctx.lineTo(-r * 0.1, r * 0.56);
            ctx.lineTo(-r * 0.14, r * 0.16);
            ctx.lineTo(-r * 0.78, r * 0.34);
            ctx.lineTo(-r * 0.78, r * 0.16);
            ctx.lineTo(-r * 0.16, -r * 0.18);
            ctx.closePath();
            ctx.fill();
        } else if (kind === 'metro') {
            ctx.fillStyle = '#0284c7';
            ctx.beginPath();
            ctx.roundRect(-r * 0.48, -r * 0.62, r * 0.96, r * 1.05, 18);
            ctx.fill();
            ctx.fillStyle = '#e0f2fe';
            ctx.beginPath();
            ctx.roundRect(-r * 0.34, -r * 0.44, r * 0.68, r * 0.42, 10);
            ctx.fill();
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.arc(-r * 0.2, r * 0.2, r * 0.1, 0, Math.PI * 2);
            ctx.arc(r * 0.2, r * 0.2, r * 0.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 8;
            ctx.beginPath();
            ctx.moveTo(-r * 0.26, r * 0.44);
            ctx.lineTo(-r * 0.5, r * 0.74);
            ctx.moveTo(r * 0.26, r * 0.44);
            ctx.lineTo(r * 0.5, r * 0.74);
            ctx.stroke();
        } else if (kind === 'electric') {
            ctx.fillStyle = '#f59e0b';
            ctx.strokeStyle = '#92400e';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.moveTo(r * 0.12, -r * 0.78);
            ctx.lineTo(-r * 0.42, r * 0.08);
            ctx.lineTo(r * 0.02, r * 0.08);
            ctx.lineTo(-r * 0.16, r * 0.78);
            ctx.lineTo(r * 0.46, -r * 0.14);
            ctx.lineTo(r * 0.02, -r * 0.14);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        } else if (kind === 'water') {
            ctx.fillStyle = '#0ea5e9';
            ctx.strokeStyle = '#0369a1';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.moveTo(0, -r * 0.76);
            ctx.bezierCurveTo(r * 0.68, -r * 0.02, r * 0.62, r * 0.76, 0, r * 0.76);
            ctx.bezierCurveTo(-r * 0.62, r * 0.76, -r * 0.68, -r * 0.02, 0, -r * 0.76);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = 'rgba(255,255,255,0.55)';
            ctx.beginPath();
            ctx.ellipse(-r * 0.18, r * 0.22, r * 0.12, r * 0.22, -0.35, 0, Math.PI * 2);
            ctx.fill();
        } else if (kind === 'tax') {
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.roundRect(-r * 0.56, -r * 0.46, r * 1.12, r * 0.92, 12);
            ctx.fill();
            ctx.fillStyle = '#fef2f2';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `900 ${Math.round(r * 0.85)}px "Baloo 2", sans-serif`;
            ctx.fillText('₫', 0, r * 0.04);
        }
        ctx.restore();
    }

    _sceneryLabel(scenery) {
        const map = {
            River: 'VEN SÔNG',
            Market: 'CHỢ',
            Park: 'CÔNG VIÊN',
            Nightlife: 'PHỐ ĐÊM',
            Heritage: 'DI SẢN',
            Suburb: 'BIỆT THỰ',
            Tower: 'CAO ỐC',
            City: 'ĐẠI LỘ'
        };
        return map[scenery] || '';
    }

    _drawSceneryWatermark(ctx, scenery, w, h, isDark) {
        ctx.save();
        ctx.globalAlpha = isDark ? 0.08 : 0.065;
        ctx.strokeStyle = isDark ? '#93c5fd' : '#3d3428';
        ctx.fillStyle = isDark ? '#93c5fd' : '#3d3428';
        ctx.lineWidth = 6;
        const cx = w / 2;
        const cy = 326;
        if (scenery === 'River') {
            for (let row = -1; row <= 1; row++) {
                ctx.beginPath();
                ctx.moveTo(76, cy + row * 38);
                ctx.bezierCurveTo(170, cy + row * 38 - 22, 342, cy + row * 38 + 22, w - 76, cy + row * 38);
                ctx.stroke();
            }
        } else if (scenery === 'Park') {
            ctx.beginPath();
            ctx.arc(cx, cy - 18, 62, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillRect(cx - 10, cy + 28, 20, 56);
        } else if (scenery === 'Tower') {
            ctx.fillRect(cx - 72, cy - 30, 38, 120);
            ctx.fillRect(cx - 22, cy - 88, 44, 178);
            ctx.fillRect(cx + 34, cy - 52, 38, 142);
        } else if (scenery === 'Market') {
            ctx.beginPath();
            ctx.moveTo(cx - 95, cy + 12);
            ctx.lineTo(cx, cy - 68);
            ctx.lineTo(cx + 95, cy + 12);
            ctx.closePath();
            ctx.fill();
            ctx.fillRect(cx - 76, cy + 12, 152, 74);
        } else if (scenery === 'Heritage') {
            ctx.beginPath();
            ctx.arc(cx, cy - 28, 56, Math.PI, 0);
            ctx.fill();
            ctx.fillRect(cx - 72, cy - 28, 144, 114);
        } else if (scenery === 'Nightlife') {
            ctx.beginPath();
            ctx.arc(cx, cy - 12, 78, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, cy - 12, 42, 0, Math.PI * 2);
            ctx.stroke();
        } else if (scenery === 'Suburb') {
            ctx.fillRect(cx - 78, cy - 24, 156, 86);
            ctx.fillRect(cx - 56, cy - 52, 112, 28);
        } else if (scenery === 'City') {
            ctx.strokeRect(cx - 92, cy - 68, 184, 150);
            ctx.beginPath();
            ctx.moveTo(cx, cy - 68);
            ctx.lineTo(cx, cy + 82);
            ctx.stroke();
        }
        ctx.restore();
    }

    getTileTexture(tile, theme = 'light') {
        const isDark = theme === 'dark';
        const ownerKey = tile.ownerColor || '';
        const ownerNameKey = tile.ownerName || '';
        const housesKey = tile.houses || 0;
        const sceneryKey = tile.scenery || '';
        const key = `tile:v4:${tile.index}:${tile.type}:${tile.name}:${tile.price}:${tile.groupColor || ''}:${sceneryKey}:${ownerKey}:${ownerNameKey}:${housesKey}:${isDark ? 'd' : 'l'}`;
        if (this._cache.has(key)) return this._cache.get(key);

        const isCorner = tile.type === 'Go' || tile.type === 'Jail' || tile.type === 'FreeParking' || tile.type === 'GoToJail';
        const w = 512;
        const h = isCorner ? 512 : 640;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');

        // Base cardstock surface — warm ivory in daylight (prevents blown-out glare)
        const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
        if (isDark) {
            bgGrad.addColorStop(0, '#222d47');
            bgGrad.addColorStop(1, '#151d30');
        } else {
            bgGrad.addColorStop(0, '#f4ecdc');
            bgGrad.addColorStop(1, '#e5d8be');
        }
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Crisp double border for strong tile separation
        ctx.strokeStyle = isDark ? 'rgba(245, 166, 35, 0.36)' : 'rgba(72, 52, 28, 0.45)';
        ctx.lineWidth = 10;
        ctx.strokeRect(10, 10, w - 20, h - 20);
        ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 252, 245, 0.65)';
        ctx.lineWidth = 3;
        ctx.strokeRect(20, 20, w - 40, h - 40);

        const textColor = isDark ? '#f8fafc' : '#0f172a';
        const mutedColor = isDark ? '#b8c7e0' : '#3d3428';

        if (isCorner) {
            this._drawCornerTile(ctx, tile, w, h, isDark, textColor);
        } else if (tile.type === 'Property') {
            const barH = 128;
            ctx.fillStyle = tile.groupColor || '#8b5a2b';
            ctx.fillRect(16, 16, w - 32, barH);
            // Raised bevel highlight on top of color bar
            ctx.fillStyle = 'rgba(255,255,255,0.22)';
            ctx.fillRect(16, 16, w - 32, 26);
            ctx.strokeStyle = 'rgba(15,23,42,0.32)';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.moveTo(16, 16 + barH);
            ctx.lineTo(w - 16, 16 + barH);
            ctx.stroke();

            // Category badge on the color strip
            const sLabel = this._sceneryLabel(tile.scenery);
            if (sLabel) {
                ctx.fillStyle = this._contrastText(tile.groupColor || '#8b5a2b');
                ctx.globalAlpha = 0.88;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.font = '800 24px "Be Vietnam Pro", "Segoe UI", sans-serif';
                ctx.fillText(sLabel, w / 2, 118);
                ctx.globalAlpha = 1.0;
            }

            // Subtle thematic background watermark
            this._drawSceneryWatermark(ctx, tile.scenery, w, h, isDark);

            ctx.fillStyle = textColor;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = '800 54px "Be Vietnam Pro", "Segoe UI", sans-serif';
            const lines = this._wrapText(ctx, tile.name, w - 62, 3);
            const startY = 300 - (lines.length - 1) * 32;
            lines.forEach((line, idx) => ctx.fillText(line, w / 2, startY + idx * 62));

            if (tile.district) {
                ctx.fillStyle = mutedColor;
                ctx.font = '700 32px "Be Vietnam Pro", "Segoe UI", sans-serif';
                ctx.fillText(tile.district, w / 2, 466);
            }

            // Owner ribbon + star tier replaces price pill when owned
            if (!this._drawOwnerFooter(ctx, tile, w, h, isDark)) {
                const priceLabel = this._formatPrice(tile.price);
                if (priceLabel) {
                    ctx.fillStyle = isDark ? 'rgba(245, 166, 35, 0.24)' : '#fff8eb';
                    ctx.strokeStyle = isDark ? 'rgba(251, 191, 36, 0.55)' : 'rgba(180, 83, 9, 0.45)';
                    ctx.lineWidth = 4;
                    ctx.beginPath();
                    ctx.roundRect(w / 2 - 150, h - 122, 300, 82, 20);
                    ctx.fill();
                    ctx.stroke();
                    ctx.fillStyle = isDark ? '#fbbf24' : '#92400e';
                    ctx.font = '800 50px "Baloo 2", "Segoe UI", sans-serif';
                    ctx.fillText(priceLabel, w / 2, h - 80);
                }
            }
        } else {
            // Non-property edge tiles (Transport, Utility, Chance, CommunityChest, Tax)
            const accentMap = {
                Transport: '#0369a1',
                Utility: '#b45309',
                Chance: '#ea580c',
                CommunityChest: '#15803d',
                Tax: '#b91c1c'
            };
            const glyphMap = {
                Transport: 'TRẠM',
                Utility: 'TIỆN ÍCH',
                Chance: '?',
                CommunityChest: '★',
                Tax: 'THUẾ'
            };
            const accent = accentMap[tile.type] || '#475569';

            // Top badge ribbon
            ctx.fillStyle = accent;
            ctx.fillRect(16, 16, w - 32, 96);
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.fillRect(16, 16, w - 32, 22);
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = '800 40px "Be Vietnam Pro", "Segoe UI", sans-serif';
            const tag = glyphMap[tile.type] || tile.type;
            if (tile.type === 'Chance' || tile.type === 'CommunityChest') {
                ctx.fillText(tile.type === 'Chance' ? 'CƠ HỘI' : 'KHÍ VẬN', w / 2, 66);
                // Embossed rounded card medallion
                ctx.fillStyle = accent;
                ctx.beginPath();
                ctx.roundRect(w / 2 - 122, 198, 244, 290, 34);
                ctx.fill();
                ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.42)' : '#fffaf0';
                ctx.lineWidth = 10;
                ctx.stroke();
                ctx.fillStyle = '#fffaf0';
                ctx.font = '800 156px "Baloo 2", "Segoe UI", sans-serif';
                ctx.fillText(tag, w / 2, 352);
            } else {
                ctx.fillText(tag, w / 2, 66);
                // Crisp vector illustration icon above name
                const lk = (tile.landmarkKey || '').toLowerCase();
                const lowerName = (tile.name || '').toLowerCase();
                let iconKind = 'tax';
                if (tile.type === 'Transport') {
                    iconKind = lk.includes('tsn') || lowerName.includes('sân bay') ? 'plane'
                        : lk.includes('metro') || lowerName.includes('metro') ? 'metro' : 'bus';
                } else if (tile.type === 'Utility') {
                    iconKind = lowerName.includes('nước') || lowerName.includes('sawaco') ? 'water' : 'electric';
                }
                this._drawSpecialIcon(ctx, iconKind, w / 2, 222, 82);

                ctx.fillStyle = textColor;
                ctx.font = '800 42px "Be Vietnam Pro", "Segoe UI", sans-serif';
                const lines = this._wrapText(ctx, tile.name, w - 58, 2);
                const startY = 398 - (lines.length - 1) * 24;
                lines.forEach((line, idx) => ctx.fillText(line, w / 2, startY + idx * 50));
            }

            if (!this._drawOwnerFooter(ctx, tile, w, h, isDark)) {
                const priceLabel = tile.type === 'Tax'
                    ? ((tile.taxAmount ?? tile.price ?? 1000) === 0 ? '0K' : `-${this._formatPrice(tile.taxAmount ?? tile.price ?? 1000)}`)
                    : this._formatPrice(tile.price);
                if (priceLabel) {
                    ctx.fillStyle = tile.type === 'Tax' ? '#dc2626' : (isDark ? '#fbbf24' : '#0369a1');
                    ctx.font = '800 50px "Baloo 2", "Segoe UI", sans-serif';
                    ctx.fillText(priceLabel, w / 2, h - 82);
                }
            }
        }

        const tex = this._configure(canvas);
        this._cache.set(key, tex);
        return tex;
    }

    _drawCornerTile(ctx, tile, w, h, isDark, textColor) {
        const meta = {
            Go: { color: '#15803d', title: 'XUẤT PHÁT', sub: '+2.000K' },
            Jail: { color: '#c2410c', title: 'TRẠI GIAM', sub: 'THĂM TÙ' },
            FreeParking: { color: '#0369a1', title: 'BÃI ĐẬU XE', sub: 'MIỄN PHÍ' },
            GoToJail: { color: '#b91c1c', title: 'VÀO TÙ', sub: 'ĐI THẲNG' }
        }[tile.type] || { color: '#b45309', title: tile.name, sub: '' };

        ctx.fillStyle = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(255,250,240,0.58)';
        ctx.fillRect(20, 20, w - 40, h - 40);

        // Vector emblem center
        const cx = w / 2;
        const cy = h / 2 - 42;
        ctx.fillStyle = meta.color;
        ctx.beginPath();
        ctx.arc(cx, cy, 118, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 10;
        ctx.stroke();

        ctx.save();
        ctx.translate(cx, cy);
        if (tile.type === 'Go') {
            // Double bold arrow chevron
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 22;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(-48, -36);
            ctx.lineTo(-10, 0);
            ctx.lineTo(-48, 36);
            ctx.moveTo(10, -36);
            ctx.lineTo(48, 0);
            ctx.lineTo(10, 36);
            ctx.stroke();
        } else if (tile.type === 'Jail') {
            // Prison bars + lock
            ctx.strokeStyle = '#fffaf0';
            ctx.lineWidth = 12;
            for (const bx of [-44, -15, 15, 44]) {
                ctx.beginPath();
                ctx.moveTo(bx, -58);
                ctx.lineTo(bx, 58);
                ctx.stroke();
            }
            ctx.strokeRect(-58, -58, 116, 116);
        } else if (tile.type === 'FreeParking') {
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = '900 132px "Baloo 2", sans-serif';
            ctx.fillText('P', 0, 8);
        } else if (tile.type === 'GoToJail') {
            // Police siren dome
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.arc(0, 6, 48, Math.PI, 0);
            ctx.fill();
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.arc(0, 6, 48, Math.PI * 1.5, 0);
            ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(-58, 6, 116, 20);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 8;
            for (const a of [-2.4, -1.57, -0.74]) {
                ctx.beginPath();
                ctx.moveTo(Math.cos(a) * 62, 4 + Math.sin(a) * 62);
                ctx.lineTo(Math.cos(a) * 86, 4 + Math.sin(a) * 86);
                ctx.stroke();
            }
        }
        ctx.restore();

        ctx.fillStyle = textColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 54px "Baloo 2", "Segoe UI", sans-serif';
        ctx.fillText(meta.title, w / 2, h - 126);
        ctx.fillStyle = meta.color;
        ctx.font = '800 38px "Be Vietnam Pro", "Segoe UI", sans-serif';
        ctx.fillText(meta.sub, w / 2, h - 68);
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
