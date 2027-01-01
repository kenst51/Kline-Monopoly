import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * CameraRig: unifies all 5 camera views ('iso' | 'top' | 'tilt' | 'follow' | 'fpv'),
 * OrbitControls with damping, 90-degree board rotation, auto-fit framing,
 * FPV free-walk (WASD), and decaying trauma shake.
 */
export class CameraRig {
    constructor(sceneCore) {
        this.core = sceneCore;
        this.camera = sceneCore.camera;
        this.domElement = sceneCore.renderer.domElement;

        this.controls = new OrbitControls(this.camera, this.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.08;
        this.controls.minDistance = 8;
        this.controls.maxDistance = 120;
        this.controls.minPolarAngle = 0.08;
        this.controls.maxPolarAngle = Math.PI * 0.46;
        this.controls.target.set(0, 0.5, 0);

        this.preset = 'iso'; // 'iso' | 'top' | 'tilt' | 'follow' | 'fpv'
        this.boardSpan = 32;
        this.rotationQuarter = 0; // 0..3
        this.autoOrbit = false;
        this.freeWalk = false;

        // Transition lerp state
        this._transitioning = false;
        this._goalPos = new THREE.Vector3();
        this._goalTarget = new THREE.Vector3();
        this._followTarget = new THREE.Vector3(0, 0.6, 0);

        // Trauma screen shake
        this.trauma = 0;
        this.shakeEnabled = true;
        this._shakeTime = 0;
        this._lastShakeOffset = new THREE.Vector3();

        // FPV state
        this._fpvYaw = 0;
        this._fpvPitch = -0.05;
        this._fpvDragging = false;
        this._fpvLastX = 0;
        this._fpvLastY = 0;
        this._fpvPos = new THREE.Vector3(0, 2.6, 12);
        this._keys = new Set();

        this._bindEvents();
        this.setPreset('iso', true);
    }

    _bindEvents() {
        this._onControlStart = () => {
            if (this.preset !== 'fpv') {
                this._transitioning = false;
            }
        };
        this.controls.addEventListener('start', this._onControlStart);

        this._onPointerDown = (e) => {
            if (this.preset !== 'fpv') return;
            this._fpvDragging = true;
            this._fpvLastX = e.clientX;
            this._fpvLastY = e.clientY;
        };
        this._onPointerMove = (e) => {
            if (this.preset !== 'fpv' || !this._fpvDragging) return;
            const dx = e.clientX - this._fpvLastX;
            const dy = e.clientY - this._fpvLastY;
            this._fpvLastX = e.clientX;
            this._fpvLastY = e.clientY;
            this._fpvYaw -= dx * 0.0045;
            this._fpvPitch = Math.max(-0.65, Math.min(0.65, this._fpvPitch - dy * 0.004));
        };
        this._onPointerUp = () => {
            this._fpvDragging = false;
        };
        this._onKeyDown = (e) => {
            this._keys.add(e.key.toLowerCase());
        };
        this._onKeyUp = (e) => {
            this._keys.delete(e.key.toLowerCase());
        };

        this.domElement.addEventListener('pointerdown', this._onPointerDown);
        window.addEventListener('pointermove', this._onPointerMove);
        window.addEventListener('pointerup', this._onPointerUp);
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
    }

    setBoardSpan(span) {
        this.boardSpan = Math.max(20, span || 32);
        this.controls.maxDistance = Math.max(95, this.boardSpan * 3.1);
    }

    setFollowFocus(x, y, z) {
        this._followTarget.set(x, y ?? 0.8, z);
        if (this.preset === 'follow') {
            this._computeGoalForPreset('follow');
            this._transitioning = true;
        }
    }

    focusWorldPoint(x, y, z, pullClose = true) {
        if (this.preset === 'fpv') return;
        const yaw = this.rotationQuarter * (Math.PI / 2);
        const s = this.boardSpan;
        this._goalTarget.set(x, y ?? 0.8, z);
        if (pullClose) {
            const dist = Math.max(14, s * 0.44);
            const angle = yaw + Math.PI * 0.18;
            this._goalPos.set(
                x + Math.sin(angle) * dist,
                Math.max(10.5, s * 0.34),
                z + Math.cos(angle) * dist
            );
        }
        this._transitioning = true;
    }

    setFpvPose(x, z, faceYaw = 0) {
        this._fpvPos.set(x, 2.8, z);
        this._fpvYaw = faceYaw;
        this._fpvPitch = -0.06;
    }

    setFreeWalk(enabled) {
        this.freeWalk = !!enabled;
    }

    setAutoOrbit(enabled) {
        this.autoOrbit = !!enabled;
    }

    setShakeEnabled(enabled) {
        this.shakeEnabled = !!enabled;
        if (!this.shakeEnabled) {
            this.trauma = 0;
        }
    }

    addTrauma(amount = 0.25) {
        if (!this.shakeEnabled) return;
        this.trauma = Math.min(1.0, this.trauma + Math.max(0, amount));
    }

    rotateBoard90() {
        this.rotationQuarter = (this.rotationQuarter + 1) % 4;
        if (this.preset === 'fpv') return;
        this._computeGoalForPreset(this.preset);
        this._transitioning = true;
    }

    fitBoard() {
        if (this.preset === 'fpv') {
            this.setPreset('iso', false);
            return;
        }
        this._computeGoalForPreset(this.preset);
        this._transitioning = true;
    }

    zoomBy(factor = 1.0) {
        if (this.preset === 'fpv') return;
        const offset = this.camera.position.clone().sub(this.controls.target);
        const currentDist = offset.length();
        const nextDist = Math.max(
            this.controls.minDistance,
            Math.min(this.controls.maxDistance, currentDist * factor)
        );
        if (currentDist > 0.001) {
            offset.setLength(nextDist);
            this.camera.position.copy(this.controls.target).add(offset);
            this._transitioning = false;
            this.controls.update();
        }
    }

    setPreset(preset, instant = false) {
        const allowed = new Set(['iso', 'top', 'tilt', 'follow', 'fpv']);
        this.preset = allowed.has(preset) ? preset : 'iso';

        if (this.preset === 'fpv') {
            this.controls.enabled = false;
            this._transitioning = false;
            if (instant) {
                this.camera.position.copy(this._fpvPos);
            }
            return;
        }

        this.controls.enabled = true;
        this._computeGoalForPreset(this.preset);
        if (instant) {
            this.camera.position.copy(this._goalPos);
            this.controls.target.copy(this._goalTarget);
            this.controls.update();
            this._transitioning = false;
        } else {
            this._transitioning = true;
        }
    }

    _computeGoalForPreset(preset) {
        const s = this.boardSpan;
        const yaw = this.rotationQuarter * (Math.PI / 2);
        const aspect = this.camera?.aspect || 1;
        // Pull camera back automatically on portrait mobile screens so the entire board fits cleanly
        const portraitBoost = aspect < 1 ? Math.min(1.78, 1.04 / Math.max(0.52, aspect)) : 1.0;

        // Shift target gently toward bottom-of-screen so the board clears the bottom Action Dock
        const hudShift = aspect >= 1 ? (preset === 'top' ? s * 0.055 : s * 0.04) : 0;
        const shiftX = Math.sin(yaw) * hudShift;
        const shiftZ = Math.cos(yaw) * hudShift;

        if (preset === 'top') {
            const dist = s * 1.22 * portraitBoost;
            this._goalTarget.set(shiftX, 0, shiftZ);
            this._goalPos.set(shiftX + Math.sin(yaw) * 0.25, dist, shiftZ + Math.cos(yaw) * (s * 0.14));
            return;
        }

        if (preset === 'tilt') {
            const dist = s * 1.02 * portraitBoost;
            const angle = yaw + Math.PI * 0.08;
            this._goalTarget.set(0, 0.8, 0);
            this._goalPos.set(Math.sin(angle) * dist, s * 0.42 * portraitBoost, Math.cos(angle) * dist);
            return;
        }

        if (preset === 'follow') {
            const dist = Math.max(15, s * 0.46) * Math.min(1.35, portraitBoost);
            const angle = yaw + Math.PI * 0.2;
            this._goalTarget.copy(this._followTarget);
            this._goalPos.set(
                this._followTarget.x + Math.sin(angle) * dist,
                s * 0.34 * Math.min(1.35, portraitBoost),
                this._followTarget.z + Math.cos(angle) * dist
            );
            return;
        }

        // Default: 'iso' Stylized Saigon Diorama framing (closer, bolder, HUD-safe)
        const dist = s * 0.98 * portraitBoost;
        const angle = yaw + Math.PI * 0.22;
        this._goalTarget.set(shiftX, 0.5, shiftZ);
        this._goalPos.set(shiftX + Math.sin(angle) * dist, s * 0.68 * portraitBoost, shiftZ + Math.cos(angle) * dist);
    }

    update(dt) {
        // Undo previous frame shake offset before controls update
        if (this._lastShakeOffset.lengthSq() > 0) {
            this.camera.position.sub(this._lastShakeOffset);
            this._lastShakeOffset.set(0, 0, 0);
        }

        if (this.preset === 'fpv') {
            if (this.freeWalk) {
                const speed = 13.5 * dt;
                const fwd = new THREE.Vector3(-Math.sin(this._fpvYaw), 0, -Math.cos(this._fpvYaw));
                const right = new THREE.Vector3(Math.cos(this._fpvYaw), 0, -Math.sin(this._fpvYaw));
                if (this._keys.has('w') || this._keys.has('arrowup')) this._fpvPos.addScaledVector(fwd, speed);
                if (this._keys.has('s') || this._keys.has('arrowdown')) this._fpvPos.addScaledVector(fwd, -speed);
                if (this._keys.has('d') || this._keys.has('arrowright')) this._fpvPos.addScaledVector(right, speed);
                if (this._keys.has('a') || this._keys.has('arrowleft')) this._fpvPos.addScaledVector(right, -speed);
                const limit = this.boardSpan * 0.72;
                this._fpvPos.x = Math.max(-limit, Math.min(limit, this._fpvPos.x));
                this._fpvPos.z = Math.max(-limit, Math.min(limit, this._fpvPos.z));
            }
            this.camera.position.lerp(this._fpvPos, 1 - Math.exp(-dt * 9));
            const euler = new THREE.Euler(this._fpvPitch, this._fpvYaw, 0, 'YXZ');
            this.camera.quaternion.setFromEuler(euler);
        } else {
            if (this._transitioning) {
                const k = 1 - Math.exp(-dt * 5.2);
                this.camera.position.lerp(this._goalPos, k);
                this.controls.target.lerp(this._goalTarget, k);
                if (this.camera.position.distanceTo(this._goalPos) < 0.08 &&
                    this.controls.target.distanceTo(this._goalTarget) < 0.05) {
                    this._transitioning = false;
                }
            } else if (this.autoOrbit) {
                const offset = this.camera.position.clone().sub(this.controls.target);
                const rot = dt * 0.16;
                const cos = Math.cos(rot);
                const sin = Math.sin(rot);
                const nx = offset.x * cos - offset.z * sin;
                const nz = offset.x * sin + offset.z * cos;
                offset.x = nx;
                offset.z = nz;
                this.camera.position.copy(this.controls.target).add(offset);
            }
            this.controls.update();
        }

        // Apply trauma-based shake on top of camera position
        if (this.trauma > 0 && this.shakeEnabled) {
            this.trauma = Math.max(0, this.trauma - dt * 1.45);
            const shake = this.trauma * this.trauma;
            this._shakeTime += dt * 34;
            this._lastShakeOffset.set(
                Math.sin(this._shakeTime * 1.7) * 0.55 * shake,
                Math.sin(this._shakeTime * 2.3) * 0.38 * shake,
                Math.cos(this._shakeTime * 1.3) * 0.42 * shake
            );
            this.camera.position.add(this._lastShakeOffset);
        }
    }

    dispose() {
        this.controls.removeEventListener('start', this._onControlStart);
        this.domElement.removeEventListener('pointerdown', this._onPointerDown);
        window.removeEventListener('pointermove', this._onPointerMove);
        window.removeEventListener('pointerup', this._onPointerUp);
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        this.controls.dispose();
    }
}
