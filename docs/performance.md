# Performance

The aim is 60 frames per second, and at least 30 on an ordinary laptop about five years old.

## How to measure

Open the page with `#fps` at the end of its address and sail along the beach. Every five seconds the corner shows the average frame rate, the slowest frame, the picture's size and the triangles drawn.

## Frame rates

| Date | Ticket | Computer | Picture | Average | Slowest frame |
| --- | --- | --- | --- | --- | --- |
| 2026-12-27 | #4 | MacBook Air M1 (2020) | not noted | smooth by eye, no figure noted | not noted |

## What a frame costs

Measured on 2026-12-27 for #4, in a test browser without a graphics card, so only the counts and the script time carry over to real computers.

| What | Value |
| --- | --- |
| Triangles drawn, from five viewpoints | 395,000 to 626,000 |
| Draw calls | 111 to 128 |
| Script time in a frame | about 1 ms |
| Building the scene at the start | about 0.8 s |

The picture has at most 1.5 pixels for each point of the page in each direction, and the land's shadows are drawn once.
