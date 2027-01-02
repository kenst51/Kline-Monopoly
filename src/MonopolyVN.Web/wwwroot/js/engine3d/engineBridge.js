import { SceneCore } from './SceneCore.js';
import { LightingRig } from './LightingRig.js';
import { CameraRig } from './CameraRig.js';
import { TextureFactory } from './TextureFactory.js';
import { BoardBuilder, buildSampleBoardSnapshot } from './BoardBuilder.js';
import { BuildingFactory } from './BuildingFactory.js';
import { TokenFactory } from './TokenFactory.js';
import { DiceRig } from './DiceRig.js';
import { VfxSystem } from './VfxSystem.js';
import * as THREE from 'three';
import { mountGameUi } from './GameUiController.js';

/**
 * engineBridge.js: single public entry point exposed on window.klineEngine3d
 * for Blazor IJSRuntime and the standalone engine3d-preview.html sandbox.
 */
let active = null;

function createPreviewPlayers() {
    return [
        { id: 'p1', name: 'Tỷ Phú', skinId: 'tycoon', colorHex: '#F5A623', position: 0, isBankrupt: false },
        { id: 'p2', name: 'Phi Hành Gia', skinId: 'astronaut', colorHex: '#38BDF8', position: 10, isBankrupt: false },
        { id: 'p3', name: 'Áo Dài', skinId: 'aodai', colorHex: '#F472B6', position: 20, isBankrupt: false },
        { id: 'p4', name: 'Shipper', skinId: 'shipper', colorHex: '#22C55E', position: 30, isBankrupt: false }
    ];
}

function populateShowcaseBuildings(snapshot) {
    if (!snapshot?.tiles) return;
    const sampleLevels = {
        1: [1, '#F5A623'], 3: [5, '#F5A623'], 6: [2, '#38BDF8'], 9: [3, '#38BDF8'],
        11: [4, '#F472B6'], 18: [5, '#22C55E'], 19: [5, '#F472B6'],
        23: [5, '#38BDF8'], 29: [5, '#F5A623'], 34: [5, '#22C55E'], 39: [5, '#F5A623']
    };
    for (const [idxStr, [lvl, col]] of Object.entries(sampleLevels)) {
        const t = snapshot.tiles[Number(idxStr)];
        if (t) {
            t.houses = lvl;
            t.ownerColor = col;
        }
    }
}

function syncAllVisuals(animateBuildings = false) {
    if (!active) return;
    active.buildingFactory.reRegisterEmissives();
    for (const entry of active.boardBuilder.tileEntries.values()) {
        active.buildingFactory.syncTile(entry, animateBuildings);
    }
    const players = active.currentSnapshot?.players || [];
    active.tokenFactory.syncPlayers(players, active.boardBuilder.tileEntries);
    active.diceRig.setRestPosition(active.boardBuilder.diceTrayCenter);
    active.vfx.setTileEntries(active.boardBuilder.tileEntries);
    active.vfx.setInteractiveDiceTray(active.boardBuilder.diceTrayHitMesh);
}

function mountInternal(containerId, options = {}) {
    unmount();
    const el = document.getElementById(containerId);
    if (!el) return false;

    const quality = options.quality === 'low' ? 'low' : 'high';
    const theme = options.theme === 'dark' ? 'dark' : 'light';
    const snapshot = options.snapshot || buildSampleBoardSnapshot(options.shape || 'Square', options.playerCount || 4);
    if (!options.snapshot) {
        snapshot.players = createPreviewPlayers();
        if (options.showcase !== false) populateShowcaseBuildings(snapshot);
    }

    const core = new SceneCore(el, { quality });
    const lighting = new LightingRig(core);
    lighting.setTheme(theme, true);

    const maxAniso = core.renderer.capabilities.getMaxAnisotropy?.() || 4;
    const textureFactory = new TextureFactory(maxAniso);
    const boardBuilder = new BoardBuilder(core.scene, lighting, textureFactory);
    boardBuilder.setTheme(theme);
    boardBuilder.buildBoard(snapshot, theme);

    const buildingFactory = new BuildingFactory(lighting);
    const tokenFactory = new TokenFactory(core.scene);
    const diceRig = new DiceRig(core.scene, textureFactory);
    const vfx = new VfxSystem(core.scene, core.camera, core.renderer.domElement, quality);

    const cameraRig = new CameraRig(core);
    cameraRig.setBoardSpan(boardBuilder.currentSpan, boardBuilder.boardWidth, boardBuilder.boardHeight);
    const phone = options.adaptiveCamera && window.matchMedia('(max-width: 900px)').matches;
    cameraRig.setPreset(phone ? 'follow' : (options.preset || 'iso'), true);
    cameraRig.setAutoOrbit(!!options.autoOrbit);
    cameraRig.setShakeEnabled(!options.reduceMotion);

    const dotNetRef = options.dotNetRef || null;

    tokenFactory.onLanded = (pos, colorHex, tileIndex) => {
        vfx.spawnLandingRing(pos, colorHex);
        vfx.spawnBurst(pos, colorHex, quality === 'high' ? 8 : 3);
        if (options.onTileLanded) options.onTileLanded(tileIndex);
    };

    tokenFactory.onStepTrail = (pos, colorHex) => {
        vfx.spawnBurst(pos, colorHex, quality === 'high' ? 3 : 2);
    };

    diceRig.onBounce = () => {
        cameraRig.addTrauma(0.18);
    };

    vfx.onTileHovered = (tileIndex) => {
        if (options.onTileHovered) options.onTileHovered(tileIndex);
        if (dotNetRef) {
            try { dotNetRef.invokeMethodAsync('OnTileHovered', tileIndex); } catch {}
        }
    };

    vfx.onTileClicked = (tileIndex) => {
        if (options.onTileClicked) options.onTileClicked(tileIndex);
        if (dotNetRef) {
            try { dotNetRef.invokeMethodAsync('OnTileClicked', tileIndex); } catch {}
        }
    };

    vfx.onDiceTrayClicked = () => {
        if (options.onDiceTrayClicked) options.onDiceTrayClicked();
        if (dotNetRef) {
            try { dotNetRef.invokeMethodAsync('OnDiceTrayClicked'); } catch {}
        }
    };

    // Global Desktop keyboard shortcut bridge (ignores text inputs)
    const onKeyShortcut = (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.repeat) return;
        const tag = (e.target?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
        if (e.key !== 'Escape' && (tag === 'button' || tag === 'a' || document.querySelector('.modal-backdrop'))) return;
        if (cameraRig.preset === 'fpv' && cameraRig.freeWalk) return;
        const key = e.key === ' ' ? 'Space' : e.key;
        if (['Space', 'b', 'B', 'r', 'R', 'f', 'F', '1', '2', '3', '4', '5', 'Escape'].includes(key)) {
            if (key === 'Space') e.preventDefault();
            if (dotNetRef) {
                try { dotNetRef.invokeMethodAsync('OnKeyShortcut', key.toLowerCase()); } catch {}
            }
        }
    };
    window.addEventListener('keydown', onKeyShortcut);

    active = {
        core,
        lighting,
        cameraRig,
        textureFactory,
        boardBuilder,
        buildingFactory,
        tokenFactory,
        diceRig,
        vfx,
        currentSnapshot: snapshot,
        dotNetRef,
        onKeyShortcut
    };
    const marker = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.055, 6, 32),
        new THREE.MeshBasicMaterial({ color: '#c08029', depthTest: false }));
    marker.rotation.x = -Math.PI / 2;
    marker.renderOrder = 10;
    core.scene.add(marker);
    active.turnMarker = marker;
    cameraRig.onModeChanged = mode => dotNetRef?.invokeMethodAsync('OnCameraModeChanged', mode).catch(() => {});
    vfx.isBlocked = () => !!document.querySelector('.modal-backdrop, .hud-chat-drawer');
    active.disposeUi = options.adaptiveCamera ? mountGameUi(el, cameraRig, core) : () => {};
    core.onResize = () => cameraRig.resize();

    syncAllVisuals(false);

    core.start((dt, elapsed) => {
        lighting.update(dt);
        boardBuilder.update(elapsed, dt);
        buildingFactory.update(dt);
        tokenFactory.update(dt);
        const currentId = active.currentSnapshot?.currentPlayerId || active.currentSnapshot?.players?.[0]?.id;
        const token = tokenFactory.getTokenInfo(currentId);
        marker.visible = !!token?.pos;
        if (token?.pos) {
            cameraRig.setFollowFocus(token.pos.x, token.pos.y + 0.5, token.pos.z);
            marker.position.set(token.pos.x, token.pos.y + 0.08, token.pos.z);
            marker.material.color.set(token.colorHex || '#c08029');
            marker.scale.setScalar(cameraRig.reduceMotion ? 1 : 1 + Math.sin(elapsed * 3) * 0.06);
        }
        cameraRig.update(dt);
        diceRig.update(dt);
        vfx.update(dt);
    });

    if (options.exposeDebug) {
        window.__kline3dDebug = { core, lighting, cameraRig, boardBuilder, buildingFactory, tokenFactory, diceRig, vfx };
    }
    return true;
}

function mount(containerId, snapshot, options = {}) {
    return mountInternal(containerId, { ...options, snapshot });
}

function mountPreview(containerId, options = {}) {
    return mountInternal(containerId, { ...options, autoOrbit: options.autoOrbit !== false, exposeDebug: true });
}

function syncState(snapshot, animateBuildings = true) {
    if (!active || !snapshot) return;
    const prevShape = active.currentSnapshot?.boardShape;
    const prevCount = active.currentSnapshot?.tiles?.length || 0;
    active.currentSnapshot = snapshot;

    if (snapshot.boardShape !== prevShape || (snapshot.tiles?.length || 0) !== prevCount) {
        active.buildingFactory.clear();
        active.boardBuilder.buildBoard(snapshot, active.lighting.theme);
        active.cameraRig.setBoardSpan(active.boardBuilder.currentSpan, active.boardBuilder.boardWidth, active.boardBuilder.boardHeight);
        active.cameraRig.resize();
    } else {
        // Patch tile data & visual flags in-place without rebuilding entire board
        for (const t of (snapshot.tiles || [])) {
            const entry = active.boardBuilder.tileEntries.get(t.index);
            if (!entry) continue;
            const prev = entry.data || {};
            const texDirty = prev.ownerColor !== t.ownerColor
                || prev.ownerName !== t.ownerName
                || (prev.houses || 0) !== (t.houses || 0);
            entry.data = t;
            if (entry.ownerRing) {
                entry.ownerRing.visible = !!t.ownerColor;
                if (t.ownerColor) {
                    entry.ownerRing.material.color.set(t.ownerColor);
                    entry.ownerRing.material.emissive.set(t.ownerColor);
                }
            }
            if (entry.mortgageStamp) {
                entry.mortgageStamp.visible = !!t.isMortgaged;
            }
            if (entry.baseMesh?.material?.[2]) {
                if (texDirty) {
                    entry.baseMesh.material[2].map = active.textureFactory.getTileTexture(t, active.lighting.theme);
                    entry.baseMesh.material[2].needsUpdate = true;
                }
                entry.baseMesh.material[2].color.setHex(t.isMortgaged ? 0x8b8b8b : 0xffffff);
            }
        }
    }

    syncAllVisuals(animateBuildings);
}

function playDiceRoll(die1, die2, mode = 'both') {
    if (!active) return;
    active.diceRig.roll(die1, die2, mode);
}

function hopToken(playerId, toTileIndex, followCamera = false) {
    if (!active) return;
    const dest = active.tokenFactory.hopToTile(playerId, toTileIndex, active.boardBuilder.tileEntries);
    if (dest && followCamera && (!active.currentSnapshot.currentPlayerId || playerId === active.currentSnapshot.currentPlayerId)) {
        active.cameraRig.setFollowFocus(dest.x, dest.y + 0.6, dest.z);
    }
    const tile = active.boardBuilder.tileEntries.get(toTileIndex);
    if (tile) {
        active.cameraRig.setFpvPose(tile.worldX, tile.worldZ, tile.faceYaw);
    }
}

function triggerBuildFx(tileIndex, colorHex = '#FFB800') {
    if (!active) return;
    const entry = active.boardBuilder.tileEntries.get(tileIndex);
    if (!entry) return;
    active.buildingFactory.syncTile(entry, true);
    active.vfx.spawnBurst({ x: entry.worldX, y: entry.baseY + 0.35, z: entry.worldZ }, colorHex, 14);
    active.cameraRig.addTrauma(0.16);
}

function playCardDrawFx(deckKind = 'chance') {
    if (!active) return;
    active.boardBuilder.playCardDrawFx(deckKind);
}

function setPotentialTargets(tileIndices = []) {
    if (!active) return;
    active.vfx.setPotentialTargets(tileIndices);
}

function setShapePreview(shape, playerCount = 4) {
    if (!active) return;
    const snapshot = buildSampleBoardSnapshot(shape, playerCount);
    snapshot.players = createPreviewPlayers();
    populateShowcaseBuildings(snapshot);
    active.currentSnapshot = snapshot;
    active.buildingFactory.clear();
    active.boardBuilder.buildBoard(snapshot, active.lighting.theme);
    active.cameraRig.setBoardSpan(active.boardBuilder.currentSpan);
    syncAllVisuals(true);
    active.cameraRig.fitBoard();
}

function previewHopRandom() {
    if (!active) return;
    const n = active.currentSnapshot?.tiles?.length || 40;
    const p1 = active.currentSnapshot?.players?.[0];
    if (!p1) return;
    const nextIdx = (p1.position + 1 + Math.floor(Math.random() * 4)) % n;
    p1.position = nextIdx;
    hopToken('p1', nextIdx, active.cameraRig.preset === 'follow');
}

function previewBuildWave() {
    if (!active) return;
    const idx = [1, 6, 9, 11, 18, 29, 34, 39][Math.floor(Math.random() * 8)];
    const t = active.currentSnapshot?.tiles?.[idx];
    if (!t) return;
    t.ownerColor = '#F5A623';
    t.houses = ((t.houses || 0) % 5) + 1;
    triggerBuildFx(idx, '#FFB800');
}

function setTheme(theme) {
    if (!active) return;
    active.lighting.setTheme(theme, false);
    active.boardBuilder.setTheme(theme);
    if (active.currentSnapshot) {
        active.buildingFactory.clear();
        active.boardBuilder.buildBoard(active.currentSnapshot, theme);
        syncAllVisuals(false);
    }
}

function playVipJutsu(playerId, triggerType = 'income') {
    if (!active) return;
    const info = active.tokenFactory.getTokenInfo(playerId);
    if (!info) return;
    const skin = (info.skinId || '').toLowerCase();
    const pos = info.pos;
    const yaw = info.group?.rotation?.y || 0;
    const isCard = triggerType === 'card_tile' || triggerType === 'community_tile' || triggerType === 'chance_tile';

    // --- Shinobi VIP ---
    if (triggerType === 'income') {
        if (skin === 'naruto') {
            active.tokenFactory.playActionPose(playerId, 'shadow_clone');
            active.vfx.spawnShadowClone(pos, info.colorHex);
            active.cameraRig.addTrauma(0.14);
        } else if (skin === 'sasuke' || skin === 'itachi') {
            active.tokenFactory.playActionPose(playerId, 'fireball');
            active.vfx.spawnFireball(pos);
            active.cameraRig.addTrauma(0.18);
        } else if (skin === 'minato') {
            active.tokenFactory.playActionPose(playerId, 'toad_summon');
            active.vfx.spawnToadSummon(pos);
            active.cameraRig.addTrauma(0.18);
        }
    } else if (isCard) {
        if (skin === 'naruto' || skin === 'minato') {
            active.tokenFactory.playActionPose(playerId, 'rasengan');
            active.vfx.spawnRasengan(pos);
            active.cameraRig.addTrauma(0.22);
        } else if (skin === 'sasuke') {
            active.tokenFactory.playActionPose(playerId, 'chidori');
            active.vfx.spawnChidori(pos);
            active.cameraRig.addTrauma(0.24);
        } else if (skin === 'itachi') {
            active.tokenFactory.playActionPose(playerId, 'sharingan');
            active.vfx.spawnSharingan3D(pos);
            active.cameraRig.addTrauma(0.2);
            window.klineFx?.triggerSharinganOverlay();
        }
    }

    // --- Saiyan VIP ---
    if (skin === 'goku') {
        if (triggerType === 'income') {
            active.tokenFactory.setSaiyanForm(playerId, 'ssj2', 1.45);
            active.tokenFactory.playActionPose(playerId, 'kamehameha');
            active.vfx.spawnSaiyanBeam(pos, yaw, { color: '#38BDF8' });
            active.cameraRig.addTrauma(0.22);
        } else if (triggerType === 'community_tile') {
            active.tokenFactory.setSaiyanForm(playerId, 'ssjblue', 1.55);
            active.tokenFactory.playActionPose(playerId, 'genkidama');
            active.vfx.spawnGenkidama(pos);
            active.cameraRig.addTrauma(0.26);
        } else if (triggerType === 'chance_tile' || triggerType === 'card_tile') {
            active.tokenFactory.setSaiyanForm(playerId, 'ssjgod', 1.55);
            active.tokenFactory.playActionPose(playerId, 'dragon_fist');
            active.vfx.spawnDragonFist(pos);
            active.cameraRig.addTrauma(0.26);
        }
    } else if (skin === 'vegeta') {
        if (triggerType === 'income') {
            active.tokenFactory.setSaiyanForm(playerId, 'ssj2', 1.45);
            active.tokenFactory.playActionPose(playerId, 'final_flash');
            active.vfx.spawnSaiyanBeam(pos, yaw, { color: '#FACC15' });
            active.cameraRig.addTrauma(0.22);
        } else if (triggerType === 'community_tile') {
            active.tokenFactory.setSaiyanForm(playerId, 'ssjblue', 1.55);
            active.tokenFactory.playActionPose(playerId, 'final_explosion');
            active.vfx.spawnFinalExplosion(pos);
            active.cameraRig.addTrauma(0.28);
        } else if (triggerType === 'chance_tile' || triggerType === 'card_tile') {
            active.tokenFactory.setSaiyanForm(playerId, 'ssjgod', 1.55);
            active.tokenFactory.playActionPose(playerId, 'galick_gun');
            active.vfx.spawnSaiyanBeam(pos, yaw, { color: '#A855F7' });
            active.cameraRig.addTrauma(0.22);
        }
    } else if (skin === 'gohan') {
        if (triggerType === 'income') {
            active.tokenFactory.setSaiyanForm(playerId, 'great_saiyaman', 1.45);
            active.tokenFactory.playActionPose(playerId, 'kamehameha');
            active.vfx.spawnSaiyanBeam(pos, yaw, { color: '#38BDF8' });
            active.cameraRig.addTrauma(0.22);
        } else if (triggerType === 'community_tile') {
            active.tokenFactory.setSaiyanForm(playerId, 'mystic', 1.5);
            active.tokenFactory.playActionPose(playerId, 'masenko');
            active.vfx.spawnSaiyanBeam(pos, yaw, { color: '#FDE047' });
            active.cameraRig.addTrauma(0.22);
        } else if (triggerType === 'chance_tile' || triggerType === 'card_tile') {
            active.tokenFactory.setSaiyanForm(playerId, 'beast', 1.6);
            active.tokenFactory.playActionPose(playerId, 'makankosappo');
            active.vfx.spawnSaiyanBeam(pos, yaw, { color: '#E879F9', spiral: true });
            active.cameraRig.addTrauma(0.26);
        }
    } else if (skin === 'trunks') {
        if (triggerType === 'income') {
            active.tokenFactory.setSaiyanForm(playerId, 'ssj2', 1.45);
            active.tokenFactory.playActionPose(playerId, 'burning_attack');
            active.vfx.spawnSaiyanBeam(pos, yaw, { color: '#FB923C' });
            active.cameraRig.addTrauma(0.22);
        } else if (triggerType === 'community_tile') {
            active.tokenFactory.setSaiyanForm(playerId, 'ssj_rage', 1.55);
            active.tokenFactory.playActionPose(playerId, 'sword_of_hope');
            active.vfx.spawnSwordOfHope(pos, yaw);
            active.cameraRig.addTrauma(0.26);
        } else if (triggerType === 'chance_tile' || triggerType === 'card_tile') {
            active.tokenFactory.setSaiyanForm(playerId, 'ssj4', 1.55);
            active.tokenFactory.playActionPose(playerId, 'final_flash');
            active.vfx.spawnSaiyanBeam(pos, yaw, { color: '#EF4444' });
            active.cameraRig.addTrauma(0.24);
        }
    }
}

function setPreviewVipSquad() {
    if (!active || !active.currentSnapshot) return;
    active.currentSnapshot.players = [
        { id: 'vip_naruto', name: 'Naruto', skinId: 'naruto', colorHex: '#F97316', position: 0, isBankrupt: false },
        { id: 'vip_sasuke', name: 'Sasuke', skinId: 'sasuke', colorHex: '#3B82F6', position: 2, isBankrupt: false },
        { id: 'vip_itachi', name: 'Itachi', skinId: 'itachi', colorHex: '#DC2626', position: 4, isBankrupt: false },
        { id: 'vip_minato', name: 'Minato', skinId: 'minato', colorHex: '#FACC15', position: 6, isBankrupt: false }
    ];
    syncAllVisuals(false);
}

function setPreviewSaiyanSquad() {
    if (!active || !active.currentSnapshot) return;
    active.currentSnapshot.players = [
        { id: 'vip_goku', name: 'Goku', skinId: 'goku', colorHex: '#F97316', position: 0, isBankrupt: false },
        { id: 'vip_vegeta', name: 'Vegeta', skinId: 'vegeta', colorHex: '#2563EB', position: 2, isBankrupt: false },
        { id: 'vip_gohan', name: 'Gohan', skinId: 'gohan', colorHex: '#7C3AED', position: 4, isBankrupt: false },
        { id: 'vip_trunks', name: 'Trunks', skinId: 'trunks', colorHex: '#38BDF8', position: 6, isBankrupt: false }
    ];
    syncAllVisuals(false);
}

function previewVipAction(action = 'hop') {
    if (!active || !active.currentSnapshot?.players?.length) return;
    const n = active.currentSnapshot.tiles?.length || 40;
    for (const p of active.currentSnapshot.players) {
        if (action === 'hop') {
            const nextIdx = (p.position + 1) % n;
            p.position = nextIdx;
            hopToken(p.id, nextIdx, false);
        } else if (action === 'income' || action === 'card_tile' || action === 'community_tile' || action === 'chance_tile') {
            playVipJutsu(p.id, action);
        }
    }
}

function setQuality(quality) {
    if (!active) return;
    active.core.applyQuality(quality);
    active.lighting.applyQuality(quality);
    active.vfx.setQuality(quality);
}

function setCameraPreset(preset, instant = false) {
    if (!active) return;
    active.cameraRig.setPreset(preset, instant);
}

function rotateBoard90() {
    if (!active) return;
    active.cameraRig.rotateBoard90();
}

function fitBoard() {
    if (!active) return;
    active.cameraRig.fitBoard();
}

function setFreeWalk(enabled) {
    if (!active) return;
    active.cameraRig.setFreeWalk(enabled);
}

function setAutoOrbit(enabled) {
    if (!active) return;
    active.cameraRig.setAutoOrbit(enabled);
}

function addShake(amount = 0.32) {
    if (!active) return;
    active.cameraRig.addTrauma(amount);
}

function setShakeEnabled(enabled) {
    if (!active) return;
    active.cameraRig.setShakeEnabled(!!enabled);
}

function playMoneyTransferFx(fromPlayerId, toPlayerId, amount = 500) {
    if (!active) return;
    const fromInfo = active.tokenFactory.getTokenInfo(fromPlayerId);
    const toInfo = active.tokenFactory.getTokenInfo(toPlayerId);
    if (!fromInfo?.pos || !toInfo?.pos) return;
    active.vfx.spawnMoneyTransfer(fromInfo.pos, toInfo.pos, amount);
}

function playConfettiFx(tileIndex = -1) {
    if (!active) return;
    if (tileIndex >= 0) {
        const entry = active.boardBuilder.tileEntries.get(tileIndex);
        if (entry) {
            active.vfx.spawnConfettiBurst({ x: entry.worldX, y: entry.baseY + 0.8, z: entry.worldZ }, 30);
            return;
        }
    }
    active.vfx.spawnConfettiBurst({ x: 0, y: 1.5, z: 0 }, 42);
}

async function loadCustomVipGlb(skinId, fileUrl) {
    if (!active) return false;
    return await active.tokenFactory.loadCustomVipGlb(skinId, fileUrl);
}

function zoomBy(factor = 1.0) {
    if (!active) return;
    active.cameraRig.zoomBy(factor);
}

function focusPlayer(playerId) {
    if (!active) return;
    const info = active.tokenFactory.getTokenInfo(playerId);
    if (!info?.pos) return;
    active.cameraRig.focusWorldPoint(info.pos.x, info.pos.y + 0.6, info.pos.z, true);
}

function focusTile(tileIndex) {
    if (!active) return;
    const entry = active.boardBuilder.tileEntries.get(tileIndex);
    if (!entry) return;
    active.cameraRig.focusWorldPoint(entry.worldX, entry.baseY + 0.5, entry.worldZ, true);
}

function getDiagnostics() {
    if (!active) return null;
    const project = (x,y,z) => new THREE.Vector3(x,y,z).project(active.core.camera).toArray();
    const currentToken = active.tokenFactory.getTokenInfo(active.currentSnapshot?.currentPlayerId);
    const w = active.boardBuilder.boardWidth / 2, h = active.boardBuilder.boardHeight / 2;
    return { ...active.core.getDiagnostics(), cameraMode: getCameraMode(),
        viewport: active.core._getSize(), boardWidth: active.boardBuilder.boardWidth,
        boardHeight: active.boardBuilder.boardHeight,
        currentPlayerId: active.currentSnapshot?.currentPlayerId,
        cameraPosition: active.cameraRig.camera.position.toArray(),
        cameraTarget: active.cameraRig.controls.target.toArray(),
        currentTokenScreen: currentToken?.pos ? project(currentToken.pos.x,currentToken.pos.y+0.5,currentToken.pos.z) : null,
        boardCorners: [-w,w].flatMap(x=>[-h,h].map(z=>project(x,0.4,z))),
        tileCenters: [...active.boardBuilder.tileEntries.values()].map(e=>({index:e.index,screen:project(e.worldX,e.baseY+0.2,e.worldZ)})) };
}

function getCameraMode() {
    return active?.cameraRig.manual ? 'manual' : (active?.cameraRig.preset || 'iso');
}

function unmount() {
    if (!active) return;
    if (active.onKeyShortcut) window.removeEventListener('keydown', active.onKeyShortcut);
    active.disposeUi?.();
    active.vfx.dispose();
    active.diceRig.dispose();
    active.tokenFactory.dispose();
    active.buildingFactory.clear();
    active.boardBuilder.dispose();
    active.textureFactory.dispose();
    active.lighting.dispose();
    active.cameraRig.dispose();
    active.core.dispose();
    active = null;
    if (window.__kline3dDebug) {
        delete window.__kline3dDebug;
    }
}

window.klineEngine3d = {
    mount,
    mountPreview,
    syncState,
    playDiceRoll,
    hopToken,
    triggerBuildFx,
    playCardDrawFx,
    playMoneyTransferFx,
    playConfettiFx,
    playVipJutsu,
    setShakeEnabled,
    setPotentialTargets,
    setShapePreview,
    previewHopRandom,
    previewBuildWave,
    setPreviewVipSquad,
    setPreviewSaiyanSquad,
    previewVipAction,
    loadCustomVipGlb,
    setTheme,
    setQuality,
    setCameraPreset,
    rotateBoard90,
    fitBoard,
    zoomBy,
    focusPlayer,
    focusTile,
    setFreeWalk,
    setAutoOrbit,
    addShake,
    getDiagnostics,
    getCameraMode,
    unmount
};
