# Performance

The aim is 60 frames per second, and at least 30 on an ordinary laptop about five years old.

## How to measure

Open the page with `#fps` at the end of its address and sail along the beach. Every five seconds the corner shows the average frame rate, the slowest frame, the picture's size and the triangles drawn.

The screen's own limit hides how much room is left. To see it, quit Chrome and start it without that limit, on the computer's own screen and with nothing else running:

```
open -a "Google Chrome" --args --disable-gpu-vsync --disable-frame-rate-limit
```

`#fps` then shows how many frames the computer can really draw. 1000 divided by that is the time for a frame in milliseconds, and 60 frames per second allow 16.7. A timer on the graphics card itself is no use here: with time to spare the card slows itself down, so it shows much the same figure for a light picture as for a heavy one.

## Frame rates

| Date | Ticket | Computer | Picture | Average | Slowest frame |
| --- | --- | --- | --- | --- | --- |
| 2026-12-27 | #4 | MacBook Air M1 (2020) | not noted | smooth by eye, no figure noted | not noted |
| 2026-12-27 | #10 | MacBook Air M1 (2020) | not noted | 60 | 18 ms |
| 2026-12-27 | #12 | MacBook Air M1 (2020) | 1359 × 922, 535,000 triangles | 60 | 18 ms |
| 2026-12-28 | #27, with #14 | MacBook Air M1 (2020) | not noted | 60 | not noted |
| 2026-12-31 | #33 | MacBook Air M1 (2020) | 2880 × 1624, 420,000 triangles | 60 | 18 ms |
| 2026-12-31 | #35, gybing | MacBook Air M1 (2020) | 2880 × 1416, 203,000 triangles | 60 | 18 ms |
| 2026-12-31 | #37 | MacBook Air M1 (2020) | 2880 × 1416, 282,000 triangles | 60 | 18 ms |
| 2026-12-31 | #40 | MacBook Air M1 (2020) | 2400 × 1416, 410,000 triangles | 60 | 18 ms |
| 2026-12-31 | #38 | MacBook Air M1 (2020), test browser | 2880 × 1626, 437,000 to 493,000 triangles | 60 | 18 ms |
| 2026-12-31 | #39 | MacBook Air M1 (2020), test browser | 2880 × 1416, 447,000 to 1,196,000 triangles | 60 | 18 ms |
| 2026-12-31 | #41 | MacBook Air M1 (2020), test browser on a 100 Hz screen | 2880 × 1800, 419,000 to 490,000 triangles | 72 to 77 | 21 ms |
| 2026-12-31 | #42, all round the island | MacBook Air M1 (2020), test browser | 2880 × 1800, 234,000 to 613,000 triangles | 60 | 19 ms |
| 2027-01-01 | #55 | MacBook Air M1 (2020), test browser | 2880 × 1416, 447,000 to 502,000 triangles | 60 | 18 ms |
| 2027-01-01 | #56 | MacBook Air M1 (2020), test browser | 2880 × 1416, 479,000 to 557,000 triangles | 60 | 18 ms |
| 2027-01-01 | #57 | MacBook Air M1 (2020), test browser | 2880 × 1416, 506,000 to 584,000 triangles | 60 | 18 ms |
| 2027-01-01 | #60, all round the island | MacBook Air M1 (2020), test browser | 2880 × 1800, 329,000 to 703,000 triangles | 60 | 18 ms |
| 2027-01-01 | #69, all round the island | MacBook Air M1 (2020), test browser | 2880 × 1800, 330,000 to 821,000 triangles | 60 | 18 ms |
| 2027-01-01 | #70, all round the island | MacBook Air M1 (2020), test browser | 2880 × 1800, 334,000 to 893,000 triangles | 60 | 19 ms |
| 2027-01-02 | #72, all round the island | MacBook Air M1 (2020), test browser | 2880 × 1800, 334,000 to 772,000 triangles | 60 | 19 ms |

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

For #33 the picture has at most 2 pixels for each point of the page in each direction, up from 1.5. Measured on 2026-12-31 on the MacBook Air M1, on its own screen without the frame rate limit. The rig lay still 60 metres or more off each place, in late afternoon light. The times are averages for a whole frame.

With a picture that fills the screen, 2160 × 1350 before and 2880 × 1800 after:

| Where | Before | After | Left of 16.7 ms |
| --- | --- | --- | --- |
| Beach | 8.3 ms | 13.2 ms | 3.5 ms |
| Sea arch | 7.9 ms | 12.3 ms | 4.4 ms |
| Pine cove | 7.8 ms | 12.2 ms | 4.5 ms |

In full screen with Chrome's toolbar, 2160 × 1218 before and 2880 × 1624 after:

| Where | Before | After | Left of 16.7 ms |
| --- | --- | --- | --- |
| Beach | 8.1 ms | 12.7 ms | 4.0 ms |
| Sea arch | 7.7 ms | 11.9 ms | 4.8 ms |
| Pine cove | 7.6 ms | 11.7 ms | 5.0 ms |
| Lighthouse | 7.5 ms | 11.7 ms | 5.0 ms |
| Village | 7.2 ms | 11.4 ms | 5.3 ms |
| West cove | 7.3 ms | 11.4 ms | 5.3 ms |
| Olive terraces | 7.1 ms | 11.0 ms | 5.7 ms |
| Ruins | 7.0 ms | 11.0 ms | 5.7 ms |
| Limestone cliffs | 6.7 ms | 10.6 ms | 6.1 ms |
| Islets | 6.1 ms | 9.9 ms | 6.8 ms |

So the sharper picture takes about 5 ms of the 8.4 ms that were left at the beach when the picture fills the screen. Planing past the beach under full sail took up to 12.8 ms on average with Chrome's toolbar showing, much the same as lying still there. A few single frames without the limit took up to 32 ms. With the limit and the 2880 × 1624 picture, the rate stayed at 60 at the beach, the sea arch, the pine cove and the lighthouse, and no frame took more than 18 ms once the first seconds had passed.

For #34 the windsurfer steps around the mast in a tack, which adds only script time. Measured on 2026-12-31 on the MacBook Air M1, sailing off the beach and tacking back and forth, in a test browser without the frame rate limit. The picture was 2880 × 1626.

| What | Before | After |
| --- | --- | --- |
| Average time for a whole frame | 12.0 ms | 12.4 ms |
| Slowest frame that `#fps` showed | 30 ms | 31 ms |

The average leaves 4.3 of the 16.7 ms. The rate with the limit on, on the computer's own screen, has yet to be noted.

For #35 the sail swings over the nose in a gybe, which again adds only script time. Measured on 2026-12-31 on the MacBook Air M1, sailing off the beach and gybing back and forth, in a test browser without the frame rate limit. The picture was 2880 × 1626. Each version ran twice, with about 1,900 frames a run.

| What | Before | After |
| --- | --- | --- |
| Average time for a whole frame | 9.4 ms | 9.5 ms |
| Slowest frame | 28 ms | 28 ms |

With the limit on, on the computer's own screen, the rate stayed at 60 while gybing, and no frame took more than 18 ms.

For #37 the windsurfer has a downloaded body with a skeleton. The figure takes 10 draw calls, and the picture has about 4,000 triangles more. The page grew from 687 kB to 1,271 kB, or from 187 kB to 522 kB as it is sent compressed. Measured on 2026-12-31 on the MacBook Air M1, sailing off the beach and turning back and forth, in a test browser without the frame rate limit. The picture was 2880 × 1626. Each version ran twice, in turns, with about 840 frames a run.

| What | Before | After |
| --- | --- | --- |
| Average time for a whole frame | 11.9 and 12.2 ms | 12.1 and 12.0 ms |
| Slowest frame | 31 ms | 31 and 32 ms |

So the new body costs less than the difference from one run to the next, and leaves about 4.6 of the 16.7 ms. With the limit on, in Chrome on the computer's own screen, the rate stayed at 60, and no frame took more than 18 ms.

For #40 the water has two finer sizes of ripples and a new sparkle. The slopes of the ripples are now worked out exactly from one sample of each size, where they took three, and sizes too small to see are left out. That pays for the new ones. Measured on 2026-12-31 on the MacBook Air M1, sailing on the open side and lying still in the shallows, in a test browser without the frame rate limit. The picture was 2880 × 1800. Each version ran three times, with 150 frames a run. The times are the average of the three runs' median frames.

| Where | Before | After |
| --- | --- | --- |
| Open side | 10.7 ms | 10.0 ms |
| Shallows | 12.5 ms | 12.2 ms |

So on this graphics card the water costs no more than before. Both versions were measured without the new body of #37. Drawn without a graphics card, a frame took 83 to 100 ms from run to run, where it took 83 before.

With the limit on, on the computer's own screen, `#fps` in a test browser stayed at 60 with #37 included, and no frame took more than 18 ms once the first five seconds were over. In those one frame took about 167 ms, with the old water as well.

For #38 the rig casts a shadow, from a map of 1024 × 1024 that is drawn again for every frame. It holds only the rig, so drawing it doesn't go through the island. It counts as part of the same frame as the picture, or three.js would send the body's bones to the graphics card twice. Without these two savings the shadow cost about 2.3 ms. Measured on 2026-12-31 on the MacBook Air M1, in a test browser, waiting for the graphics card after every third frame. That gives higher times than the earlier tables, so compare only within this one. The picture was 2880 × 1800. The times are the median of 16 to 19 blocks of 30 frames, taken in turns.

| Where | Before | After |
| --- | --- | --- |
| Shallows, lying still | 14.0 ms | 14.6 ms |
| Open side, sailing | 12.2 ms | 12.7 ms |

With the limit on, on the computer's own screen, `#fps` stayed at 60 before and after, and no frame took more than 18 ms once the first five seconds were over.

Slower computers get no simpler shadow. Drawn without a graphics card, a frame took about 10% longer with the shadow, and a map of half the width and height won back only about 3% of a frame. The steps to a plainer picture already make the shadow on the water cheaper, because they draw fewer pixels.

For #39 the sail has creases, a sheen and a clear window, and the board a glossy hull and a gritty deck. Measured on 2026-12-31 on the MacBook Air M1, in a test browser, waiting for the graphics card after every fifth frame, so compare only within this table. The picture was 2880 × 1800, off the beach. Each version ran three times, in turns, with 200 frames a run. The times are the middle one of the three runs' medians.

| Where | Before | After |
| --- | --- | --- |
| Sailing camera | 14.4 ms | 14.7 ms |
| Camera 3.4 metres away, closer than it normally stands | 10.1 ms | 11.6 ms |

With the limit on, on the computer's own screen, `#fps` stayed at 60, and no frame took more than 18 ms once the first five seconds were over. In those one frame took about 200 ms.

Slower computers get the same cloth and board. Drawn without a graphics card, a frame took 2% and 7% longer in two runs, which is about as much as the runs differ from each other. The new surfaces cost something only where the rig is drawn, and the steps to a plainer picture already draw fewer of those pixels.

For #41 the sea has whitecaps, and the wake and the shore have natural foam. All of it shares one small pattern, drawn once at the start. Where the water is too calm or too far off for whitecaps, most of their part is left out. Measured on 2026-12-31 on the MacBook Air M1, in a test browser without the frame rate limit, waiting for the graphics card after every third frame, so compare only within this table. The picture was 2880 × 1800. The times are the median of 7 blocks of 45 frames, taken in turns.

| Where | Before | After |
| --- | --- | --- |
| Open side in a gust, sailing | 13.5 ms | 13.1 ms |
| Beach, lying still | 16.6 ms | 15.2 ms |
| Close to the cliffs, lying still | 16.1 ms | 16.6 ms |
| Sheltered side, sailing | 15.6 ms | 14.8 ms |

Blocks at one place differed by up to about 2 ms, so on this graphics card the foam makes no difference that stands out. Building the scene at the start takes about 0.3 s longer.

With the limit on, `#fps` was read off the beach on an external screen that shows 100 frames per second. It gave 72 to 77, and no frame took more than 21 ms once the first five seconds were over. In those one frame took 160 ms. The rate on the computer's own screen is noted for #42.

Slower computers get the same foam. Drawn without a graphics card, a frame took about 5% longer on the open side in a gust, and about 18% longer close to the cliffs, where foam fills much of the water. The steps to a plainer picture draw fewer of those pixels too.

For #42 everything was measured together on 2026-12-31, on the MacBook Air M1's own screen with its limit of 60 on, in a visible test browser at 2880 × 1800. The rig sailed about 4.5 seconds past each of the ten places. The rate was 60.0 at every one, and no frame was skipped. The heaviest by triangles are the pine cove (613,000), the sea arch (524,000), the beach (523,000) and the limestone cliffs (509,000). The first half second at each place isn't counted.

The sparkle on calm water is now broken up by the finest ripples. That changed the median time for a frame by 1% or less on the open side in a gust, in the west cove and on the sheltered side. The picture was 2880 × 1800, without the frame rate limit. That is less than the runs differ.

The page is 1,292 kB, or 526 kB compressed. Opened from the disk, the title shows after about 0.05 s, and the picture behind it moves after about 2.2 s. The download comes on top of that.

For #55 the shirt no longer ripples, and has a few fixed creases instead. Measured on 2027-01-01 on the MacBook Air M1, sailing off the beach in a test browser, waiting for the graphics card after every third frame, so compare only within this table. The picture was 2880 × 1800. The times are the median of 8 blocks of 30 frames, taken in turns.

| Where | Before | After |
| --- | --- | --- |
| Sailing camera | 13.1 ms | 13.0 ms |
| Camera 1.2 metres from the shirt | 9.4 ms | 9.4 ms |

With the limit on, on the computer's own screen, `#fps` stayed at 60, and no frame took more than 18 ms once the first five seconds were over. In those one frame took 166 ms.

For #56 the windsurfer has a new cap, sunglasses and hair. Measured on 2027-01-01 on the MacBook Air M1 in the same way as for #55. The picture was 2880 × 1800. The times are the median of 8 blocks of 30 frames, taken in turns.

| Where | Before | After |
| --- | --- | --- |
| Sailing camera | 13.1 ms | 13.3 ms |
| Camera 0.75 metres from the head | 11.8 ms | 11.9 ms |

With the limit on, on the computer's own screen, `#fps` stayed at 60, and no frame took more than 18 ms once the first five seconds were over. In those one frame took 167 ms.

For #57 the boom has a clamp, a tail piece, grips, harness lines and a rope to the sail's corner. They add about 14,000 triangles and 10 draw calls to the picture, and as many again to the rig's shadow. Measured on 2027-01-01 on the MacBook Air M1 in a test browser, without the wake, spray and wildlife, waiting for the graphics card after every third frame, so compare only within this table. The picture was 2880 × 1800. The times are the median of 8 blocks of 30 frames, taken in turns.

| Where | Before | After |
| --- | --- | --- |
| Sailing camera | 11.8 ms | 12.2 ms |
| Camera 2 metres from the boom | 12.2 ms | 12.3 ms |

With the limit on, on the computer's own screen, `#fps` stayed at 60, and no frame took more than 18 ms once the first five seconds were over. In those one frame took up to 317 ms, and up to 300 ms with the old boom on the same day. In one earlier run, right after other heavy work, the game went to its first plainer step in those seconds. It didn't in the four runs after that.

For #58 the board has a new shape, a deck pad, padded footstraps, a slot and joint for the mast, and a curved fin. That adds about 16,000 triangles and 1 draw call to the picture, and as many again to the rig's shadow. Measured on 2027-01-01 on the MacBook Air M1 with the freeride, in the same way as for #57. The picture was 2880 × 1800. The times are the median of 8 blocks of 30 frames, taken in turns.

| Where | Before | After |
| --- | --- | --- |
| Sailing camera | 12.3 ms | 12.2 ms |
| Camera 2 metres from the board | 9.4 ms | 9.4 ms |

With the limit on, on the computer's own screen, `#fps` stayed at 60, and no frame took more than 19 ms once the first five seconds were over. In those one frame took 151 ms.

For #60 the finished windsurfer, boom and boards were measured together on 2027-01-01, on the MacBook Air M1's own screen with its limit of 60 on, in a visible test browser at 2880 × 1800. The rig sailed about 3.5 seconds past each of the ten places with the longboard. The rate was 60.0 at every one, and no frame was skipped. The heaviest by triangles are the pine cove (703,000), the sea arch (615,000), the beach (613,000) and the limestone cliffs (599,000). The first half second at each place isn't counted.

The page is 1,321 kB, or 540 kB compressed. Opened from the disk, the title shows after about 0.06 s, and the picture behind it moves after about 2.7 s, where it took 2.2 s for #42. The new boom and the three boards add about 0.1 s of that, next to the page as it was just before them. Fitting the hair to the head takes about 0.4 s, most of it spent on finding the skin below each strand, so that is the first place to look if opening has to be faster.

For #69 the ground has grass, ripples, pebbles and needles close by, and a wet edge at the water. All of it is shading and adds no triangles. The close details come from a small table of random values that is made at the start, where one look replaces four calculations, and each is left out where a pixel is too large to show it. Working them out like the broad patches cost up to 5 ms. Measured on 2027-01-01 on the MacBook Air M1, without the rig, in a test browser that waits for the graphics card after every third frame, so compare only within this table. The picture was 2880 × 1800. The times are the median of 7 blocks of 24 frames, taken in turns.

| Where | Before | After |
| --- | --- | --- |
| Pine cove, 10 metres off the sand | 11.0 ms | 12.1 ms |
| Beach | 11.7 ms | 12.7 ms |
| Olive terraces | 9.5 ms | 10.0 ms |
| Sand below the terraces, as close as the rig gets | 10.2 ms | 11.0 ms |
| Foot of the cliffs, as close as the rig gets | 9.8 ms | 11.3 ms |
| Beach from 230 metres off | 10.8 ms | 11.3 ms |

With the limit on, on the computer's own screen, the rate was 60.0 at all ten places, and also close to the beach and in the pine cove, and no frame took more than 18 ms. The first half second at each place isn't counted. The most triangles, 821,000, are in the pine cove close to the sand, where the old ground gives the same number. While another program kept the graphics card busy, the rate fell to about 30, with the old ground as well.

The page is 1,330 kB, or 544 kB compressed. The picture moves about 2.84 s after opening, where it took about 2.77 s with the old ground on the same day.

For #70 the boulders are shaped, cracked limestone set into the ground, and about 15,000 tufts and 2,700 small stones stand in a strip up to 16 metres from the water. Tufts and stones are drawn only within about 65 metres of the camera, and shrink into the ground before that. Measured on 2027-01-01 on the MacBook Air M1 in the same way as for #69, as the median of 6 blocks of 24 frames. So compare only within this table.

| Where | Before | After |
| --- | --- | --- |
| Pine cove, 10 metres off the sand | 12.4 ms | 13.2 ms |
| Beach | 13.0 ms | 13.3 ms |
| Olive terraces | 10.4 ms | 11.6 ms |
| Sand below the terraces, as close as the rig gets | 11.4 ms | 12.5 ms |
| Grass below the terraces, close | 12.8 ms | 13.4 ms |
| Boulders west of the beach, close | 13.9 ms | 15.1 ms |
| Foot of the cliffs, as close as the rig gets | 11.8 ms | 12.4 ms |
| Beach from 230 metres off | 11.6 ms | 11.8 ms |

The tufts take the largest part of that. Fewer triangles in them hardly helped. Taking squares of tufts and stones that are too far to see out of the scene did, as hundreds of hidden ones took about 0.3 ms of script time in every frame.

With the limit on, on the computer's own screen, the rate was 60.0 at all ten places, and also close to the beach, the pine cove, the boulders and the grass. No frame took more than 19 ms. The first half second at each place isn't counted.

One square of tufts and one of stones are part of the very first frame, too small to see. Otherwise the first ones to come near held up the picture for about 25 ms, while the graphics card prepared for them.

Drawn without a graphics card, close to the boulders and the grass, a frame took 4 to 12% longer in the fullest picture and 3 to 5% longer in the plainest, which draws 15% of the tufts.

The page is 1,343 kB, or 548 kB compressed. The picture moves about 2.77 s after opening, where it took about 2.88 s before on the same day. The boulders, tufts and stones add about 0.25 s, but the island definition now skips rocks that are too far away to matter, which saves more. It gives exactly the same distances and heights as before, compared at 400,000 places.

For #72 the quay and piers are built of stone blocks, with a row of coping stones along their edges, and rings, ropes, crates and nets lie beside the moored boats. The blocks, their joints and the weed are shading. The coping stones are real shapes. Stonework has about 19,000 triangles and the harbour things about 17,000, and nearly as many again go into the land's shadows. Measured on 2027-01-02 on the MacBook Air M1 in the same way as for #69, as the median of 6 blocks of 24 frames. So compare only within this table.

| Where | Before | After |
| --- | --- | --- |
| Quay, 7 metres off | 10.5 ms | 12.3 ms |
| Long pier with its boats, 11 metres off | 10.7 ms | 12.1 ms |
| Moored boats, close | 11.2 ms | 12.4 ms |
| Corner of the long pier, close | 7.6 ms | 9.5 ms |
| Quay from 50 metres off | 12.1 ms | 12.5 ms |
| Harbour from 120 metres off | 11.5 ms | 12.2 ms |
| Pine cove, 10 metres off the sand | 13.2 ms | 13.3 ms |
| Beach | 13.2 ms | 13.3 ms |

So the harbour stays below the pine cove and the beach, where nothing changed.

With the limit on, on the computer's own screen, the rate was 60.0 at all ten places, and also close to the quay and both piers. No frame took more than 19 ms. The first half second at each place isn't counted. This was measured just before the last small change, which leaves out the weed high up on the walls.

Drawn without a graphics card, close to the quay and the long pier, a frame took 4 to 5% longer in the fullest picture and 7 to 8% longer in the plainest.

The page is 1,359 kB, or 554 kB compressed. The picture moves about 2.81 s after opening, where it took about 2.82 s before on the same day. Building the stonework takes about 0.05 s of that, and the harbour things about 0.01 s.

## On a slower computer

The game measures its own pace. After two slow stretches in a row, below 45 frames per second, it draws a plainer picture: fewer pixels, simpler plants, fewer tufts near the shore, and land shadows that are drawn again less often. There are three such steps. It doesn't take them back later, because a picture that keeps changing would distract. The exception is when all three together bring less than 10%. Then something else sets the pace, such as a battery saver, and the fullest picture returns. After that it takes the steps again only if the pace falls a further 20%.

| Step | Whole frame off the beach, drawn without a graphics card |
| --- | --- |
| Fullest | about 189 ms |
| 1 | about 151 ms |
| 2 | about 120 ms |
| 3 | about 95 ms |

A graphics card should gain more from fewer pixels than this browser does. With `#fps` the picture's size shows which step is drawn: it shrinks to 80%, 64% and 50% of the full width and height on a screen with up to 1.5 pixels per point. With 2 or more it shrinks to 72%, 51% and 38%, so that the plainest picture has 0.75 pixels per point there, as it had before #33.

For #42 the effects of the new look were left out one at a time, to see whether the steps should drop any. On the MacBook Air M1 at 2880 × 1800, on the open side in a gust, close to the cliffs and in the west cove, without the frame rate limit and waiting for the graphics card after every third frame:

| Left out | Time saved, fullest picture |
| --- | --- |
| The two finest sizes of ripples | 5 to 10% |
| Three of the four samples for the shadow's soft edge | 1 to 5% |
| Everything new in the water's and rig's shading | 27 to 33% |

The steps leave out none of them. The last row is an upper limit: without its foam, shadow and sparkle the sea would plainly look different, and fewer shadow samples would give a blocky edge. Side by side off the beach, the four steps as they are look alike apart from their sharpness. Drawing fewer pixels already makes them all cheaper: a frame of about 13 ms takes 5.3 to 5.8 ms at step 2 and 4.2 to 4.7 ms at step 3. At those two steps, leaving out the very finest ripples saved 2% or less. Leaving out both sizes made the water near the board look visibly smoother, so it would not go by unnoticed.

For #60 the four steps were compared again off the beach, with each of the three boards. In still pictures they look alike apart from their sharpness. The finest grooves of the deck pads fade at steps 2 and 3 without leaving a pattern of their own.
