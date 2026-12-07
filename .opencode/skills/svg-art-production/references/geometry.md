# Geometry for Board Props & Vector Art

## Coordinate system

Pick one mapping and never mix: physical props → `1 unit = 1 mm`. Screen icons → `24×24` grid,
stroke multiples of `1.5` on half-pixels (`10.75`, not `10.73`) for crisp rendering.

## Grids

**Hex, flat-top**, circumradius `R` (corner to center):
- width `2R`, height `√3 R`; horizontal pitch `1.5R`, vertical pitch `√3 R`; odd columns shifted `√3 R / 2`
- corners: `(R·cos 60°k, R·sin 60°k)`, k = 0…5
**Hex, pointy-top**: swap `√3` roles: width `√3 R`, height `2R`, rows carry the half-offset.
**Square grid**: pitch = cell size; put `stroke-width` inside the shared lines' midpoint to
avoid doubled edges (`stroke` on a `<pattern>` rect at half the pitch).

## Unfolding polyhedra into nets (the algorithm that actually works)

Faces of the four dice solids beyond cubes:

```
φ = (1+√5)/2
tetra verts:  (±1,±1,±1) with even number of minus signs → (1,1,1),(1,-1,-1),(-1,1,-1),(-1,-1,1)
octa verts:   (±1,0,0),(0,±1,0),(0,0,±1)
icosa verts:  cyclic (0, ±1, ±φ), (±1, ±φ, 0), (±φ, 0, ±1)
dodeca verts: (±1,±1,±1) + cyclic (0, ±φ, ±1/φ), (±φ, ±1/φ, 0), (±1/φ, 0, ±φ)
```

**Chirality is not optional**: dodeca rings must be `(0,±φ,±1/φ)`-style to be dual-consistent
with icosa `(0,±1,±φ)`. Wrong chirality → dot-product face slicing returns single vertices.

Faces via dual normals (no hull code): face normal directions = the *dual* solid's vertex
directions (unit). Face vertices = those maximizing `v·n̂` (tolerance 0.05). Order vertices by
angle in the face plane (`atan2((v−c)·e2, (v−c)·e1)` with `e1` = first-vertex dir, `e2 = n̂×e1`),
verify outward winding: `((v1−v0)×(v2−v0)) · centroid > 0`.

**Hinge unfold** across a spanning tree of face adjacency:
- per face: canonical 2D local coords in `(e1,e2)` frame (edge length is preserved by construction)
- root face: plane = local
- child across shared polyhedron vertices `u,v`:
  take the **unique orientation-preserving rigid map T (rotation+translation)** with
  `T(local_child(u)) = plane_parent(u)` and likewise for `v` — then plane_child = T(all local pts).

Critical traps, each of which produces a *plausible-looking but wrong* net:
1. look shared vertices up **by vertex id in both faces** — never by edge-index: parent and child
   traverse a shared edge in opposite CCW directions, so index-matching silently stacks faces.
2. `T` is rotation only — using a reflection mirrors text and flips which side faces land on.
3. verify |edge| match before T (floating drift); scale plane by `targetEdge/actualEdge` at the end.

**Overlap validation (SAT)**: for every pair of unfolded faces, project onto each edge normal of
both convex polygons; a gap on any axis separates. Bare contact (intersection length ≈ 0) is
*normal* for hinged faces — use a small positive tolerance (`maxA <= minB + 1e-4 → separated`),
otherwise every correct net gets rejected. Search (all roots × BFS/DFS × child order) until the
first overlap-free net — nets are not unique, quality varies wildly by tree.

**Numbering conventions**: pair opposite faces by `n̂ᵢ·n̂ⱼ ≈ −1`; assign `k` and `oppositeSum − k`
(k = 1..): d8 → 9, d12 → 13, d20 → 21. d4 has no opposite faces — numbers read per-corner; a
centered face value is acceptable for paper dice but say so in the caption.

## 3D renders baked at build time (`project3d.mjs`)

The repo `TomasHubelbauer/svg-3d` (research toy: SMIL wireframe animation, culling/materials
still TODO) prompted this — but its *techniques* are deterministic and better baked into
generated SVG than run in a browser. Our pipeline renders solids as filled, themed,
print-static art instead:

1. reuse the exact Platonic vertex data from the net generator
2. rotate to a camera pose (`RENDER_POSES`, tuned visually per solid)
3. perspective-project: `s = d / (d − z)` — closer vertices scale up
4. backface cull: face visible ⇔ `n · (centroid − camera) < 0` (convex solids make this exact)
5. painter sort by centroid depth; flat shading from `n · L` via **structural-black overlays**
   (a light ink overlay would invert the lighting on dark themes — the dice lesson)
6. values stamped from the real face-numbering convention, skipped on near-edge-on faces
   (projected area < ~22% of the largest) so silhouettes stay clean

Add a new die = add its solid definition to `SOLIDS`; nets and renders both pick it up.

## Pipelined pattern generators worth keeping in mind

- **Seeded randomness** (mulberry32 etc.) for terrain/variation so builds are deterministic.
- **`<pattern>`** for lattices/diamonds/scales: tile in mm; `patternTransform="rotate(45)"`.
- **Fractal motifs** (Sierpinski/Koch depth ≤5, sunburst n≤24) as *ornament generators* feeding
  card-back fields and board textures — emit strokes with `var(--primary-2)` so themes apply.
- Circles/ellipse shadow trick for isometric dice: cube = 3 rhombi at 120°; pip layouts per face
  follow the classic d6 corner patterns mapped along the face diagonals; add `ellipse` ground
  shadow at `opacity .15` to sell depth.
