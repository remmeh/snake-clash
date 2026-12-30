# Snake Clash

Snake Clash is a standalone browser game with a Three.js arena, touch controls, and the soundtrack and power-ups from the original iPad game. [Play on GitHub Pages](https://remmeh.github.io/snake-clash/).

## Play locally

Use Node.js 20.19+, 22.12+, or a newer supported release.

```sh
npm ci
npm run dev
```

Open http://localhost:5173. To play from an iPad on the same Wi-Fi, open the Network URL printed by Vite. Drag to steer on a touch screen and hold Boost with a second finger. On desktop, steer with the mouse, arrow keys, or WASD, and boost with Space. Use the pause button, P, or Escape to pause. The game also pauses when you switch away.

## Build and host

```sh
npm run build
npm run preview
```

GitHub Pages serves the contents of `dist/` from the root of the `gh-pages` branch. To publish an update, build on `master`, then copy the contents of `dist/` (including `.nojekyll`) to the `gh-pages` branch, commit, and push that branch. Remove obsolete build files from the publishing branch when replacing the build.

The first successful load caches the game, including its sounds, for offline play. In iPad Safari, use Share → Add to Home Screen to launch it like an app. The browser needs WebGL 2.

The browser stores your round, best score, snake color, and sound preference on the current site. Active rounds autosave every ten seconds and on pause. Reload to resume, or confirm New game to start over. Saves from the native app live in its own storage and do not transfer automatically.

`npm test` runs the browser game's simulation tests. The historical SpriteKit app remains in `ios/`. The web build reuses its checked-in audio clips and requires no Xcode tooling.

## Install the offline iPad app

Run `npm ci` and `npm run build:ipad` before building in Xcode. Open `ios/SnakeClash.xcodeproj`, select your iPad and signing team, and run the SnakeClash scheme. Repeat the asset build before installing updates to the game.

The app opens the bundled Three.js game and audio in WebKit with no server or sign-in. Rounds and preferences save on the device. When updating an older SpriteKit installation, the app can pick up your best score, snake color, and mute preference. Three.js starts with its own round.

## Power-ups

Up to six labeled pickups drift around the arena. A new one can spawn every 12 seconds; uncollected pickups expire after 45 seconds. Big Bite has one quarter the spawn weight of each other kind. Players and rivals can collect them. Only one power can be active, pickups cannot refresh its timer, and a four-second cooldown follows expiry or shield use.

- Ghost: six seconds of AI invisibility; collisions still count.
- Super Dash: five seconds at 1.6× speed, without energy drain or boost stacking.
- Big Bite: five seconds at twice the combat mass and visibly larger radius. Collected growth stays after expiry.
- Snack Magnet: eight seconds pulling food within 150 arena points.
- Bubble Shield: absorbs one lethal collision within ten seconds, then grants 1.5 seconds to escape.
- Quick Turn: seven seconds of twice the turning speed.
- Golden Appetite: six seconds of 50% extra growth from food only.
- Chill Burst: slows rivals within 260 arena points by 25% for three seconds.

Active effects and countdowns appear above snakes and in the player's score panel. Ghost becomes translucent, Shield has a cyan halo, and Big Bite updates red danger outlines. Pausing freezes effect timers. Pickups, effects, cooldowns and chill timers survive browser saves.
