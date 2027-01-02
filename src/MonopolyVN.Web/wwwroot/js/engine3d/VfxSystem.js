import * as THREE from 'three';

/**
 * VfxSystem: lightweight particle bursts (gold build sparks, landing dust),
 * expanding landing rings, pulsing target beacons, tile Raycasting,
 * and 6 VIP Shinobi jutsu 3D effects (Shadow Clone, Fireball, Toad Summon,
 * Rasengan, Chidori, 3D Sharingan) with quality scaling and safe disposal.
 */
export class VfxSystem {
    constructor(scene, camera, domElement, quality = 'high') {
        this.scene = scene;
        this.camera = camera;
        this.domElement = domElement;
        this.quality = quality === 'low' ? 'low' : 'high';

        this.group = new THREE.Group();
        this.group.name = 'vfx_system_group';
        this.scene.add(this.group);

        this._rings = [];
        this._particles = [];
        this._effects = [];
        this._particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);

        // Cached procedural textures for Sharingan & Toad Summoning seal
        this._sharinganTex = this._createSharinganTexture();
        this._summonSealTex = this._createSummonSealTexture();

        // Raycasting state
        this._raycaster = new THREE.Raycaster();
        this._pointer = new THREE.Vector2(-10, -10);
        this._hoveredIndex = -1;
        this._hoveredDiceTray = false;
        this._diceTrayMesh = null;
        this._downPos = { x: 0, y: 0 };
        this._pointers = new Set();
        this._gestureMoved = false;
        this._tileEntries = new Map();
        this._beaconTime = 0;

        this.onTileHovered = null;
        this.onTileClicked = null;
        this.onDiceTrayClicked = null;
        this._bindPointer();
    }

    setQuality(quality) {
        this.quality = quality === 'low' ? 'low' : 'high';
    }

    setTileEntries(tileEntries) {
        this._tileEntries = tileEntries;
        this._hoveredIndex = -1;
    }

    setInteractiveDiceTray(mesh) {
        this._diceTrayMesh = mesh || null;
        this._hoveredDiceTray = false;
    }

    _bindPointer() {
        this._onMove = (e) => {
            if (this.isBlocked?.() || e.pointerType === 'touch') return;
            const rect = this.domElement.getBoundingClientRect();
            this._pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            this._pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            this._checkHover();
        };
        this._onDown = (e) => {
            this._pointers.add(e.pointerId);
            if (this._pointers.size === 1) this._gestureMoved = false;
            else this._gestureMoved = true;
            this._downPos = { x: e.clientX, y: e.clientY };
        };
        this._onUp = (e) => {
            this._pointers.delete(e.pointerId);
            if (this._gestureMoved || this.isBlocked?.()) return;
            const moved = Math.hypot(e.clientX - this._downPos.x, e.clientY - this._downPos.y);
            if (moved > 6) return;
            const rect = this.domElement.getBoundingClientRect();
            this._pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            this._pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            if (this._hitDiceTray()) {
                if (this.onDiceTrayClicked) this.onDiceTrayClicked();
                return;
            }
            const idx = this._pickTileIndex();
            if (idx >= 0 && this.onTileClicked) {
                this.onTileClicked(idx);
            }
        };
        this._onCancel = e => { this._pointers.delete(e.pointerId); this._gestureMoved = true; };

        this._onContextMenu = (e) => {
            e.preventDefault();
        };

        this.domElement.addEventListener('pointermove', this._onMove);
        this.domElement.addEventListener('pointerdown', this._onDown);
        this.domElement.addEventListener('pointerup', this._onUp);
        this.domElement.addEventListener('pointercancel', this._onCancel);
        this.domElement.addEventListener('contextmenu', this._onContextMenu);
    }

    _hitDiceTray() {
        if (!this._diceTrayMesh) return false;
        this._raycaster.setFromCamera(this._pointer, this.camera);
        return this._raycaster.intersectObject(this._diceTrayMesh, false).length > 0;
    }

    _pickTileIndex() {
        if (!this._tileEntries || this._tileEntries.size === 0) return -1;
        const targets = [];
        for (const entry of this._tileEntries.values()) {
            targets.push(entry.baseMesh);
        }
        this._raycaster.setFromCamera(this._pointer, this.camera);
        const hits = this._raycaster.intersectObjects(targets, false);
        if (hits.length > 0 && typeof hits[0].object.userData.tileIndex === 'number') {
            return hits[0].object.userData.tileIndex;
        }
        return -1;
    }

    _checkHover() {
        const hitTray = this._hitDiceTray();
        if (hitTray !== this._hoveredDiceTray) {
            this._hoveredDiceTray = hitTray;
            if (hitTray) {
                this.domElement.style.cursor = 'pointer';
                if (this._hoveredIndex >= 0) {
                    const prev = this._tileEntries.get(this._hoveredIndex);
                    if (prev) prev.root.position.y = prev.baseY;
                    this._hoveredIndex = -1;
                }
                return;
            }
        }
        if (hitTray) return;

        const idx = this._pickTileIndex();
        if (idx === this._hoveredIndex) return;

        if (this._hoveredIndex >= 0) {
            const prev = this._tileEntries.get(this._hoveredIndex);
            if (prev) prev.root.position.y = prev.baseY;
        }

        this._hoveredIndex = idx;
        if (idx >= 0) {
            const cur = this._tileEntries.get(idx);
            if (cur) cur.root.position.y = cur.baseY + 0.14;
            this.domElement.style.cursor = 'pointer';
            window.klineAudio?.playSfx?.('tick');
        } else {
            this.domElement.style.cursor = 'grab';
        }

        if (this.onTileHovered) {
            this.onTileHovered(idx);
        }
    }

    _createSharinganTexture() {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const c = size / 2;

        // Crimson iris
        const grad = ctx.createRadialGradient(c, c, 12, c, c, c - 6);
        grad.addColorStop(0, '#7f1d1d');
        grad.addColorStop(0.55, '#dc2626');
        grad.addColorStop(0.92, '#991b1b');
        grad.addColorStop(1, '#111111');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(c, c, c - 6, 0, Math.PI * 2);
        ctx.fill();

        // Outer black border
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 10;
        ctx.stroke();

        // Inner tomoe ring
        ctx.strokeStyle = 'rgba(10,10,12,0.9)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(c, c, 66, 0, Math.PI * 2);
        ctx.stroke();

        // 3 Tomoe petals
        for (let i = 0; i < 3; i++) {
            const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
            const tx = c + Math.cos(a) * 66;
            const ty = c + Math.sin(a) * 66;
            ctx.save();
            ctx.translate(tx, ty);
            ctx.rotate(a + Math.PI / 2);
            ctx.fillStyle = '#09090b';
            ctx.beginPath();
            ctx.arc(0, 0, 17, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(0, -14);
            ctx.quadraticCurveTo(28, -22, 26, 6);
            ctx.quadraticCurveTo(14, -4, 0, 10);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }

        // Center pupil
        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(c, c, 24, 0, Math.PI * 2);
        ctx.fill();

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    _createSummonSealTexture() {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const c = size / 2;

        ctx.clearRect(0, 0, size, size);
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(c, c, 114, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(c, c, 94, 0, Math.PI * 2);
        ctx.stroke();

        // Radial seal spokes
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 5;
        for (let i = 0; i < 12; i++) {
            const a = (Math.PI * 2 * i) / 12;
            ctx.beginPath();
            ctx.moveTo(c + Math.cos(a) * 38, c + Math.sin(a) * 38);
            ctx.lineTo(c + Math.cos(a) * 90, c + Math.sin(a) * 90);
            ctx.stroke();
        }

        // Stylized glyph dots
        ctx.fillStyle = '#dc2626';
        for (let i = 0; i < 6; i++) {
            const a = (Math.PI * 2 * i) / 6;
            ctx.beginPath();
            ctx.arc(c + Math.cos(a) * 104, c + Math.sin(a) * 104, 6, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(c, c, 36, 0, Math.PI * 2);
        ctx.stroke();

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    _disposeObjectTree(obj) {
        obj.traverse((child) => {
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
                const mats = Array.isArray(child.material) ? child.material : [child.material];
                for (const m of mats) {
                    if (m.map && m.map !== this._sharinganTex && m.map !== this._summonSealTex) {
                        m.map.dispose();
                    }
                    m.dispose();
                }
            }
        });
    }

    spawnLandingRing(pos, colorHex = '#F5A623') {
        const mat = new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.6, 28), mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(pos.x, pos.y + 0.08, pos.z);
        this.group.add(mesh);
        this._rings.push({ mesh, t: 0, duration: 0.55 });
    }

    spawnBurst(pos, colorHex = '#FFB800', count = 12) {
        const scaledCount = this.quality === 'low' ? Math.max(2, Math.floor(count * 0.45)) : count;
        const mat = new THREE.MeshBasicMaterial({ color: colorHex });
        for (let i = 0; i < scaledCount; i++) {
            const mesh = new THREE.Mesh(this._particleGeo, mat);
            mesh.position.set(pos.x, pos.y + 0.35, pos.z);
            const a = (Math.PI * 2 * i) / scaledCount + Math.random() * 0.4;
            const speed = 1.6 + Math.random() * 2.2;
            const vel = new THREE.Vector3(Math.cos(a) * speed, 2.4 + Math.random() * 2.0, Math.sin(a) * speed);
            this.group.add(mesh);
            this._particles.push({ mesh, vel, t: 0, duration: 0.65 + Math.random() * 0.25 });
        }
    }

    // 1. Naruto Income: Shadow Clone (Ảnh Phân Thân)
    spawnShadowClone(pos, colorHex = '#F97316') {
        const container = new THREE.Group();
        container.position.set(pos.x, pos.y, pos.z);
        this.group.add(container);

        const puffs = [];
        const clones = [];
        const puffCount = this.quality === 'low' ? 6 : 10;

        for (const side of [-1, 1]) {
            const cx = side * 0.78;
            // Smoke puff cluster
            for (let i = 0; i < puffCount / 2; i++) {
                const puff = new THREE.Mesh(
                    new THREE.SphereGeometry(0.18 + Math.random() * 0.14, 10, 8),
                    new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.9 })
                );
                puff.position.set(cx + (Math.random() - 0.5) * 0.35, 0.45 + Math.random() * 0.45, (Math.random() - 0.5) * 0.35);
                container.add(puff);
                puffs.push({ mesh: puff, velY: 0.4 + Math.random() * 0.7 });
            }

            // Mini Humanoid Naruto Clone (2 legs, torso, 2 cheering arms, spiky hair)
            const clone = new THREE.Group();
            const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, transparent: true, opacity: 0.95 });
            const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, transparent: true, opacity: 0.95 });
            const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde2c4, transparent: true, opacity: 0.95 });
            const hairMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, transparent: true, opacity: 0.95 });

            for (const lx of [-0.075, 0.075]) {
                const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.3, 8), orangeMat);
                leg.position.set(lx, 0.16, 0);
                clone.add(leg);
                const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.05, 0.13), darkMat);
                shoe.position.set(lx, 0.025, 0.02);
                clone.add(shoe);
            }

            const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.145, 0.34, 10), orangeMat);
            body.position.y = 0.46;
            clone.add(body);

            const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.13, 0.1, 10), darkMat);
            collar.position.y = 0.62;
            clone.add(collar);

            for (const ax of [-1, 1]) {
                const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.26, 8), orangeMat);
                arm.position.set(ax * 0.18, 0.64, 0);
                arm.rotation.z = ax * -0.58; // Arms raised joyfully cheering!
                clone.add(arm);
                const hand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), skinMat);
                hand.position.set(ax * 0.255, 0.745, 0);
                clone.add(hand);
            }

            const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 10, 8), skinMat);
            head.position.y = 0.84;
            clone.add(head);

            const band = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.178, 0.058, 12), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, transparent: true, opacity: 0.95 }));
            band.position.y = 0.9;
            clone.add(band);

            const hair = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.19, 7), hairMat);
            hair.position.y = 1.02;
            clone.add(hair);

            clone.position.set(cx, 0, side * 0.08);
            clone.scale.setScalar(0.01);
            container.add(clone);
            clones.push({ mesh: clone, phase: side > 0 ? 0 : 1.2 });
        }

        this.spawnBurst(pos, colorHex, 8);
        this._effects.push({
            container,
            t: 0,
            duration: 0.92,
            update: (p, dt) => {
                for (const pf of puffs) {
                    pf.mesh.position.y += pf.velY * dt;
                    const s = p < 0.3 ? (1 + p * 3.2) : Math.max(0.1, 1.9 - p * 1.6);
                    pf.mesh.scale.setScalar(s);
                    pf.mesh.material.opacity = Math.max(0, 0.9 * (1 - p * 1.15));
                }
                for (const cl of clones) {
                    const vis = p < 0.16 ? (p / 0.16) : p > 0.78 ? ((1 - p) / 0.22) : 1;
                    cl.mesh.scale.setScalar(Math.max(0.01, vis));
                    cl.mesh.position.y = Math.abs(Math.sin(p * Math.PI * 3 + cl.phase)) * 0.36;
                    cl.mesh.rotation.y += dt * 2.5;
                }
            }
        });
    }

    // 2. Sasuke & Itachi Income: Fireball (Hỏa Độn)
    spawnFireball(pos) {
        const container = new THREE.Group();
        container.position.set(pos.x, pos.y + 0.5, pos.z);
        this.group.add(container);

        const core = new THREE.Mesh(
            new THREE.SphereGeometry(0.46, 14, 12),
            new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending })
        );
        container.add(core);

        const shell = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.66, 1),
            new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, wireframe: false })
        );
        container.add(shell);

        const outer = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.86, 0),
            new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending })
        );
        container.add(outer);

        const wave = new THREE.Mesh(
            new THREE.RingGeometry(0.55, 0.78, 28),
            new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
        );
        wave.rotation.x = -Math.PI / 2;
        wave.position.y = -0.38;
        container.add(wave);

        this.spawnBurst(pos, '#F97316', 12);
        this._effects.push({
            container,
            t: 0,
            duration: 0.86,
            update: (p, dt) => {
                const grow = p < 0.35 ? (0.4 + (p / 0.35) * 1.15) : (1.55 - ((p - 0.35) / 0.65) * 0.4);
                core.scale.setScalar(grow * 0.85);
                shell.scale.setScalar(grow);
                outer.scale.setScalar(grow * 1.12);
                shell.rotation.y += dt * 7;
                shell.rotation.x += dt * 4;
                outer.rotation.y -= dt * 5;
                container.position.y = pos.y + 0.55 + p * 0.9;

                const fade = Math.max(0, 1 - Math.pow(p, 1.5));
                core.material.opacity = 0.95 * fade;
                shell.material.opacity = 0.75 * fade;
                outer.material.opacity = 0.48 * fade;

                const ws = 1 + p * 2.5;
                wave.scale.set(ws, ws, 1);
                wave.material.opacity = 0.8 * (1 - p);
            }
        });
    }

    // 3. Minato Income: Toad Summon (Triệu Hồi Cóc)
    spawnToadSummon(pos) {
        const container = new THREE.Group();
        container.position.set(pos.x, pos.y, pos.z);
        this.group.add(container);

        // Summoning seal circle on ground
        const seal = new THREE.Mesh(
            new THREE.PlaneGeometry(2.1, 2.1),
            new THREE.MeshBasicMaterial({ map: this._summonSealTex, transparent: true, opacity: 0.95, side: THREE.DoubleSide })
        );
        seal.rotation.x = -Math.PI / 2;
        seal.position.y = 0.08;
        container.add(seal);

        // Stylized Toad (Gamabunta chibi tribute)
        const toad = new THREE.Group();
        const body = new THREE.Mesh(
            new THREE.SphereGeometry(0.4, 14, 10),
            new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.55 })
        );
        body.scale.set(1.22, 0.85, 1.1);
        body.position.y = 0.36;
        toad.add(body);

        const belly = new THREE.Mesh(
            new THREE.SphereGeometry(0.32, 12, 8),
            new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.65 })
        );
        belly.scale.set(1.05, 0.72, 0.75);
        belly.position.set(0, 0.3, 0.24);
        toad.add(belly);

        // Blue vest collar
        const vest = new THREE.Mesh(
            new THREE.TorusGeometry(0.36, 0.08, 6, 14),
            new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.6 })
        );
        vest.rotation.x = Math.PI / 2;
        vest.position.y = 0.42;
        toad.add(vest);

        // Yellow eyes
        const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
        for (const sx of [-0.18, 0.18]) {
            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), eyeMat);
            eye.position.set(sx, 0.66, 0.26);
            toad.add(eye);
        }

        toad.position.set(0.62, 0, -0.18);
        toad.scale.setScalar(0.01);
        container.add(toad);

        // Smoke burst puffs
        const puffCount = this.quality === 'low' ? 4 : 8;
        const puffs = [];
        for (let i = 0; i < puffCount; i++) {
            const a = (Math.PI * 2 * i) / puffCount;
            const pf = new THREE.Mesh(
                new THREE.SphereGeometry(0.24 + Math.random() * 0.12, 8, 8),
                new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.9 })
            );
            pf.position.set(0.62 + Math.cos(a) * 0.28, 0.35, -0.18 + Math.sin(a) * 0.28);
            container.add(pf);
            puffs.push(pf);
        }

        this.spawnBurst(pos, '#FACC15', 10);
        this._effects.push({
            container,
            t: 0,
            duration: 0.98,
            update: (p, dt) => {
                seal.rotation.z += dt * 3.8;
                const sealScale = p < 0.2 ? (p / 0.2) : (1 + (p - 0.2) * 0.25);
                seal.scale.set(sealScale, sealScale, 1);
                seal.material.opacity = p < 0.72 ? 0.92 : Math.max(0, ((1 - p) / 0.28) * 0.92);

                const tv = p < 0.22 ? (p / 0.22) : p > 0.76 ? ((1 - p) / 0.24) : 1;
                toad.scale.setScalar(Math.max(0.01, tv));
                toad.position.y = Math.sin(p * Math.PI * 2) * 0.28 * (1 - p);

                for (const pf of puffs) {
                    pf.position.y += dt * 0.75;
                    const ps = 0.8 + p * 1.4;
                    pf.scale.setScalar(ps);
                    pf.material.opacity = Math.max(0, 0.85 * (1 - p * 1.25));
                }
            }
        });
    }

    // 4. Naruto & Minato Card Tile: Rasengan
    spawnRasengan(pos) {
        const container = new THREE.Group();
        container.position.set(pos.x, pos.y + 0.95, pos.z);
        this.group.add(container);

        const core = new THREE.Mesh(
            new THREE.SphereGeometry(0.42, 16, 14),
            new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending })
        );
        container.add(core);

        const shell = new THREE.Mesh(
            new THREE.SphereGeometry(0.62, 16, 14),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending })
        );
        container.add(shell);

        const rings = [];
        for (let i = 0; i < 3; i++) {
            const ring = new THREE.Mesh(
                new THREE.TorusGeometry(0.72 + i * 0.08, 0.045, 8, 28),
                new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending })
            );
            ring.rotation.set(i * 1.05, i * 0.85, 0);
            container.add(ring);
            rings.push(ring);
        }

        const wave = new THREE.Mesh(
            new THREE.RingGeometry(0.45, 0.68, 32),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
        );
        wave.rotation.x = -Math.PI / 2;
        wave.position.y = -0.82;
        container.add(wave);

        this.spawnBurst(pos, '#38BDF8', 14);
        this._effects.push({
            container,
            t: 0,
            duration: 0.95,
            update: (p, dt) => {
                const s = p < 0.28 ? (0.25 + (p / 0.28) * 1.0) : p < 0.72 ? (1.25 + Math.sin(p * 30) * 0.08) : (1.25 + (p - 0.72) * 1.4);
                core.scale.setScalar(s);
                shell.scale.setScalar(s);
                rings.forEach((r, idx) => {
                    r.rotation.x += dt * (11 + idx * 4);
                    r.rotation.y += dt * (9 + idx * 3);
                    r.scale.setScalar(s);
                    r.material.opacity = Math.max(0, 0.88 * (1 - Math.max(0, p - 0.5) * 2));
                });

                const fade = p < 0.65 ? 1 : Math.max(0, (1 - p) / 0.35);
                core.material.opacity = 0.96 * fade;
                shell.material.opacity = 0.58 * fade;

                const ws = 1 + p * 3.0;
                wave.scale.set(ws, ws, 1);
                wave.material.opacity = Math.max(0, 0.9 * (1 - p));
            }
        });
    }

    // 5. Sasuke Card Tile: Chidori
    spawnChidori(pos) {
        const container = new THREE.Group();
        container.position.set(pos.x, pos.y + 0.88, pos.z);
        this.group.add(container);

        const core = new THREE.Mesh(
            new THREE.SphereGeometry(0.36, 12, 10),
            new THREE.MeshBasicMaterial({ color: 0xf0f9ff, transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending })
        );
        container.add(core);

        const aura = new THREE.Mesh(
            new THREE.SphereGeometry(0.58, 12, 10),
            new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending })
        );
        container.add(aura);

        const boltCount = this.quality === 'low' ? 6 : 10;
        const bolts = [];
        for (let i = 0; i < boltCount; i++) {
            const pts = [];
            for (let s = 0; s < 5; s++) {
                pts.push(new THREE.Vector3(0, 0, 0));
            }
            const geo = new THREE.BufferGeometry().setFromPoints(pts);
            const mat = new THREE.LineBasicMaterial({ color: i % 2 === 0 ? 0xe0f2fe : 0x60a5fa, transparent: true, opacity: 0.95 });
            const line = new THREE.Line(geo, mat);
            container.add(line);
            bolts.push({ line, angle: (Math.PI * 2 * i) / boltCount });
        }

        const updateBolts = () => {
            for (const b of bolts) {
                const posArr = b.line.geometry.attributes.position.array;
                const baseAngle = b.angle + (Math.random() - 0.5) * 0.6;
                const reach = 0.85 + Math.random() * 0.75;
                for (let s = 0; s < 5; s++) {
                    const f = s / 4;
                    const jitter = s === 0 ? 0 : (Math.random() - 0.5) * 0.42;
                    posArr[s * 3] = Math.cos(baseAngle) * reach * f + jitter;
                    posArr[s * 3 + 1] = (Math.random() - 0.5) * 0.65 * f;
                    posArr[s * 3 + 2] = Math.sin(baseAngle) * reach * f + jitter;
                }
                b.line.geometry.attributes.position.needsUpdate = true;
            }
        };
        updateBolts();

        this.spawnBurst(pos, '#60A5FA', 14);
        this._effects.push({
            container,
            t: 0,
            duration: 0.92,
            update: (p) => {
                updateBolts();
                const flicker = 0.82 + Math.random() * 0.42;
                const fade = p < 0.72 ? 1 : Math.max(0, (1 - p) / 0.28);
                core.scale.setScalar(flicker);
                aura.scale.setScalar(flicker * 1.15);
                core.material.opacity = 0.95 * fade;
                aura.material.opacity = 0.52 * fade;
                for (const b of bolts) {
                    b.line.material.opacity = (0.75 + Math.random() * 0.25) * fade;
                }
            }
        });
    }

    // 6. Itachi Card Tile: 3D Sharingan disc & genjutsu waves
    spawnSharingan3D(pos) {
        const container = new THREE.Group();
        container.position.set(pos.x, pos.y + 1.55, pos.z);
        this.group.add(container);

        const disc = new THREE.Mesh(
            new THREE.CircleGeometry(0.95, 32),
            new THREE.MeshBasicMaterial({ map: this._sharinganTex, transparent: true, opacity: 0.96, side: THREE.DoubleSide })
        );
        disc.rotation.x = -Math.PI / 6;
        container.add(disc);

        const waveA = new THREE.Mesh(
            new THREE.RingGeometry(0.55, 0.78, 32),
            new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
        );
        waveA.rotation.x = -Math.PI / 2;
        waveA.position.y = -1.42;
        container.add(waveA);

        const waveB = new THREE.Mesh(
            new THREE.RingGeometry(0.35, 0.5, 32),
            new THREE.MeshBasicMaterial({ color: 0x09090b, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
        );
        waveB.rotation.x = -Math.PI / 2;
        waveB.position.y = -1.4;
        container.add(waveB);

        this.spawnBurst(pos, '#DC2626', 12);
        this._effects.push({
            container,
            t: 0,
            duration: 0.95,
            update: (p, dt) => {
                disc.rotation.z -= dt * (6.5 + (1 - p) * 7.5);
                disc.lookAt(this.camera.position);
                const ds = p < 0.2 ? (0.2 + (p / 0.2) * 1.1) : (1.3 - p * 0.2);
                disc.scale.setScalar(ds);
                disc.material.opacity = p < 0.65 ? 0.96 : Math.max(0, ((1 - p) / 0.35) * 0.96);

                const wa = 1 + p * 3.1;
                waveA.scale.set(wa, wa, 1);
                waveA.material.opacity = Math.max(0, 0.92 * (1 - p));
                const wb = 1 + p * 2.2;
                waveB.scale.set(wb, wb, 1);
                waveB.material.opacity = Math.max(0, 0.75 * (1 - p));
            }
        });
    }

    // 7. Saiyan Energy Beam (Kamehameha, Final Flash, Galick Gun, Masenko, Burning Attack, Makankosappo spiral)
    spawnSaiyanBeam(pos, yaw = 0, opts = {}) {
        const color = opts.color || '#38BDF8';
        const spiral = !!opts.spiral;
        const length = opts.length || 3.6;

        const container = new THREE.Group();
        container.position.set(pos.x, pos.y + 0.92, pos.z);
        container.rotation.y = yaw;
        this.group.add(container);

        // Hand charge orb
        const orb = new THREE.Mesh(
            new THREE.SphereGeometry(0.28, 12, 10),
            new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending })
        );
        orb.position.set(0, 0, 0.42);
        container.add(orb);

        // Inner white core beam
        const coreGeo = new THREE.CylinderGeometry(spiral ? 0.08 : 0.14, spiral ? 0.08 : 0.18, length, 10);
        coreGeo.rotateX(Math.PI / 2);
        const core = new THREE.Mesh(
            coreGeo,
            new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending })
        );
        core.position.set(0, 0, 0.42 + length / 2);
        container.add(core);

        // Colored outer energy shell
        const shellGeo = new THREE.CylinderGeometry(spiral ? 0.18 : 0.28, spiral ? 0.18 : 0.36, length, 12);
        shellGeo.rotateX(Math.PI / 2);
        const shell = new THREE.Mesh(
            shellGeo,
            new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending })
        );
        shell.position.set(0, 0, 0.42 + length / 2);
        container.add(shell);

        // Spiral coil for Makankosappo (Gohan Beast)
        let coil = null;
        if (spiral) {
            const pts = [];
            for (let i = 0; i <= 36; i++) {
                const t = i / 36;
                const a = t * Math.PI * 8;
                pts.push(new THREE.Vector3(Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0.42 + t * length));
            }
            const cGeo = new THREE.BufferGeometry().setFromPoints(pts);
            coil = new THREE.Line(cGeo, new THREE.LineBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.95 }));
            container.add(coil);
        }

        // Shockwave rings around charge point
        const rings = [];
        for (let i = 0; i < 2; i++) {
            const r = new THREE.Mesh(
                new THREE.TorusGeometry(0.32 + i * 0.16, 0.04, 8, 24),
                new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
            );
            r.position.set(0, 0, 0.65 + i * 0.8);
            container.add(r);
            rings.push(r);
        }

        this.spawnBurst(pos, color, 10);
        this._effects.push({
            container,
            t: 0,
            duration: 0.95,
            update: (p, dt) => {
                const punch = p < 0.22 ? (p / 0.22) : 1;
                const fade = p < 0.68 ? 1 : Math.max(0, (1 - p) / 0.32);
                const pulse = 0.9 + Math.sin(p * 42) * 0.14;
                core.scale.set(pulse, pulse, punch);
                shell.scale.set(pulse * 1.1, pulse * 1.1, punch);
                core.material.opacity = 0.96 * fade;
                shell.material.opacity = 0.62 * fade;
                orb.scale.setScalar((0.8 + punch * 0.7) * fade);
                orb.material.opacity = 0.95 * fade;
                if (coil) {
                    coil.rotation.z += dt * 14;
                    coil.scale.set(1, 1, punch);
                    coil.material.opacity = 0.95 * fade;
                }
                rings.forEach((r, idx) => {
                    const s = 1 + p * (2.2 + idx * 0.6);
                    r.scale.set(s, s, 1);
                    r.material.opacity = Math.max(0, 0.85 * (1 - p));
                });
            }
        });
    }

    // 8. Goku SSJ Blue — Genkidama (Spirit Bomb)
    spawnGenkidama(pos) {
        const container = new THREE.Group();
        container.position.set(pos.x, pos.y + 2.55, pos.z);
        this.group.add(container);

        const core = new THREE.Mesh(
            new THREE.SphereGeometry(0.72, 18, 16),
            new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending })
        );
        container.add(core);

        const shell = new THREE.Mesh(
            new THREE.SphereGeometry(1.02, 18, 16),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.56, blending: THREE.AdditiveBlending })
        );
        container.add(shell);

        const moteCount = this.quality === 'low' ? 6 : 12;
        const motes = [];
        for (let i = 0; i < moteCount; i++) {
            const m = new THREE.Mesh(
                new THREE.SphereGeometry(0.08, 6, 6),
                new THREE.MeshBasicMaterial({ color: 0x7dd3fc, blending: THREE.AdditiveBlending })
            );
            const a = (Math.PI * 2 * i) / moteCount;
            const r = 1.9 + Math.random() * 0.7;
            m.position.set(Math.cos(a) * r, (Math.random() - 0.5) * 1.4, Math.sin(a) * r);
            container.add(m);
            motes.push({ mesh: m, start: m.position.clone() });
        }

        const impactRing = new THREE.Mesh(
            new THREE.RingGeometry(0.6, 0.9, 32),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
        );
        impactRing.rotation.x = -Math.PI / 2;
        impactRing.position.set(0, -2.4, 0);
        container.add(impactRing);

        this.spawnBurst(pos, '#38BDF8', 14);
        this._effects.push({
            container,
            t: 0,
            duration: 1.15,
            update: (p) => {
                if (p < 0.62) {
                    const gp = p / 0.62;
                    const s = 0.25 + gp * 1.08;
                    core.scale.setScalar(s);
                    shell.scale.setScalar(s);
                    for (const mt of motes) {
                        mt.mesh.position.lerpVectors(mt.start, new THREE.Vector3(0, 0, 0), gp);
                    }
                } else {
                    const dp = (p - 0.62) / 0.38;
                    container.position.y = pos.y + 2.55 - dp * 1.75;
                    const fade = 1 - dp;
                    core.scale.setScalar(1.33 + dp * 0.8);
                    shell.scale.setScalar(1.33 + dp * 0.9);
                    core.material.opacity = 0.96 * fade;
                    shell.material.opacity = 0.56 * fade;
                    impactRing.position.y = -(container.position.y - pos.y) + 0.08;
                    const rs = 1 + dp * 3.0;
                    impactRing.scale.set(rs, rs, 1);
                    impactRing.material.opacity = 0.9 * fade;
                }
            }
        });
    }

    // 9. Goku SSJ God — Dragon Fist (Golden 3D Dragon spiraling upward)
    spawnDragonFist(pos) {
        const container = new THREE.Group();
        container.position.set(pos.x, pos.y + 0.3, pos.z);
        this.group.add(container);

        const segCount = this.quality === 'low' ? 10 : 16;
        const segments = [];
        const goldMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending });
        const flameMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending });

        for (let i = 0; i < segCount; i++) {
            const isHead = i === segCount - 1;
            const seg = new THREE.Mesh(
                new THREE.SphereGeometry(isHead ? 0.32 : 0.22 - (segCount - i) * 0.006, 10, 8),
                isHead ? goldMat : (i % 2 === 0 ? goldMat : flameMat)
            );
            if (isHead) {
                const hornMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
                for (const sx of [-0.14, 0.14]) {
                    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 5), hornMat);
                    horn.position.set(sx, 0.24, -0.06);
                    horn.rotation.z = sx > 0 ? -0.4 : 0.4;
                    seg.add(horn);
                }
            }
            container.add(seg);
            segments.push(seg);
        }

        this.spawnBurst(pos, '#FACC15', 16);
        this._effects.push({
            container,
            t: 0,
            duration: 1.15,
            update: (p) => {
                const fade = p < 0.7 ? 1 : Math.max(0, (1 - p) / 0.3);
                for (let i = 0; i < segments.length; i++) {
                    const sp = Math.max(0, p * 1.45 - (segments.length - 1 - i) * 0.045);
                    const angle = sp * Math.PI * 3.5;
                    const r = 0.75 * (1 - sp * 0.25);
                    segments[i].position.set(Math.cos(angle) * r, sp * 2.8, Math.sin(angle) * r);
                    segments[i].scale.setScalar(Math.max(0.1, fade));
                }
            }
        });
    }

    // 10. Vegeta SSJ Blue — Final Explosion
    spawnFinalExplosion(pos) {
        const container = new THREE.Group();
        container.position.set(pos.x, pos.y + 0.6, pos.z);
        this.group.add(container);

        const dome = new THREE.Mesh(
            new THREE.SphereGeometry(0.7, 18, 14),
            new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
        );
        container.add(dome);

        const shell = new THREE.Mesh(
            new THREE.SphereGeometry(0.95, 18, 14),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.52, blending: THREE.AdditiveBlending })
        );
        container.add(shell);

        const rings = [];
        for (let i = 0; i < 2; i++) {
            const r = new THREE.Mesh(
                new THREE.RingGeometry(0.55, 0.82, 32),
                new THREE.MeshBasicMaterial({ color: i === 0 ? 0xfacc15 : 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
            );
            r.rotation.x = -Math.PI / 2;
            r.position.y = -0.48 + i * 0.08;
            container.add(r);
            rings.push(r);
        }

        this.spawnBurst(pos, '#FDE047', 16);
        this._effects.push({
            container,
            t: 0,
            duration: 1.05,
            update: (p) => {
                const s = 0.4 + p * 2.8;
                const fade = Math.max(0, 1 - Math.pow(p, 1.35));
                dome.scale.setScalar(s);
                shell.scale.setScalar(s * 1.12);
                dome.material.opacity = 0.85 * fade;
                shell.material.opacity = 0.52 * fade;
                rings.forEach((r, idx) => {
                    const rs = 1 + p * (3.4 + idx * 0.8);
                    r.scale.set(rs, rs, 1);
                    r.material.opacity = fade * 0.9;
                });
            }
        });
    }

    // 11. Trunks SSJ Rage — Sword of Hope
    spawnSwordOfHope(pos, yaw = 0) {
        const container = new THREE.Group();
        container.position.set(pos.x, pos.y + 0.95, pos.z);
        container.rotation.y = yaw;
        this.group.add(container);

        const pivot = new THREE.Group();
        container.add(pivot);

        const blade = new THREE.Mesh(
            new THREE.BoxGeometry(0.26, 2.8, 0.06),
            new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending })
        );
        blade.position.y = 1.65;
        pivot.add(blade);

        const glow = new THREE.Mesh(
            new THREE.BoxGeometry(0.46, 3.05, 0.14),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.56, blending: THREE.AdditiveBlending })
        );
        glow.position.y = 1.65;
        pivot.add(glow);

        const guard = new THREE.Mesh(
            new THREE.BoxGeometry(0.75, 0.12, 0.18),
            new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending })
        );
        guard.position.y = 0.25;
        pivot.add(guard);

        const slashWave = new THREE.Mesh(
            new THREE.RingGeometry(0.6, 0.92, 28),
            new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
        );
        slashWave.rotation.x = -Math.PI / 2;
        slashWave.position.set(0, -0.82, 0.85);
        container.add(slashWave);

        this.spawnBurst(pos, '#38BDF8', 14);
        this._effects.push({
            container,
            t: 0,
            duration: 1.0,
            update: (p) => {
                if (p < 0.35) {
                    pivot.rotation.x = -0.35 * (p / 0.35);
                } else {
                    const sp = (p - 0.35) / 0.65;
                    pivot.rotation.x = -0.35 + Math.min(1, sp * 1.4) * 2.05;
                    slashWave.material.opacity = Math.max(0, 0.9 * (1 - sp));
                    const ws = 1 + sp * 2.6;
                    slashWave.scale.set(ws, ws, 1);
                }
                const fade = p < 0.72 ? 1 : Math.max(0, (1 - p) / 0.28);
                blade.material.opacity = 0.95 * fade;
                glow.material.opacity = 0.56 * fade;
                guard.material.opacity = 0.95 * fade;
            }
        });
    }

    setPotentialTargets(tileIndices = []) {
        const set = new Set(tileIndices);
        for (const [idx, entry] of this._tileEntries.entries()) {
            if (entry.beaconRing) {
                entry.beaconRing.visible = set.has(idx);
            }
        }
    }

    spawnMoneyTransfer(fromPos, toPos, amount = 500) {
        if (!fromPos || !toPos) return;
        const count = this.quality === 'low' ? 4 : Math.min(12, Math.max(6, Math.round(amount / 350)));
        const start = new THREE.Vector3(fromPos.x, (fromPos.y || 0.6) + 1.0, fromPos.z);
        const end = new THREE.Vector3(toPos.x, (toPos.y || 0.6) + 1.0, toPos.z);
        const container = new THREE.Group();
        const billGeo = new THREE.BoxGeometry(0.46, 0.04, 0.24);
        const coinGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.06, 12);
        const billMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.25, roughness: 0.4 });
        const coinMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.35, metalness: 0.78, roughness: 0.22 });

        const items = [];
        for (let i = 0; i < count; i++) {
            const isCoin = i % 2 === 1;
            const mesh = new THREE.Mesh(isCoin ? coinGeo : billGeo, isCoin ? coinMat : billMat);
            mesh.position.copy(start);
            container.add(mesh);
            items.push({
                mesh,
                delay: i * 0.045,
                sideOffset: (Math.random() - 0.5) * 1.4,
                arcHeight: 3.4 + Math.random() * 1.8,
                spinX: (Math.random() - 0.5) * 10,
                spinY: 6 + Math.random() * 6
            });
        }
        this.group.add(container);

        let burstDone = false;
        this._effects.push({
            container,
            t: 0,
            duration: 0.92 + count * 0.045,
            update: (p, dt) => {
                const elapsed = p * (0.92 + count * 0.045);
                for (const it of items) {
                    const localT = Math.max(0, Math.min(1, (elapsed - it.delay) / 0.72));
                    const ease = localT < 0.5 ? 2 * localT * localT : 1 - Math.pow(-2 * localT + 2, 2) / 2;
                    it.mesh.visible = elapsed >= it.delay && localT < 1;
                    if (!it.mesh.visible) continue;
                    it.mesh.position.lerpVectors(start, end, ease);
                    it.mesh.position.y += Math.sin(ease * Math.PI) * it.arcHeight;
                    it.mesh.position.x += Math.sin(ease * Math.PI) * it.sideOffset;
                    it.mesh.rotation.x += it.spinX * dt;
                    it.mesh.rotation.y += it.spinY * dt;
                }
                if (!burstDone && p > 0.72) {
                    burstDone = true;
                    this.spawnBurst(end, '#facc15', this.quality === 'low' ? 4 : 10);
                }
            }
        });
    }

    spawnConfettiBurst(pos, count = 28) {
        if (!pos) return;
        const n = this.quality === 'low' ? Math.min(10, count) : count;
        const origin = new THREE.Vector3(pos.x, (pos.y || 0.6) + 1.8, pos.z);
        const palette = [0xf59e0b, 0x22c55e, 0x38bdf8, 0xf472b6, 0xef4444, 0xfde047];
        const geo = new THREE.BoxGeometry(0.18, 0.04, 0.12);
        const container = new THREE.Group();
        const pieces = [];
        for (let i = 0; i < n; i++) {
            const mat = new THREE.MeshBasicMaterial({ color: palette[i % palette.length] });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.copy(origin);
            container.add(mesh);
            const ang = Math.random() * Math.PI * 2;
            const spd = 2.6 + Math.random() * 4.4;
            pieces.push({
                mesh,
                vel: new THREE.Vector3(Math.cos(ang) * spd, 6.2 + Math.random() * 4.8, Math.sin(ang) * spd),
                rx: (Math.random() - 0.5) * 14,
                ry: (Math.random() - 0.5) * 14
            });
        }
        this.group.add(container);
        this._effects.push({
            container,
            t: 0,
            duration: 1.9,
            update: (p, dt) => {
                for (const pc of pieces) {
                    pc.vel.y -= 8.8 * dt;
                    pc.vel.x *= 0.985;
                    pc.vel.z *= 0.985;
                    pc.mesh.position.addScaledVector(pc.vel, dt);
                    pc.mesh.rotation.x += pc.rx * dt;
                    pc.mesh.rotation.y += pc.ry * dt;
                    const s = Math.max(0.01, 1 - Math.max(0, (p - 0.65) / 0.35));
                    pc.mesh.scale.set(s, s, s);
                }
            }
        });
    }

    update(dt) {
        this._beaconTime += dt;
        const pulse = 0.85 + Math.sin(this._beaconTime * 6) * 0.18;
        for (const entry of this._tileEntries.values()) {
            if (entry.beaconRing && entry.beaconRing.visible) {
                entry.beaconRing.scale.set(pulse, pulse, 1);
            }
        }

        for (let i = this._rings.length - 1; i >= 0; i--) {
            const r = this._rings[i];
            r.t += dt;
            const p = Math.min(1, r.t / r.duration);
            const s = 1 + p * 2.4;
            r.mesh.scale.set(s, s, 1);
            r.mesh.material.opacity = (1 - p) * 0.85;
            if (p >= 1) {
                this.group.remove(r.mesh);
                r.mesh.geometry.dispose();
                r.mesh.material.dispose();
                this._rings.splice(i, 1);
            }
        }

        for (let i = this._particles.length - 1; i >= 0; i--) {
            const pt = this._particles[i];
            pt.t += dt;
            const p = Math.min(1, pt.t / pt.duration);
            pt.vel.y -= 9.5 * dt;
            pt.mesh.position.addScaledVector(pt.vel, dt);
            pt.mesh.rotation.x += dt * 7;
            pt.mesh.rotation.y += dt * 6;
            const s = 1 - p;
            pt.mesh.scale.set(s, s, s);
            if (p >= 1) {
                this.group.remove(pt.mesh);
                this._particles.splice(i, 1);
            }
        }

        for (let i = this._effects.length - 1; i >= 0; i--) {
            const ef = this._effects[i];
            ef.t += dt;
            const p = Math.min(1, ef.t / ef.duration);
            ef.update(p, dt);
            if (p >= 1) {
                this.group.remove(ef.container);
                this._disposeObjectTree(ef.container);
                this._effects.splice(i, 1);
            }
        }
    }

    dispose() {
        this.domElement.removeEventListener('pointermove', this._onMove);
        this.domElement.removeEventListener('pointerdown', this._onDown);
        this.domElement.removeEventListener('pointerup', this._onUp);
        this.domElement.removeEventListener('pointercancel', this._onCancel);
        this.domElement.removeEventListener('contextmenu', this._onContextMenu);
        for (const ef of this._effects) {
            this.group.remove(ef.container);
            this._disposeObjectTree(ef.container);
        }
        this._effects.length = 0;
        this._sharinganTex.dispose();
        this._summonSealTex.dispose();
        this.scene.remove(this.group);
        this._particleGeo.dispose();
    }
}
