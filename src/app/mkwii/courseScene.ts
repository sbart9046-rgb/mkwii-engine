/**
 * Mario Kart Wii course presentation layer.
 *
 * The race simulation continues to consume the engine's native KCL/KMP course files.
 * Visual assets are loaded as glTF/GLB, the interchange format used to bridge the
 * noclipfork GX scene pipeline into this Three.js renderer.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { dataUrl } from '../paths';

export interface MkWiiModelAsset {
    path: string;
    position?: [number, number, number];
    rotation?: [number, number, number];
    scale?: number | [number, number, number];
    name?: string;
    castShadow?: boolean;
    receiveShadow?: boolean;
}

export interface MkWiiCourseManifest {
    name: string;
    coordinateSystem?: 'three-y-up' | 'mkwii';
    unitsPerMeter?: number;
    background?: string;
    fog?: { color: string; near: number; far: number };
    ambientLight?: number;
    directionalLight?: number;
    start?: { pos: [number, number, number]; angleDeg?: number };
    models: MkWiiModelAsset[];
}

export class MkWiiCourseScene {
    readonly group = new THREE.Group();
    readonly ready: Promise<void>;
    private readonly mixers: THREE.AnimationMixer[] = [];
    private disposed = false;

    constructor(
        readonly manifest: MkWiiCourseManifest,
        private readonly timeSource: () => number = () => 0,
    ) {
        this.group.name = `Mario Kart Wii: ${manifest.name}`;
        this.ready = this.load();
    }

    private async load(): Promise<void> {
        const loader = new GLTFLoader();
        const results = await Promise.all(this.manifest.models.map(async (asset) => {
            const gltf = await loader.loadAsync(dataUrl(asset.path));
            const root = new THREE.Group();
            root.name = asset.name ?? asset.path;
            root.position.fromArray(asset.position ?? [0, 0, 0]);
            root.rotation.fromArray([...(asset.rotation ?? [0, 0, 0]), 'XYZ'] as unknown as [number, number, number, string]);
            const scale = asset.scale ?? 1;
            if (typeof scale === 'number') root.scale.setScalar(scale);
            else root.scale.fromArray(scale);
            root.add(gltf.scene);
            gltf.scene.traverse((node) => {
                if (node instanceof THREE.Mesh) {
                    node.castShadow = asset.castShadow ?? true;
                    node.receiveShadow = asset.receiveShadow ?? true;
                    const materials = Array.isArray(node.material) ? node.material : [node.material];
                    for (const material of materials) {
                        if ('roughness' in material && material.roughness > 0.95) material.roughness = 0.85;
                    }
                }
            });
            if (gltf.animations.length) {
                const mixer = new THREE.AnimationMixer(gltf.scene);
                for (const clip of gltf.animations) mixer.clipAction(clip).play();
                this.mixers.push(mixer);
            }
            return root;
        }));
        if (this.disposed) {
            for (const root of results) this.disposeObject(root);
            return;
        }
        for (const root of results) this.group.add(root);
    }

    update(deltaSeconds: number): void {
        if (this.disposed) return;
        for (const mixer of this.mixers) mixer.update(Math.max(0, Math.min(deltaSeconds, 0.1)));
    }

    dispose(): void {
        this.disposed = true;
        for (const mixer of this.mixers) mixer.stopAllAction();
        this.mixers.length = 0;
        this.group.traverse((node) => {
            if (node instanceof THREE.Mesh) {
                node.geometry.dispose();
                const materials = Array.isArray(node.material) ? node.material : [node.material];
                for (const material of materials) {
                    for (const value of Object.values(material)) {
                        if (value instanceof THREE.Texture) value.dispose();
                    }
                    material.dispose();
                }
            }
        });
        this.group.clear();
    }

    private disposeObject(root: THREE.Object3D): void {
        root.traverse((node) => {
            if (node instanceof THREE.Mesh) {
                node.geometry.dispose();
                const materials = Array.isArray(node.material) ? node.material : [node.material];
                for (const material of materials) material.dispose();
            }
        });
    }
}
