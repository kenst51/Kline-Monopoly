import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader, DRACO_GLTF_CONFIG } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const DEFAULT_TARGET_HEIGHT = 1.85;

/**
 * VipModelLoader: optional real .glb model pipeline for the 8 VIP characters.
 * Reads models/vip/manifest.json once to avoid 404 requests when no .glb exists,
 * auto-normalizes scale/grounding to targetHeight (1.85 units, feet at y = 0),
 * and clones rigged characters safely via SkeletonUtils with per-instance AnimationMixer.
 */
export class VipModelLoader {
    constructor(manifestUrl = 'models/vip/manifest.json') {
        this.manifestUrl = manifestUrl;
        this.targetHeight = DEFAULT_TARGET_HEIGHT;
        this.available = new Set();
        this._manifestLoaded = false;
        this._manifestPromise = null;
        this._cache = new Map(); // skinId -> { scene, animations, targetHeight }
        this._loading = new Map(); // skinId -> Promise
        this.onModelReady = null; // optional callback(skinId)

        this._loader = new GLTFLoader();
        try {
            const draco = new DRACOLoader();
            draco.setDecoderPath(DRACO_GLTF_CONFIG);
            this._loader.setDRACOLoader(draco);
        } catch {
            // Fallback cleanly if decoder path isn't needed for uncompressed GLBs
        }
        try {
            this._loader.setMeshoptDecoder(MeshoptDecoder);
        } catch {
            // Ignore if MeshoptDecoder isn't available
        }
    }

    async ensureManifest() {
        if (this._manifestLoaded) return this.available;
        if (this._manifestPromise) return this._manifestPromise;

        this._manifestPromise = (async () => {
            try {
                const res = await fetch(this.manifestUrl, { cache: 'no-cache' });
                if (res.ok) {
                    const data = await res.json();
                    if (typeof data?.targetHeight === 'number' && data.targetHeight > 0.3) {
                        this.targetHeight = data.targetHeight;
                    }
                    if (Array.isArray(data?.available)) {
                        for (const id of data.available) {
                            if (typeof id === 'string' && id.trim()) {
                                this.available.add(id.trim().toLowerCase());
                            }
                        }
                    }
                }
            } catch {
                // Silent fallback to built-in Anime Cel-Shaded models
            } finally {
                this._manifestLoaded = true;
            }
            return this.available;
        })();

        return this._manifestPromise;
    }

    hasCached(skinId) {
        return this._cache.has((skinId || '').toLowerCase());
    }

    isListed(skinId) {
        return this.available.has((skinId || '').toLowerCase());
    }

    _normalizeAndCache(id, gltf) {
        const root = gltf.scene || gltf.scenes?.[0];
        if (!root) return null;

        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const height = Math.max(0.001, size.y);
        const scale = this.targetHeight / height;

        // Wrap normalized model inside a clean pivot with feet grounded at y = 0
        const normalized = new THREE.Group();
        normalized.name = `vip_glb_${id}`;
        root.scale.multiplyScalar(scale);
        root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        root.traverse((obj) => {
            if (obj.isMesh) {
                obj.castShadow = true;
                obj.receiveShadow = true;
            }
        });
        normalized.add(root);

        const entry = {
            scene: normalized,
            animations: Array.isArray(gltf.animations) ? gltf.animations : []
        };
        this._cache.set(id, entry);
        if (this.onModelReady) this.onModelReady(id);
        return entry;
    }

    async ensureModel(skinId) {
        const id = (skinId || '').toLowerCase();
        if (!id) return null;
        if (this._cache.has(id)) return this._cache.get(id);
        if (this._loading.has(id)) return this._loading.get(id);

        await this.ensureManifest();
        if (!this.available.has(id)) return null;

        const promise = this._loader
            .loadAsync(`models/vip/${encodeURIComponent(id)}.glb`)
            .then((gltf) => this._normalizeAndCache(id, gltf))
            .catch(() => null)
            .finally(() => this._loading.delete(id));

        this._loading.set(id, promise);
        return promise;
    }

    async loadFromUrl(skinId, url) {
        const id = (skinId || '').toLowerCase();
        if (!id || !url) return false;
        try {
            const gltf = await this._loader.loadAsync(url);
            const cached = this._normalizeAndCache(id, gltf);
            if (cached) {
                this.available.add(id);
                return true;
            }
        } catch (err) {
            console.warn(`[VipModelLoader] Failed to load custom GLB for ${id}:`, err);
        }
        return false;
    }

    instantiate(skinId) {
        const id = (skinId || '').toLowerCase();
        const cached = this._cache.get(id);
        if (!cached) return null;

        const cloned = SkeletonUtils.clone(cached.scene);
        let mixer = null;
        const actions = {};

        if (cached.animations.length > 0) {
            mixer = new THREE.AnimationMixer(cloned);
            for (const clip of cached.animations) {
                const key = (clip.name || '').toLowerCase();
                actions[key] = mixer.clipAction(clip);
            }
            const idleClip = cached.animations.find((c) => /idle|stand|breath/i.test(c.name)) || cached.animations[0];
            if (idleClip) {
                mixer.clipAction(idleClip).play();
            }
        }

        const pickAction = (pattern) => {
            for (const [k, act] of Object.entries(actions)) {
                if (pattern.test(k)) return act;
            }
            return null;
        };

        return {
            model: cloned,
            mixer,
            actions: {
                idle: pickAction(/idle|stand|breath/i) || Object.values(actions)[0] || null,
                run: pickAction(/run|walk|move|fly/i),
                attack: pickAction(/attack|cast|skill|jutsu|beam|punch/i)
            },
            activeAction: pickAction(/idle|stand|breath/i) || Object.values(actions)[0] || null
        };
    }
}
