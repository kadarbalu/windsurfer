# Performance

The aim is 60 frames per second, and at least 30 on an ordinary laptop about five years old.

## How to measure

Open the page with `#fps` at the end of its address and sail along the beach. Every five seconds the corner shows the average frame rate, the slowest frame, the picture's size and the triangles drawn.

## Frame rates

| Date | Ticket | Computer | Picture | Average | Slowest frame |
| --- | --- | --- | --- | --- | --- |
| 2026-12-27 | #4 | MacBook Air M1 (2020) | not noted | smooth by eye, no figure noted | not noted |
| 2026-12-27 | #10 | MacBook Air M1 (2020) | not noted | 60 | 18 ms |
| 2026-12-27 | #12 | MacBook Air M1 (2020) | 1359 × 922, 535,000 triangles | 60 | 18 ms |
| 2026-12-28 | #27, with #14 | MacBook Air M1 (2020) | not noted | 60 | not noted |

## What a frame costs

Measured on 2026-12-27 for #4, in a test browser without a graphics card, so only the counts and the script time carry over to real computers.

| What | Value |
| --- | --- |
| Triangles drawn, from five viewpoints | 395,000 to 626,000 |
| Draw calls | 111 to 128 |
| Script time in a frame | about 1 ms |
| Building the scene at the start | about 0.8 s |

For #7 the swell needs a finer sea surface. Measured on 2026-12-27, before and after, in the same test browser:

| What | Before | After |
| --- | --- | --- |
| Triangles drawn, off the beach | 395,000 | 416,000 |
| Time for a whole frame there, drawn without a graphics card | about 102 ms | about 125 ms |
| Script time in a frame | about 1.6 ms | about 1.6 ms |
| Building the scene at the start | about 0.8 s | about 1.0 s |

For #9 the changing light adds about 5% to the time for a whole frame in the same browser. The land's shadows can no longer be drawn once: they are drawn again every 2 seconds under a high sun, and up to every 0.4 seconds under a low sun or moon, when they move faster. A frame that draws them has about 1,020,000 triangles off the beach, and took about 184 ms against 140 ms in the test browser.

For #10 the scenery covers the whole sheltered side. Plants more than 330 metres away are drawn with about a quarter of the faces. Measured on 2026-12-27, before and after, in the same test browser:

| What | Before | After |
| --- | --- | --- |
| Triangles drawn, off the beach | 416,000 | 480,000 |
| Triangles drawn, off the village | 186,000 | 393,000 |
| Triangles drawn, off the pine cove | 648,000 | 625,000 |
| Draw calls, from four viewpoints | 90 to 113 | 99 to 130 |
| Time for a whole frame, drawn without a graphics card, off the beach | about 120 ms | about 140 ms |
| Script time in a frame | about 1.3 ms | about 2.1 ms |
| Building the scene at the start | about 0.9 s | about 1.6 s |

For #11 the open side has its finished scenery too. Measured in the same way:

| What | Before | After |
| --- | --- | --- |
| Triangles drawn, off the beach | 481,000 | 555,000 |
| Triangles drawn, off the cliffs, looking along the island | 218,000 | 257,000 |
| Draw calls, from four viewpoints | 84 to 130 | 84 to 132 |
| Time for a whole frame, drawn without a graphics card, off the beach | about 139 ms | about 155 ms |
| Script time in a frame | about 2.0 ms | about 2.4 ms |
| Building the scene at the start | about 1.7 s | about 2.2 s |

For #12 the sea has seagulls, dolphins and sailboats at anchor. Measured in the same way:

| What | Before | After |
| --- | --- | --- |
| Triangles drawn, off the beach | 555,000 | 567,000 |
| Triangles drawn, off the cliffs, looking along the island | 257,000 | 266,000 |
| Draw calls, from these two viewpoints | 131 and 104 | 137 and 106 |
| Time for a whole frame, drawn without a graphics card, off the beach | about 181 ms | about 176 ms |
| Script time in a frame | about 2.7 ms | about 3.6 ms |
| Building the scene at the start | about 2.5 s | about 2.4 s |

The time for a whole frame varies by more than this difference from one run to the next.

The picture has at most 1.5 pixels for each point of the page in each direction, and the land's shadows are not drawn for every frame.

For #14 the plants are drawn in squares of 150 metres instead of strips across the whole island, so fewer of them need all their faces. A square is drawn with fewer faces only when all its plants are more than 130 metres away. Measured all round the island in late afternoon light, before and after, in the same test browser. Sunset and night cost the same within 1%.

| Where | Triangles before | Triangles after | Draw calls before | Draw calls after | Whole frame after, drawn without a graphics card |
| --- | --- | --- | --- | --- | --- |
| Beach | 567,000 | 492,000 | 137 | 203 | about 189 ms |
| Village | 354,000 | 337,000 | 122 | 153 | about 150 ms |
| Olive terraces | 428,000 | 325,000 | 104 | 117 | about 137 ms |
| Islets | 276,000 | 243,000 | 96 | 98 | about 114 ms |
| Sea arch | 671,000 | 620,000 | 161 | 271 | about 210 ms |
| Limestone cliffs | 649,000 | 419,000 | 130 | 196 | about 185 ms |
| Lighthouse | 439,000 | 203,000 | 95 | 93 | about 104 ms |
| West cove | 810,000 | 580,000 | 170 | 221 | about 171 ms |
| Pine cove | 782,000 | 517,000 | 158 | 252 | about 202 ms |

These figures show which places are heaviest. Only a real computer shows the frame rate there.

For #27 the windsurfer has a cap, a face and one smooth body. The figure has 18,000 triangles where it had 12,000, about 1% of the whole picture, and takes 85 draw calls where it took 98.

## On a slower computer

The game measures its own pace. After two slow stretches in a row, below 45 frames per second, it draws a plainer picture: fewer pixels, simpler plants, and shadows that are drawn again less often. There are three such steps. It doesn't take them back later, because a picture that keeps changing would distract. The exception is when all three together bring less than 10%. Then something else sets the pace, such as a battery saver, and the fullest picture returns. After that it takes the steps again only if the pace falls a further 20%.

| Step | Whole frame off the beach, drawn without a graphics card |
| --- | --- |
| Fullest | about 189 ms |
| 1 | about 151 ms |
| 2 | about 120 ms |
| 3 | about 95 ms |

A graphics card should gain more from fewer pixels than this browser does. With `#fps` the picture's size shows which step is drawn: it shrinks to 80%, 64% and 50% of the full width and height.
