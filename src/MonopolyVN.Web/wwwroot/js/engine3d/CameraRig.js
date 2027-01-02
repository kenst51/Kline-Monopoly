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
        this.manual = false;
        this.reduceMotion = false;
        this.insets = { left: 0, right: 0, top: 0, bottom: 0 };
        this.boardWidth = this.boardHeight = 32;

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
        // A simple tile tap also starts OrbitControls; wait for a real drag.
        this._onPointerDown = (e) => {
            this._dragStart = {x:e.clientX,y:e.clientY};
            if (this.preset !== 'fpv') return;
            this._fpvDragging = true;
            this._fpvLastX = e.clientX;
            this._fpvLastY = e.clientY;
        };
        this._onPointerMove = (e) => {
            if (this.preset !== 'fpv' && this._dragStart
                && Math.hypot(e.clientX-this._dragStart.x,e.clientY-this._dragStart.y)>4) {
                this._takeManual();
            }
            if (this.preset !== 'fpv' || !this._fpvDragging) return;
            const dx = e.clientX - this._fpvLastX;
            const dy = e.clientY - this._fpvLastY;
            this._fpvLastX = e.clientX;
            this._fpvLastY = e.clientY;
            this._fpvYaw -= dx * 0.0045;
            this._fpvPitch = Math.max(-0.65, Math.min(0.65, this._fpvPitch - dy * 0.004));
        };
        this._onPointerUp = () => {
            this._dragStart = null;
            this._fpvDragging = false;
        };
        this._onWheel = () => { if (this.preset !== 'fpv') this._takeManual(); };
        this._onKeyDown = (e) => {
            this._keys.add(e.key.toLowerCase());
        };
        this._onKeyUp = (e) => {
            this._keys.delete(e.key.toLowerCase());
        };

        this.domElement.addEventListener('pointerdown', this._onPointerDown);
        window.addEventListener('pointermove', this._onPointerMove);
        window.addEventListener('pointerup', this._onPointerUp);
        window.addEventListener('pointercancel', this._onPointerUp);
        this.domElement.addEventListener('wheel', this._onWheel, {passive:true});
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
    }

    _takeManual() {
        this._transitioning = false;
        if (this.manual) return;
        this.manual = true;
        this.onModeChanged?.('manual');
    }

    setBoardSpan(span, width = span, height = span) {
        this.boardSpan = Math.max(20, span || 32);
        this.boardWidth = width || this.boardSpan;
        this.boardHeight = height || this.boardSpan;
        this.controls.maxDistance = Math.max(160, this.boardSpan * 6);
    }

    resize(insets = this.insets) {
        this.insets = insets;
        const { width, height } = this.core._getSize();
        this.camera.setViewOffset(width, height,
            (insets.right - insets.left) / 2, (insets.bottom - insets.top) / 2, width, height);
        if (!this.manual && this.preset !== 'fpv') {
            this._computeGoalForPreset(this.preset);
            this._transitioning = true;
        }
    }

    setFollowFocus(x, y, z) {
        if ((this._followTarget.x-x)**2 + (this._followTarget.y-(y ?? 0.8))**2 + (this._followTarget.z-z)**2 < 0.0001) return;
        this._followTarget.set(x, y ?? 0.8, z);
        if (this.preset === 'follow' && !this.manual) {
            this._computeGoalForPreset('follow');
            this._transitioning = true;
        }
    }

    focusWorldPoint(x, y, z, pullClose = true) {
        if (this.preset === 'fpv') return;
        this.manual = true;
        this.onModeChanged?.('manual');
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
        this.reduceMotion = !enabled;
        this.controls.enableDamping = !!enabled;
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
        this.setPreset('top');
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
            this.manual = true;
            this.onModeChanged?.('manual');
            offset.setLength(nextDist);
            this.camera.position.copy(this.controls.target).add(offset);
            this._transitioning = false;
            this.controls.update();
        }
    }

    setPreset(preset, instant = false) {
        const allowed = new Set(['iso', 'top', 'tilt', 'follow', 'fpv']);
        this.preset = allowed.has(preset) ? preset : 'iso';
        this.manual = false;
        this.onModeChanged?.(this.preset);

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
        const portraitBoost = 1;

        // Shift target gently toward bottom-of-screen so the board clears the bottom Action Dock
        const hudShift = aspect >= 1 ? (preset === 'top' ? s * 0.055 : s * 0.04) : 0;
        const shiftX = Math.sin(yaw) * hudShift;
        const shiftZ = Math.cos(yaw) * hudShift;

        if (preset === 'top') {
            this._goalTarget.set(0, 0.4, 0);
            this._fitBox(this.boardWidth / 2 + 0.5, this.boardHeight / 2 + 0.5, 3.8,
                new THREE.Vector3(Math.sin(yaw) * 0.12, 1, Math.cos(yaw) * 0.12).normalize());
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
            this._goalTarget.copy(this._followTarget);
            this._fitBox(3.4, 2.9, 2.2,
                new THREE.Vector3(Math.sin(yaw + 0.2) * 0.7, 1, Math.cos(yaw + 0.2) * 0.7).normalize());
            return;
        }

        // Default: 'iso' Stylized Saigon Diorama framing (closer, bolder, HUD-safe)
        const dist = s * 0.98 * portraitBoost;
        const angle = yaw + Math.PI * 0.22;
        this._goalTarget.set(shiftX, 0.5, shiftZ);
        this._goalPos.set(shiftX + Math.sin(angle) * dist, s * 0.68 * portraitBoost, shiftZ + Math.cos(angle) * dist);
    }

    // Solve the perspective constraints for every corner, rather than multiplying
    // distance by a portrait constant. Bounds include structures above the tiles.
    _fitBox(halfX, halfZ, height, direction) {
        const size = this.core._getSize();
        const usableX = Math.max(0.2, 1 - (this.insets.left + this.insets.right) / size.width);
        const usableY = Math.max(0.2, 1 - (this.insets.top + this.insets.bottom) / size.height);
        const tanY = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * usableY / 1.08;
        const tanX = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect * usableX / 1.08;
        const right = new THREE.Vector3(direction.z, 0, -direction.x).normalize();
        const up = new THREE.Vector3().crossVectors(direction, right).normalize();
        let distance = 8;
        for (const x of [-halfX, halfX]) for (const z of [-halfZ, halfZ]) for (const y of [-0.5, height]) {
            const corner = new THREE.Vector3(x, y, z);
            const towardCamera = corner.dot(direction);
            distance = Math.max(distance, towardCamera + Math.abs(corner.dot(right)) / tanX,
                towardCamera + Math.abs(corner.dot(up)) / tanY);
        }
        this.controls.maxDistance = Math.max(this.controls.maxDistance, distance * 1.2);
        this._goalPos.copy(this._goalTarget).addScaledVector(direction, distance);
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
                const k = this.reduceMotion ? 1 : 1 - Math.exp(-dt * 8);
                this.camera.position.lerp(this._goalPos, k);
                this.controls.target.lerp(this._goalTarget, k);
                if (this.camera.position.distanceTo(this._goalPos) < 0.08 &&
                    this.controls.target.distanceTo(this._goalTarget) < 0.05) {
                    this._transitioning = false;
                }
            } else if (this.autoOrbit && !this.reduceMotion && !this.manual) {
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
        this.domElement.removeEventListener('pointerdown', this._onPointerDown);
        window.removeEventListener('pointermove', this._onPointerMove);
        window.removeEventListener('pointerup', this._onPointerUp);
        window.removeEventListener('pointercancel', this._onPointerUp);
        this.domElement.removeEventListener('wheel', this._onWheel);
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        this.controls.dispose();
    }
}
