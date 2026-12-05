# Mario Kart Wii course integration

The engine now has a Mario Kart Wii visual-course path while keeping its existing deterministic
kart simulation. The simulation still consumes the engine's native `course.kcl` and `course.kmp`
files; the visual scene is a set of glTF/GLB assets loaded by Three.js.

## Course directory

Put a prepared course under:

```
public/data/courses/mkwii/<course-id>/
  course.kcl
  course.kmp
  course_meta.json
  render_manifest.json
  models/
    course.glb
    objects.glb
```

Open the game with `?course=mkwii/<course-id>`. The default San Francisco course remains
unchanged when the query parameter is absent.

Example `render_manifest.json`:

```json
{
  "name": "Example Course",
  "coordinateSystem": "three-y-up",
  "background": "#78b9ed",
  "fog": { "color": "#78b9ed", "near": 18000, "far": 90000 },
  "ambientLight": 1.15,
  "directionalLight": 1.7,
  "models": [
    { "path": "courses/mkwii/example-course/models/course.glb" },
    { "path": "courses/mkwii/example-course/models/objects.glb" }
  ]
}
```

Paths in the manifest are relative to `public/data/`, not to the manifest itself. Positions and
rotations are optional; rotation is in radians and scale may be a scalar or XYZ tuple.

## Preparing assets from noclipfork

The Mario Kart Wii implementation in `noclipfork/src/MarioKartWii` parses U8 archives, Yaz0,
BRRES resources, MDL0 models, BTI textures, course objects, animation and EGG lighting/effects.
Its GX renderer targets noclipfork's `GfxDevice` render graph, not Three.js/WebGLRenderer, so its
renderer classes cannot safely be dropped into this game's renderer as if they were Three.js
objects. This project uses glTF/GLB as the explicit interchange boundary.

Use the noclipfork Mario Kart Wii scene/parser and a reviewed asset-export/conversion workflow to
prepare course meshes, textures, transforms and animated objects as glTF/GLB. Keep the original
KCL/KMP collision/course files in the game-native formats expected by the physics engine. Do not
commit copyrighted game archives or extracted assets unless you have permission to distribute
them; the manifest and loader are safe to commit independently.

## Current scope and limitations

- Three.js loads glTF/GLB meshes and textures, applies transforms and shadow flags, and plays glTF
  animation clips.
- The existing kart simulation and collision path are unchanged.
- A course must be converted/prepared into the directory layout above before it can be raced.
- Noclipfork's GX-specific material pipeline, EGG post-processing and BRRES/MDL0 parser are not
  yet embedded in this Three.js runtime. The conversion boundary keeps that renderer architecture
  separate rather than introducing incompatible graphics APIs.
