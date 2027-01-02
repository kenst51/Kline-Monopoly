import * as THREE from 'three';

function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/**
 * BuildingFactory: renders stylized Saigon townhouses (1..4), owner flags (0),
 * 5-star boutique hotels (5), and 9 iconic Saigon landmarks with pop-in bounce
 * animation and emissive night windows.
 */
export class BuildingFactory {
    constructor(lighting) {
        this.lighting = lighting;
        this._animations = [];
        this._mounted = new Map(); // tileIndex -> { group, level, key }

        // Shared materials to minimize GPU state churn
        this.windowMat = new THREE.MeshStandardMaterial({
            color: 0xfef3c7,
            emissive: 0xffb84d,
            emissiveIntensity: 0.0,
            roughness: 0.25
        });
        this.creamMat = new THREE.MeshStandardMaterial({ color: 0xfdf6e7, roughness: 0.72 });
        this.greenRoofMat = new THREE.MeshStandardMaterial({ color: 0x568875, roughness: 0.82 });
        this.terracottaMat = new THREE.MeshStandardMaterial({ color: 0xba7155, roughness: 0.85 });
        this.goldMat = new THREE.MeshStandardMaterial({ color: 0xf5a623, emissive: 0xd97706, emissiveIntensity: 0.08, metalness: 0.7, roughness: 0.25 });
        this.glassBlueMat = new THREE.MeshStandardMaterial({ color: 0x73aaba, metalness: 0.25, roughness: 0.36 });
        this.glassDeepMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.52, roughness: 0.2 });
        this.darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 });
        this.whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
        this.lawnMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 });

        // Category-specific Saigon scenery materials
        this.waterMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.18, metalness: 0.15 });
        this.neonPinkMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 0.25, roughness: 0.25 });
        this.neonCyanMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.25, roughness: 0.25 });
        this.awningRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.62 });
        this.awningYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.58 });
        this.colonialMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.7 });
        this.woodDeckMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.8 });
        this.stoneMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.8 });
        this.trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f4528, roughness: 0.88 });
        this.beaconMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 0.35, roughness: 0.2 });

        this._registerEmissives();
    }

    _registerEmissives() {
        this.lighting.registerEmissive(this.windowMat, 0.04, 2.35);
        this.lighting.registerEmissive(this.goldMat, 0.1, 1.4);
        this.lighting.registerEmissive(this.neonPinkMat, 0.25, 2.2);
        this.lighting.registerEmissive(this.neonCyanMat, 0.25, 2.2);
        this.lighting.registerEmissive(this.beaconMat, 0.3, 2.4);
    }

    reRegisterEmissives() {
        this._registerEmissives();
    }

    clear() {
        for (const entry of this._mounted.values()) {
            if (entry.group.parent) entry.group.parent.remove(entry.group);
            entry.group.traverse(o => o.geometry?.dispose());
        }
        this._mounted.clear();
        this._animations = [];
    }

    syncTile(tileEntry, animate = false) {
        if (!tileEntry || !tileEntry.buildingAnchor) return;
        const d = tileEntry.data;
        const level = d.houses || 0;
        const ownerColor = d.ownerColor || '';
        const landmarkKey = d.landmarkKey || '';
        const scenery = d.scenery || 'City';
        const sig = `${d.type}:${scenery}:${level}:${ownerColor}:${landmarkKey}`;

        const prev = this._mounted.get(tileEntry.index);
        if (prev && prev.sig === sig && prev.parent === tileEntry.buildingAnchor) {
            return;
        }
        if (prev && prev.group.parent) {
            prev.group.parent.remove(prev.group);
            prev.group.traverse(o => o.geometry?.dispose());
        }

        const g = new THREE.Group();
        let builtSomething = false;

        if (d.type === 'Property') {
            if (level === 0) {
                this._buildAmbientScenery(g, scenery);
                if (ownerColor) {
                    const flagWrap = new THREE.Group();
                    flagWrap.position.set(0.42, 0, 0.08);
                    this._buildOwnerFlag(flagWrap, ownerColor);
                    g.add(flagWrap);
                }
                builtSomething = true;
            } else if (level >= 1 && level <= 4) {
                this._buildHouses(g, level, scenery);
                builtSomething = true;
            } else if (level >= 5) {
                this._buildLandmarkOrHotel(g, landmarkKey, scenery);
                builtSomething = true;
            }
        } else if (d.type === 'Transport') {
            if (landmarkKey === 'tsn_airport' || landmarkKey === 'metro_benthanh') {
                this._buildLandmarkOrHotel(g, landmarkKey, 'Transport');
            } else {
                this._buildBusStation(g);
            }
            builtSomething = true;
        } else if (d.type === 'Utility') {
            this._buildUtility(g, landmarkKey);
            builtSomething = true;
        }

        if (builtSomething) {
            const targetScale = d.type === 'Property' && level === 0 ? 1.18 : 1.26;
            tileEntry.buildingAnchor.add(g);
            if (animate) {
                g.scale.set(0.01, 0.01, 0.01);
                this._animations.push({ mesh: g, t: 0, duration: 0.48, targetScale });
            } else {
                g.scale.set(targetScale, targetScale, targetScale);
            }
        }

        this._mounted.set(tileEntry.index, {
            group: g,
            sig,
            parent: tileEntry.buildingAnchor
        });
    }

    _buildAmbientScenery(g, scenery) {
        switch (scenery) {
            case 'River': {
                const water = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.05, 0.36), this.waterMat);
                water.position.set(0, 0.025, 0.04);
                g.add(water);
                const pier = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.24), this.woodDeckMat);
                pier.position.set(-0.22, 0.07, -0.04);
                pier.castShadow = true;
                g.add(pier);
                for (const px of [-0.42, 0.0]) {
                    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.28, 6), this.trunkMat);
                    post.position.set(px, 0.14, 0.1);
                    g.add(post);
                }
                break;
            }
            case 'Market': {
                for (const [sx, mat] of [[-0.28, this.awningRedMat], [0.22, this.awningYellowMat]]) {
                    const base = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.28), this.woodDeckMat);
                    base.position.set(sx, 0.07, 0);
                    g.add(base);
                    const umbrella = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.18, 4), mat);
                    umbrella.position.set(sx, 0.32, 0);
                    umbrella.rotation.y = Math.PI / 4;
                    umbrella.castShadow = true;
                    g.add(umbrella);
                }
                break;
            }
            case 'Park': {
                const grass = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.56, 0.06, 12), this.lawnMat);
                grass.scale.set(1.12, 1, 0.58);
                grass.position.y = 0.03;
                g.add(grass);
                for (const [tx, r] of [[-0.28, 0.18], [0.18, 0.14]]) {
                    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.28, 6), this.trunkMat);
                    trunk.position.set(tx, 0.16, 0);
                    g.add(trunk);
                    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), this.greenRoofMat);
                    crown.position.set(tx, 0.35, 0);
                    crown.castShadow = true;
                    g.add(crown);
                }
                break;
            }
            case 'Nightlife': {
                const pave = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.05, 0.32), this.darkSteelMat);
                pave.position.y = 0.025;
                g.add(pave);
                for (const [nx, mat] of [[-0.32, this.neonPinkMat], [0.22, this.neonCyanMat]]) {
                    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.54, 6), this.darkSteelMat);
                    pole.position.set(nx, 0.27, 0);
                    g.add(pole);
                    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), mat);
                    sign.position.set(nx, 0.52, 0);
                    g.add(sign);
                }
                break;
            }
            case 'Heritage': {
                const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.34), this.stoneMat);
                plinth.position.y = 0.03;
                g.add(plinth);
                for (const px of [-0.28, 0.28]) {
                    const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.16), this.colonialMat);
                    col.position.set(px, 0.24, 0);
                    col.castShadow = true;
                    g.add(col);
                }
                const arch = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.18), this.terracottaMat);
                arch.position.set(0, 0.48, 0);
                arch.castShadow = true;
                g.add(arch);
                break;
            }
            case 'Suburb': {
                const lawn = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.05, 0.36), this.lawnMat);
                lawn.position.y = 0.025;
                g.add(lawn);
                const pool = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.22), this.waterMat);
                pool.position.set(-0.16, 0.04, 0.01);
                g.add(pool);
                const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), this.greenRoofMat);
                shrub.position.set(0.32, 0.14, -0.02);
                g.add(shrub);
                break;
            }
            case 'Tower': {
                const plaza = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.06, 0.36), this.stoneMat);
                plaza.position.y = 0.03;
                g.add(plaza);
                for (const px of [-0.36, 0.32]) {
                    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.32, 6), this.glassBlueMat);
                    bollard.position.set(px, 0.19, 0);
                    g.add(bollard);
                }
                break;
            }
            default: {
                // 'City' boulevard sidewalk + planters
                const walk = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.06, 0.34), this.stoneMat);
                walk.position.y = 0.03;
                g.add(walk);
                const shrub = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.16), this.greenRoofMat);
                shrub.position.set(-0.24, 0.1, 0);
                g.add(shrub);
                const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.44, 6), this.darkSteelMat);
                lampPole.position.set(0.22, 0.25, 0);
                g.add(lampPole);
                const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), this.windowMat);
                lampBulb.position.set(0.22, 0.5, 0);
                g.add(lampBulb);
                break;
            }
        }
    }

    _buildUtility(g, landmarkKey) {
        if (landmarkKey === 'sawaco') {
            // SAWACO elevated blue water tower
            const pad = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.56), this.stoneMat);
            pad.position.y = 0.04;
            g.add(pad);
            for (const [lx, lz] of [[-0.22, -0.14], [0.22, -0.14], [-0.22, 0.14], [0.22, 0.14]]) {
                const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.72, 6), this.darkSteelMat);
                leg.position.set(lx, 0.4, lz);
                g.add(leg);
            }
            const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.52, 14), this.glassBlueMat);
            tank.position.y = 0.94;
            tank.castShadow = true;
            g.add(tank);
            const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.2, 14), this.whiteMat);
            cap.position.y = 1.3;
            g.add(cap);
        } else {
            // EVN electrical substation + high-voltage pylon
            const pad = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.08, 0.56), this.stoneMat);
            pad.position.y = 0.04;
            g.add(pad);
            const box = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.38, 0.36), this.darkSteelMat);
            box.position.set(-0.24, 0.27, 0);
            box.castShadow = true;
            g.add(box);
            const tower = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.18, 4), this.darkSteelMat);
            tower.position.set(0.28, 0.64, 0);
            tower.rotation.y = Math.PI / 4;
            tower.castShadow = true;
            g.add(tower);
            const arm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.05), this.darkSteelMat);
            arm.position.set(0.28, 0.92, 0);
            g.add(arm);
            const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), this.beaconMat);
            beacon.position.set(0.28, 1.28, 0);
            g.add(beacon);
        }
    }

    _buildBusStation(g) {
        // Stylized Saigon transit / bus station canopy + mini bus
        const roofMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42, metalness: 0.18 });
        const platform = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.1, 0.62), this.whiteMat);
        platform.position.y = 0.05;
        g.add(platform);

        for (const px of [-0.52, 0.52]) {
            const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.58, 6), this.darkSteelMat);
            pillar.position.set(px, 0.34, -0.18);
            g.add(pillar);
        }
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.1, 0.56), roofMat);
        canopy.position.set(0, 0.64, -0.06);
        canopy.castShadow = true;
        g.add(canopy);

        // Mini coach bus parked under canopy
        const busBody = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.3, 0.28), this.glassBlueMat);
        busBody.position.set(-0.08, 0.24, 0.1);
        busBody.castShadow = true;
        g.add(busBody);
        const busWin = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 0.3), this.windowMat);
        busWin.position.set(-0.08, 0.29, 0.1);
        g.add(busWin);
    }

    _buildOwnerFlag(g, colorHex) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.05, 6), this.whiteMat);
        pole.position.y = 0.525;
        pole.castShadow = true;
        g.add(pole);

        const flag = new THREE.Mesh(
            new THREE.BoxGeometry(0.55, 0.34, 0.05),
            new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4 })
        );
        flag.position.set(0.28, 0.85, 0);
        flag.castShadow = true;
        g.add(flag);
    }

    _buildHouses(g, count, scenery = 'City') {
        const spacing = 0.46;
        const styleMap = {
            River: { wall: this.creamMat, roof: this.terracottaMat, win: this.windowMat, h: 0.46, flat: false, deck: true },
            Market: { wall: this.awningYellowMat, roof: this.awningRedMat, win: this.windowMat, h: 0.40, flat: false, deck: false },
            Park: { wall: this.woodDeckMat, roof: this.greenRoofMat, win: this.windowMat, h: 0.38, flat: false, deck: false },
            Nightlife: { wall: this.darkSteelMat, roof: this.neonPinkMat, win: this.neonCyanMat, h: 0.56, flat: true, deck: false },
            Heritage: { wall: this.colonialMat, roof: this.terracottaMat, win: this.windowMat, h: 0.50, flat: false, deck: false },
            Suburb: { wall: this.whiteMat, roof: this.darkSteelMat, win: this.glassBlueMat, h: 0.44, flat: true, deck: false },
            Tower: { wall: this.glassBlueMat, roof: this.goldMat, win: this.windowMat, h: 0.72, flat: true, deck: false },
            City: { wall: this.creamMat, roof: this.greenRoofMat, win: this.windowMat, h: 0.48, flat: false, deck: false }
        };
        const st = styleMap[scenery] || styleMap.City;

        for (let i = 0; i < count; i++) {
            const x = (i - (count - 1) / 2) * spacing;
            const h = new THREE.Group();

            if (st.deck) {
                const stilt = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.48), this.woodDeckMat);
                stilt.position.y = 0.04;
                h.add(stilt);
            }

            const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, st.h, 0.40), st.wall);
            body.position.y = st.h * 0.5 + (st.deck ? 0.06 : 0);
            body.castShadow = true;
            body.receiveShadow = true;
            h.add(body);

            if (st.flat) {
                const roof = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.08, 0.44), st.roof);
                roof.position.y = st.h + 0.04 + (st.deck ? 0.06 : 0);
                h.add(roof);
            } else {
                const roof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.28, 4), st.roof);
                roof.position.y = st.h + 0.14 + (st.deck ? 0.06 : 0);
                roof.rotation.y = Math.PI / 4;
                roof.castShadow = true;
                h.add(roof);
            }

            const win = new THREE.Mesh(new THREE.BoxGeometry(0.18, Math.min(0.16, st.h * 0.34), 0.42), st.win);
            win.position.y = st.h * 0.58 + (st.deck ? 0.06 : 0);
            h.add(win);

            h.position.set(x, 0, 0);
            g.add(h);
        }
    }

    _buildLandmarkOrHotel(g, key, scenery = 'City') {
        switch (key) {
            case 'landmark_81': {
                const tiers = [
                    [-0.36, 0, 1.55, 0.38], [0.36, 0, 1.35, 0.36],
                    [0, 0.34, 2.15, 0.38], [0, -0.34, 1.85, 0.36],
                    [0, 0, 3.0, 0.48]
                ];
                for (const [tx, tz, th, tw] of tiers) {
                    const m = new THREE.Mesh(new THREE.BoxGeometry(tw, th, tw), this.glassBlueMat);
                    m.position.set(tx, th / 2, tz);
                    m.castShadow = true;
                    g.add(m);
                }
                const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.06, 0.9, 6), this.goldMat);
                spire.position.y = 3.45;
                g.add(spire);
                const band = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.12, 0.51), this.windowMat);
                band.position.y = 2.0;
                g.add(band);
                break;
            }
            case 'bitexco': {
                const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, 2.65, 10), this.glassDeepMat);
                tower.position.y = 1.325;
                tower.castShadow = true;
                g.add(tower);
                const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 12), this.goldMat);
                pad.position.set(0.38, 1.65, 0);
                g.add(pad);
                const win = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.1, 10), this.windowMat);
                win.position.y = 1.1;
                g.add(win);
                break;
            }
            case 'ben_thanh':
            case 'binh_tay': {
                const yellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.58 });
                const wing = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.55, 0.62), yellow);
                wing.position.y = 0.275;
                wing.castShadow = true;
                g.add(wing);
                const tower = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.1, 0.52), yellow);
                tower.position.y = 0.55;
                tower.castShadow = true;
                g.add(tower);
                const roof = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.42, 4), this.terracottaMat);
                roof.position.y = 1.31;
                roof.rotation.y = Math.PI / 4;
                g.add(roof);
                const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.55, 12), this.windowMat);
                clock.rotation.x = Math.PI / 2;
                clock.position.y = 0.85;
                g.add(clock);
                break;
            }
            case 'nha_tho_duc_ba': {
                const nave = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.85, 0.62), this.terracottaMat);
                nave.position.y = 0.425;
                nave.castShadow = true;
                g.add(nave);
                for (const side of [-0.34, 0.34]) {
                    const bell = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.45, 0.3), this.terracottaMat);
                    bell.position.set(side, 0.725, 0.12);
                    bell.castShadow = true;
                    g.add(bell);
                    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 4), this.darkSteelMat);
                    spire.position.set(side, 1.72, 0.12);
                    spire.rotation.y = Math.PI / 4;
                    g.add(spire);
                }
                break;
            }
            case 'dinh_doc_lap': {
                const lawn = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.72), this.lawnMat);
                lawn.position.y = 0.04;
                g.add(lawn);
                const main = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.75, 0.48), this.whiteMat);
                main.position.y = 0.42;
                main.castShadow = true;
                g.add(main);
                const grille = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.28, 0.52), this.darkSteelMat);
                grille.position.y = 0.56;
                g.add(grille);
                const crown = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 0.34), this.whiteMat);
                crown.position.y = 0.92;
                g.add(crown);
                break;
            }
            case 'cau_anh_sao': {
                const arch = new THREE.Mesh(
                    new THREE.TorusGeometry(0.55, 0.09, 8, 24, Math.PI),
                    this.goldMat
                );
                arch.position.y = 0.12;
                g.add(arch);
                const deck = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.42), this.whiteMat);
                deck.position.y = 0.18;
                g.add(deck);
                break;
            }
            case 'tsn_airport': {
                const term = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.28, 10, 1, false, 0, Math.PI), this.whiteMat);
                term.rotation.z = Math.PI / 2;
                term.position.y = 0.08;
                term.castShadow = true;
                g.add(term);
                const atc = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.1, 8), this.darkSteelMat);
                atc.position.set(0.45, 0.55, -0.1);
                g.add(atc);
                const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.22, 8), this.windowMat);
                cab.position.set(0.45, 1.12, -0.1);
                g.add(cab);
                break;
            }
            case 'metro_benthanh': {
                const train = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.38, 0.34), this.glassBlueMat);
                train.position.y = 0.25;
                train.castShadow = true;
                g.add(train);
                const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.1, 0.36), this.whiteMat);
                stripe.position.y = 0.32;
                g.add(stripe);
                const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 0.56), this.goldMat);
                canopy.position.y = 0.62;
                g.add(canopy);
                break;
            }
            default: {
                this._buildCategoryTier5(g, scenery);
                break;
            }
        }
    }

    _buildCategoryTier5(g, scenery) {
        switch (scenery) {
            case 'River': {
                // Luxury riverfront marina & floating restaurant
                const water = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 0.68), this.waterMat);
                water.position.y = 0.03;
                g.add(water);
                const hull = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.44), this.whiteMat);
                hull.position.set(0, 0.24, 0);
                hull.castShadow = true;
                g.add(hull);
                const upper = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.36, 0.36), this.glassBlueMat);
                upper.position.set(0, 0.56, 0);
                g.add(upper);
                const sail = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.68, 4), this.goldMat);
                sail.position.set(0.32, 0.92, 0);
                sail.rotation.y = Math.PI / 4;
                g.add(sail);
                break;
            }
            case 'Market': {
                // Grand two-tier traditional market hall
                const hall = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.62, 0.62), this.awningYellowMat);
                hall.position.y = 0.31;
                hall.castShadow = true;
                g.add(hall);
                const roof = new THREE.Mesh(new THREE.ConeGeometry(0.88, 0.42, 4), this.terracottaMat);
                roof.position.y = 0.82;
                roof.rotation.y = Math.PI / 4;
                g.add(roof);
                const tower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.42), this.colonialMat);
                tower.position.y = 0.96;
                g.add(tower);
                const spire = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.34, 4), this.terracottaMat);
                spire.position.y = 1.4;
                spire.rotation.y = Math.PI / 4;
                g.add(spire);
                break;
            }
            case 'Park': {
                // Eco park pavilion + mini Ferris wheel landmark
                const lawn = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.68), this.lawnMat);
                lawn.position.y = 0.04;
                g.add(lawn);
                const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 8, 20), this.goldMat);
                wheel.position.set(0.18, 0.72, 0);
                wheel.castShadow = true;
                g.add(wheel);
                const stand = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 3), this.darkSteelMat);
                stand.position.set(0.18, 0.36, 0);
                g.add(stand);
                const tree = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), this.greenRoofMat);
                tree.position.set(-0.46, 0.44, 0);
                g.add(tree);
                break;
            }
            case 'Nightlife': {
                // Multi-tier neon entertainment complex
                const base = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.78, 0.62), this.darkSteelMat);
                base.position.y = 0.39;
                base.castShadow = true;
                g.add(base);
                const top = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.62, 0.48), this.darkSteelMat);
                top.position.y = 1.06;
                g.add(top);
                const sign1 = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 0.66), this.neonPinkMat);
                sign1.position.y = 0.62;
                g.add(sign1);
                const sign2 = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 0.52), this.neonCyanMat);
                sign2.position.y = 1.18;
                g.add(sign2);
                const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), this.goldMat);
                crown.position.y = 1.62;
                g.add(crown);
                break;
            }
            case 'Heritage': {
                // Indochine heritage mansion with copper dome
                const body = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.86, 0.62), this.colonialMat);
                body.position.y = 0.43;
                body.castShadow = true;
                g.add(body);
                const trim = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.1, 0.68), this.terracottaMat);
                trim.position.y = 0.88;
                g.add(trim);
                const dome = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), this.goldMat);
                dome.position.y = 0.92;
                g.add(dome);
                for (const wx of [-0.42, 0, 0.42]) {
                    const win = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.34, 0.66), this.windowMat);
                    win.position.set(wx, 0.44, 0);
                    g.add(win);
                }
                break;
            }
            case 'Suburb': {
                // Modern luxury villa resort + pool deck
                const lawn = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.08, 0.7), this.lawnMat);
                lawn.position.y = 0.04;
                g.add(lawn);
                const pool = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.38), this.waterMat);
                pool.position.set(-0.38, 0.06, 0.06);
                g.add(pool);
                const villa = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 0.52), this.whiteMat);
                villa.position.set(0.26, 0.38, -0.02);
                villa.castShadow = true;
                g.add(villa);
                const deck = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.1, 0.58), this.darkSteelMat);
                deck.position.set(0.26, 0.76, -0.02);
                g.add(deck);
                const upper = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.44, 0.4), this.glassBlueMat);
                upper.position.set(0.28, 1.02, -0.04);
                g.add(upper);
                break;
            }
            case 'Tower': {
                // Twin financial glass towers with gold crown bridge
                for (const tx of [-0.34, 0.34]) {
                    const t = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.92, 0.42), this.glassDeepMat);
                    t.position.set(tx, 0.96, 0);
                    t.castShadow = true;
                    g.add(t);
                    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.34, 4), this.goldMat);
                    cap.position.set(tx, 2.08, 0);
                    cap.rotation.y = Math.PI / 4;
                    g.add(cap);
                }
                const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.28), this.windowMat);
                bridge.position.y = 1.24;
                g.add(bridge);
                break;
            }
            default: {
                // Boulevard Grand Boutique Hotel (red/gold)
                const hotelMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.08 });
                const body = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.32, 0.66), hotelMat);
                body.position.y = 0.66;
                body.castShadow = true;
                g.add(body);
                const dome = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), this.goldMat);
                dome.position.y = 1.32;
                g.add(dome);
                for (let r = 0; r < 2; r++) {
                    for (let c = -1; c <= 1; c++) {
                        const w = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.7), this.windowMat);
                        w.position.set(c * 0.34, 0.48 + r * 0.42, 0);
                        g.add(w);
                    }
                }
                break;
            }
        }
    }

    update(dt) {
        for (let i = this._animations.length - 1; i >= 0; i--) {
            const a = this._animations[i];
            const ts = a.targetScale || 1;
            a.t += dt;
            const p = Math.min(1, a.t / a.duration);
            const s = Math.max(0.01, easeOutBack(p) * ts);
            a.mesh.scale.set(s, s, s);
            if (p >= 1) {
                a.mesh.scale.set(ts, ts, ts);
                this._animations.splice(i, 1);
            }
        }
    }
}
