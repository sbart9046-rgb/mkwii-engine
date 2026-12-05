/**
 * Local scene importer for the standalone model workbench.
 * Files stay in the browser: this module does not upload or persist user assets.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

type ImportOptions = {
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    renderer: THREE.WebGLRenderer;
    canvas: HTMLCanvasElement;
    info: HTMLElement;
};

const MODEL_EXTENSIONS = new Set(['gltf', 'glb', 'obj', 'fbx', 'stl', 'dae']);

function extension(name: string): string {
    return name.split('.').pop()?.toLowerCase() ?? '';
}

function disposeObject(root: THREE.Object3D): void {
    root.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
            for (const value of Object.values(material)) {
                if (value instanceof THREE.Texture) value.dispose();
            }
            material.dispose();
        }
    });
}

function fitCamera(root: THREE.Object3D, camera: THREE.PerspectiveCamera, controls: OrbitControls): void {
    const bounds = new THREE.Box3().setFromObject(root);
    if (bounds.isEmpty()) return;
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const radius = Math.max(size.length() * 0.5, 1);
    const distance = radius / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * 1.35;
    camera.near = Math.max(radius / 10000, 0.01);
    camera.far = Math.max(distance * 100, 1000);
    camera.position.copy(center).add(new THREE.Vector3(distance * 0.85, distance * 0.55, distance * 0.85));
    camera.updateProjectionMatrix();
    controls.target.copy(center);
    controls.update();
}

export function setupLocalModelImport(options: ImportOptions): void {
    const { scene, camera, controls, renderer, canvas, info } = options;
    let imported: THREE.Object3D | null = null;
    let objectUrls: string[] = [];
    let helpers: THREE.Object3D[] = [];

    const panel = document.createElement('section');
    panel.id = 'import-panel';
    panel.innerHTML = '';
    Object.assign(panel.style, {
        position: 'fixed', top: '12px', right: '12px', zIndex: '5', width: 'min(310px, calc(100vw - 24px))',
        padding: '12px', color: '#f4f6fb', background: 'rgba(13, 20, 32, .88)', border: '1px solid rgba(255,255,255,.18)',
        borderRadius: '10px', boxShadow: '0 8px 30px rgba(0,0,0,.28)', font: '12px ui-monospace, monospace',
        backdropFilter: 'blur(12px)',
    });
    const heading = document.createElement('div');
    heading.textContent = 'LOCAL MODEL WORKBENCH';
    heading.style.cssText = 'font-weight:700;letter-spacing:.12em;margin-bottom:9px;color:#a9d9ff';
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.multiple = true;
    picker.accept = '.gltf,.glb,.obj,.mtl,.fbx,.stl,.dae,.png,.jpg,.jpeg,.webp,.dds,.ktx2';
    picker.style.cssText = 'display:block;width:100%;font:inherit;margin:8px 0;color:inherit';
    const hint = document.createElement('div');
    hint.textContent = 'Load a model plus its texture/material files together. Supported: glTF/GLB, OBJ+MTL, FBX, STL and COLLADA.';
    hint.style.cssText = 'line-height:1.5;color:#c4cfdd;margin:8px 0 12px';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap';
    const reset = document.createElement('button');
    reset.textContent = 'Reset view';
    const gridToggle = document.createElement('button');
    gridToggle.textContent = 'Grid: on';
    const wireToggle = document.createElement('button');
    wireToggle.textContent = 'Wireframe: off';
    const exposure = document.createElement('input');
    exposure.type = 'range';
    exposure.min = '0.5';
    exposure.max = '2.5';
    exposure.step = '0.05';
    exposure.value = String(renderer.toneMappingExposure);
    exposure.title = 'Exposure';
    exposure.style.cssText = 'width:100%;margin-top:12px';
    const exposureLabel = document.createElement('div');
    exposureLabel.textContent = 'Exposure';
    exposureLabel.style.cssText = 'margin-top:10px;color:#c4cfdd';
    for (const button of [reset, gridToggle, wireToggle]) {
        button.style.cssText = 'border:1px solid #65758b;border-radius:6px;padding:6px 8px;background:#243247;color:#fff;font:inherit;cursor:pointer';
        row.append(button);
    }
    panel.append(heading, picker, hint, row, exposureLabel, exposure);
    document.body.append(panel);

    const grid = new THREE.GridHelper(100, 20, 0x7891aa, 0x46586d);
    grid.visible = true;
    scene.add(grid);
    helpers.push(grid);

    const setModel = (root: THREE.Object3D, label: string): void => {
        if (imported) {
            scene.remove(imported);
            disposeObject(imported);
        }
        imported = root;
        root.name = label;
        root.traverse((object) => {
            const mesh = object as THREE.Mesh;
            if (!mesh.isMesh) return;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            if (mesh.geometry && !mesh.geometry.getAttribute('normal')) mesh.geometry.computeVertexNormals();
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const material of materials) {
                if ('roughness' in material && material.roughness === undefined) material.roughness = 0.8;
                material.needsUpdate = true;
            }
        });
        scene.add(root);
        fitCamera(root, camera, controls);
        info.textContent = label;
    };

    const loadFiles = async (files: File[]): Promise<void> => {
        const model = files.find((file) => MODEL_EXTENSIONS.has(extension(file.name)));
        if (!model) {
            info.textContent = 'Choose a supported model file (glTF, GLB, OBJ, FBX, STL or DAE).';
            return;
        }
        for (const url of objectUrls) URL.revokeObjectURL(url);
        objectUrls = [];
        const byName = new Map<string, string>();
        for (const file of files) {
            const url = URL.createObjectURL(file);
            objectUrls.push(url);
            byName.set(file.name.toLowerCase(), url);
            byName.set(file.webkitRelativePath.toLowerCase(), url);
        }
        const manager = new THREE.LoadingManager();
        manager.setURLModifier((url) => {
            const clean = decodeURIComponent(url.split(/[?#]/)[0] ?? '').replaceAll('\\', '/');
            const match = byName.get(clean.toLowerCase()) ?? byName.get(clean.split('/').pop()?.toLowerCase() ?? '');
            return match ?? url;
        });
        const ext = extension(model.name);
        info.textContent = `Loading ${model.name}…`;
        try {
            let root: THREE.Object3D;
            if (ext === 'gltf' || ext === 'glb') {
                const loader = new GLTFLoader(manager);
                const data = ext === 'glb' ? await model.arrayBuffer() : await model.text();
                const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
                    loader.parse(data, '', (result) => resolve(result), reject);
                });
                root = gltf.scene;
            } else if (ext === 'obj') {
                const mtl = files.find((file) => extension(file.name) === 'mtl');
                const loader = new OBJLoader(manager);
                if (mtl) {
                    const materials = new MTLLoader(manager).parse(await mtl.text(), '');
                    materials.preload();
                    loader.setMaterials(materials);
                }
                root = loader.parse(await model.text());
            } else if (ext === 'fbx') {
                root = new FBXLoader(manager).parse(await model.arrayBuffer(), '');
            } else if (ext === 'stl') {
                const geometry = new STLLoader(manager).parse(await model.arrayBuffer());
                geometry.computeVertexNormals();
                root = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xb8c5d4, metalness: 0.12, roughness: 0.72 }));
            } else {
                const result = new ColladaLoader(manager).parse(await model.text(), '');
                root = result.scene;
            }
            setModel(root, model.name);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            info.textContent = `Could not load ${model.name}: ${message}`;
        }
    };

    picker.addEventListener('change', () => void loadFiles(Array.from(picker.files ?? [])));
    canvas.addEventListener('dragover', (event) => {
        event.preventDefault();
        panel.style.borderColor = '#8dcfff';
    });
    canvas.addEventListener('dragleave', () => { panel.style.borderColor = 'rgba(255,255,255,.18)'; });
    canvas.addEventListener('drop', (event) => {
        event.preventDefault();
        panel.style.borderColor = 'rgba(255,255,255,.18)';
        void loadFiles(Array.from(event.dataTransfer?.files ?? []));
    });
    reset.addEventListener('click', () => {
        if (imported) fitCamera(imported, camera, controls);
    });
    gridToggle.addEventListener('click', () => {
        grid.visible = !grid.visible;
        gridToggle.textContent = `Grid: ${grid.visible ? 'on' : 'off'}`;
    });
    wireToggle.addEventListener('click', () => {
        const next = wireToggle.textContent?.endsWith('off') ?? false;
        imported?.traverse((object) => {
            const mesh = object as THREE.Mesh;
            if (!mesh.isMesh) return;
            for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
                if ('wireframe' in material) (material as THREE.Material & { wireframe: boolean }).wireframe = next;
            }
        });
        wireToggle.textContent = `Wireframe: ${next ? 'on' : 'off'}`;
    });
    exposure.addEventListener('input', () => {
        renderer.toneMappingExposure = Number(exposure.value);
    });
    const observer = new ResizeObserver(() => {
        panel.style.maxHeight = `${Math.max(180, window.innerHeight - 24)}px`;
        panel.style.overflowY = 'auto';
    });
    observer.observe(panel);
    window.addEventListener('beforeunload', () => {
        observer.disconnect();
        if (imported) disposeObject(imported);
        for (const url of objectUrls) URL.revokeObjectURL(url);
        for (const helper of helpers) scene.remove(helper);
    }, { once: true });
}
