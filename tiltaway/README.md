# Tiltaway

An endless block puzzle. Drag blocks onto an 8 by 8 board and fill rows or columns to clear them. Then tilt the whole board: every block slides, lines fill up, and one swipe can set off a chain.

## Run it

    npm start         # then open http://localhost:8080
    npm test
    npm run simulate  # plays hundreds of games, to check how long they last

There is nothing to install and no build step. `www/` is plain HTML, CSS and JavaScript modules.

## How it stays endless and fair

- Endless never deals three blocks that can't all be placed. Bigger blocks come more often as you place more.
- Three touching blocks of one color explode. Four or more take everything around them too.
- Only lines finished by placing blocks earn tilts, and each tilt costs two more lines than the last. Blocks also get bigger as you go. Run `npm run simulate` after changing any of this.
- Combos earn bombs and lightning. They are tucked into blocks already dealt, without using the dealer's random numbers.
- The daily board deals everyone the same blocks.

## Where things are

- `www/js/core.js`: the rules, as pure functions (the code calls a tilt a "tip")
- `www/js/view.js`: drawing and animation; `layout.js`: where things go, including around a fold
- `www/js/main.js`: screens, touch and keyboard controls
- `www/js/combos.js`: the combo book
- `www/js/themes.js`: the looks players unlock
- `www/js/sound.js`, `music.js`: every sound and note, made in code
- `www/js/screen.js`, `native.js`: fold detection, vibration and save backup, ready for the iPhone and Android apps

## Not built yet

The iPhone and Android app projects, ads, purchases and analytics. "One more chance" at the end of a game is free for now.
