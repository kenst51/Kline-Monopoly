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
        this.greenRoofMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.58 });
        this.terracottaMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.68 });
        this.goldMat = new THREE.MeshStandardMaterial({ color: 0xf5a623, emissive: 0xd97706, emissiveIntensity: 0.08, metalness: 0.7, roughness: 0.25 });
        this.glassBlueMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.5, roughness: 0.18 });
        this.glassDeepMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.52, roughness: 0.2 });
        this.darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 });
        this.whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
        this.lawnMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 });

        this._registerEmissives();
    }

    _registerEmissives() {
        this.lighting.registerEmissive(this.windowMat, 0.0, 1.9);
        this.lighting.registerEmissive(this.goldMat, 0.08, 1.25);
    }

    reRegisterEmissives() {
        this._registerEmissives();
    }

    clear() {
        for (const entry of this._mounted.values()) {
            if (entry.group.parent) entry.group.parent.remove(entry.group);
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
        const sig = `${d.type}:${level}:${ownerColor}:${landmarkKey}`;

        const prev = this._mounted.get(tileEntry.index);
        if (prev && prev.sig === sig && prev.parent === tileEntry.buildingAnchor) {
            return;
        }
        if (prev && prev.group.parent) {
            prev.group.parent.remove(prev.group);
        }

        const g = new THREE.Group();
        let builtSomething = false;

        if (d.type === 'Property') {
            if (level === 0 && ownerColor) {
                this._buildOwnerFlag(g, ownerColor);
                builtSomething = true;
            } else if (level >= 1 && level <= 4) {
                this._buildHouses(g, level);
                builtSomething = true;
            } else if (level >= 5) {
                this._buildLandmarkOrHotel(g, landmarkKey);
                builtSomething = true;
            }
        } else if (d.type === 'Transport') {
            if (landmarkKey === 'tsn_airport' || landmarkKey === 'metro_benthanh') {
                this._buildLandmarkOrHotel(g, landmarkKey);
            } else {
                this._buildBusStation(g);
            }
            builtSomething = true;
        } else if (d.type === 'Property' && landmarkKey && level === 0) {
            // Optional preview hook handled externally
        }

        if (builtSomething) {
            tileEntry.buildingAnchor.add(g);
            if (animate) {
                g.scale.set(0.01, 0.01, 0.01);
                this._animations.push({ mesh: g, t: 0, duration: 0.48 });
            }
        }

        this._mounted.set(tileEntry.index, {
            group: g,
            sig,
            parent: tileEntry.buildingAnchor
        });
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

    _buildHouses(g, count) {
        const spacing = 0.48;
        for (let i = 0; i < count; i++) {
            const x = (i - (count - 1) / 2) * spacing;
            const h = new THREE.Group();
            const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.44), this.creamMat);
            body.position.y = 0.24;
            body.castShadow = true;
            body.receiveShadow = true;
            h.add(body);

            const roof = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.3, 4), this.greenRoofMat);
            roof.position.y = 0.62;
            roof.rotation.y = Math.PI / 4;
            roof.castShadow = true;
            h.add(roof);

            const win = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.46), this.windowMat);
            win.position.y = 0.28;
            h.add(win);

            h.position.set(x, 0, 0);
            g.add(h);
        }
    }

    _buildLandmarkOrHotel(g, key) {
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
                // Luxury 5-star boutique red/gold hotel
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
            a.t += dt;
            const p = Math.min(1, a.t / a.duration);
            const s = Math.max(0.01, easeOutBack(p));
            a.mesh.scale.set(s, s, s);
            if (p >= 1) {
                a.mesh.scale.set(1, 1, 1);
                this._animations.splice(i, 1);
            }
        }
    }
}
