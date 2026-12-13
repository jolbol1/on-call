# On Call · release review

[Live game](https://server-walk.onbetterstack.com/) · [Extended trailer](https://server-walk.onbetterstack.com/trailer/) · [Controls](README.md)

## Frame timing

These are animation frame callbacks measured during play in GPU-accelerated Chrome on an Apple M5 Max. The pilot reads the HUD, uses normal keys and clicks, and can steer horizontally with Navigate. The pilot excludes page loading and between-shift screens. The two opening builds have different repair durations. Each measurement is a sampled run on one machine.

| Run | Viewport | Frames | Mean FPS | 99th percentile | Worst | Over 17 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [Earlier opening shift](docs/review/crane-perf-1.json) | 1440 × 900 | 3,567 | 59.83 | 16.8 ms | 150.0 ms | 3 |
| [Physical repairs](docs/review/contact-perf-2.json) | 1440 × 900 | 4,407 | 60.00 | 16.8 ms | 16.8 ms | 0 |
| [Hosted campaign before reordering](docs/review/cloud-endurance.json) | 1920 × 1080 | 69,876 | 60.00 | 16.8 ms | 33.4 ms | 2 |
| [Hosted campaign with new openings](docs/review/cloud-story.json) | 1440 × 900 | 69,024 | 60.00 | 16.8 ms | 16.8 ms | 0 |
| [On Call opening shift](docs/review/on-call-perf.json) | 1920 × 1080 | 4,599 | 60.00 | 16.8 ms | 16.8 ms | 0 |
| [Final release opening shift](docs/review/on-call-release.json) | 1920 × 1080 | 4,590 | 60.00 | 16.8 ms | 16.8 ms | 0 |

The reordered campaign took 19 min 10 s of assisted play. The 20–30 minute target allows for learning a route, reading incidents and trying again. An independent human playthrough has yet to be timed. The full campaigns preceded the last title, audio preference and alert compositing changes.

The renderer warms shader programs and textures, indexes static contact surfaces and adapts pixel density under sustained load. The alert occupies its own compositing layer. In [eight fresh 1080p tabs](docs/review/on-call-entry.json), one first mouse interaction reached 33.3 ms. That means a 60 FPS average does not ensure a 60 FPS minimum on every input or device.

## Checks and fixes

- [92 passing tests](docs/review/on-call-suite.txt) cover controls, ship impacts, four possible live ports across the campaign, surge and fire damage, parity sequences and muted audio with blocked site storage.
- [440 surface probes](docs/review/footing-3.json) matched independent raycasts over 24,138 upward-facing triangles. The space in front of the fans uses the board height. The empty bay exposes its lower surface. Tiny decorative details and moving blades do not all have separate collision geometry.
- The browser pilot finished the opening shift with navigation assistance disabled, using keys and camera movement. [Drive transport](docs/review/hands-1-claw-1.png), [network port](docs/review/hands-1-plug.png) and [memory](docs/review/hands-1-memory.png) were captured during that run.
- Chrome verified click-once mouse look, release, camera rotation, primary-button coolant, checkpoint reload and all nine openings. Layout checks covered 20 desktop and touch viewport combinations. Touch tests used Chrome emulation.
- [Trailer review](trailer/REVIEW.md) covers the original and extended edits. The 69-second trailer combines scripted camera moves in the game engine with incident captions. The frame rate of an offline export is independent of gameplay performance.
