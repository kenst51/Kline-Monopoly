import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * LightingRig: Stylized Saigon Daylight (light) & Saigon Nightlife (dark)
 * atmosphere presets with PMREM RoomEnvironment IBL and fitted soft shadows.
 */
export class LightingRig {
    constructor(sceneCore) {
        this.core = sceneCore;
        this.scene = sceneCore.scene;
        this.renderer = sceneCore.renderer;
        this.theme = 'light'; // default: Saigon Daylight
        this._emissiveMaterials = new Map();

        // Image-Based Lighting (no external HDR download required)
        this._pmrem = new THREE.PMREMGenerator(this.renderer);
        const roomEnv = new RoomEnvironment();
        this._envRT = this._pmrem.fromScene(roomEnv, 0.04);
        this.scene.environment = this._envRT.texture;
        this.scene.environmentIntensity = 0.65;
        roomEnv.dispose();

        // Fill light (sky/ground bounce)
        this.hemiLight = new THREE.HemisphereLight(0xd9f2ff, 0xcab99c, 0.9);
        this.scene.add(this.hemiLight);

        // Primary key light (sun in daytime, moon in nighttime)
        this.keyLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
        this.keyLight.position.set(28, 38, 22);
        this.keyLight.castShadow = true;
        this.keyLight.shadow.bias = -0.0005;
        this.keyLight.shadow.normalBias = 0.04;
        this.keyLight.shadow.radius = 2.5;
        this.scene.add(this.keyLight);
        this.scene.add(this.keyLight.target);

        // Subtle rim light to separate silhouettes from background
        this.rimLight = new THREE.DirectionalLight(0x8ec5ff, 0.55);
        this.rimLight.position.set(-28, 18, -24);
        this.scene.add(this.rimLight);

        // Warm plaza lantern bounce (visible mainly in Nightlife mode)
        this.plazaGlow = new THREE.PointLight(0xffb84d, 0.0, 58, 1.35);
        this.plazaGlow.position.set(0, 6.5, 0);
        this.scene.add(this.plazaGlow);

        this.fitShadowCamera(34, 34);
        this.applyQuality(this.core.quality);
        this.setTheme('light', true);
    }

    registerEmissive(material, dayIntensity = 0.0, nightIntensity = 1.4) {
        if (!material) return;
        this._emissiveMaterials.set(material, { material, dayIntensity, nightIntensity });
        material.emissiveIntensity = this.theme === 'dark' ? nightIntensity : dayIntensity;
    }

    clearEmissives() {
        this._emissiveMaterials.clear();
    }

    fitShadowCamera(boardWidth, boardHeight) {
        const span = Math.max(boardWidth, boardHeight, 24) * 0.72;
        const cam = this.keyLight.shadow.camera;
        cam.near = 6;
        cam.far = span * 4.5 + 30;
        cam.left = -span;
        cam.right = span;
        cam.top = span;
        cam.bottom = -span;
        cam.updateProjectionMatrix();
        this.renderer.shadowMap.needsUpdate = true;
    }

    applyQuality(quality) {
        const isHigh = quality === 'high';
        this.keyLight.castShadow = isHigh;
        const size = isHigh ? 2048 : 512;
        if (this.keyLight.shadow.mapSize.x !== size) {
            this.keyLight.shadow.mapSize.set(size, size);
            if (this.keyLight.shadow.map) {
                this.keyLight.shadow.map.dispose();
                this.keyLight.shadow.map = null;
            }
        }
        this.renderer.shadowMap.needsUpdate = true;
    }

    setTheme(theme, instant = false) {
        this.theme = theme === 'dark' ? 'dark' : 'light';
        const isNight = this.theme === 'dark';

        // Saigon Daylight vs Saigon Nightlife palette
        this._targetBg = new THREE.Color(isNight ? 0x0e1830 : 0xc8e6e9);
        this._targetFog = new THREE.Color(isNight ? 0x111d3a : 0xd8eee9);
        this._targetFogDensity = isNight ? 0.0085 : 0.0052;
        this._targetHemiSky = new THREE.Color(isNight ? 0x5c82c9 : 0xe0f5ff);
        this._targetHemiGround = new THREE.Color(isNight ? 0x1f2235 : 0xbca782);
        this._targetHemiInt = isNight ? 0.55 : 0.9;
        this._targetKeyColor = new THREE.Color(isNight ? 0x9ec5ff : 0xffefd0);
        this._targetKeyInt = isNight ? 1.15 : 2.0;
        this._targetKeyPos = isNight
            ? new THREE.Vector3(-22, 34, -18)
            : new THREE.Vector3(28, 38, 22);
        this._targetRimColor = new THREE.Color(isNight ? 0xffb35c : 0x9dd4ff);
        this._targetRimInt = isNight ? 0.65 : 0.36;
        this._targetPlazaInt = isNight ? 28.0 : 0.0;
        this._targetEnvInt = isNight ? 0.34 : 0.65;
        this._targetExposure = isNight ? 1.08 : 1.04;

        if (!this.scene.background) this.scene.background = this._targetBg.clone();
        if (!this.scene.fog) this.scene.fog = new THREE.FogExp2(this._targetFog.getHex(), this._targetFogDensity);

        if (instant) {
            this._applyInstant();
        }
    }

    _applyInstant() {
        this.scene.background.copy(this._targetBg);
        this.scene.fog.color.copy(this._targetFog);
        this.scene.fog.density = this._targetFogDensity;
        this.hemiLight.color.copy(this._targetHemiSky);
        this.hemiLight.groundColor.copy(this._targetHemiGround);
        this.hemiLight.intensity = this._targetHemiInt;
        this.keyLight.color.copy(this._targetKeyColor);
        this.keyLight.intensity = this._targetKeyInt;
        this.keyLight.position.copy(this._targetKeyPos);
        this.rimLight.color.copy(this._targetRimColor);
        this.rimLight.intensity = this._targetRimInt;
        this.plazaGlow.intensity = this._targetPlazaInt;
        this.scene.environmentIntensity = this._targetEnvInt;
        this.renderer.toneMappingExposure = this._targetExposure;

        const isNight = this.theme === 'dark';
        for (const entry of this._emissiveMaterials.values()) {
            entry.material.emissiveIntensity = isNight ? entry.nightIntensity : entry.dayIntensity;
        }
    }

    update(dt) {
        const k = 1 - Math.exp(-dt * 4.5);
        this.scene.background.lerp(this._targetBg, k);
        this.scene.fog.color.lerp(this._targetFog, k);
        this.scene.fog.density += (this._targetFogDensity - this.scene.fog.density) * k;
        this.hemiLight.color.lerp(this._targetHemiSky, k);
        this.hemiLight.groundColor.lerp(this._targetHemiGround, k);
        this.hemiLight.intensity += (this._targetHemiInt - this.hemiLight.intensity) * k;
        this.keyLight.color.lerp(this._targetKeyColor, k);
        this.keyLight.intensity += (this._targetKeyInt - this.keyLight.intensity) * k;
        this.keyLight.position.lerp(this._targetKeyPos, k);
        this.rimLight.color.lerp(this._targetRimColor, k);
        this.rimLight.intensity += (this._targetRimInt - this.rimLight.intensity) * k;
        this.plazaGlow.intensity += (this._targetPlazaInt - this.plazaGlow.intensity) * k;
        this.scene.environmentIntensity += (this._targetEnvInt - this.scene.environmentIntensity) * k;
        this.renderer.toneMappingExposure += (this._targetExposure - this.renderer.toneMappingExposure) * k;

        const isNight = this.theme === 'dark';
        for (const entry of this._emissiveMaterials.values()) {
            const target = isNight ? entry.nightIntensity : entry.dayIntensity;
            entry.material.emissiveIntensity += (target - entry.material.emissiveIntensity) * k;
        }
    }

    dispose() {
        if (this._envRT) {
            this._envRT.dispose();
            this._envRT = null;
        }
        if (this._pmrem) {
            this._pmrem.dispose();
            this._pmrem = null;
        }
        this._emissiveMaterials.clear();
    }
}
