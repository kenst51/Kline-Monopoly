import * as THREE from 'three';

/**
 * SceneCore: owns WebGLRenderer, Scene, PerspectiveCamera, THREE.Timer,
 * ResizeObserver, quality presets ('high' | 'low'), and the single render loop.
 */
export class SceneCore {
    constructor(containerEl, options = {}) {
        this.container = containerEl;
        this.quality = options.quality === 'low' ? 'low' : 'high';
        this.onUpdate = null;
        this.disposed = false;
        this._fpsSamples = [];
        this.currentFps = 60;

        const rect = this._getSize();

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(42, rect.width / rect.height, 0.25, 420);
        this.camera.position.set(28, 28, 34);

        this.renderer = new THREE.WebGLRenderer({
            antialias: this.quality === 'high',
            powerPreference: 'high-performance',
            alpha: false
        });
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.05;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;

        this.applyQuality(this.quality);
        this.renderer.setSize(rect.width, rect.height, false);
        this.renderer.domElement.style.width = '100%';
        this.renderer.domElement.style.height = '100%';
        this.renderer.domElement.style.display = 'block';

        this.container.innerHTML = '';
        this.container.appendChild(this.renderer.domElement);

        this.timer = new THREE.Timer();
        if (typeof this.timer.connect === 'function') {
            this.timer.connect(document);
        }

        this._resizeObserver = new ResizeObserver(() => this.handleResize());
        this._resizeObserver.observe(this.container);
    }

    _getSize() {
        const w = Math.max(1, this.container?.clientWidth || window.innerWidth);
        const h = Math.max(1, this.container?.clientHeight || window.innerHeight);
        return { width: w, height: h };
    }

    applyQuality(quality) {
        this.quality = quality === 'low' ? 'low' : 'high';
        const isHigh = this.quality === 'high';
        const maxDpr = isHigh ? 1.75 : 1.0;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
        this.renderer.shadowMap.enabled = isHigh;
        this.renderer.shadowMap.needsUpdate = true;
    }

    handleResize() {
        if (this.disposed) return;
        const { width, height } = this._getSize();
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height, false);
        this.onResize?.();
    }

    start(onUpdate) {
        this.onUpdate = onUpdate;
        this.renderer.setAnimationLoop(() => {
            if (this.disposed) return;
            this.timer.update();
            const rawDt = this.timer.getDelta();
            const dt = Math.min(Math.max(rawDt, 0), 0.1);
            const elapsed = this.timer.getElapsed();

            if (rawDt > 0.0001) {
                this._fpsSamples.push(1 / rawDt);
                if (this._fpsSamples.length > 24) this._fpsSamples.shift();
                const sum = this._fpsSamples.reduce((a, b) => a + b, 0);
                this.currentFps = Math.round(sum / this._fpsSamples.length);
            }

            if (this.onUpdate) {
                this.onUpdate(dt, elapsed);
            }
            this.renderer.render(this.scene, this.camera);
        });
    }

    stop() {
        this.renderer.setAnimationLoop(null);
    }

    getDiagnostics() {
        let lights = 0;
        let casters = 0;
        let meshes = 0;
        const srgbMissing = [];

        this.scene.traverse((obj) => {
            if (obj.isLight) lights++;
            if (obj.isMesh) {
                meshes++;
                if (obj.castShadow) casters++;
                const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
                for (const m of mats) {
                    if (m.map && m.map.colorSpace !== THREE.SRGBColorSpace) {
                        srgbMissing.push(m.name || m.type);
                    }
                }
            }
        });

        return {
            fps: this.currentFps,
            quality: this.quality,
            drawCalls: this.renderer.info.render.calls,
            triangles: this.renderer.info.render.triangles,
            meshes,
            lights,
            shadowMap: this.renderer.shadowMap.enabled,
            shadowCasters: casters,
            hasEnvironment: !!this.scene.environment,
            toneMapping: this.renderer.toneMapping,
            srgbMissing
        };
    }

    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        this.stop();

        if (this._resizeObserver) {
            this._resizeObserver.disconnect();
            this._resizeObserver = null;
        }
        if (this.timer && typeof this.timer.dispose === 'function') {
            this.timer.dispose();
        }

        this.scene.traverse((obj) => {
            if (obj.geometry) {
                obj.geometry.dispose();
            }
            if (obj.material) {
                const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                for (const m of mats) {
                    if (m.map) m.map.dispose();
                    if (m.normalMap) m.normalMap.dispose();
                    if (m.roughnessMap) m.roughnessMap.dispose();
                    if (m.emissiveMap) m.emissiveMap.dispose();
                    m.dispose();
                }
            }
        });

        this.renderer.dispose();
        if (this.renderer.domElement && this.renderer.domElement.parentNode === this.container) {
            this.container.removeChild(this.renderer.domElement);
        }
    }
}
