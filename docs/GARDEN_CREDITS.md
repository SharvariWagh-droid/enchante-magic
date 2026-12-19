# Butterfly garden: photo credits

The butterfly garden behind the user (Umbrella & Butterflies, key 3) shows three
real photographs of flowers in turn, from the [NASA Image and Video Library](https://images.nasa.gov),
converted to WebP (longest side 1920 px) into `public/garden/`. NASA media are
generally not copyrighted.

| File | NASA ID | Title / subject in the library | Credit |
|---|---|---|---|
| garden-lantana.webp | KSC-20190411-PH_ILW01_0073 | Earth Day Blog Post: a newly released butterfly in lantana flowers, Kennedy Space Center Visitor Complex | NASA/Isaac Watson |
| garden-poppies.webp | ARC-2010-ACD10-0059-008 | California poppies in the native plant gardens, NASA Ames Research Center | NASA Ames / Eric James |
| garden-pink-wildflowers.webp | KSC-20230519-PH-FWM01-0094 | Wildflowers at KSC: a field of pink wildflowers | NASA/Franki Michaux |

Also in `public/garden/`, used by the Magical Mirror's Fae Meadow:

| File | NASA ID | Title in the library | Credit |
|---|---|---|---|
| meadow-pink-wildflowers.webp | KSC-20230519-PH-FWM01-0090 | Wildflowers at KSC | NASA/Frank Michaux |

(Until Dec 19 the garden used `meadow-blanketflowers.webp`, KSC-20230613-PH-FMX01-0180,
NASA/Frank Michaux; replaced at the user's request.)

The butterflies and the umbrella are painted in code (no photo assets): six real
species (Monarch, Blue Morpho, Tiger Swallowtail, Painted Lady, Zebra Longwing,
Glasswing) drawn from their real wing shapes and patterns, then shown as 3D wings
(WebGL) that move like real ones (`src/show/butterfly/flight.ts`).
