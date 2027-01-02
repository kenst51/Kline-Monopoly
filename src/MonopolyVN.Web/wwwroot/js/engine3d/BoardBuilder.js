import * as THREE from 'three';
import { buildSaigonQuarter } from './SaigonQuarter.js';

/**
 * BoardBuilder: builds the Saigon Diorama Island, animated Saigon River shader,
 * clouds, Center Plaza (Kline Space medallion, felt Dice Arena, 2 card decks,
 * park trees, streetlamps), and 3D tiles for all 4 board shapes:
 * Square, Rectangle, Circle, Winding (plus dynamic 40+4E expansion).
 */
export const TILE_UNIT = 2.4;

export function buildSampleBoardSnapshot(shape = 'Square', playerCount = 4) {
    const extra = Math.max(0, playerCount - 4);
    const total = 40 + extra * 4;
    const side = 11 + extra;

    const palette = [
        { color: '#8d5b3c', district: 'Quận 8' },
        { color: '#38bdf8', district: 'Quận 11' },
        { color: '#ec4899', district: 'Quận 3' },
        { color: '#f97316', district: 'Quận 1' },
        { color: '#ef4444', district: 'Quận 7' },
        { color: '#eab308', district: 'Thủ Đức' },
        { color: '#22c55e', district: 'Quận 1' },
        { color: '#2563eb', district: 'Trung Tâm' }
    ];

    const base40 = [
        ['XUẤT PHÁT', 'Go', 0, '', '', 'Special'],
        ['Bến Bình Đông', 'Property', 600, 0, '', 'River'],
        ['Khí Vận', 'CommunityChest', 0, '', '', 'Special'],
        ['Chợ Bình Tây', 'Property', 600, 0, 'binh_tay', 'Market'],
        ['Thuế Thu Nhập', 'Tax', 2000, '', '', 'Special'],
        ['Bến Xe Miền Tây', 'Transport', 2000, '', 'bx_mientay', 'Transport'],
        ['Công Viên Đầm Sen', 'Property', 1000, 1, '', 'Park'],
        ['Cơ Hội', 'Chance', 0, '', '', 'Special'],
        ['Suối Tiên', 'Property', 1000, 1, '', 'Park'],
        ['Phố Vĩnh Khánh', 'Property', 1200, 1, '', 'Nightlife'],
        ['TRẠI GIAM', 'Jail', 0, '', '', 'Special'],
        ['Hồ Con Rùa', 'Property', 1400, 2, '', 'Heritage'],
        ['Điện Lực EVN', 'Utility', 1500, '', 'evn', 'Utility'],
        ['Phố Bùi Viện', 'Property', 1400, 2, '', 'Nightlife'],
        ['Chợ Hồ Thị Kỷ', 'Property', 1600, 2, '', 'Market'],
        ['Bến Xe Miền Đông', 'Transport', 2000, '', 'bx_miendong', 'Transport'],
        ['Thảo Cầm Viên', 'Property', 1800, 3, '', 'Park'],
        ['Khí Vận', 'CommunityChest', 0, '', '', 'Special'],
        ['Dinh Độc Lập', 'Property', 1800, 3, 'dinh_doc_lap', 'Heritage'],
        ['Nhà Thờ Đức Bà', 'Property', 2000, 3, 'nha_tho_duc_ba', 'Heritage'],
        ['BÃI ĐẬU XE', 'FreeParking', 0, '', '', 'Special'],
        ['Phú Mỹ Hưng', 'Property', 2200, 4, '', 'Suburb'],
        ['Cơ Hội', 'Chance', 0, '', '', 'Special'],
        ['Cầu Ánh Sao', 'Property', 2200, 4, 'cau_anh_sao', 'River'],
        ['Khu Thảo Điền', 'Property', 2400, 4, '', 'Suburb'],
        ['Ga Metro Bến Thành', 'Transport', 2000, '', 'metro_benthanh', 'Transport'],
        ['Bến Bạch Đằng', 'Property', 2600, 5, '', 'River'],
        ['Thủ Thiêm', 'Property', 2600, 5, '', 'Tower'],
        ['Cấp Nước SAWACO', 'Utility', 1500, '', 'sawaco', 'Utility'],
        ['Chợ Bến Thành', 'Property', 2800, 5, 'ben_thanh', 'Market'],
        ['VÀO TÙ', 'GoToJail', 0, '', '', 'Special'],
        ['Đường Lê Lợi', 'Property', 3000, 6, '', 'City'],
        ['Đường Đồng Khởi', 'Property', 3000, 6, '', 'Heritage'],
        ['Khí Vận', 'CommunityChest', 0, '', '', 'Special'],
        ['Tòa Nhà Bitexco', 'Property', 3200, 6, 'bitexco', 'Tower'],
        ['Sân Bay TSN', 'Transport', 2000, '', 'tsn_airport', 'Transport'],
        ['Cơ Hội', 'Chance', 0, '', '', 'Special'],
        ['Nguyễn Huệ', 'Property', 3500, 7, '', 'Nightlife'],
        ['Thuế Tài Sản', 'Tax', 1000, '', '', 'Special'],
        ['Landmark 81', 'Property', 4000, 7, 'landmark_81', 'Tower']
    ];

    const tiles = [];
    for (let i = 0; i < total; i++) {
        const src = base40[i] || [`Khu Mở Rộng ${i - 39}`, i % 4 === 0 ? 'Chance' : 'Property', 1800 + (i % 5) * 300, i % 8, '', 'City'];
        const grp = src[3] !== '' ? palette[src[3]] : null;
        tiles.push({
            index: i,
            name: src[0],
            type: src[1],
            price: src[2],
            taxAmount: src[1] === 'Tax' ? src[2] : 0,
            groupColor: grp ? grp.color : '',
            district: grp ? grp.district : '',
            landmarkKey: src[4] || '',
            scenery: src[5] || 'City',
            houses: 0,
            ownerColor: '',
            isMortgaged: false
        });
    }

    const layout = computeShapeLayout(tiles, shape, side);
    return {
        boardShape: shape,
        boardSideLength: side,
        ...layout,
        tiles
    };
}

function computeShapeLayout(tiles, shape, side) {
    const n = tiles.length;
    let boardWidthUnits = side;
    let boardHeightUnits = side;
    let centerBoxWidth = Math.max(4, side - 2.12);
    let centerBoxHeight = Math.max(4, side - 2.12);

    if (shape === 'Rectangle') {
        const half = n / 2;
        let cols = Math.ceil(half * 0.64) + 1;
        let rows = half - cols + 2;
        while (rows < 6) { cols--; rows++; }
        const bLen = cols - 1;
        const lLen = rows - 1;
        const tLen = cols - 1;
        for (let i = 0; i < n; i++) {
            const t = tiles[i];
            if (i <= bLen) { t.layoutX = cols - 0.5 - i; t.layoutY = rows - 0.5; }
            else if (i <= bLen + lLen) { t.layoutX = 0.5; t.layoutY = rows - 0.5 - (i - bLen); }
            else if (i <= bLen + lLen + tLen) { t.layoutX = 0.5 + (i - bLen - lLen); t.layoutY = 0.5; }
            else { t.layoutX = cols - 0.5; t.layoutY = 0.5 + (i - bLen - lLen - tLen); }
        }
        boardWidthUnits = cols;
        boardHeightUnits = rows;
        centerBoxWidth = Math.max(4.5, cols - 2.12);
        centerBoxHeight = Math.max(3.8, rows - 2.12);
    } else if (shape === 'Circle') {
        const aspect = 1.24;
        const ry = Math.max(5.8, (n * 1.18) / (2 * Math.PI * ((aspect + 1) / 2)));
        const rx = ry * aspect;
        const pad = 0.85;
        boardWidthUnits = rx * 2 + pad * 2;
        boardHeightUnits = ry * 2 + pad * 2;
        const cx = boardWidthUnits / 2;
        const cy = boardHeightUnits / 2;
        for (let i = 0; i < n; i++) {
            const theta = Math.PI * 0.25 + (2 * Math.PI * i) / n;
            tiles[i].layoutX = cx + rx * Math.cos(theta);
            tiles[i].layoutY = cy + ry * Math.sin(theta);
        }
        centerBoxWidth = Math.max(4.8, (rx - 0.95) * 1.32);
        centerBoxHeight = Math.max(4.0, (ry - 0.95) * 1.26);
    } else if (shape === 'Winding') {
        const aspect = 1.18;
        const rBase = Math.max(6.4, (n * 1.22) / (2 * Math.PI * 1.08));
        const amp = Math.min(1.35, rBase * 0.14);
        const samples = 720;
        const sx = new Array(samples + 1);
        const sy = new Array(samples + 1);
        const cumLen = new Array(samples + 1).fill(0);
        for (let s = 0; s <= samples; s++) {
            const th = Math.PI * 0.25 + (2 * Math.PI * s) / samples;
            const r = rBase + amp * Math.cos(4 * th);
            sx[s] = r * aspect * Math.cos(th);
            sy[s] = r * Math.sin(th);
            if (s > 0) cumLen[s] = cumLen[s - 1] + Math.hypot(sx[s] - sx[s - 1], sy[s] - sy[s - 1]);
        }
        const totalLen = cumLen[samples];
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        let ptr = 0;
        for (let i = 0; i < n; i++) {
            const target = (totalLen * i) / n;
            while (ptr < samples - 1 && cumLen[ptr + 1] < target) ptr++;
            const span = Math.max(0.0001, cumLen[ptr + 1] - cumLen[ptr]);
            const u = (target - cumLen[ptr]) / span;
            const px = sx[ptr] + (sx[ptr + 1] - sx[ptr]) * u;
            const py = sy[ptr] + (sy[ptr + 1] - sy[ptr]) * u;
            tiles[i].layoutX = px;
            tiles[i].layoutY = py;
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
        }
        const pad = 1.05;
        boardWidthUnits = (maxX - minX) + pad * 2;
        boardHeightUnits = (maxY - minY) + pad * 2;
        for (let i = 0; i < n; i++) {
            tiles[i].layoutX = tiles[i].layoutX - minX + pad;
            tiles[i].layoutY = tiles[i].layoutY - minY + pad;
        }
        const innerR = rBase - amp - 1.05;
        centerBoxWidth = Math.max(4.8, innerR * aspect * 1.24);
        centerBoxHeight = Math.max(4.0, innerR * 1.22);
    } else {
        const edge = side - 1;
        for (let i = 0; i < n; i++) {
            const t = tiles[i];
            if (i <= edge) { t.layoutX = side - 0.5 - i; t.layoutY = side - 0.5; }
            else if (i <= edge * 2) { t.layoutX = 0.5; t.layoutY = side - 0.5 - (i - edge); }
            else if (i <= edge * 3) { t.layoutX = 0.5 + (i - edge * 2); t.layoutY = 0.5; }
            else { t.layoutX = side - 0.5; t.layoutY = 0.5 + (i - edge * 3); }
        }
    }

    // Orient each tile facing inward toward center (tangent angle)
    const cx = boardWidthUnits / 2;
    const cy = boardHeightUnits / 2;
    for (let i = 0; i < n; i++) {
        const t = tiles[i];
        const dx = cx - t.layoutX;
        const dy = cy - t.layoutY;
        if (shape === 'Square' || shape === 'Rectangle') {
            if (Math.abs(dy) >= Math.abs(dx)) {
                t.facingAngle = dy < 0 ? 0 : 180;
            } else {
                t.facingAngle = dx > 0 ? 90 : -90;
            }
        } else {
            t.facingAngle = (Math.atan2(dx, -dy) * 180) / Math.PI;
        }
    }

    return { boardWidthUnits, boardHeightUnits, centerBoxWidth, centerBoxHeight };
}

export class BoardBuilder {
    constructor(scene, lighting, textureFactory) {
        this.scene = scene;
        this.lighting = lighting;
        this.tex = textureFactory;
        this.root = new THREE.Group();
        this.root.name = 'saigon_diorama_root';
        this.scene.add(this.root);

        this.tileEntries = new Map();
        this.clouds = [];
        this.waterbuses = [];
        this.fountainJets = [];
        this.diceTrayHitMesh = null;
        this.cardDecks = {};
        this._cardFlyAnims = [];
        this.waterUniforms = null;
        this.boardGroup = null;
        this.currentShape = 'Square';
        this.currentSpan = 28;
        this.diceTrayCenter = new THREE.Vector3(0, 0.78, 1.3);

        this._buildEnvironment();
        this._buildWaterbuses();
    }

    _buildEnvironment() {
        // Custom animated Saigon River ShaderMaterial
        this.waterUniforms = {
            uTime: { value: 0 },
            uDeepColor: { value: new THREE.Color(0x137a9c) },
            uShallowColor: { value: new THREE.Color(0x3cbcd9) },
            uFoamColor: { value: new THREE.Color(0xe6faff) },
            uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() }
        };

        const waterMat = new THREE.ShaderMaterial({
            uniforms: this.waterUniforms,
            vertexShader: `
                uniform float uTime;
                varying vec2 vUv;
                varying vec3 vWorldPos;
                void main() {
                    vUv = uv;
                    vec4 wp = modelMatrix * vec4(position, 1.0);
                    float wave = sin(wp.x * 0.14 + uTime * 1.15) * 0.12
                               + cos(wp.z * 0.16 + uTime * 0.92) * 0.10
                               + sin((wp.x + wp.z) * 0.08 + uTime * 0.7) * 0.08;
                    wp.y += wave;
                    vWorldPos = wp.xyz;
                    gl_Position = projectionMatrix * viewMatrix * wp;
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform vec3 uDeepColor;
                uniform vec3 uShallowColor;
                uniform vec3 uFoamColor;
                uniform vec3 uSunDir;
                varying vec2 vUv;
                varying vec3 vWorldPos;

                float hash(vec2 p) {
                    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
                }

                float noise(vec2 p) {
                    vec2 i = floor(p);
                    vec2 f = fract(p);
                    f = f * f * (3.0 - 2.0 * f);
                    return mix(
                        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
                        f.y
                    );
                }

                void main() {
                    vec2 p = vWorldPos.xz;
                    float dist = length(p);
                    float shore = smoothstep(38.0, 14.5, dist);

                    // Layered gentle river swells (no repetitive oval spots)
                    float n1 = noise(p * 0.09 + vec2(uTime * 0.14, -uTime * 0.09));
                    float n2 = noise(p * 0.21 + vec2(-uTime * 0.18, uTime * 0.12));
                    float n3 = noise(p * 0.45 + vec2(uTime * 0.24, uTime * 0.16));
                    float swell = n1 * 0.55 + n2 * 0.30 + n3 * 0.15;

                    vec3 col = mix(uDeepColor, uShallowColor, shore * 0.58 + swell * 0.24);

                    // Delicate shoreline foam ribbon hugging the diorama island
                    float foamBand = smoothstep(23.5, 16.5, dist) * smoothstep(12.0, 16.0, dist);
                    float foamWave = smoothstep(0.60, 0.80, n2 * 0.6 + n3 * 0.4 + 0.15 * sin(dist * 0.8 - uTime * 1.4));
                    float foam = foamBand * foamWave * 0.28;

                    // Crisp, tiny sunlit micro-sparkles
                    float sparkle = smoothstep(0.89, 0.96, n3 * 0.72 + n2 * 0.28) * 0.16;

                    // Subtle distance depth darkening toward the horizon
                    float horizonFade = smoothstep(28.0, 118.0, dist);
                    col = mix(col, uDeepColor * 0.72, horizonFade * 0.55);
                    col = mix(col, uFoamColor, foam + sparkle);
                    gl_FragColor = vec4(col, 1.0);
                }
            `
        });

        const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(290, 290, 48, 48), waterMat);
        waterMesh.rotation.x = -Math.PI / 2;
        waterMesh.position.y = -1.65;
        waterMesh.name = 'saigon_river_water';
        this.root.add(waterMesh);

        // Floating stylized clouds
        const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0 });
        const spots = [
            [-28, 12.5, -24], [27, 13.8, -19],
            [-30, 10.8, 18], [26, 11.8, 22],
            [0, 14.5, -31]
        ];
        for (const [cx, cy, cz] of spots) {
            const c = new THREE.Group();
            const p1 = new THREE.Mesh(new THREE.SphereGeometry(2.0, 12, 10), cloudMat);
            const p2 = new THREE.Mesh(new THREE.SphereGeometry(1.45, 12, 10), cloudMat);
            const p3 = new THREE.Mesh(new THREE.SphereGeometry(1.3, 12, 10), cloudMat);
            p2.position.set(1.7, -0.35, 0.2);
            p3.position.set(-1.6, -0.45, -0.15);
            c.add(p1, p2, p3);
            c.scale.set(1.35, 0.58, 1.0);
            c.position.set(cx, cy, cz);
            this.root.add(c);
            this.clouds.push({ mesh: c, baseX: cx, baseZ: cz, speed: 0.16 + Math.random() * 0.18 });
        }
    }

    setTheme(theme) {
        const isNight = theme === 'dark';
        if (this.waterUniforms) {
            this.waterUniforms.uDeepColor.value.setHex(isNight ? 0x071a33 : 0x137a9c);
            this.waterUniforms.uShallowColor.value.setHex(isNight ? 0x113a63 : 0x3cbcd9);
            this.waterUniforms.uFoamColor.value.setHex(isNight ? 0x7cb9e8 : 0xe6faff);
        }
    }

    buildBoard(snapshot, theme = 'light') {
        if (this.boardGroup) {
            this.root.remove(this.boardGroup);
            this._disposeObjects(this.boardGroup);
            this.boardGroup = null;
        }
        this.tileEntries.clear();
        this.lighting.clearEmissives();
        this.fountainJets = [];
        this.diceTrayHitMesh = null;

        const isNight = theme === 'dark';
        const shape = snapshot.boardShape || 'Square';
        this.currentShape = shape;

        const wUnits = snapshot.boardWidthUnits || 11;
        const hUnits = snapshot.boardHeightUnits || 11;
        const isRectShape = shape === 'Square' || shape === 'Rectangle';

        // Classic Monopoly proportions: tall perimeter tiles framing a tighter plaza
        const edgeDepthRatio = isRectShape ? 1.48 : 1.34;
        const tileDepth = TILE_UNIT * edgeDepthRatio;
        const cornerHalfUnits = edgeDepthRatio * 0.5;
        const edgeSpanX = Math.max(2, wUnits - 2);
        const edgeSpanZ = Math.max(2, hUnits - 2);

        const worldW = isRectShape
            ? edgeSpanX * TILE_UNIT + tileDepth * 2
            : wUnits * TILE_UNIT;
        const worldH = isRectShape
            ? edgeSpanZ * TILE_UNIT + tileDepth * 2
            : hUnits * TILE_UNIT;
        this.currentSpan = Math.max(worldW, worldH) + 3.0;
        this.boardWidth = worldW + 2;
        this.boardHeight = worldH + 2;

        const group = new THREE.Group();
        group.name = `board_${shape.toLowerCase()}`;

        // 1. Island plinth & seawall foundation
        this._buildIslandPlinth(group, snapshot, shape, worldW, worldH, theme);

        // 2. Center Plaza (medallion, felt dice tray, 2 card decks, mini park trees, streetlamps)
        this._buildCenterPlaza(group, snapshot, theme, isRectShape ? edgeSpanX : 0, isRectShape ? edgeSpanZ : 0);

        // 3. Individual 3D Tiles around perimeter / spline
        const tiles = snapshot.tiles || [];
        const mortgageTex = this.tex.getMortgageTexture();
        const woodSideMat = new THREE.MeshStandardMaterial({
            color: isNight ? 0x26324d : 0xcfb998,
            roughness: 0.78
        });

        for (let i = 0; i < tiles.length; i++) {
            const t = tiles[i];
            const isCorner = t.type === 'Go' || t.type === 'Jail' || t.type === 'FreeParking' || t.type === 'GoToJail';

            let wx = (t.layoutX - wUnits / 2) * TILE_UNIT;
            let wz = (t.layoutY - hUnits / 2) * TILE_UNIT;

            // Unified inward-facing yaw in radians directly from (wx, wz) relative to center (0, 0).
            // Local tile texture top (-Z, color bar) rotates under rotation.y=theta to (-sin(theta), -cos(theta)).
            let faceYaw;
            if (isRectShape) {
                const bandOffsetX = (edgeSpanX * 0.5 + cornerHalfUnits) * TILE_UNIT;
                const bandOffsetZ = (edgeSpanZ * 0.5 + cornerHalfUnits) * TILE_UNIT;

                if (t.type === 'Go') {
                    wx = bandOffsetX;
                    wz = bandOffsetZ;
                    faceYaw = 0;
                } else if (t.type === 'Jail') {
                    wx = -bandOffsetX;
                    wz = bandOffsetZ;
                    faceYaw = -Math.PI / 2;
                } else if (t.type === 'FreeParking') {
                    wx = -bandOffsetX;
                    wz = -bandOffsetZ;
                    faceYaw = Math.PI;
                } else if (t.type === 'GoToJail') {
                    wx = bandOffsetX;
                    wz = -bandOffsetZ;
                    faceYaw = Math.PI / 2;
                } else {
                    const nx = Math.abs(t.layoutX - wUnits / 2) / Math.max(0.01, wUnits);
                    const nz = Math.abs(t.layoutY - hUnits / 2) / Math.max(0.01, hUnits);
                    if (nz >= nx) {
                        wz = t.layoutY >= hUnits / 2 ? bandOffsetZ : -bandOffsetZ;
                        faceYaw = wz >= 0 ? 0 : Math.PI;
                    } else {
                        wx = t.layoutX < wUnits / 2 ? -bandOffsetX : bandOffsetX;
                        faceYaw = wx < 0 ? -Math.PI / 2 : Math.PI / 2;
                    }
                }
            } else {
                faceYaw = Math.atan2(wx, wz);
                // Gently push organic ring tiles outward to keep center plaza uncluttered
                const rLen = Math.hypot(wx, wz);
                if (rLen > 0.01) {
                    const push = TILE_UNIT * 0.16;
                    wx += (wx / rLen) * push;
                    wz += (wz / rLen) * push;
                }
            }

            const tileW = isCorner && isRectShape ? tileDepth * 0.985 : TILE_UNIT * 0.965;
            const tileD = tileDepth * 0.985;
            const tileH = 0.30;

            const tileRoot = new THREE.Group();
            tileRoot.position.set(wx, 0.46, wz);
            tileRoot.rotation.y = faceYaw;
            tileRoot.userData.tileIndex = t.index;

            const topTex = this.tex.getTileTexture(t, theme);
            const topMat = new THREE.MeshStandardMaterial({
                map: topTex,
                roughness: 0.84,
                metalness: 0.02,
                color: t.isMortgaged ? 0x8b8b8b : 0xffffff
            });

            const baseGeo = new THREE.BoxGeometry(tileW, tileH, tileD);
            const mats = [woodSideMat, woodSideMat, topMat, woodSideMat, woodSideMat, woodSideMat];
            const baseMesh = new THREE.Mesh(baseGeo, mats);
            baseMesh.castShadow = true;
            baseMesh.receiveShadow = true;
            baseMesh.userData.tileIndex = t.index;
            tileRoot.add(baseMesh);

            // Prominent owner frame collar around owned tiles (ZingPlay/Richup clarity)
            const ownerRingMat = new THREE.MeshStandardMaterial({
                color: t.ownerColor || 0xf5a623,
                emissive: t.ownerColor || 0xf5a623,
                emissiveIntensity: t.ownerColor ? 0.52 : 0,
                roughness: 0.32
            });
            if (t.ownerColor) this.lighting.registerEmissive(ownerRingMat, 0.3, 1.45);
            const ownerRing = new THREE.Mesh(new THREE.BoxGeometry(tileW + 0.14, 0.13, tileD + 0.14), ownerRingMat);
            ownerRing.position.y = -0.055;
            ownerRing.visible = !!t.ownerColor;
            tileRoot.add(ownerRing);

            // Potential target pulsing beacon ring (shown during single-die roll)
            const beaconMat = new THREE.MeshBasicMaterial({
                color: 0xffb800,
                transparent: true,
                opacity: 0.85
            });
            const beaconRing = new THREE.Mesh(new THREE.RingGeometry(TILE_UNIT * 0.48, TILE_UNIT * 0.64, 24), beaconMat);
            beaconRing.rotation.x = -Math.PI / 2;
            beaconRing.position.y = tileH * 0.5 + 0.04;
            beaconRing.visible = false;
            tileRoot.add(beaconRing);

            // Mortgage stamp plaque
            const stamp = new THREE.Mesh(
                new THREE.PlaneGeometry(TILE_UNIT * 0.78, TILE_UNIT * 0.39),
                new THREE.MeshBasicMaterial({ map: mortgageTex, transparent: true })
            );
            stamp.rotation.x = -Math.PI / 2;
            stamp.rotation.z = -0.2;
            stamp.position.y = tileH * 0.5 + 0.03;
            stamp.visible = !!t.isMortgaged;
            tileRoot.add(stamp);

            // Building anchor sits neatly on the top color bar so street names stay unobstructed
            const buildingAnchor = new THREE.Group();
            buildingAnchor.position.set(0, tileH * 0.5, -tileD * 0.38);
            tileRoot.add(buildingAnchor);

            group.add(tileRoot);

            this.tileEntries.set(t.index, {
                index: t.index,
                root: tileRoot,
                baseMesh,
                ownerRing,
                beaconRing,
                mortgageStamp: stamp,
                buildingAnchor,
                baseY: 0.46,
                worldX: wx,
                worldZ: wz,
                faceYaw,
                data: t
            });
        }

        // 4. For Circle & Winding shapes, draw subtle stone road connector loop under tiles
        if (shape === 'Circle' || shape === 'Winding') {
            const pts = tiles.map((t) => new THREE.Vector3(
                (t.layoutX - wUnits / 2) * TILE_UNIT,
                0.34,
                (t.layoutY - hUnits / 2) * TILE_UNIT
            ));
            const curve = new THREE.CatmullRomCurve3(pts, true);
            const roadGeo = new THREE.TubeGeometry(curve, tiles.length * 4, 0.42, 8, true);
            const roadMat = new THREE.MeshStandardMaterial({
                color: isNight ? 0x334155 : 0xcab89d,
                roughness: 0.85
            });
            const road = new THREE.Mesh(roadGeo, roadMat);
            road.scale.y = 0.22;
            road.position.y = 0.27;
            road.receiveShadow = true;
            group.add(road);
        }

        this.boardGroup = group;
        this.root.add(group);
        this.lighting.fitShadowCamera(worldW + 6, worldH + 6);
    }

    _buildIslandPlinth(group, snapshot, shape, worldW, worldH, theme) {
        const isNight = theme === 'dark';
        const woodMat = new THREE.MeshStandardMaterial({
            map: this.tex.getWoodTexture(theme),
            roughness: 0.68,
            metalness: 0.04
        });
        const stoneMat = new THREE.MeshStandardMaterial({
            color: isNight ? 0x24314a : 0xcbbfaa,
            roughness: 0.82
        });
        const deckMat = new THREE.MeshStandardMaterial({
            color: isNight ? 0x1b2438 : 0xf2e7d2,
            roughness: 0.76
        });

        if (shape === 'Circle' || shape === 'Winding') {
            const tiles = snapshot.tiles || [];
            const wUnits = snapshot.boardWidthUnits || 11;
            const hUnits = snapshot.boardHeightUnits || 11;
            const pts2 = tiles.map((t) => new THREE.Vector2(
                (t.layoutX - wUnits / 2) * TILE_UNIT * 1.15,
                -(t.layoutY - hUnits / 2) * TILE_UNIT * 1.15
            ));
            const shape2d = new THREE.Shape(pts2);
            const extGeo = new THREE.ExtrudeGeometry(shape2d, {
                depth: 1.55,
                bevelEnabled: true,
                bevelThickness: 0.28,
                bevelSize: 0.45,
                bevelSegments: 2
            });
            extGeo.rotateX(-Math.PI / 2);
            const island = new THREE.Mesh(extGeo, woodMat);
            // Top surface = -1.52 + 1.55 + 0.28 = +0.31 (cleanly below tiles centered at 0.44)
            island.position.y = -1.52;
            island.castShadow = true;
            island.receiveShadow = true;
            group.add(island);
        } else {
            const pad = 2.1;
            const stoneBase = new THREE.Mesh(
                new THREE.BoxGeometry(worldW + pad + 1.2, 1.35, worldH + pad + 1.2),
                stoneMat
            );
            stoneBase.position.y = -1.25;
            stoneBase.receiveShadow = true;
            group.add(stoneBase);

            const woodFrame = new THREE.Mesh(
                new THREE.BoxGeometry(worldW + pad, 1.15, worldH + pad),
                woodMat
            );
            woodFrame.position.y = -0.3;
            woodFrame.castShadow = true;
            woodFrame.receiveShadow = true;
            group.add(woodFrame);

            // Brushed brass trim framing the walnut tabletop plinth
            const brassMat = new THREE.MeshStandardMaterial({
                color: isNight ? 0xd99b26 : 0xc8963e,
                metalness: 0.72,
                roughness: 0.32
            });
            const trimW = worldW + pad + 0.28;
            const trimH = worldH + pad + 0.28;
            const barT = 0.18;
            const barY = 0.30;
            const northTrim = new THREE.Mesh(new THREE.BoxGeometry(trimW, barT, barT), brassMat);
            northTrim.position.set(0, barY, -(trimH - barT) * 0.5);
            const southTrim = northTrim.clone();
            southTrim.position.z = (trimH - barT) * 0.5;
            const westTrim = new THREE.Mesh(new THREE.BoxGeometry(barT, barT, trimH), brassMat);
            westTrim.position.set(-(trimW - barT) * 0.5, barY, 0);
            const eastTrim = westTrim.clone();
            eastTrim.position.x = (trimW - barT) * 0.5;
            group.add(northTrim, southTrim, westTrim, eastTrim);

            const deck = new THREE.Mesh(
                new THREE.BoxGeometry(worldW + 0.55, 0.18, worldH + 0.55),
                deckMat
            );
            deck.position.y = 0.28;
            deck.receiveShadow = true;
            group.add(deck);

            // Saigon wooden riverfront pier extending from the lower-right seawall
            this._buildSaigonPier(group, worldW * 0.5 + pad * 0.5 + 0.4, worldH * 0.26, isNight);
        }
    }

    _buildCenterPlaza(group, snapshot, theme, edgeSpanX = 0, edgeSpanZ = 0) {
        const isNight = theme === 'dark';
        const cw = edgeSpanX > 0
            ? Math.max(8, edgeSpanX * TILE_UNIT * 0.92)
            : Math.max(8, (snapshot.centerBoxWidth || 8) * TILE_UNIT * 0.78);
        const ch = edgeSpanZ > 0
            ? Math.max(8, edgeSpanZ * TILE_UNIT * 0.92)
            : Math.max(8, (snapshot.centerBoxHeight || 8) * TILE_UNIT * 0.78);
        group.add(buildSaigonQuarter(cw, ch, isNight));

        // Plaza floor plate (rotate +PI/2 so CylinderGeometry top cap text sits upright at -Z)
        const plazaFloor = new THREE.Mesh(
            new THREE.CylinderGeometry(Math.min(cw, ch) * 0.46, Math.min(cw, ch) * 0.49, 0.22, 48),
            new THREE.MeshStandardMaterial({
                map: this.tex.getPlazaTexture(theme),
                roughness: 0.78
            })
        );
        plazaFloor.rotation.y = Math.PI / 2;
        plazaFloor.position.y = 0.41;
        plazaFloor.receiveShadow = true;
        group.add(plazaFloor);

        // Golden Kline rim ring
        const rimMat = new THREE.MeshStandardMaterial({
            color: 0xf5a623,
            emissive: 0xd97706,
            emissiveIntensity: 0.0,
            metalness: 0.72,
            roughness: 0.26
        });
        this.lighting.registerEmissive(rimMat, 0.05, 0.95);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(Math.min(cw, ch) * 0.465, 0.14, 12, 56), rimMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 0.52;
        group.add(rim);

        // Felt-lined Dice Arena tray in center-front
        const trayRadius = Math.min(cw, ch) * 0.23;
        const feltMat = new THREE.MeshStandardMaterial({
            color: isNight ? 0x0d3b36 : 0x166559,
            roughness: 0.92,
            metalness: 0.0
        });
        const trayBase = new THREE.Mesh(new THREE.CylinderGeometry(trayRadius, trayRadius * 1.05, 0.18, 32), feltMat);
        trayBase.position.set(0, 0.57, 1.3);
        trayBase.receiveShadow = true;
        trayBase.userData.interactive = 'diceTray';
        group.add(trayBase);
        this.diceTrayHitMesh = trayBase;

        const trayBorder = new THREE.Mesh(
            new THREE.TorusGeometry(trayRadius, 0.16, 12, 42),
            new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.48 })
        );
        trayBorder.rotation.x = Math.PI / 2;
        trayBorder.position.set(0, 0.67, 1.3);
        trayBorder.castShadow = true;
        group.add(trayBorder);

        // Living Saigon turquoise fountain moat + gentle animated water jets around the Dice Arena
        const moatMat = new THREE.MeshStandardMaterial({
            color: isNight ? 0x0ea5e9 : 0x38bdf8,
            emissive: isNight ? 0x0284c7 : 0x000000,
            emissiveIntensity: isNight ? 0.35 : 0.0,
            roughness: 0.18,
            metalness: 0.12,
            transparent: true,
            opacity: 0.85
        });
        const moat = new THREE.Mesh(new THREE.RingGeometry(trayRadius + 0.16, trayRadius + 0.56, 40), moatMat);
        moat.rotation.x = -Math.PI / 2;
        moat.position.set(0, 0.535, 1.3);
        group.add(moat);

        const stoneRing = new THREE.Mesh(
            new THREE.TorusGeometry(trayRadius + 0.60, 0.095, 10, 46),
            new THREE.MeshStandardMaterial({ color: isNight ? 0x3b4963 : 0xd6ccb8, roughness: 0.78 })
        );
        stoneRing.rotation.x = Math.PI / 2;
        stoneRing.position.set(0, 0.56, 1.3);
        group.add(stoneRing);

        const jetMat = new THREE.MeshStandardMaterial({
            color: 0xe0f7ff,
            emissive: 0x7dd3fc,
            emissiveIntensity: isNight ? 0.45 : 0.1,
            roughness: 0.1,
            transparent: true,
            opacity: 0.82
        });
        const jetRadius = trayRadius + 0.36;
        for (let j = 0; j < 8; j++) {
            const a = (j * Math.PI * 2) / 8;
            const jet = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.46, 8), jetMat);
            jet.position.set(Math.cos(a) * jetRadius, 0.74, 1.3 + Math.sin(a) * jetRadius);
            group.add(jet);
            this.fountainJets.push({ mesh: jet, phase: j * 0.78, baseY: 0.74 });
        }

        // 4 miniature Saigon park benches framing the outer garden ring (kept clear of decks & dice)
        const benchRing = Math.min(cw, ch) * 0.36;
        for (let b = 0; b < 4; b++) {
            const ba = b * (Math.PI / 2) + Math.PI / 4;
            this._addParkBench(group, Math.cos(ba) * benchRing, Math.sin(ba) * benchRing + 0.45, -ba + Math.PI / 2, isNight);
        }

        this.diceTrayCenter.set(0, 0.76, 1.3);

        // Two tilted 3D card decks (Cơ Hội & Khí Vận) positioned neatly clear of the title arc & tray
        const plazaR = Math.min(cw, ch) * 0.48;
        const deckOffsetX = Math.max(trayRadius + 2.3, plazaR * 0.62);
        const deckOffsetZ = Math.min(1.6, plazaR * 0.24);
        this._addCardDeck(group, -deckOffsetX, deckOffsetZ, -0.28, 'chance');
        this._addCardDeck(group, deckOffsetX, deckOffsetZ, 0.28, 'community');

        // Stylized mini park trees & warm night streetlamps around plaza rim
        const lampGlowMat = new THREE.MeshStandardMaterial({
            color: 0xfff7d6,
            emissive: 0xffb84d,
            emissiveIntensity: 0.0,
            roughness: 0.25
        });
        this.lighting.registerEmissive(lampGlowMat, 0.05, 2.2);

        const treeRing = Math.min(cw, ch) * 0.42;
        for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI * 2) / 6 + Math.PI / 6;
            const px = Math.cos(a) * treeRing;
            const pz = Math.sin(a) * treeRing;
            this._addMiniTree(group, px, pz);
            if (i % 2 === 0) {
                this._addStreetLamp(group, Math.cos(a + 0.24) * (treeRing - 0.5), Math.sin(a + 0.24) * (treeRing - 0.5), lampGlowMat);
            }
        }
    }

    _addCardDeck(parent, x, z, rotY, kind) {
        const deck = new THREE.Group();
        deck.position.set(x, 0.52, z);
        deck.rotation.y = rotY;
        const sideMat = new THREE.MeshStandardMaterial({ color: 0xf7f2e7, roughness: 0.75 });
        const topMat = new THREE.MeshStandardMaterial({ map: this.tex.getDeckTopTexture(kind), roughness: 0.45 });
        const block = new THREE.Mesh(
            new THREE.BoxGeometry(2.15, 0.52, 3.1),
            [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
        );
        block.position.y = 0.26;
        block.castShadow = true;
        block.receiveShadow = true;
        deck.add(block);

        // Glowing highlight collar around deck base (flashes during card draw)
        const glowColor = kind === 'chance' ? 0xf97316 : 0x22c55e;
        const glowMat = new THREE.MeshBasicMaterial({
            color: glowColor,
            transparent: true,
            opacity: 0.0
        });
        const collar = new THREE.Mesh(new THREE.RingGeometry(1.55, 2.05, 24), glowMat);
        collar.rotation.x = -Math.PI / 2;
        collar.position.y = 0.04;
        deck.add(collar);

        parent.add(deck);
        this.cardDecks[kind] = { group: deck, topMat, glowMat, x, z, rotY, glowTimer: 0 };
    }

    playCardDrawFx(deckKind = 'chance') {
        const kind = deckKind === 'community' ? 'community' : 'chance';
        const deck = this.cardDecks[kind];
        if (!deck || !this.boardGroup) return;

        deck.glowTimer = 0.95;

        const sideMat = new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.5 });
        const topMat = new THREE.MeshStandardMaterial({ map: this.tex.getDeckTopTexture(kind), roughness: 0.35 });
        const cardMesh = new THREE.Mesh(
            new THREE.BoxGeometry(2.1, 0.08, 3.0),
            [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
        );
        cardMesh.position.set(deck.x, 1.12, deck.z);
        cardMesh.rotation.y = deck.rotY;
        this.boardGroup.add(cardMesh);

        this._cardFlyAnims.push({
            mesh: cardMesh,
            startY: 1.12,
            startRotY: deck.rotY,
            t: 0,
            duration: 0.62
        });
    }

    _addParkBench(parent, x, z, rotY, isNight) {
        const bench = new THREE.Group();
        bench.position.set(x, 0.52, z);
        bench.rotation.y = rotY;
        const woodMat = new THREE.MeshStandardMaterial({ color: isNight ? 0x7a4e2d : 0x9c6234, roughness: 0.72 });
        const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a3342, metalness: 0.58, roughness: 0.4 });
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 0.34), woodMat);
        seat.position.y = 0.24;
        seat.castShadow = true;
        bench.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.26, 0.07), woodMat);
        back.position.set(0, 0.40, -0.14);
        back.rotation.x = -0.14;
        bench.add(back);
        for (const lx of [-0.42, 0.42]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.32), ironMat);
            leg.position.set(lx, 0.12, 0);
            bench.add(leg);
        }
        parent.add(bench);
    }

    _addMiniTree(parent, x, z) {
        const tree = new THREE.Group();
        tree.position.set(x, 0.52, z);

        // Low stone planter collar + grass patch
        const planter = new THREE.Mesh(
            new THREE.CylinderGeometry(0.56, 0.62, 0.14, 12),
            new THREE.MeshStandardMaterial({ color: 0xcbbfaa, roughness: 0.85 })
        );
        planter.position.y = 0.07;
        planter.receiveShadow = true;
        tree.add(planter);

        const soil = new THREE.Mesh(
            new THREE.CylinderGeometry(0.46, 0.48, 0.04, 10),
            new THREE.MeshStandardMaterial({ color: 0x3b6e35, roughness: 0.92 })
        );
        soil.position.y = 0.15;
        tree.add(soil);

        // Tapered tropical trunk
        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.11, 0.19, 1.05, 8),
            new THREE.MeshStandardMaterial({ color: 0x6f4528, roughness: 0.86 })
        );
        trunk.position.y = 0.62;
        trunk.castShadow = true;
        tree.add(trunk);

        // Layered rounded canopy clusters (richer silhouette than single dodecahedron)
        const foliageColors = [0x248232, 0x2f9e44, 0x47b552];
        const puffs = [
            { x: 0.0, y: 1.38, z: 0.0, r: 0.62, c: 0 },
            { x: 0.34, y: 1.24, z: 0.16, r: 0.46, c: 1 },
            { x: -0.32, y: 1.22, z: -0.18, r: 0.44, c: 1 },
            { x: 0.06, y: 1.72, z: -0.05, r: 0.40, c: 2 }
        ];
        for (const pf of puffs) {
            const crown = new THREE.Mesh(
                new THREE.IcosahedronGeometry(pf.r, 1),
                new THREE.MeshStandardMaterial({ color: foliageColors[pf.c], roughness: 0.82 })
            );
            crown.position.set(pf.x, pf.y, pf.z);
            crown.scale.y = 0.88;
            crown.castShadow = true;
            tree.add(crown);
        }
        parent.add(tree);
    }

    _addStreetLamp(parent, x, z, glowMat) {
        const lamp = new THREE.Group();
        lamp.position.set(x, 0.52, z);
        const ironMat = new THREE.MeshStandardMaterial({ color: 0x232d3f, metalness: 0.72, roughness: 0.34 });

        // Cast-iron stepped pedestal base
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.26, 8), ironMat);
        plinth.position.y = 0.13;
        lamp.add(plinth);

        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.095, 2.0, 8), ironMat);
        pole.position.y = 1.22;
        pole.castShadow = true;
        lamp.add(pole);

        // Decorative collar & lantern cap
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.18, 8), ironMat);
        cap.position.y = 2.42;
        lamp.add(cap);

        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), glowMat);
        bulb.position.y = 2.24;
        lamp.add(bulb);

        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), ironMat);
        finial.position.y = 2.54;
        lamp.add(finial);
        parent.add(lamp);
    }

    _buildWaterbuses() {
        const hullMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.36, metalness: 0.12 });
        const cabinMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
        const windowMat = new THREE.MeshStandardMaterial({
            color: 0xfef3c7,
            emissive: 0xffb84d,
            emissiveIntensity: 0.05,
            roughness: 0.2
        });
        this.lighting.registerEmissive(windowMat, 0.05, 2.0);
        const wakeMat = new THREE.MeshBasicMaterial({ color: 0xe6faff, transparent: true, opacity: 0.45 });

        for (let i = 0; i < 2; i++) {
            const boat = new THREE.Group();
            const hull = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 3.1), hullMat);
            hull.position.y = 0.21;
            hull.castShadow = true;
            boat.add(hull);

            const bow = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.95, 4), hullMat);
            bow.rotation.x = Math.PI / 2;
            bow.rotation.z = Math.PI / 4;
            bow.scale.set(1.0, 1.0, 0.56);
            bow.position.set(0, 0.24, 1.92);
            boat.add(bow);

            const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.46, 2.05), cabinMat);
            cabin.position.set(0, 0.62, -0.05);
            cabin.castShadow = true;
            boat.add(cabin);

            const windows = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.20, 1.68), windowMat);
            windows.position.set(0, 0.64, -0.02);
            boat.add(windows);

            const roof = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.1, 2.25), hullMat);
            roof.position.set(0, 0.89, -0.05);
            boat.add(roof);

            const wake = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.8), wakeMat);
            wake.rotation.x = -Math.PI / 2;
            wake.position.set(0, 0.04, -2.95);
            boat.add(wake);

            this.root.add(boat);
            this.waterbuses.push({
                mesh: boat,
                angle: i * Math.PI,
                speed: i === 0 ? 0.14 : -0.11
            });
        }
    }

    _buildSaigonPier(parent, startX, z, isNight) {
        const pier = new THREE.Group();
        pier.position.set(startX, -0.78, z);
        const plankMat = new THREE.MeshStandardMaterial({ color: isNight ? 0x6b4a2e : 0x9c6c3f, roughness: 0.82 });
        const postMat = new THREE.MeshStandardMaterial({ color: isNight ? 0x3b2a1c : 0x5c3a1e, roughness: 0.88 });
        const lampGlowMat = new THREE.MeshStandardMaterial({
            color: 0xfff7d6,
            emissive: 0xffb84d,
            emissiveIntensity: 0.05,
            roughness: 0.25
        });
        this.lighting.registerEmissive(lampGlowMat, 0.05, 2.2);

        const deck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, 1.65), plankMat);
        deck.position.set(1.6, 0.11, 0);
        deck.castShadow = true;
        deck.receiveShadow = true;
        pier.add(deck);

        for (const px of [0.4, 2.1, 3.35]) {
            for (const pz of [-0.72, 0.72]) {
                const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 1.5, 8), postMat);
                post.position.set(px, -0.35, pz);
                pier.add(post);
            }
        }
        // Dock lantern at pier tip
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.25, 6), postMat);
        pole.position.set(3.35, 0.82, 0.72);
        pier.add(pole);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), lampGlowMat);
        bulb.position.set(3.35, 1.5, 0.72);
        pier.add(bulb);

        parent.add(pier);
    }

    update(elapsed, dt = 0.016) {
        if (this.waterUniforms) {
            this.waterUniforms.uTime.value = elapsed;
        }
        for (let i = 0; i < this.clouds.length; i++) {
            const cl = this.clouds[i];
            cl.mesh.position.x = cl.baseX + Math.sin(elapsed * cl.speed + i * 1.3) * 1.9;
        }
        // Smoothly orbit Saigon Waterbuses around the island perimeter
        const orbitR = Math.max(21.5, this.currentSpan * 0.64);
        for (let i = 0; i < this.waterbuses.length; i++) {
            const wb = this.waterbuses[i];
            const ang = wb.angle + elapsed * wb.speed;
            const bx = Math.cos(ang) * orbitR;
            const bz = Math.sin(ang) * orbitR;
            wb.mesh.position.set(bx, -1.56 + Math.sin(elapsed * 2.2 + i * 2.1) * 0.05, bz);
            const tangentAngle = ang + (wb.speed >= 0 ? Math.PI / 2 : -Math.PI / 2);
            wb.mesh.rotation.y = Math.atan2(-Math.sin(tangentAngle), Math.cos(tangentAngle));
        }
        // Gentle animated fountain jets around the Dice Arena
        for (let j = 0; j < this.fountainJets.length; j++) {
            const fj = this.fountainJets[j];
            const wave = 0.5 + 0.5 * Math.sin(elapsed * 4.4 + fj.phase);
            fj.mesh.scale.set(0.85 + wave * 0.25, 0.55 + wave * 0.95, 0.85 + wave * 0.25);
            fj.mesh.position.y = fj.baseY + wave * 0.14;
        }
        for (const deck of Object.values(this.cardDecks)) {
            if (deck.glowTimer > 0) {
                deck.glowTimer = Math.max(0, deck.glowTimer - dt);
                deck.glowMat.opacity = Math.min(0.88, deck.glowTimer * 1.1) * (0.65 + 0.35 * Math.sin(elapsed * 18));
            } else if (deck.glowMat.opacity > 0) {
                deck.glowMat.opacity = 0;
            }
        }
        for (let i = this._cardFlyAnims.length - 1; i >= 0; i--) {
            const a = this._cardFlyAnims[i];
            a.t += dt;
            const p = Math.min(1, a.t / a.duration);
            const ease = 1 - Math.pow(1 - p, 3);
            a.mesh.position.y = a.startY + ease * 6.8;
            a.mesh.rotation.y = a.startRotY + ease * Math.PI * 1.25;
            a.mesh.rotation.x = ease * 0.45;
            const s = 1 + ease * 0.65;
            a.mesh.scale.set(s, s, s);
            if (p >= 1) {
                if (a.mesh.parent) a.mesh.parent.remove(a.mesh);
                a.mesh.geometry.dispose();
                this._cardFlyAnims.splice(i, 1);
            }
        }
    }

    dispose() {
        this._disposeObjects(this.root);
        this.boardGroup = null;
        this.scene.remove(this.root);
        this.tileEntries.clear();
    }

    _disposeObjects(root) {
        const geometries = new Set(), materials = new Set();
        root.traverse(o => {
            if (o.geometry) geometries.add(o.geometry);
            for (const m of (Array.isArray(o.material) ? o.material : [o.material])) if (m) materials.add(m);
            if (o.isInstancedMesh) o.dispose();
        });
        geometries.forEach(g => g.dispose());
        // TextureFactory owns cached maps; only release this builder's materials.
        materials.forEach(m => m.dispose());
    }
}
