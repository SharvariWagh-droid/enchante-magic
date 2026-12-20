# Nature kingdom credits

Every asset in `public/worlds/nature/` comes from [Poly Haven](https://polyhaven.com) under **CC0 1.0** (public domain; no attribution required, credited anyway).

| File | Asset | Authors | Changes |
|---|---|---|---|
| misty_pines_1k.hdr, backdrop.webp | [Misty Pines](https://polyhaven.com/a/misty_pines) | Greg Zaal | 1k HDR for lighting; a 120° slice of the tonemapped photo as the backdrop (WebP) |
| fern_02.glb | [Fern 02](https://polyhaven.com/a/fern_02) | Rob Tuytel, Rico Cilliers | meshes simplified, textures resized to 1K WebP (alpha merged), Meshopt-compressed GLB |
| grass_medium_02.glb | [Grass Medium 02](https://polyhaven.com/a/grass_medium_02) | Rico Cilliers | meshes simplified, textures resized to 1K WebP (alpha merged), Meshopt-compressed GLB |
| periwinkle_plant.glb | [Periwinkle Plant](https://polyhaven.com/a/periwinkle_plant) | Amal Kumar | meshes simplified, textures resized to 1K WebP (alpha merged), Meshopt-compressed GLB |
| moss_01.glb | [Moss 01](https://polyhaven.com/a/moss_01) | Rob Tuytel | meshes simplified, textures resized to 1K WebP (alpha merged), Meshopt-compressed GLB |
| shrub_02.glb | [Shrub 02](https://polyhaven.com/a/shrub_02) | Rico Cilliers | meshes simplified, textures resized to 1K WebP (alpha merged), Meshopt-compressed GLB |
| celandine_01.glb | [Celandine 01](https://polyhaven.com/a/celandine_01) | Rob Tuytel, Rico Cilliers | meshes simplified, textures resized to 1K WebP (alpha merged), Meshopt-compressed GLB |
| flower_ursinia.glb | [Flower Ursinia](https://polyhaven.com/a/flower_ursinia) | Jenelle van Heerden, Rico Cilliers | meshes simplified, textures resized to 1K WebP (alpha merged), Meshopt-compressed GLB |
| rock_moss_set_01.glb | [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) | Kless Gyzen | meshes simplified, textures resized to 1K WebP (alpha merged), Meshopt-compressed GLB |
| rock_moss_set_02.glb | [Rock Moss Set 02](https://polyhaven.com/a/rock_moss_set_02) | Kless Gyzen | meshes simplified, textures resized to 1K WebP (alpha merged), Meshopt-compressed GLB |
| root_cluster_01.glb | [Root Cluster 01](https://polyhaven.com/a/root_cluster_01) | Jenelle van Heerden, Rico Cilliers | meshes simplified, textures resized to 1K WebP (alpha merged), Meshopt-compressed GLB |
| dead_tree_trunk.glb | [Dead Tree Trunk](https://polyhaven.com/a/dead_tree_trunk) | Rob Tuytel | meshes simplified, textures resized to 1K WebP (alpha merged), Meshopt-compressed GLB |
| tree_stump_01.glb | [Tree Stump 01](https://polyhaven.com/a/tree_stump_01) | Rob Tuytel | meshes simplified, textures resized to 1K WebP (alpha merged), Meshopt-compressed GLB |
| pine_bark_*.webp | [Pine Bark](https://polyhaven.com/a/pine_bark) | Dimitrios Savva | resized to 1K–2K WebP |
| forest_leaves_04_*.webp | [Forest Leaves 04](https://polyhaven.com/a/forest_leaves_04) | Rob Tuytel | resized to 1K–2K WebP |

Processing: `@gltf-transform/cli` 4.5 (`optimize --compress meshopt --texture-compress webp --texture-size 1024`, simplified where noted), Pillow for the alpha merge and the backdrop crop. Total: ~11 MB, loaded only when the Nature kingdom is first needed.
