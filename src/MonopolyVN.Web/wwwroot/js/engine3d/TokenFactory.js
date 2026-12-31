import * as THREE from 'three';
import { VipModelLoader } from './VipModelLoader.js';
import { buildAnimeVipCharacter, buildGroundAura } from './VipHumanoidBuilder.js';
import { getFaceTexture } from './VipAnimeTextures.js';

const VIP_SKINS = new Set(['naruto', 'sasuke', 'itachi', 'minato', 'goku', 'vegeta', 'gohan', 'trunks']);
const SAIYAN_SKINS = new Set(['goku', 'vegeta', 'gohan', 'trunks']);

export function isVipSkinId(skinId) {
    return typeof skinId === 'string' && VIP_SKINS.has(skinId.toLowerCase());
}

export function isSaiyanSkinId(skinId) {
    return typeof skinId === 'string' && SAIYAN_SKINS.has(skinId.toLowerCase());
}

/**
 * TokenFactory: hybrid 3D character system.
 * - 12 standard tabletop figurines on golden pedestals.
 * - 8 VIP characters (4 Shinobi + 4 Saiyan): automatically uses real .glb models
 *   via VipModelLoader when listed in models/vip/manifest.json (or loaded in sandbox),
 *   and falls back seamlessly to Anime Cel-Shaded ~1:4.5 Action Figures from
 *   VipHumanoidBuilder (HD face/outfit textures, extruded curved hair, ink outlines,
 *   2-segment articulated elbows & knees).
 */
export class TokenFactory {
    constructor(scene) {
        this.scene = scene;
        this.root = new THREE.Group();
        this.root.name = 'player_tokens_root';
        this.scene.add(this.root);

        this.fxRoot = new THREE.Group();
        this.fxRoot.name = 'token_move_fx_root';
        this.scene.add(this.fxRoot);

        this.modelLoader = new VipModelLoader();
        this._lastPlayers = [];
        this._lastTileEntries = new Map();
        this.modelLoader.onModelReady = (readySkinId) => {
            // Upgrade any active token matching this newly loaded GLB in-place
            this._upgradeLoadedSkin(readySkinId);
        };

        this.tokens = new Map();
        this.onLanded = null;
        this.onStepTrail = null;
        this._idleTime = 0;
    }

    async loadCustomVipGlb(skinId, url) {
        const ok = await this.modelLoader.loadFromUrl(skinId, url);
        if (ok) this._upgradeLoadedSkin((skinId || '').toLowerCase());
        return ok;
    }

    _upgradeLoadedSkin(targetSkinId) {
        for (const [id, entry] of this.tokens.entries()) {
            if ((entry.skinId || '').toLowerCase() !== targetSkinId) continue;
            const pos = entry.group.position.clone();
            const rotY = entry.group.rotation.y;
            if (entry.hop) this._cleanupHopFx(entry.hop);
            this.root.remove(entry.group);
            const built = this._buildFigurine(entry.skinId, entry.player?.colorHex || '#F5A623');
            built.group.position.copy(pos);
            built.group.rotation.y = rotY;
            this.root.add(built.group);
            this.tokens.set(id, {
                ...built,
                player: entry.player,
                skinId: entry.skinId,
                tileIndex: entry.tileIndex,
                hop: null,
                idlePhase: entry.idlePhase || 0
            });
        }
    }

    _buildPedestal(colorHex) {
        const g = new THREE.Group();
        const base = new THREE.Mesh(
            new THREE.CylinderGeometry(0.42, 0.48, 0.16, 18),
            new THREE.MeshStandardMaterial({ color: colorHex || '#F5A623', roughness: 0.32, metalness: 0.35 })
        );
        base.position.y = 0.08;
        base.castShadow = true;
        g.add(base);

        const rim = new THREE.Mesh(
            new THREE.TorusGeometry(0.43, 0.036, 8, 24),
            new THREE.MeshStandardMaterial({ color: 0xf5c451, metalness: 0.72, roughness: 0.22 })
        );
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 0.16;
        g.add(rim);
        return g;
    }

    _buildGlbCharacter(skinId, colorHex) {
        const inst = this.modelLoader.instantiate(skinId);
        if (!inst) return null;
        const g = new THREE.Group();
        const { group: auraGroup, auraRing } = buildGroundAura(colorHex);
        g.add(auraGroup);
        g.add(inst.model);
        return {
            group: g,
            skinId: (skinId || '').toLowerCase(),
            isGlb: true,
            isHumanoid: true,
            isSaiyan: isSaiyanSkinId(skinId),
            mixer: inst.mixer,
            glbActions: inst.actions,
            glbActiveAction: inst.activeAction,
            bodyGroup: inst.model,
            auraRing,
            actionPose: null,
            formState: null
        };
    }

    _crossFadeGlb(entry, kind) {
        if (!entry.isGlb || !entry.glbActions) return;
        const next = entry.glbActions[kind] || entry.glbActions.idle;
        if (!next || next === entry.glbActiveAction) return;
        next.reset().play();
        if (entry.glbActiveAction) entry.glbActiveAction.crossFadeTo(next, 0.2, false);
        entry.glbActiveAction = next;
    }

    _buildFigurine(skinId, colorHex) {
        const id = (skinId || '').toLowerCase();
        if (isVipSkinId(id)) {
            // Layer 1: real .glb if cached
            if (this.modelLoader.hasCached(id)) {
                const glbBuilt = this._buildGlbCharacter(id, colorHex);
                if (glbBuilt) return glbBuilt;
            } else {
                // Kick off lazy manifest check (zero 404 when manifest.available is empty)
                this.modelLoader.ensureModel(id);
            }
            // Layer 2: Anime Cel-Shaded ~1:4.5 Action Figure
            return buildAnimeVipCharacter(id, colorHex);
        }

        // Standard 12 tabletop figurines
        const g = new THREE.Group();
        g.add(this._buildPedestal(colorHex));

        const bodyGroup = new THREE.Group();
        g.add(bodyGroup);

        const torsoColor = {
            astronaut: 0xe2e8f0, aodai: 0xf472b6, shipper: 0x22c55e, businessman: 0x1e3a8a,
            trader: 0x059669, barista: 0x78350f, cyclo: 0xf97316, hacker: 0x312e81,
            vip: 0x7c3aed, artist: 0xec4899, robot: 0x64748b, tycoon: 0x1f2937
        }[id] || colorHex;

        const body = new THREE.Mesh(
            new THREE.CylinderGeometry(0.2, 0.3, 0.62, 12),
            new THREE.MeshStandardMaterial({ color: torsoColor, roughness: 0.45 })
        );
        body.position.y = 0.47;
        body.castShadow = true;
        bodyGroup.add(body);

        const headMat = id === 'robot'
            ? new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.28 })
            : new THREE.MeshStandardMaterial({ color: 0xfde2c4, roughness: 0.55 });
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), headMat);
        head.position.y = 0.96;
        head.castShadow = true;
        bodyGroup.add(head);

        if (id === 'astronaut') {
            const visor = new THREE.Mesh(
                new THREE.SphereGeometry(0.25, 14, 12),
                new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.6, roughness: 0.12, transparent: true, opacity: 0.65 })
            );
            visor.position.y = 0.96;
            bodyGroup.add(visor);
        } else if (id === 'cyclo' || id === 'aodai') {
            const hat = new THREE.Mesh(
                new THREE.ConeGeometry(0.42, 0.26, 16),
                new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.72 })
            );
            hat.position.y = 1.24;
            hat.castShadow = true;
            bodyGroup.add(hat);
        } else if (id === 'shipper') {
            const helmet = new THREE.Mesh(
                new THREE.SphereGeometry(0.26, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
                new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.3 })
            );
            helmet.position.y = 0.99;
            bodyGroup.add(helmet);
        } else if (id === 'robot') {
            const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 6), new THREE.MeshStandardMaterial({ color: 0xf5a623 }));
            ant.position.y = 1.26;
            bodyGroup.add(ant);
            const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.8 }));
            tip.position.y = 1.42;
            bodyGroup.add(tip);
        } else {
            const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 14), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 }));
            brim.position.y = 1.15;
            bodyGroup.add(brim);
            const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.32, 12), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 }));
            crown.position.y = 1.32;
            bodyGroup.add(crown);
            const band = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.07, 12), new THREE.MeshStandardMaterial({ color: 0xf5a623, metalness: 0.5 }));
            band.position.y = 1.2;
            bodyGroup.add(band);
        }

        return {
            group: g,
            skinId: id,
            isHumanoid: false,
            isGlb: false,
            bodyGroup
        };
    }

    setSaiyanForm(playerId, formId = 'base', duration = 1.45) {
        const entry = this.tokens.get(playerId);
        if (!entry || !entry.isSaiyan || entry.isGlb) return;
        this._applySaiyanFormVisual(entry, formId);
        entry.formState = formId === 'base' ? null : { formId, t: 0, duration };
    }

    _applySaiyanFormVisual(entry, formId) {
        if (!entry.isSaiyan || entry.isGlb) return;
        const b = entry.baseSpec;
        entry.auraShell.visible = false;
        entry.auraOuter.visible = false;
        entry.saiyamanGear.visible = false;
        entry.redCape.visible = false;
        entry.ssj4Tail.visible = false;
        entry.hairGroup.scale.set(1, 1, 1);
        entry.torsoMat.color.setHex(0xffffff);
        if (entry.faceMat) {
            entry.faceMat.map = getFaceTexture(entry.skinId, formId);
            entry.faceMat.needsUpdate = true;
        }

        if (formId === 'base') {
            entry.hairMat.color.setHex(b.hair);
            entry.hairMat.emissive.setHex(0x000000);
            entry.hairMat.emissiveIntensity = 0;
            return;
        }

        const presets = {
            ssj1: { hair: 0xfde047, hairE: 0xfacc15, aura: 0xfacc15, auraOp: 0.42 },
            ssj2: { hair: 0xfef08a, hairE: 0xfacc15, aura: 0xfde047, auraOp: 0.56, outer: 0x60a5fa, outerOp: 0.28 },
            ssjblue: { hair: 0x38bdf8, hairE: 0x0284c7, aura: 0x38bdf8, auraOp: 0.55 },
            ssjgod: { hair: 0xef4444, hairE: 0xdc2626, aura: 0xf97316, auraOp: 0.52 },
            mystic: { hair: b.hair, hairE: 0x94a3b8, aura: 0xf8fafc, auraOp: 0.42 },
            beast: { hair: 0xf1f5f9, hairE: 0xcbd5e1, aura: 0xe2e8f0, auraOp: 0.55, outer: 0xa855f7, outerOp: 0.36, hairScaleY: 1.48 },
            ssj_rage: { hair: 0xfde047, hairE: 0xfacc15, aura: 0xfacc15, auraOp: 0.52, outer: 0x3b82f6, outerOp: 0.42 },
            ssj4: { hair: 0x09090b, hairE: 0x000000, aura: 0xef4444, auraOp: 0.48, fur: true },
            great_saiyaman: { hair: b.hair, hairE: 0x000000, aura: 0x22c55e, auraOp: 0.35, saiyaman: true }
        };
        const p = presets[formId] || presets.ssj1;
        entry.hairMat.color.setHex(p.hair);
        entry.hairMat.emissive.setHex(p.hairE);
        entry.hairMat.emissiveIntensity = p.hairE ? 0.42 : 0;

        if (p.hairScaleY) entry.hairGroup.scale.set(1.06, p.hairScaleY, 1.06);
        entry.auraShell.visible = true;
        entry.auraShell.material.color.setHex(p.aura);
        entry.auraShell.material.opacity = p.auraOp;

        if (p.outer) {
            entry.auraOuter.visible = true;
            entry.auraOuter.material.color.setHex(p.outer);
            entry.auraOuter.material.opacity = p.outerOp;
        }
        if (p.saiyaman) {
            entry.saiyamanGear.visible = true;
            entry.redCape.visible = true;
        }
        if (p.fur) {
            entry.torsoMat.color.setHex(0xb91c1c);
            entry.ssj4Tail.visible = true;
        }
    }

    _buildKunaiFx() {
        const k = new THREE.Group();
        const mat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.38, 4), mat);
        blade.position.y = 0.24;
        k.add(blade);
        for (const side of [-1, 1]) {
            const prong = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.18, 4), mat);
            prong.position.set(side * 0.072, 0.16, 0);
            prong.rotation.z = -side * 0.42;
            k.add(prong);
        }
        return k;
    }

    _spawnCrowFlock(from, to) {
        const crows = [];
        const crowMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0f, roughness: 0.72 });
        const redAccentMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });

        for (let i = 0; i < 6; i++) {
            const c = new THREE.Group();
            const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), crowMat);
            body.scale.set(0.8, 0.6, 1.55);
            c.add(body);
            const lw = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.14), crowMat);
            lw.position.set(-0.16, 0.02, 0);
            c.add(lw);
            const rw = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.14), crowMat);
            rw.position.set(0.16, 0.02, 0);
            c.add(rw);
            if (i % 2 === 0) {
                const feather = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.12), redAccentMat);
                feather.position.set(0, -0.06, -0.14);
                c.add(feather);
            }
            c.position.copy(from).add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.6 + Math.random() * 0.4, (Math.random() - 0.5) * 0.4));
            this.fxRoot.add(c);
            crows.push({
                mesh: c, lw, rw, phase: Math.random() * Math.PI * 2,
                arcOffset: (Math.random() - 0.5) * 1.15, heightBoost: 0.7 + Math.random() * 0.85,
                spreadX: (Math.random() - 0.5) * 0.85, spreadZ: (Math.random() - 0.5) * 0.85
            });
        }
        return crows;
    }

    _spawnRaijinFx(from, to) {
        const kunai = this._buildKunaiFx();
        kunai.position.copy(from).add(new THREE.Vector3(0, 0.9, 0));
        this.fxRoot.add(kunai);
        const dir = new THREE.Vector3().subVectors(to, from);
        const dist = Math.max(0.5, dir.length());
        const beam = new THREE.Mesh(
            new THREE.CylinderGeometry(0.08, 0.08, dist, 8),
            new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0, blending: THREE.AdditiveBlending })
        );
        const mid = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);
        beam.position.set(mid.x, mid.y + 0.75, mid.z);
        beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        this.fxRoot.add(beam);
        const seal = new THREE.Mesh(
            new THREE.RingGeometry(0.32, 0.56, 20),
            new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0, side: THREE.DoubleSide })
        );
        seal.rotation.x = -Math.PI / 2;
        seal.position.set(to.x, to.y + 0.06, to.z);
        this.fxRoot.add(seal);
        return { kunai, beam, seal };
    }

    _cleanupHopFx(h) {
        if (!h?.fx) return;
        if (h.fx.crows) for (const c of h.fx.crows) this.fxRoot.remove(c.mesh);
        if (h.fx.kunai) this.fxRoot.remove(h.fx.kunai);
        if (h.fx.beam) { this.fxRoot.remove(h.fx.beam); h.fx.beam.geometry.dispose(); h.fx.beam.material.dispose(); }
        if (h.fx.seal) { this.fxRoot.remove(h.fx.seal); h.fx.seal.geometry.dispose(); h.fx.seal.material.dispose(); }
        h.fx = null;
    }

    _slotOffset(slotIndex, totalOnTile) {
        if (totalOnTile <= 1) return { x: 0, z: 0.22 };
        const angle = (slotIndex * Math.PI * 2) / totalOnTile;
        const r = totalOnTile <= 4 ? 0.52 : 0.66;
        return { x: Math.cos(angle) * r, z: Math.sin(angle) * r + 0.16 };
    }

    syncPlayers(players, tileEntries) {
        this._lastPlayers = players;
        this._lastTileEntries = tileEntries;
        const aliveIds = new Set(players.map((p) => p.id));
        for (const [id, entry] of this.tokens.entries()) {
            if (!aliveIds.has(id)) {
                if (entry.hop) this._cleanupHopFx(entry.hop);
                this.root.remove(entry.group);
                this.tokens.delete(id);
            }
        }

        const byTile = new Map();
        for (const p of players) {
            if (p.isBankrupt) continue;
            const list = byTile.get(p.position) || [];
            list.push(p);
            byTile.set(p.position, list);
        }

        for (const [tileIdx, groupPlayers] of byTile.entries()) {
            const tile = tileEntries.get(tileIdx);
            if (!tile) continue;
            groupPlayers.forEach((p, idx) => {
                const off = this._slotOffset(idx, groupPlayers.length);
                const tx = tile.worldX + off.x;
                const tz = tile.worldZ + off.z;
                const ty = tile.baseY + 0.12;

                let entry = this.tokens.get(p.id);
                if (entry && entry.skinId !== (p.skinId || '').toLowerCase()) {
                    if (entry.hop) this._cleanupHopFx(entry.hop);
                    this.root.remove(entry.group);
                    this.tokens.delete(p.id);
                    entry = null;
                }

                if (!entry) {
                    const built = this._buildFigurine(p.skinId, p.colorHex);
                    built.group.position.set(tx, ty, tz);
                    this.root.add(built.group);
                    entry = { ...built, player: p, tileIndex: tileIdx, hop: null, idlePhase: Math.random() * Math.PI * 2 };
                    this.tokens.set(p.id, entry);
                } else {
                    entry.player = p;
                    if (!entry.hop) entry.group.position.set(tx, ty, tz);
                    entry.tileIndex = tileIdx;
                }
            });
        }
    }

    hopToTile(playerId, toTileIndex, tileEntries) {
        const entry = this.tokens.get(playerId);
        const tile = tileEntries.get(toTileIndex);
        if (!entry || !tile) return null;
        if (entry.hop) this._cleanupHopFx(entry.hop);

        const from = entry.group.position.clone();
        const to = new THREE.Vector3(tile.worldX, tile.baseY + 0.12, tile.worldZ + 0.16);
        const skin = (entry.skinId || '').toLowerCase();

        let moveStyle = 'standard';
        let duration = 0.34;
        let fx = null;

        if (skin === 'naruto' || skin === 'sasuke') { moveStyle = 'ninja_run'; duration = 0.32; }
        else if (skin === 'itachi') { moveStyle = 'crows'; duration = 0.44; fx = { crows: this._spawnCrowFlock(from, to) }; }
        else if (skin === 'minato') { moveStyle = 'flying_raijin'; duration = 0.4; fx = this._spawnRaijinFx(from, to); }
        else if (skin === 'goku') {
            moveStyle = 'nimbus_flight'; duration = 0.34;
            this.setSaiyanForm(playerId, 'ssj1', 1.15);
            if (entry.nimbus) entry.nimbus.visible = true;
        } else if (isSaiyanSkinId(skin)) {
            moveStyle = 'saiyan_flight'; duration = 0.32;
            this.setSaiyanForm(playerId, 'ssj1', 1.15);
        }

        if (entry.isGlb) this._crossFadeGlb(entry, 'run');

        const dx = to.x - from.x;
        const dz = to.z - from.z;
        const yaw = Math.hypot(dx, dz) > 0.05 ? Math.atan2(dx, dz) : entry.group.rotation.y;

        entry.hop = { from, to, t: 0, duration, tileIndex: toTileIndex, moveStyle, yaw, fx, trailTimer: 0, teleported: false };
        entry.tileIndex = toTileIndex;
        return to;
    }

    playActionPose(playerId, actionKind) {
        const entry = this.tokens.get(playerId);
        if (!entry || !entry.isHumanoid) return;
        if (entry.isGlb) {
            this._crossFadeGlb(entry, 'attack');
            entry.actionPose = { kind: actionKind, t: 0, duration: 0.9 };
            return;
        }
        entry.actionPose = { kind: actionKind, t: 0, duration: 0.85 };
    }

    getTokenPosition(playerId) {
        const entry = this.tokens.get(playerId);
        return entry ? entry.group.position.clone() : null;
    }

    getTokenInfo(playerId) {
        const entry = this.tokens.get(playerId);
        if (!entry) return null;
        return { pos: entry.group.position.clone(), skinId: entry.skinId, colorHex: entry.player?.colorHex || '#F5A623', group: entry.group };
    }

    _resetPose(entry) {
        if (entry.isGlb) return;
        const hipY = entry.baseHipY ?? 0.72;
        if (entry.hips) { entry.hips.visible = true; entry.hips.position.y = hipY; entry.hips.rotation.set(0, 0, 0); }
        entry.bodyGroup.visible = true;
        entry.bodyGroup.rotation.set(0, 0, 0);
        if (entry.headGroup) entry.headGroup.rotation.set(0, 0, 0);
        if (entry.leftArm) entry.leftArm.rotation.set(0, 0, 0);
        if (entry.leftElbow) entry.leftElbow.rotation.set(0, 0, 0);
        if (entry.rightArm) entry.rightArm.rotation.set(0, 0, 0);
        if (entry.rightElbow) entry.rightElbow.rotation.set(0, 0, 0);
        if (entry.leftLeg) entry.leftLeg.rotation.set(0, 0, 0);
        if (entry.leftKnee) entry.leftKnee.rotation.set(0, 0, 0);
        if (entry.rightLeg) entry.rightLeg.rotation.set(0, 0, 0);
        if (entry.rightKnee) entry.rightKnee.rotation.set(0, 0, 0);
        if (entry.cloakTail) entry.cloakTail.rotation.set(0, 0, 0);
        entry.group.scale.set(1, 1, 1);
    }

    update(dt) {
        this._idleTime += dt;

        for (const entry of this.tokens.values()) {
            if (entry.isGlb && entry.mixer) entry.mixer.update(dt);
            const h = entry.hop;
            const hipY = entry.baseHipY ?? 0.72;

            if (!h) {
                if (entry.isHumanoid && !entry.isGlb && entry.hips) {
                    const ph = this._idleTime * 2.6 + (entry.idlePhase || 0);
                    const breath = Math.sin(ph);
                    entry.hips.position.y = hipY + breath * 0.015;
                    if (entry.cloakTail) entry.cloakTail.rotation.x = 0.05 + Math.sin(ph * 1.1) * 0.06;
                    if (entry.auraRing) {
                        const sc = 0.96 + breath * 0.05;
                        entry.auraRing.scale.set(sc, sc, 1);
                        entry.auraRing.material.opacity = 0.72 + breath * 0.14;
                    }
                    if (!entry.actionPose) {
                        if (entry.leftArm) entry.leftArm.rotation.x = breath * 0.05;
                        if (entry.leftElbow) entry.leftElbow.rotation.x = -0.18;
                        if (entry.rightArm) entry.rightArm.rotation.x = -breath * 0.05;
                        if (entry.rightElbow) entry.rightElbow.rotation.x = -0.18;
                        if (entry.leftLeg) entry.leftLeg.rotation.set(0, 0, 0);
                        if (entry.leftKnee) entry.leftKnee.rotation.set(0, 0, 0);
                        if (entry.rightLeg) entry.rightLeg.rotation.set(0, 0, 0);
                        if (entry.rightKnee) entry.rightKnee.rotation.set(0, 0, 0);
                        entry.bodyGroup.rotation.set(0, 0, 0);
                        if (entry.headGroup) entry.headGroup.rotation.set(0, 0, 0);
                    }
                }
            } else {
                h.t += dt;
                const p = Math.min(1, h.t / h.duration);

                if (entry.isGlb) {
                    entry.group.rotation.y = h.yaw;
                    entry.group.position.lerpVectors(h.from, h.to, p);
                    entry.group.position.y += Math.sin(p * Math.PI) * 0.35;
                } else if (h.moveStyle === 'ninja_run') {
                    entry.group.rotation.y = h.yaw;
                    entry.group.position.lerpVectors(h.from, h.to, p);
                    entry.group.position.y += Math.sin(p * Math.PI) * 0.22;

                    const env = Math.sin(p * Math.PI);
                    const stride = Math.sin(h.t * 28) * 0.92 * env;
                    entry.bodyGroup.rotation.x = 0.62 * env;
                    if (entry.headGroup) entry.headGroup.rotation.x = -0.34 * env;
                    if (entry.leftArm) entry.leftArm.rotation.x = -1.35 * env;
                    if (entry.rightArm) entry.rightArm.rotation.x = -1.35 * env;
                    if (entry.leftElbow) entry.leftElbow.rotation.x = -0.25 * env;
                    if (entry.rightElbow) entry.rightElbow.rotation.x = -0.25 * env;
                    if (entry.leftLeg) entry.leftLeg.rotation.x = stride;
                    if (entry.leftKnee) entry.leftKnee.rotation.x = Math.max(0, -stride * 0.75);
                    if (entry.rightLeg) entry.rightLeg.rotation.x = -stride;
                    if (entry.rightKnee) entry.rightKnee.rotation.x = Math.max(0, stride * 0.75);

                    h.trailTimer += dt;
                    if (h.trailTimer >= 0.065 && this.onStepTrail) {
                        h.trailTimer = 0;
                        this.onStepTrail(entry.group.position.clone(), entry.skinId === 'sasuke' ? '#60A5FA' : '#FDE68A');
                    }
                } else if (h.moveStyle === 'crows') {
                    entry.group.rotation.y = h.yaw;
                    if (entry.hips) entry.hips.visible = !(p > 0.08 && p < 0.88);
                    entry.group.position.copy(p < 0.5 ? h.from : h.to);
                    if (h.fx?.crows) {
                        const dir = new THREE.Vector3().subVectors(h.to, h.from).normalize();
                        const perp = new THREE.Vector3(-dir.z, 0, dir.x);
                        for (const c of h.fx.crows) {
                            const pos = new THREE.Vector3().lerpVectors(h.from, h.to, p);
                            const arc = Math.sin(p * Math.PI);
                            pos.y += 0.45 + arc * c.heightBoost;
                            pos.addScaledVector(perp, arc * c.arcOffset + (1 - arc) * c.spreadX * 0.45);
                            c.mesh.position.copy(pos);
                            c.mesh.rotation.y = h.yaw;
                            const flap = Math.sin(h.t * 28 + c.phase) * 0.72;
                            c.lw.rotation.z = flap;
                            c.rw.rotation.z = -flap;
                            c.mesh.scale.setScalar(Math.max(0.05, p < 0.12 ? (p / 0.12) : p > 0.85 ? ((1 - p) / 0.15) : 1));
                        }
                    }
                } else if (h.moveStyle === 'flying_raijin') {
                    entry.group.rotation.y = h.yaw;
                    if (p < 0.42) {
                        const kp = p / 0.42;
                        if (entry.rightArm) entry.rightArm.rotation.x = -1.55 * kp;
                        if (h.fx?.kunai) {
                            h.fx.kunai.position.lerpVectors(h.from, h.to, kp);
                            h.fx.kunai.position.y += 0.78 + Math.sin(kp * Math.PI) * 0.42;
                            h.fx.kunai.rotation.x = Math.PI / 2 + kp * Math.PI * 2;
                        }
                        if (h.fx?.seal) h.fx.seal.material.opacity = kp * 0.5;
                    } else if (p < 0.65) {
                        if (!h.teleported) {
                            h.teleported = true;
                            entry.group.position.copy(h.to);
                            if (this.onStepTrail) {
                                this.onStepTrail(h.from.clone(), '#FACC15');
                                this.onStepTrail(h.to.clone(), '#FDE047');
                            }
                        }
                        const fp = (p - 0.42) / 0.23;
                        if (h.fx?.beam) h.fx.beam.material.opacity = (1 - fp) * 0.92;
                        if (h.fx?.seal) { h.fx.seal.material.opacity = 0.85 * (1 - fp * 0.5); const s = 1 + fp * 0.6; h.fx.seal.scale.set(s, s, 1); }
                        if (h.fx?.kunai) h.fx.kunai.visible = false;
                        if (entry.hips) entry.hips.position.y = hipY - 0.08 * (1 - fp);
                    } else {
                        const sp = (p - 0.65) / 0.35;
                        if (h.fx?.beam) h.fx.beam.material.opacity = 0;
                        if (h.fx?.seal) h.fx.seal.material.opacity = Math.max(0, 0.4 * (1 - sp));
                        if (entry.hips) entry.hips.position.y = hipY;
                    }
                } else if (h.moveStyle === 'nimbus_flight' || h.moveStyle === 'saiyan_flight') {
                    entry.group.rotation.y = h.yaw;
                    entry.group.position.lerpVectors(h.from, h.to, p);
                    const lift = h.moveStyle === 'nimbus_flight' ? 0.85 : 0.72;
                    entry.group.position.y += Math.sin(p * Math.PI) * lift + 0.16;
                    const env = Math.sin(p * Math.PI);
                    entry.bodyGroup.rotation.x = 0.52 * env;
                    if (entry.headGroup) entry.headGroup.rotation.x = -0.3 * env;
                    if (entry.leftArm) entry.leftArm.rotation.x = h.moveStyle === 'nimbus_flight' ? -0.35 * env : -1.05 * env;
                    if (entry.rightArm) entry.rightArm.rotation.x = h.moveStyle === 'nimbus_flight' ? -0.35 * env : -1.05 * env;
                    if (entry.leftKnee) entry.leftKnee.rotation.x = 0.35 * env;
                    if (entry.rightKnee) entry.rightKnee.rotation.x = 0.2 * env;
                    if (entry.nimbus) { entry.nimbus.visible = true; entry.nimbus.rotation.y += dt * 1.4; }
                    h.trailTimer += dt;
                    if (h.trailTimer >= 0.065 && this.onStepTrail) {
                        h.trailTimer = 0;
                        this.onStepTrail(entry.group.position.clone(), '#FACC15');
                    }
                } else {
                    entry.group.position.lerpVectors(h.from, h.to, p);
                    entry.group.position.y += Math.sin(p * Math.PI) * 1.45;
                    if (p < 0.2) { const s = 1 - Math.sin((p / 0.2) * Math.PI) * 0.14; entry.group.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); }
                    else if (p < 0.85) { entry.group.scale.set(0.92, 1.14, 0.92); }
                    else { const k = (p - 0.85) / 0.15; const s = 1 - Math.sin(k * Math.PI) * 0.18; entry.group.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); }
                }

                if (p >= 1) {
                    this._cleanupHopFx(h);
                    this._resetPose(entry);
                    if (entry.isGlb) this._crossFadeGlb(entry, 'idle');
                    if (entry.nimbus) entry.nimbus.visible = false;
                    entry.group.position.copy(h.to);
                    const landedPos = h.to.clone();
                    const landedColor = entry.player?.colorHex || '#F5A623';
                    entry.hop = null;
                    if (this.onLanded) this.onLanded(landedPos, landedColor, h.tileIndex);
                }
            }

            // Dynamic Saiyan transformation timer & aura shimmer
            if (entry.isSaiyan && !entry.isGlb && entry.formState) {
                entry.formState.t += dt;
                if (entry.auraShell?.visible) {
                    const pulse = 0.94 + Math.sin(this._idleTime * 24) * 0.09;
                    entry.auraShell.scale.set(pulse, 1 + Math.sin(this._idleTime * 19) * 0.06, pulse);
                    entry.auraShell.rotation.y += dt * 5;
                }
                if (entry.auraOuter?.visible) entry.auraOuter.rotation.y -= dt * 4;
                if (entry.formState.t >= entry.formState.duration && !entry.hop) {
                    this._applySaiyanFormVisual(entry, 'base');
                    entry.formState = null;
                }
            }

            // Layer 3: short Jutsu / Ultimate Action Pose
            if (entry.isHumanoid && entry.actionPose) {
                const ap = entry.actionPose;
                ap.t += dt;
                const p = Math.min(1, ap.t / ap.duration);
                const e = Math.sin(p * Math.PI);

                if (!entry.isGlb) {
                    if (ap.kind === 'shadow_clone') {
                        if (entry.leftArm) { entry.leftArm.rotation.x = -1.1 * e; entry.leftArm.rotation.z = 0.45 * e; }
                        if (entry.leftElbow) entry.leftElbow.rotation.x = -0.65 * e;
                        if (entry.rightArm) { entry.rightArm.rotation.x = -1.1 * e; entry.rightArm.rotation.z = -0.45 * e; }
                        if (entry.rightElbow) entry.rightElbow.rotation.x = -0.65 * e;
                        entry.bodyGroup.rotation.x = 0.12 * e;
                    } else if (ap.kind === 'fireball') {
                        entry.bodyGroup.rotation.x = p < 0.35 ? -0.25 * (p / 0.35) : 0.25 * Math.sin(((p - 0.35) / 0.65) * Math.PI);
                        if (entry.leftArm) entry.leftArm.rotation.x = -1.45 * e;
                        if (entry.rightArm) entry.rightArm.rotation.x = -1.45 * e;
                    } else if (ap.kind === 'toad_summon') {
                        if (entry.hips) entry.hips.position.y = hipY - 0.2 * e;
                        entry.bodyGroup.rotation.x = 0.6 * e;
                        if (entry.rightArm) entry.rightArm.rotation.x = -1.1 * e;
                        if (entry.leftLeg) entry.leftLeg.rotation.x = -0.4 * e;
                        if (entry.leftKnee) entry.leftKnee.rotation.x = 0.6 * e;
                        if (entry.rightLeg) entry.rightLeg.rotation.x = 0.3 * e;
                        if (entry.rightKnee) entry.rightKnee.rotation.x = 0.45 * e;
                    } else if (ap.kind === 'rasengan' || ap.kind === 'chidori' || ap.kind === 'dragon_fist' || ap.kind === 'makankosappo') {
                        entry.bodyGroup.rotation.x = 0.24 * e;
                        entry.bodyGroup.rotation.y = -0.26 * e;
                        if (entry.rightArm) entry.rightArm.rotation.x = -1.65 * e;
                        if (entry.rightElbow) entry.rightElbow.rotation.x = -0.2 * e;
                        if (entry.leftArm) entry.leftArm.rotation.x = 0.65 * e;
                    } else if (ap.kind === 'sharingan') {
                        if (entry.rightArm) { entry.rightArm.rotation.x = -1.85 * e; entry.rightArm.rotation.z = -0.2 * e; }
                        if (entry.rightElbow) entry.rightElbow.rotation.x = -0.8 * e;
                        if (entry.headGroup) entry.headGroup.rotation.y = 0.22 * e;
                    } else if (['kamehameha', 'final_flash', 'galick_gun', 'masenko', 'burning_attack'].includes(ap.kind)) {
                        entry.bodyGroup.rotation.x = 0.22 * e;
                        if (entry.leftArm) entry.leftArm.rotation.x = -1.55 * e;
                        if (entry.rightArm) entry.rightArm.rotation.x = -1.55 * e;
                        if (entry.leftElbow) entry.leftElbow.rotation.x = -0.22 * e;
                        if (entry.rightElbow) entry.rightElbow.rotation.x = -0.22 * e;
                    } else if (ap.kind === 'genkidama') {
                        if (entry.leftArm) { entry.leftArm.rotation.x = -2.85 * e; entry.leftArm.rotation.z = 0.35 * e; }
                        if (entry.rightArm) { entry.rightArm.rotation.x = -2.85 * e; entry.rightArm.rotation.z = -0.35 * e; }
                        if (entry.headGroup) entry.headGroup.rotation.x = -0.3 * e;
                    } else if (ap.kind === 'final_explosion') {
                        if (entry.leftArm) { entry.leftArm.rotation.z = 1.2 * e; entry.leftArm.rotation.x = -0.4 * e; }
                        if (entry.rightArm) { entry.rightArm.rotation.z = -1.2 * e; entry.rightArm.rotation.x = -0.4 * e; }
                        entry.bodyGroup.rotation.x = -0.22 * e;
                    } else if (ap.kind === 'sword_of_hope') {
                        const slash = p < 0.45 ? -2.7 * (p / 0.45) : (-2.7 + ((p - 0.45) / 0.55) * 2.1);
                        if (entry.rightArm) entry.rightArm.rotation.x = slash;
                        entry.bodyGroup.rotation.x = p > 0.45 ? 0.35 * Math.sin(((p - 0.45) / 0.55) * Math.PI) : 0;
                    }
                }

                if (p >= 1) {
                    entry.actionPose = null;
                    if (entry.isGlb) this._crossFadeGlb(entry, 'idle');
                    else if (!entry.hop) this._resetPose(entry);
                }
            }
        }
    }

    dispose() {
        for (const entry of this.tokens.values()) {
            if (entry.hop) this._cleanupHopFx(entry.hop);
        }
        this.scene.remove(this.root);
        this.scene.remove(this.fxRoot);
        this.tokens.clear();
    }
}
