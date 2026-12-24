# Frogpile

A sort puzzle with chain reactions. Tap a stack of frogs, then tap where it should hop. Four alike leap away, and the frog uncovered beneath calls its matching friends from the stacks next door. If that makes four, they leap too.

## Run it

    npm start      # then open http://localhost:8080
    npm test       # rules, plus a replay of a winning route through every level
    npm run levels # regenerate www/js/levels.js

The game has no build step and nothing to install. `www/` is plain HTML, CSS and JavaScript modules.

## iPhone and Android apps

[Capacitor](https://capacitorjs.com) wraps `www/` in the projects under `ios/` and `android/`. This needs Node 24.

    npm install
    npm run sync           # copy the game into both projects, after every change
    npx cap open ios       # needs a Mac with Xcode 27.1
    npx cap open android   # needs Android Studio

Every pull request builds both apps. The Android test app is attached to the run as `frogpile-android`.

## Foldables

The layout follows the space it is given, not the device model. `screen.js` finds the fold (from the phone in the apps, from viewport segments in a browser), and `layout.js` gives each row of pads its own side of it. Buttons, text and dialogs stay out of a 40 point band around the crease. The game keeps its place when the phone opens or closes.

Build with the iOS 27.1 SDK or later: older SDKs run on iPhone Duo without its full layout.

## Where things are

- `www/js/core.js`: the rules, as pure functions
- `www/js/solver.js`: finds winning routes, for hints and level generation
- `www/js/pond.js`, `art.js`, `sound.js`: drawing, animation and sound, all made in code
- `www/js/native.js`: vibration, backup of saves, and the back gesture in the apps
- `www/js/main.js`: screens, boosters, rewards
- `www/js/store.js`: save data and prices
- `tools/generate-levels.mjs`: deals levels, solves them, and grades each by how often a careless bot wins

## Not built yet

Ads, in-app purchases, analytics and store signing. Flies (the in-game currency) can only be earned by playing.
