import * as THREE from 'three';
import { getToonGradientMap, getFaceTexture, getOutfitTexture } from './VipAnimeTextures.js';

const _outlineMat = new THREE.MeshBasicMaterial({ color: 0x0b0f19, side: THREE.BackSide });

function makeToonMat(opts = {}) {
    return new THREE.MeshToonMaterial({
        gradientMap: getToonGradientMap(),
        ...opts
    });
}

function addOutline(mesh, scale = 1.045) {
    const out = new THREE.Mesh(mesh.geometry, _outlineMat);
    out.position.copy(mesh.position);
    out.rotation.copy(mesh.rotation);
    out.scale.set(mesh.scale.x * scale, mesh.scale.y * scale, mesh.scale.z * scale);
    out.castShadow = false;
    out.receiveShadow = false;
    if (mesh.parent) {
        mesh.parent.add(out);
    }
    return out;
}

function buildCurvedHairBlade(length = 0.28, width = 0.11, curve = 0.08, mat) {
    const shape = new THREE.Shape();
    shape.moveTo(-width * 0.5, 0);
    shape.quadraticCurveTo(-width * 0.42, length * 0.55, 0, length);
    shape.quadraticCurveTo(width * 0.42, length * 0.55, width * 0.5, 0);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.055,
        bevelEnabled: true,
        bevelThickness: 0.018,
        bevelSize: 0.016,
        bevelSegments: 2,
        curveSegments: 8
    });
    geo.translate(0, 0, -0.0275);

    // Bend vertices gently backward for natural sculpted anime hair sweep
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const t = Math.max(0, y / length);
        pos.setZ(i, pos.getZ(i) - t * t * curve);
    }
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    return mesh;
}

function buildAnimeHeadGeo() {
    // Sculpted Anime Chibi-Stylized head with rounded cranium & tapered jawline/chin
    const pts = [
        new THREE.Vector2(0.0, -0.02),
        new THREE.Vector2(0.095, 0.005),
        new THREE.Vector2(0.185, 0.075),
        new THREE.Vector2(0.242, 0.175),
        new THREE.Vector2(0.258, 0.285),
        new THREE.Vector2(0.242, 0.385),
        new THREE.Vector2(0.18, 0.455),
        new THREE.Vector2(0.0, 0.48)
    ];
    const geo = new THREE.LatheGeometry(pts, 20);
    geo.scale(1.02, 1.0, 0.94);
    return geo;
}

function buildSculptedHair(skinId, hairMat) {
    const group = new THREE.Group();
    const id = (skinId || '').toLowerCase();

    // Base volume hugging cranium
    const skull = new THREE.Mesh(
        new THREE.SphereGeometry(0.268, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.66),
        hairMat
    );
    skull.position.y = 0.285;
    skull.scale.set(1.03, 1.0, 0.96);
    group.add(skull);
    addOutline(skull, 1.04);

    const placeBlade = (x, y, z, rx, ry, rz, len, wid, curve = 0.07) => {
        const b = buildCurvedHairBlade(len, wid, curve, hairMat);
        b.position.set(x, y, z);
        b.rotation.set(rx, ry, rz);
        group.add(b);
        addOutline(b, 1.055);
    };

    if (id === 'goku') {
        // Iconic wide horizontal flaring Goku hair locks
        placeBlade(-0.18, 0.26, 0.02, 0.15, -0.1, 1.25, 0.38, 0.15, 0.05);
        placeBlade(-0.2, 0.35, -0.02, 0.08, -0.1, 0.92, 0.35, 0.14, 0.04);
        placeBlade(-0.14, 0.43, -0.04, -0.12, 0.0, 0.52, 0.3, 0.13, 0.05);
        placeBlade(0.18, 0.28, 0.02, 0.12, 0.1, -1.2, 0.36, 0.14, 0.05);
        placeBlade(0.19, 0.38, -0.02, 0.05, 0.1, -0.82, 0.34, 0.14, 0.04);
        placeBlade(0.06, 0.44, -0.06, -0.35, 0.0, -0.18, 0.34, 0.15, 0.06);
        // Front sweeping bangs
        placeBlade(-0.08, 0.41, 0.18, 2.55, 0.15, 0.28, 0.2, 0.09, -0.03);
        placeBlade(0.07, 0.42, 0.19, 2.58, -0.15, -0.22, 0.19, 0.085, -0.03);
    } else if (id === 'vegeta') {
        // Tall upward flame-shaped Vegeta hair sweeping back slightly
        for (let i = -3; i <= 3; i++) {
            const x = i * 0.068;
            const len = i === 0 ? 0.48 : Math.abs(i) === 1 ? 0.41 : 0.33;
            placeBlade(x, 0.36, -0.03 - Math.abs(i) * 0.025, -0.28, 0, -i * 0.22, len, 0.135, 0.09);
        }
        placeBlade(-0.16, 0.29, -0.08, -0.45, -0.2, 0.72, 0.28, 0.12, 0.06);
        placeBlade(0.16, 0.29, -0.08, -0.45, 0.2, -0.72, 0.28, 0.12, 0.06);
    } else if (id === 'gohan') {
        // Tall spiky hair with signature single front forehead lock
        for (let i = -2; i <= 2; i++) {
            placeBlade(i * 0.085, 0.39, -0.02, -0.25, 0, -i * 0.36, 0.34 - Math.abs(i) * 0.04, 0.125, 0.06);
        }
        placeBlade(0.0, 0.42, 0.19, 2.68, 0.0, -0.08, 0.22, 0.08, -0.04); // signature bang
    } else if (id === 'trunks') {
        // Iconic center-parted lavender bowl-sweep bangs framing cheeks
        placeBlade(-0.07, 0.42, 0.17, 2.65, 0.25, 0.48, 0.28, 0.13, -0.05);
        placeBlade(0.07, 0.42, 0.17, 2.65, -0.25, -0.48, 0.28, 0.13, -0.05);
        placeBlade(-0.2, 0.36, 0.06, 2.8, 0.4, 0.28, 0.28, 0.12, -0.04);
        placeBlade(0.2, 0.36, 0.06, 2.8, -0.4, -0.28, 0.28, 0.12, -0.04);
        placeBlade(0, 0.34, -0.2, -2.85, 0, 0, 0.26, 0.22, 0.05);
    } else if (id === 'itachi') {
        // Long sleek parted black locks framing face + low ponytail at back
        placeBlade(-0.21, 0.36, 0.12, 2.9, 0.18, 0.12, 0.34, 0.105, -0.03);
        placeBlade(0.21, 0.36, 0.12, 2.9, -0.18, -0.12, 0.34, 0.105, -0.03);
        placeBlade(-0.09, 0.41, 0.19, 2.55, 0.1, 0.25, 0.18, 0.08, -0.02);
        placeBlade(0.09, 0.41, 0.19, 2.55, -0.1, -0.25, 0.18, 0.08, -0.02);
        // Ponytail
        placeBlade(0, 0.24, -0.24, -2.75, 0, 0, 0.38, 0.11, -0.06);
    } else if (id === 'naruto' || id === 'minato') {
        const isMinato = id === 'minato';
        for (let i = 0; i < 8; i++) {
            const a = (Math.PI * 2 * i) / 8;
            placeBlade(
                Math.sin(a) * 0.16,
                0.38,
                Math.cos(a) * 0.13 - 0.02,
                -Math.cos(a) * 0.68,
                0,
                -Math.sin(a) * 0.85,
                isMinato ? 0.31 : 0.26,
                0.125,
                0.05
            );
        }
        placeBlade(0, 0.46, -0.03, -0.22, 0, 0, isMinato ? 0.28 : 0.24, 0.13, 0.04);
        if (isMinato) {
            // Long golden side bangs framing face
            placeBlade(-0.22, 0.34, 0.13, 2.92, 0.16, 0.12, 0.32, 0.095, -0.02);
            placeBlade(0.22, 0.34, 0.13, 2.92, -0.16, -0.12, 0.32, 0.095, -0.02);
        }
    } else {
        // Sasuke duckbutt back spikes + front cheek-framing locks
        for (let i = -2; i <= 2; i++) {
            placeBlade(i * 0.08, 0.34, -0.18, -1.05, 0, -i * 0.35, 0.34, 0.13, 0.08);
        }
        placeBlade(-0.21, 0.38, 0.12, 2.86, 0.15, 0.16, 0.3, 0.105, -0.03);
        placeBlade(0.21, 0.38, 0.12, 2.86, -0.15, -0.16, 0.3, 0.105, -0.03);
        placeBlade(0.0, 0.42, 0.19, 2.6, 0.0, 0.14, 0.21, 0.095, -0.02);
    }

    return group;
}

function buildHeadband(bandColor, scratched = false) {
    const hb = new THREE.Group();
    const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.264, 0.264, 0.082, 20, 1, true),
        makeToonMat({ color: bandColor, side: THREE.DoubleSide })
    );
    band.position.y = 0.335;
    hb.add(band);

    const plate = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.078, 0.04),
        makeToonMat({ color: 0xe2e8f0 })
    );
    plate.position.set(0, 0.335, 0.25);
    hb.add(plate);
    addOutline(plate, 1.07);

    if (scratched) {
        const scratch = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.014, 0.048),
            new THREE.MeshBasicMaterial({ color: 0x09090b })
        );
        scratch.position.set(0, 0.335, 0.252);
        hb.add(scratch);
    }
    return hb;
}

function buildKunai(glowing = true) {
    const k = new THREE.Group();
    const mat = makeToonMat({
        color: glowing ? 0xfef08a : 0x94a3b8,
        emissive: glowing ? 0xfacc15 : 0x000000,
        emissiveIntensity: glowing ? 0.9 : 0
    });
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 4), mat);
    blade.position.y = 0.21;
    k.add(blade);
    for (const side of [-1, 1]) {
        const prong = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 4), mat);
        prong.position.set(side * 0.054, 0.14, 0);
        prong.rotation.z = -side * 0.42;
        k.add(prong);
    }
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 8), makeToonMat({ color: 0xfacc15 }));
    handle.position.y = 0.02;
    k.add(handle);
    return k;
}

function buildTwoSegmentArm(sleeveColor, cuffColor, skinMat) {
    const armPivot = new THREE.Group();

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.24, 10), makeToonMat({ color: sleeveColor }));
    upper.position.y = -0.12;
    upper.castShadow = true;
    armPivot.add(upper);
    addOutline(upper, 1.07);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.y = -0.24;
    armPivot.add(elbowPivot);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.22, 10), makeToonMat({ color: sleeveColor }));
    forearm.position.y = -0.11;
    forearm.castShadow = true;
    elbowPivot.add(forearm);
    addOutline(forearm, 1.07);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.056, 0.065, 10), makeToonMat({ color: cuffColor }));
    cuff.position.y = -0.2;
    elbowPivot.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), skinMat);
    hand.position.y = -0.26;
    hand.castShadow = true;
    elbowPivot.add(hand);
    addOutline(hand, 1.07);

    return { armPivot, elbowPivot };
}

function buildTwoSegmentLeg(pantsColor, bootColor, bootTrimColor = null) {
    const legPivot = new THREE.Group();

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.078, 0.34, 10), makeToonMat({ color: pantsColor }));
    thigh.position.y = -0.17;
    thigh.castShadow = true;
    legPivot.add(thigh);
    addOutline(thigh, 1.06);

    const kneePivot = new THREE.Group();
    kneePivot.position.y = -0.34;
    legPivot.add(kneePivot);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.064, 0.32, 10), makeToonMat({ color: bootColor }));
    shin.position.y = -0.16;
    shin.castShadow = true;
    kneePivot.add(shin);
    addOutline(shin, 1.06);

    if (bootTrimColor !== null) {
        const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.08, 0.055, 10), makeToonMat({ color: bootTrimColor }));
        trim.position.y = -0.02;
        kneePivot.add(trim);
    }

    // Sculpted boot/sandal foot resting cleanly at bottom = -0.38 -> total leg length = 0.72
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.1, 0.25), makeToonMat({ color: bootColor }));
    foot.position.set(0, -0.33, 0.05);
    foot.castShadow = true;
    kneePivot.add(foot);
    addOutline(foot, 1.06);

    return { legPivot, kneePivot };
}

export function buildGroundAura(colorHex) {
    const g = new THREE.Group();
    const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(0.38, 24),
        new THREE.MeshBasicMaterial({ color: 0x090d16, transparent: true, opacity: 0.26, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    g.add(shadow);

    const auraRing = new THREE.Mesh(
        new THREE.RingGeometry(0.4, 0.48, 32),
        new THREE.MeshBasicMaterial({
            color: new THREE.Color(colorHex || '#F5C451'),
            transparent: true,
            opacity: 0.82,
            side: THREE.DoubleSide,
            depthWrite: false
        })
    );
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.025;
    g.add(auraRing);
    return { group: g, auraRing };
}

function buildNimbusCloud() {
    const cloud = new THREE.Group();
    const mat = makeToonMat({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.28 });
    const puffs = [
        [0, 0, 0, 0.36, 1.35, 0.55, 1.0],
        [-0.3, -0.02, 0.08, 0.25, 1.1, 0.6, 0.9],
        [0.3, -0.02, -0.05, 0.26, 1.1, 0.6, 0.9],
        [0.05, 0.05, -0.22, 0.21, 1.15, 0.65, 0.9],
        [-0.48, -0.03, -0.1, 0.17, 1.4, 0.5, 0.8]
    ];
    for (const [x, y, z, r, sx, sy, sz] of puffs) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
        m.position.set(x, y, z);
        m.scale.set(sx, sy, sz);
        cloud.add(m);
        addOutline(m, 1.05);
    }
    cloud.position.y = -0.04;
    cloud.visible = false;
    return cloud;
}

const SPECS = {
    naruto: { pants: 0xf97316, boot: 0x1e293b, trim: 0xf8fafc, torso: 0xf97316, sleeve: 0xf97316, cuff: 0x111827, collar: 0x111827, belt: 0x111827, hair: 0xfacc15, isSaiyan: false, headband: 0x1e3a8a },
    sasuke: { pants: 0x1e293b, boot: 0x0f172a, trim: 0xf8fafc, torso: 0xf1f5f9, sleeve: 0xf1f5f9, cuff: 0x312e81, collar: 0xf1f5f9, belt: 0x7c3aed, hair: 0x0f172a, isSaiyan: false },
    itachi: { pants: 0x111827, boot: 0x09090b, trim: 0xf8fafc, torso: 0x0f172a, sleeve: 0x0f172a, cuff: 0x0f172a, collar: 0x0f172a, belt: 0xdc2626, hair: 0x09090b, isSaiyan: false, headband: 0x1e293b, scratched: true },
    minato: { pants: 0x1e3a8a, boot: 0x0f172a, trim: 0xf8fafc, torso: 0x1e3a8a, sleeve: 0xf8fafc, cuff: 0xef4444, collar: 0xef4444, belt: 0x1e293b, hair: 0xfde047, isSaiyan: false, headband: 0x1e3a8a },
    goku: { pants: 0xf97316, boot: 0x1e3a8a, trim: 0xdc2626, torso: 0xf97316, sleeve: 0x1e3a8a, cuff: 0x1e3a8a, collar: 0x1e3a8a, belt: 0x1e3a8a, hair: 0x0f172a, isSaiyan: true },
    vegeta: { pants: 0x1e40af, boot: 0xf8fafc, trim: 0xfacc15, torso: 0xf8fafc, sleeve: 0x1e40af, cuff: 0xf8fafc, collar: 0x1e40af, belt: 0x1e40af, hair: 0x0f172a, isSaiyan: true },
    gohan: { pants: 0x6d28d9, boot: 0xf8fafc, trim: 0xdc2626, torso: 0x6d28d9, sleeve: 0x1e293b, cuff: 0xdc2626, collar: 0x1e293b, belt: 0xdc2626, hair: 0x0f172a, isSaiyan: true },
    trunks: { pants: 0x334155, boot: 0xeab308, trim: 0x78350f, torso: 0x3b82f6, sleeve: 0x3b82f6, cuff: 0x1e293b, collar: 0x3b82f6, belt: 0x1e293b, hair: 0xa78bfa, isSaiyan: true }
};

/**
 * Builds a ~1:4.5 Anime Cel-Shaded Action Figure (~1.85 units tall) with
 * black ink outlines, sculpted jawline head + HD face CanvasTexture,
 * layered extruded hair, V-tapered outfit torso, and 2-segment elbows & knees.
 */
export function buildAnimeVipCharacter(skinId, colorHex) {
    const id = (skinId || '').toLowerCase();
    const spec = SPECS[id] || SPECS.goku;

    const g = new THREE.Group();
    const { group: auraGroup, auraRing } = buildGroundAura(colorHex);
    g.add(auraGroup);

    const nimbus = id === 'goku' ? buildNimbusCloud() : null;
    if (nimbus) g.add(nimbus);

    // Transformation aura shells (Saiyan)
    const auraShell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.6, 2.05, 14, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    auraShell.position.y = 1.0;
    auraShell.visible = false;
    g.add(auraShell);

    const auraOuter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.58, 0.72, 2.25, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    auraOuter.position.y = 1.08;
    auraOuter.visible = false;
    g.add(auraOuter);

    const skinMat = makeToonMat({ color: 0xfde2c4 });
    const hairMat = makeToonMat({ color: spec.hair });

    // Hips positioned at y = 0.72 so 2-segment legs (0.34 + 0.38 = 0.72) rest flat on tile
    const hips = new THREE.Group();
    hips.position.y = 0.72;
    g.add(hips);

    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.165, 0.14, 12), makeToonMat({ color: spec.pants }));
    pelvis.position.y = 0.02;
    hips.add(pelvis);
    addOutline(pelvis, 1.06);

    const { legPivot: leftLeg, kneePivot: leftKnee } = buildTwoSegmentLeg(spec.pants, spec.boot, spec.trim);
    leftLeg.position.set(-0.115, 0, 0);
    hips.add(leftLeg);

    const { legPivot: rightLeg, kneePivot: rightKnee } = buildTwoSegmentLeg(spec.pants, spec.boot, spec.trim);
    rightLeg.position.set(0.115, 0, 0);
    hips.add(rightLeg);

    // V-tapered Anime Torso (broad shoulders, trim waist) with HD outfit texture
    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 0.06;
    hips.add(torsoGroup);

    const outfitTex = getOutfitTexture(id);
    const torsoMat = makeToonMat({ map: outfitTex });
    const torsoMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.175, 0.56, 14), torsoMat);
    torsoMesh.position.y = 0.28;
    torsoMesh.rotation.y = Math.PI; // face texture front toward +Z
    torsoMesh.castShadow = true;
    torsoGroup.add(torsoMesh);
    addOutline(torsoMesh, 1.055);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.12, 12), makeToonMat({ color: spec.collar }));
    collar.position.y = 0.57;
    torsoGroup.add(collar);
    addOutline(collar, 1.06);

    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.048, 8, 18), makeToonMat({ color: spec.belt }));
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.04;
    torsoGroup.add(belt);
    addOutline(belt, 1.06);

    // Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.12, 10), skinMat);
    neck.position.y = 0.62;
    torsoGroup.add(neck);

    // 2-segment Arms
    const { armPivot: leftArm, elbowPivot: leftElbow } = buildTwoSegmentArm(spec.sleeve, spec.cuff, skinMat);
    leftArm.position.set(-0.275, 0.51, 0);
    torsoGroup.add(leftArm);

    const { armPivot: rightArm, elbowPivot: rightElbow } = buildTwoSegmentArm(spec.sleeve, spec.cuff, skinMat);
    rightArm.position.set(0.275, 0.51, 0);
    torsoGroup.add(rightArm);

    // Sculpted Head + front-projected HD anime face plate
    const headGroup = new THREE.Group();
    headGroup.position.y = 0.65;
    torsoGroup.add(headGroup);

    const headMesh = new THREE.Mesh(buildAnimeHeadGeo(), skinMat);
    headMesh.castShadow = true;
    headGroup.add(headMesh);
    addOutline(headMesh, 1.045);

    // Ears
    for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), skinMat);
        ear.position.set(sx * 0.255, 0.23, -0.01);
        ear.scale.set(0.55, 1.05, 0.72);
        headGroup.add(ear);
    }

    // Crisp curved anime face decal hugging front of head
    const faceMat = new THREE.MeshBasicMaterial({ map: getFaceTexture(id, 'base'), transparent: true });
    const facePlane = new THREE.Mesh(new THREE.SphereGeometry(0.258, 16, 12, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.16, Math.PI * 0.58), faceMat);
    facePlane.rotation.y = Math.PI * 0.0;
    facePlane.scale.set(1.01, 1.0, 0.96);
    facePlane.position.y = 0.235;
    // Rotate so UV center maps squarely to +Z
    facePlane.rotation.y = Math.PI * 0.0;
    // Align sphere slice center (theta = PI/2 -> +Z)
    facePlane.rotation.y = 0;
    headGroup.add(facePlane);

    // Sculpted layered curved hair
    const hairGroup = buildSculptedHair(id, hairMat);
    headGroup.add(hairGroup);

    // Optional Shinobi headband
    if (spec.headband) {
        headGroup.add(buildHeadband(spec.headband, !!spec.scratched));
    }

    // Iconic accessories & flowing cloak tails
    let cloakTail = null;
    if (id === 'itachi') {
        cloakTail = new THREE.Group();
        cloakTail.position.set(0, 0.06, 0);
        const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.36, 0.5, 14, 1, true), makeToonMat({ color: 0x0f172a, side: THREE.DoubleSide }));
        coat.position.y = -0.22;
        cloakTail.add(coat);
        addOutline(coat, 1.045);
        torsoGroup.add(cloakTail);
    } else if (id === 'minato') {
        cloakTail = new THREE.Group();
        cloakTail.position.set(0, 0.52, -0.06);
        const cape = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.84, 0.045), makeToonMat({ color: 0xf8fafc }));
        cape.position.set(0, -0.4, -0.15);
        cape.rotation.x = 0.1;
        cloakTail.add(cape);
        addOutline(cape, 1.04);
        const flameMat = makeToonMat({ color: 0xef4444 });
        for (let i = -2; i <= 2; i++) {
            const fl = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.18, 4), flameMat);
            fl.position.set(i * 0.105, -0.74, -0.19);
            cloakTail.add(fl);
        }
        torsoGroup.add(cloakTail);
        const kunai = buildKunai(true);
        kunai.position.set(0, -0.26, 0.08);
        kunai.rotation.x = Math.PI / 2;
        rightElbow.add(kunai);
    } else if (id === 'sasuke') {
        const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.29, 0.32, 12, 1, true), makeToonMat({ color: 0x1e293b, side: THREE.DoubleSide }));
        skirt.position.y = -0.02;
        torsoGroup.add(skirt);
        addOutline(skirt, 1.05);
        const sword = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.05, 6), makeToonMat({ color: 0x0f172a }));
        sword.position.set(0.02, 0.38, -0.25);
        sword.rotation.z = -0.66;
        torsoGroup.add(sword);
    } else if (id === 'trunks') {
        const sword = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.08, 0.032), makeToonMat({ color: 0x64748b }));
        sword.position.set(0.04, 0.42, -0.24);
        sword.rotation.z = -0.58;
        torsoGroup.add(sword);
        addOutline(sword, 1.08);
    } else if (id === 'vegeta') {
        const strapMat = makeToonMat({ color: 0xfacc15 });
        for (const sx of [-0.15, 0.15]) {
            const strap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.3), strapMat);
            strap.position.set(sx, 0.54, 0);
            torsoGroup.add(strap);
            addOutline(strap, 1.06);
        }
    }

    // Transformation-only accessories for Gohan Great Saiyaman & Trunks SSJ4
    const saiyamanGear = new THREE.Group();
    saiyamanGear.visible = false;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.295, 14, 12), makeToonMat({ color: 0x16a34a }));
    helmet.position.y = 0.28;
    saiyamanGear.add(helmet);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.14), makeToonMat({ color: 0x09090b }));
    visor.position.set(0, 0.25, 0.23);
    saiyamanGear.add(visor);
    headGroup.add(saiyamanGear);

    const redCape = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.78, 0.045), makeToonMat({ color: 0xdc2626 }));
    redCape.position.set(0, 0.14, -0.22);
    redCape.rotation.x = 0.14;
    redCape.visible = false;
    torsoGroup.add(redCape);

    const ssj4Tail = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.025, 0.85, 6), makeToonMat({ color: 0xb91c1c }));
    ssj4Tail.position.set(0, -0.05, -0.34);
    ssj4Tail.rotation.x = 0.95;
    ssj4Tail.visible = false;
    hips.add(ssj4Tail);

    return {
        group: g,
        skinId: id,
        isHumanoid: true,
        isSaiyan: spec.isSaiyan,
        baseHipY: 0.72,
        hips,
        bodyGroup: torsoGroup,
        headGroup,
        leftArm,
        leftElbow,
        rightArm,
        rightElbow,
        leftLeg,
        leftKnee,
        rightLeg,
        rightKnee,
        cloakTail,
        auraRing,
        actionPose: null,
        nimbus,
        auraShell,
        auraOuter,
        hairGroup,
        hairMat,
        faceMat,
        torsoMat,
        baseSpec: spec,
        saiyamanGear,
        redCape,
        ssj4Tail,
        formState: null
    };
}
