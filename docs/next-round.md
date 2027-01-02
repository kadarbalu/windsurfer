# Input for the island's round

First noted for #42 on 2026-12-31, from pictures at ten places round the island by day, at sunset and at night. Looked at again for #60 on 2027-01-01 by day at six places near the shore, beside the finished windsurfer, boom and boards.

Since then #69 has given the ground its texture, the foot of the cliffs its stones, and sand, rocks and walls a wet edge. #70 has shaped the boulders, and added tufts and small stones near the shore. #72 has built the quay and piers of stone blocks, and put rings, ropes, crates and nets beside the moored boats. What follows is how it was before that.

Up close, the island looks plain beside the rig and water, and the finished rig makes that stand out more. From a distance it still fits. The plainest things come first:

1. **Ground**: grass and sand are smooth patches of colour with too little texture to see. It shows most in the west cove and below the olive terraces, where the rig sails close to a bare green slope.
2. **Boulders**: a few large flat faces in one colour, right beside the detailed foam and ripples.
3. **Pines and bushes**: smooth, solid crowns without needles or leaves, on plain trunks.
4. **Quay and piers**: flat walls in one colour, without stones, joints or a wet edge at the water. The rig can sail right up to them.

The limestone cliffs and the sea arch hold up well, because their layers give them detail. The strip of ground at the foot of the cliffs is as plain as the rest.

The ground is the best place to start. It covers much of the picture near the shore, and more texture in its shading adds no triangles. The rate is 60 at all ten places on the M1, but only a few milliseconds are left in a frame at full sharpness, so measure each addition. The pine cove is the heaviest place, with about 700,000 triangles. `docs/performance.md` has the figures.

Opening the page takes about 2.7 s on the M1, and about half of that goes into the land. Anything new that is worked out at the start adds to it.

The simulation keeps the middle of the rig 2.2 metres off land, and the longboard's nose reaches 2.18 metres ahead. So walls and rocks must not bulge beyond the shoreline that the simulation uses, or the nose will go into them.
