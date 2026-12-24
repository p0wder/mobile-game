# Frogpile

A sort puzzle with chain reactions. Tap a stack of frogs, then tap where it should hop. Four alike leap away, and the frog uncovered beneath calls its matching friends from the stacks next door. If that makes four, they leap too.

## Run it

    npm start      # then open http://localhost:8080
    npm test       # rules, plus a replay of a winning route through every level
    npm run levels # regenerate www/js/levels.js

There is no build step and nothing to install. `www/` is plain HTML, CSS and JavaScript modules, laid out so that Capacitor can wrap it for iOS and Android.

## Where things are

- `www/js/core.js`: the rules, as pure functions
- `www/js/solver.js`: finds winning routes, for hints and level generation
- `www/js/pond.js`, `art.js`, `sound.js`: drawing, animation and sound, all made in code
- `www/js/main.js`: screens, boosters, rewards
- `www/js/store.js`: save data and prices
- `tools/generate-levels.mjs`: deals levels, solves them, and grades each by how often a careless bot wins

## Not built yet

Ads, in-app purchases, analytics and the native iOS and Android projects. Flies (the in-game currency) can only be earned by playing.
