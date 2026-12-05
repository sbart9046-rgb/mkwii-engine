# Local scene and model workbench

The standalone viewer at `/sfviewer.html` can preview the repository's own scenery modules and local model files. It is intended for development and for assets the operator is authorized to use; model files are read in the browser and are not uploaded.

## Local model formats

- glTF / GLB: meshes, node transforms, PBR materials, embedded or companion textures and scene hierarchy.
- OBJ + MTL: geometry and material definitions; select companion texture files in the same file-picker operation.
- FBX: mesh hierarchy, materials, texture references and supported animation tracks.
- STL: geometry with a neutral physically based material.
- COLLADA / DAE: scene hierarchy, geometry and supported materials.

Select the model and its companion files together, or drop the files onto the canvas. The workbench provides orbit controls, automatic camera framing, a ground grid, wireframe inspection, shadows and exposure adjustment. It uses the existing Three.js renderer in this repository.

## Renderer architecture and future format adapters

The separate `noclipfork` project uses a renderer abstraction rather than Three.js: `src/viewer.ts` owns the viewer lifecycle and camera, while `src/gfx/platform`, `src/gfx/render`, and `src/gfx/helpers` provide the GPU device, render graph, resource management and shared rendering helpers. Its game-specific scene modules supply decoded geometry, materials and textures to that layer.

The current kart project already has a Three.js scene pipeline in `src/app/renderer.ts` and a scenery workbench in `src/sfviewer/main.ts`. This workbench keeps that runtime intact and adds browser-side import adapters. A future native-format adapter should produce a renderer-neutral scene description (vertex/index buffers, transforms, material parameters, texture references and animation tracks), then translate that description into the existing Three.js scene. This keeps format decoding separate from race physics and lets format-specific code be tested independently.

## Track data and rights

No commercial game levels, models, textures, sounds or other game files are bundled by this importer. The repository's contributor instructions require original or appropriately licensed content. A native game-track adapter therefore needs a documented, legally redistributable sample or user-provided test fixtures, plus format documentation and attribution before it can be implemented and shipped. The generic scene importer is not a decoder for proprietary track archives or collision formats.
