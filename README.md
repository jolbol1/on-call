# On Call

[**Play in your browser**](https://server-walk.onbetterstack.com/) · [**Watch the 69-second trailer**](https://server-walk.onbetterstack.com/trailer/) · [Download the films](https://github.com/jolbol1/on-call/releases/tag/v1.0.0)

[![Watch the On Call trailer. A tiny repair ship sprays coolant at a burning fan inside a server.](public/share/on-call.png)](https://server-walk.onbetterstack.com/trailer/)

A fan is on fire. Your pager is going off. You're small enough to fly between the RAM sticks.

Pilot a repair ship through a server, then step out in a pressure suit to fix what the ship can't reach. **Nine shifts, 72 incidents and 11 different repairs** take you from the first fan fire to a midnight recovery under rolling electrical surges. Progress saves in your browser between shifts.

<a href="https://server-walk.onbetterstack.com/"><img src="docs/flight.png" width="49%" alt="Gameplay at board level between the RAM banks"></a>
<a href="https://server-walk.onbetterstack.com/trailer/"><img src="docs/drive.gif" width="49%" alt="The ship lowers a claw, grips the failed drive and lifts it out of bay 04"></a>

## Your first minute

Press **Q** to acknowledge the fan fire. Click the 3D view once to look around with the mouse. Rise above the RAM with **Space**, then fly toward the orange marker. When the coolant prompt appears, hold **E** or the primary mouse button until the flames die down. Follow the next alert to bay 04. Lift the drive, deliver it to the service pad, collect the green spare and fly it back to the bay.

| Control | Action |
| --- | --- |
| WASD or arrows | Fly or walk relative to the camera |
| Space / Shift | Climb or descend in flight |
| Space, then Space again | Jump on foot, then boost in midair |
| F | Land or board the ship |
| E / primary mouse while looking | Use the indicated tool. Release between claw operations |
| Click the flight view or press L | Look freely. Esc releases the cursor. Dragging also rotates the view |
| R / scroll wheel | Face the objective or adjust the camera distance |
| M | Switch between the chassis overview and the close view |
| N / Navigate | Steer toward the current point. Set altitude yourself. Manual movement cancels steering |
| Q / T | Acknowledge an alert or open the status page |
| P / V | Pause or toggle sound |

On touchscreens, steer with the left stick, drag the view to look around and use the right-hand buttons to move vertically and work. You can lift and reposition your steering thumb while holding climb or descend. Touching the stick cancels Navigate. Tap the alert to read its runbook. The incident history, logs and status page describe the game. No real alerts are sent.

## How the shifts change

| Shift | Opening assignment |
| --- | --- |
| 01 · First response | Get the first fan fire under control before it spreads |
| 02 · Blackout | Run between the two fan switches to restore cooling |
| 03 · Last good copy | Recover stranded packets and transmit them at the surviving uplink |
| 04 · Thermal runaway | Hold the ship over drifting sensors to calibrate them |
| 05 · Degraded array | Watch the flashing drive bays and walk the pattern from memory |
| 06 · Split network | Carry two patch leads between their corresponding endpoints |
| 07 · Cascading failure | Douse both power supplies and restore the backup circuit |
| 08 · Failover | Scan six probes to restore the lights in stages |
| 09 · Midnight recovery | Dodge the first surge while two fans burn, then finish with a six-packet rescue |

Hard impacts damage the hull. Live contacts and surge waves can shock you. Fires spread and unresolved incidents drain system health. Blue packets restore hull and system health, award points and unlock extra log fields. If either meter hits zero, retry the shift.

## Local development

Use Node.js 22.12+ or a newer supported major and a WebGL 2 browser. The production client is static and includes its fonts. The campaign, physics and sound run locally.

```sh
npm ci
npm run dev
```

Run the tests and serve a production build in a second terminal.

```sh
npm test
npm run build
npm run preview -- --port 4173 --strictPort
```

The Chrome checks use Playwright with the installed Chrome channel. Start the preview first and run each timing test separately. The full pilot takes about twenty minutes. It uses the visible HUD, flight controls and optional horizontal navigation.

```sh
mkdir -p test-output
node tests/layout.js layout http://127.0.0.1:4173/
node tests/look.js controls http://127.0.0.1:4173/
node tests/benchmark.js flight http://127.0.0.1:4173/ 60 1920x1080 1
npm run playtest -- pilot http://127.0.0.1:4173/ perf-campaign 1920x1080
```

For mobile controls, install Playwright WebKit alongside Chrome. The first check simulates missing touch events, exercises two-thumb controls and checks button hit areas. The other two runs play the opening shift in portrait and landscape. WebKit uses an emulated iPhone viewport and synthetic pointer events for sustained presses.

```sh
npx playwright install webkit
node tests/mobile.js
node tests/touch.js ios http://127.0.0.1:4173/ webkit
node tests/touch.js mobile http://127.0.0.1:4173/ chromium
```

## Artwork and publishing

The game builds without any movie files. For a complete local copy of the separate trailer page, download the [web edition](https://github.com/jolbol1/on-call/releases/download/v1.0.0/on-call.mp4) to `public/trailer/on-call.mp4` before building. Then open `/trailer/` on the production preview. Use `node tests/sharing.js` to test metadata, playback, captions and entry into the game.

The [landscape](public/share/on-call.png) and [square](public/share/on-call-square.png) artwork use the same 3D models as the game. Run `npm run artwork` with Chrome installed to regenerate them and the pilot icons.

The live site runs on an IS1 virtual machine in Prague. For a server with the same nginx layout, configure the SSH destination using `ON_CALL_SSH_TARGET` or the ignored file `deploy/target.local`. The optional `sh deploy/release.sh` script accepts the expected hostname and publishes only the compiled site. See the [nginx configuration](deploy/nginx.conf) and [performance review](REVIEW.md).

## Design and credits

The visual references were [Better Stack Cloud](https://betterstack.com/cloud), [incident management](https://betterstack.com/incident-management) and the [PowerEdge R6525 technical guide](https://i.dell.com/sites/csdocuments/Product_Docs/en/poweredge-r6525-technical-guide.pdf#page=11). The explorable cutaway takes liberties with spacing, service pads and paths for the player. It depicts a physical server. The IS1 hosting the game is a virtual machine. The Better Stack wordmark stays in the interface and film title.

See the [trailer build guide](trailer/README.md), [cut sheet](trailer/SPEC.md), [review](trailer/REVIEW.md) and [credits](trailer/CREDITS.md) for the scripted in-engine replay and soundtrack.
