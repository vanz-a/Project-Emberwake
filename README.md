# Project Emberwake

Original mobile strategy game by VANZ-A Game Design.

**V0.6.1 — VANZ-A visual and balance update**

Play: https://vanz-a.github.io/Project-Emberwake/

Five playable eras: Monkeys, Tribal, Stone, Pirate and Renaissance. Steampunk, Modern and Future are planned. The current five-era match-length targets at 1× are Easy 13–25 min, Normal 19–38 min, Hard 25–56 min, Extreme 38–75 min. These are design goals, not minimums or promises; strategies and early victories vary.

Renaissance unlocks for 9,000 supplies, 1,700 research and 100 rival unit defeats. Its nine distinct units include the Gilded Juggernaut, plus three era-exclusive turrets and the Gilded Salvo special attack. Existing ongoing saves retain their progress; a zeroed fifth special cooldown is appended. Pirate's special now costs 425 research (25% of its newly available evolution).

The HTML game is self-contained. Edit `engine.js`, `game.js`, `style.css`, and `index.template.html`, then run `node build.cjs` to regenerate `index.html`. The service worker updates the verified complete game shell and supports offline replay after initial loading.

V0.6.1: new app icons, key art, HUD, objective hints, improved lighting, attack impacts and low-health feedback. The optional artwork and icons are cached outside the self-contained playable shell. After the first evolution, income multipliers are 0.87 / 0.415 / 0.28 / 0.205 by difficulty. Towers compound base HP and firing frequency by 20% each era, with 150 base damage per shot and 87 secondary splash. Existing towers migrate at the same HP fraction. Rival towers retain 1.5x equivalent level-one HP. Player +10% applies to comparable starting HP and damage before difficulty, training, counters or special effects.

Run node balance.cjs to check stat formulas and live direct hits; node check.cjs ./engine.js to simulate an upgrade-first policy over five seeds per difficulty. This is a regression benchmark, not player telemetry.
