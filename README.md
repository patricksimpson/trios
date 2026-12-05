# Trios

A card game for 2 or 3 players, playable in the browser against one or two computer opponents. The full rules are on the same page, under the game.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The game page: the game table and quick rules |
| `rules.html` | Full rules page ("How to play Trios") |
| `styles.css` | All the styling (felt table, cards, rules section) |
| `game.js` | The game itself, plain JavaScript |

There is no build step and nothing to install. Open `index.html` in a browser to play it locally.

## Putting it on your site

Upload the folder as it is, for example to `yoursite.com/trios/`. Keep the three files together, since `index.html` loads the other two by relative path. Any static host works (GitHub Pages, Netlify, S3, a plain web server).

The page loads two fonts (Figtree and Roboto Slab) from Google Fonts. If you'd rather not call Google, delete the three font `<link>` lines in `index.html` and it falls back to system fonts.

## Modding

Start with `CONFIG` at the top of `game.js`:

- `botNames`, `botColors`: who you play against (two random names picked each game)
- `rounds`, `handSize`, `asideTwoPlayer`: the shape of a game
- `tripleWins`: turn the three-of-a-kind instant win off
- `defaultOpponents`, `defaultSteal`: what a fresh page starts with
- `botDelayMs`: how long the computer pauses
- `bot.swapBelow`, `bot.chaseFrom`: how the computer plays

For bigger changes, these functions in `game.js` hold the rules:

- `score()`: how won cards are scored (pairs multiply, everything else adds)
- `key()` and `resolve()`: who wins a battle and how ties work
- `award()`: what happens on a win, including the steal rule and the triple check
- `botRedraw()`, `wants()`, `botPlay()`: the computer's brain
- the `...HTML()` functions: what gets drawn

Colours and card sizes are CSS variables at the top of `styles.css`.

If you change a rule in `game.js`, update the matching text in the `#rules` section and the Quick rules list in `index.html` so the page still matches the game.
