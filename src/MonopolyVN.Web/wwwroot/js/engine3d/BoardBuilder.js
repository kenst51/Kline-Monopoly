import * as THREE from 'three';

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
        ['XUẤT PHÁT', 'Go', 0, '', ''],
        ['Bến Bình Đông', 'Property', 600, 0, ''],
        ['Khí Vận', 'CommunityChest', 0, '', ''],
        ['Chợ Bình Tây', 'Property', 600, 0, 'binh_tay'],
        ['Thuế Thu Nhập', 'Tax', 2000, '', ''],
        ['Bến Xe Miền Tây', 'Transport', 2000, '', ''],
        ['Công Viên Đầm Sen', 'Property', 1000, 1, ''],
        ['Cơ Hội', 'Chance', 0, '', ''],
        ['Suối Tiên', 'Property', 1000, 1, ''],
        ['Phố Vĩnh Khánh', 'Property', 1200, 1, ''],
        ['TRẠI GIAM', 'Jail', 0, '', ''],
        ['Hồ Con Rùa', 'Property', 1400, 2, ''],
        ['Điện Lực EVN', 'Utility', 1500, '', ''],
        ['Phố Bùi Viện', 'Property', 1400, 2, ''],
        ['Chợ Hồ Thị Kỷ', 'Property', 1600, 2, ''],
        ['Bến Xe Miền Đông', 'Transport', 2000, '', ''],
        ['Thảo Cầm Viên', 'Property', 1800, 3, ''],
        ['Khí Vận', 'CommunityChest', 0, '', ''],
        ['Dinh Độc Lập', 'Property', 1800, 3, 'dinh_doc_lap'],
        ['Nhà Thờ Đức Bà', 'Property', 2000, 3, 'nha_tho_duc_ba'],
        ['BÃI ĐẬU XE', 'FreeParking', 0, '', ''],
        ['Phú Mỹ Hưng', 'Property', 2200, 4, ''],
        ['Cơ Hội', 'Chance', 0, '', ''],
        ['Cầu Ánh Sao', 'Property', 2200, 4, 'cau_anh_sao'],
        ['Khu Thảo Điền', 'Property', 2400, 4, ''],
        ['Ga Metro Bến Thành', 'Transport', 2000, '', 'metro_benthanh'],
        ['Bến Bạch Đằng', 'Property', 2600, 5, ''],
        ['Thủ Thiêm', 'Property', 2600, 5, ''],
        ['Cấp Nước SAWACO', 'Utility', 1500, '', ''],
        ['Chợ Bến Thành', 'Property', 2800, 5, 'ben_thanh'],
        ['VÀO TÙ', 'GoToJail', 0, '', ''],
        ['Đường Lê Lợi', 'Property', 3000, 6, ''],
        ['Đường Đồng Khởi', 'Property', 3000, 6, ''],
        ['Khí Vận', 'CommunityChest', 0, '', ''],
        ['Tòa Nhà Bitexco', 'Property', 3200, 6, 'bitexco'],
        ['Sân Bay TSN', 'Transport', 2000, '', 'tsn_airport'],
        ['Cơ Hội', 'Chance', 0, '', ''],
        ['Nguyễn Huệ', 'Property', 3500, 7, ''],
        ['Thuế Tài Sản', 'Tax', 1000, '', ''],
        ['Landmark 81', 'Property', 4000, 7, 'landmark_81']
    ];

    const tiles = [];
    for (let i = 0; i < total; i++) {
        const src = base40[i] || [`Khu Mở Rộng ${i - 39}`, i % 4 === 0 ? 'Chance' : 'Property', 1800 + (i % 5) * 300, i % 8, ''];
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
        this.cardDecks = {};
        this._cardFlyAnims = [];
        this.waterUniforms = null;
        this.boardGroup = null;
        this.currentShape = 'Square';
        this.currentSpan = 28;
        this.diceTrayCenter = new THREE.Vector3(0, 0.78, 1.3);

        this._buildEnvironment();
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
                void main() {
                    float dist = length(vWorldPos.xz);
                    float shore = smoothstep(32.0, 12.0, dist);
                    float ripple = 0.5 + 0.5 * sin(vWorldPos.x * 0.42 + uTime * 1.5 + sin(vWorldPos.z * 0.35 + uTime));
                    float ripple2 = 0.5 + 0.5 * cos(vWorldPos.z * 0.55 - uTime * 1.2 + vWorldPos.x * 0.25);
                    vec3 col = mix(uDeepColor, uShallowColor, shore * 0.65 + ripple * 0.16);
                    float foamRing = smoothstep(0.92, 0.99, sin(dist * 0.55 - uTime * 1.4)) * shore * 0.22;
                    float glint = pow(max(ripple * ripple2, 0.0), 10.0) * 0.38;
                    col = mix(col, uFoamColor, foamRing + glint);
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
            this.boardGroup.traverse((o) => {
                if (o.geometry) o.geometry.dispose();
            });
            this.boardGroup = null;
        }
        this.tileEntries.clear();
        this.lighting.clearEmissives();

        const isNight = theme === 'dark';
        const shape = snapshot.boardShape || 'Square';
        this.currentShape = shape;

        const wUnits = snapshot.boardWidthUnits || 11;
        const hUnits = snapshot.boardHeightUnits || 11;
        const worldW = wUnits * TILE_UNIT;
        const worldH = hUnits * TILE_UNIT;
        this.currentSpan = Math.max(worldW, worldH) + 3.2;

        const group = new THREE.Group();
        group.name = `board_${shape.toLowerCase()}`;

        // 1. Island plinth & seawall foundation
        this._buildIslandPlinth(group, snapshot, shape, worldW, worldH, theme);

        // 2. Center Plaza (medallion, felt dice tray, 2 card decks, mini park trees, streetlamps)
        this._buildCenterPlaza(group, snapshot, theme);

        // 3. Individual 3D Tiles around perimeter / spline
        const tiles = snapshot.tiles || [];
        const mortgageTex = this.tex.getMortgageTexture();
        const woodSideMat = new THREE.MeshStandardMaterial({
            color: isNight ? 0x26324d : 0xdcccb2,
            roughness: 0.72
        });

        for (let i = 0; i < tiles.length; i++) {
            const t = tiles[i];
            const wx = (t.layoutX - wUnits / 2) * TILE_UNIT;
            const wz = (t.layoutY - hUnits / 2) * TILE_UNIT;
            const isCorner = t.type === 'Go' || t.type === 'Jail' || t.type === 'FreeParking' || t.type === 'GoToJail';

            // Unified inward-facing yaw in radians directly from (wx, wz) relative to center (0, 0).
            // Local tile texture top (-Z, color bar) rotates under rotation.y=theta to (-sin(theta), -cos(theta)).
            let faceYaw;
            if (shape === 'Square' || shape === 'Rectangle') {
                if (t.type === 'Go') {
                    faceYaw = 0;
                } else if (t.type === 'Jail') {
                    faceYaw = -Math.PI / 2;
                } else if (t.type === 'FreeParking') {
                    faceYaw = Math.PI;
                } else if (t.type === 'GoToJail') {
                    faceYaw = Math.PI / 2;
                } else {
                    const nx = Math.abs(wx) / Math.max(0.01, worldW);
                    const nz = Math.abs(wz) / Math.max(0.01, worldH);
                    if (nz >= nx) {
                        faceYaw = wz >= 0 ? 0 : Math.PI;
                    } else {
                        faceYaw = wx < 0 ? -Math.PI / 2 : Math.PI / 2;
                    }
                }
            } else {
                faceYaw = Math.atan2(wx, wz);
            }

            const tileW = TILE_UNIT * 0.96;
            const tileD = isCorner ? TILE_UNIT * 0.98 : TILE_UNIT * 1.06;

            const tileRoot = new THREE.Group();
            tileRoot.position.set(wx, 0.44, wz);
            tileRoot.rotation.y = faceYaw;
            tileRoot.userData.tileIndex = t.index;

            const topTex = this.tex.getTileTexture(t, theme);
            const topMat = new THREE.MeshStandardMaterial({
                map: topTex,
                roughness: 0.55,
                metalness: 0.04,
                color: t.isMortgaged ? 0x8b8b8b : 0xffffff
            });

            const baseGeo = new THREE.BoxGeometry(tileW, 0.24, tileD);
            const mats = [woodSideMat, woodSideMat, topMat, woodSideMat, woodSideMat, woodSideMat];
            const baseMesh = new THREE.Mesh(baseGeo, mats);
            baseMesh.castShadow = true;
            baseMesh.receiveShadow = true;
            baseMesh.userData.tileIndex = t.index;
            tileRoot.add(baseMesh);

            // Owner LED frame ring
            const ownerRingMat = new THREE.MeshStandardMaterial({
                color: t.ownerColor || 0xf5a623,
                emissive: t.ownerColor || 0xf5a623,
                emissiveIntensity: t.ownerColor ? 0.45 : 0,
                roughness: 0.35
            });
            if (t.ownerColor) this.lighting.registerEmissive(ownerRingMat, 0.25, 1.35);
            const ownerRing = new THREE.Mesh(new THREE.BoxGeometry(tileW + 0.09, 0.08, tileD + 0.09), ownerRingMat);
            ownerRing.position.y = -0.04;
            ownerRing.visible = !!t.ownerColor;
            tileRoot.add(ownerRing);

            // Potential target pulsing beacon ring (shown during single-die roll)
            const beaconMat = new THREE.MeshBasicMaterial({
                color: 0xffb800,
                transparent: true,
                opacity: 0.85
            });
            const beaconRing = new THREE.Mesh(new THREE.RingGeometry(TILE_UNIT * 0.48, TILE_UNIT * 0.62, 24), beaconMat);
            beaconRing.rotation.x = -Math.PI / 2;
            beaconRing.position.y = 0.16;
            beaconRing.visible = false;
            tileRoot.add(beaconRing);

            // Mortgage stamp plaque
            const stamp = new THREE.Mesh(
                new THREE.PlaneGeometry(TILE_UNIT * 0.72, TILE_UNIT * 0.36),
                new THREE.MeshBasicMaterial({ map: mortgageTex, transparent: true })
            );
            stamp.rotation.x = -Math.PI / 2;
            stamp.rotation.z = -0.2;
            stamp.position.y = 0.15;
            stamp.visible = !!t.isMortgaged;
            tileRoot.add(stamp);

            // Building anchor near top of tile (facing outward edge)
            const buildingAnchor = new THREE.Group();
            buildingAnchor.position.set(0, 0.12, -tileD * 0.26);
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
                baseY: 0.44,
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

            const deck = new THREE.Mesh(
                new THREE.BoxGeometry(worldW + 0.55, 0.18, worldH + 0.55),
                deckMat
            );
            deck.position.y = 0.28;
            deck.receiveShadow = true;
            group.add(deck);
        }
    }

    _buildCenterPlaza(group, snapshot, theme) {
        const isNight = theme === 'dark';
        const cw = Math.max(8, (snapshot.centerBoxWidth || 8) * TILE_UNIT * 0.88);
        const ch = Math.max(8, (snapshot.centerBoxHeight || 8) * TILE_UNIT * 0.88);

        // Plaza floor plate (rotate +PI/2 so CylinderGeometry top cap text sits upright at -Z)
        const plazaFloor = new THREE.Mesh(
            new THREE.CylinderGeometry(Math.min(cw, ch) * 0.48, Math.min(cw, ch) * 0.51, 0.22, 48),
            new THREE.MeshStandardMaterial({
                map: this.tex.getPlazaTexture(theme),
                roughness: 0.6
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
        const rim = new THREE.Mesh(new THREE.TorusGeometry(Math.min(cw, ch) * 0.485, 0.14, 12, 56), rimMat);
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
        group.add(trayBase);

        const trayBorder = new THREE.Mesh(
            new THREE.TorusGeometry(trayRadius, 0.13, 10, 36),
            new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.52 })
        );
        trayBorder.rotation.x = Math.PI / 2;
        trayBorder.position.set(0, 0.66, 1.3);
        trayBorder.castShadow = true;
        group.add(trayBorder);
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

    _addMiniTree(parent, x, z) {
        const tree = new THREE.Group();
        tree.position.set(x, 0.52, z);
        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.17, 0.9, 6),
            new THREE.MeshStandardMaterial({ color: 0x7c4d2b, roughness: 0.85 })
        );
        trunk.position.y = 0.45;
        trunk.castShadow = true;
        tree.add(trunk);

        const crown = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.68, 0),
            new THREE.MeshStandardMaterial({ color: 0x2f9e44, roughness: 0.78 })
        );
        crown.position.y = 1.15;
        crown.castShadow = true;
        tree.add(crown);
        parent.add(tree);
    }

    _addStreetLamp(parent, x, z, glowMat) {
        const lamp = new THREE.Group();
        lamp.position.set(x, 0.52, z);
        const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.08, 2.0, 6),
            new THREE.MeshStandardMaterial({ color: 0x2d3748, metalness: 0.65, roughness: 0.35 })
        );
        pole.position.y = 1.0;
        pole.castShadow = true;
        lamp.add(pole);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), glowMat);
        bulb.position.y = 2.05;
        lamp.add(bulb);
        parent.add(lamp);
    }

    update(elapsed, dt = 0.016) {
        if (this.waterUniforms) {
            this.waterUniforms.uTime.value = elapsed;
        }
        for (let i = 0; i < this.clouds.length; i++) {
            const cl = this.clouds[i];
            cl.mesh.position.x = cl.baseX + Math.sin(elapsed * cl.speed + i * 1.3) * 1.9;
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
        if (this.boardGroup) {
            this.root.remove(this.boardGroup);
            this.boardGroup = null;
        }
        this.scene.remove(this.root);
        this.tileEntries.clear();
    }
}
