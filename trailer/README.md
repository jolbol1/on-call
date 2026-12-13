# On Call trailer project

[Watch the extended cut](https://server-walk.onbetterstack.com/trailer/) · [Download the exports and production media](https://github.com/jolbol1/on-call/releases/tag/v1.0.0)

The camera scripts run against the same Three.js environment as the game. The short cut has 2,520 frames. The extended cut keeps its opening and closing shots, with 3,690 new frames in the middle. Both are 1080p at 60 fps.

## Use the existing footage

Install the game and trailer dependencies from the repository root. The media archive contains the three captured videos and four audio stems or mixes. Extract it in the project root to populate the trailer assets. The original short master is also used when assembling the long cut.

```sh
npm ci
npm ci --prefix trailer
gh release download v1.0.0 --pattern On-Call-Production-Media.tar --pattern On-Call-Trailer.mp4
tar -xf On-Call-Production-Media.tar
npm run check --prefix trailer
node trailer/extended-export.mjs
```

## Capture from source

Install Chrome and FFmpeg, including ffprobe. Install both sets of npm dependencies as above. Start the game with the following command.

```sh
npm run dev -- --port 5173 --strictPort
```

In another terminal, run these commands from the project root to reproduce the footage, mix and cards. The HyperFrames check and render commands run in the trailer folder.

```sh
node trailer/capture.mjs
node trailer/mix.mjs
node trailer/capture.mjs --extended --from 180 --to 1890 --out long-a.mp4
node trailer/capture.mjs --extended --from 1890 --to 3870 --out long-b.mp4
node trailer/extended-mix.mjs
node trailer/long-cards.mjs
npm run check --prefix trailer
(cd trailer && npm run render -- --fps 60 --quality delivery --workers 3 --output ../On-Call-Trailer.mp4)
node trailer/extended-export.mjs
```

Read the [shot list](SPEC.md), [edit notes](REVIEW.md) and [music and font credits](CREDITS.md).
