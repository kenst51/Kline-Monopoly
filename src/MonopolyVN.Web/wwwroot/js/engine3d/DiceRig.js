import * as THREE from 'three';

/**
 * DiceRig: 2 physical-feeling 3D dice bouncing inside the central felt Dice Arena.
 * Always locks the final top face accurately to Die1 / Die2 from the C# Engine.
 */
export class DiceRig {
    constructor(scene, textureFactory) {
        this.scene = scene;
        this.tex = textureFactory;
        this.group = new THREE.Group();
        this.group.name = 'dice_rig_group';
        this.scene.add(this.group);

        // BoxGeometry face order: +X(2), -X(5), +Y(1), -Y(6), +Z(3), -Z(4)
        this._faceValues = [2, 5, 1, 6, 3, 4];
        this._topRotations = {
            1: new THREE.Euler(0, 0, 0),
            6: new THREE.Euler(Math.PI, 0, 0),
            3: new THREE.Euler(-Math.PI / 2, 0, 0),
            4: new THREE.Euler(Math.PI / 2, 0, 0),
            2: new THREE.Euler(0, 0, Math.PI / 2),
            5: new THREE.Euler(0, 0, -Math.PI / 2)
        };

        this.die1 = this._createDie();
        this.die2 = this._createDie();
        this.group.add(this.die1, this.die2);

        this.trayCenter = new THREE.Vector3(0, 0.78, 1.3);
        this._anim = [null, null];
        this.setRestPosition(this.trayCenter);
        this.onBounce = null;
    }

    _createDie() {
        const mats = this._faceValues.map((v) => new THREE.MeshStandardMaterial({
            map: this.tex.getDiceFaceTexture(v),
            roughness: 0.34,
            metalness: 0.05
        }));
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), mats);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        return mesh;
    }

    setRestPosition(centerVec) {
        this.trayCenter.copy(centerVec);
        const y = this.trayCenter.y + 0.48;
        this.die1.position.set(this.trayCenter.x - 0.85, y, this.trayCenter.z);
        this.die2.position.set(this.trayCenter.x + 0.85, y, this.trayCenter.z);
    }

    roll(val1, val2, mode = 'both') {
        const nowY = this.trayCenter.y + 0.48;
        const schedule = (idx, val, offsetX) => {
            const target = this._topRotations[val] || this._topRotations[1];
            const mesh = idx === 0 ? this.die1 : this.die2;
            const startPos = new THREE.Vector3(this.trayCenter.x + offsetX * 1.4, nowY + 4.4, this.trayCenter.z - 2.2);
            const endPos = new THREE.Vector3(
                this.trayCenter.x + offsetX + (Math.random() - 0.5) * 0.35,
                nowY,
                this.trayCenter.z + (Math.random() - 0.5) * 0.4
            );
            mesh.position.copy(startPos);
            this._anim[idx] = {
                mesh,
                startPos,
                endPos,
                targetQuat: new THREE.Quaternion().setFromEuler(
                    new THREE.Euler(target.x, target.y + (Math.random() - 0.5) * 0.5, target.z)
                ),
                t: 0,
                duration: 0.78 + idx * 0.1,
                bounced: false
            };
        };

        if (mode === 'both' || mode === 'first') schedule(0, val1, -0.82);
        if (mode === 'both' || mode === 'second') schedule(1, val2, 0.82);
    }

    update(dt) {
        for (let i = 0; i < 2; i++) {
            const a = this._anim[i];
            if (!a) continue;
            a.t += dt;
            const p = Math.min(1, a.t / a.duration);

            a.mesh.position.x = THREE.MathUtils.lerp(a.startPos.x, a.endPos.x, p);
            a.mesh.position.z = THREE.MathUtils.lerp(a.startPos.z, a.endPos.z, p);

            // Damped multi-bounce height curve
            const baseY = THREE.MathUtils.lerp(a.startPos.y, a.endPos.y, p);
            const bounce = Math.abs(Math.sin(p * Math.PI * 2.5)) * (1 - p) * 2.3;
            a.mesh.position.y = Math.max(a.endPos.y, baseY + bounce - p * 0.6);

            if (!a.bounced && p > 0.42) {
                a.bounced = true;
                if (this.onBounce) this.onBounce();
            }

            if (p < 0.78) {
                a.mesh.rotation.x += dt * (11 + i * 2);
                a.mesh.rotation.y += dt * (9 + i * 1.5);
                a.mesh.rotation.z += dt * (7 - i);
            } else {
                const k = (p - 0.78) / 0.22;
                a.mesh.quaternion.slerp(a.targetQuat, Math.min(1, k * 0.35 + 0.12));
            }

            if (p >= 1) {
                a.mesh.position.copy(a.endPos);
                a.mesh.quaternion.copy(a.targetQuat);
                this._anim[i] = null;
            }
        }
    }

    dispose() {
        this.scene.remove(this.group);
    }
}
