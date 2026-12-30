# Siege of Eons

Original mobile strategy game by VANZ-A Game Design.

**V0.6.6 — Battle briefing**

[Play Siege of Eons](https://vanz-a.github.io/Project-Emberwake/?v=066)

Choose **Battle briefing** below Resume to check both headquarters, see what is missing for the next era and return at HQ or the front. The Evolution panel also tracks those goals during play. Viewing the briefing does not advance time or write a save. The original Resume button still starts immediately.

SOE-001 repairs damaged notification history on load and protects the previous checkpoint during startup. Save keys and battle format are unchanged. Run `node test-recovery.cjs` and `node test-briefing.cjs` for the recovery and progression checks.

**V0.6.5 — Siege of Eons**

This release updates the game title, battlefield header, Home Screen label and artwork. Existing save, backup, statistics and graphics keys are unchanged. The same URL and app identity preserve the route to previous saves. Reopen the game online to refresh the offline files. On iPhone, keep your existing Home Screen app until you have verified progress in any new installation.

To move progress on iPhone, use **Settings → Save & Return to Title** during a match. On the title screen choose **Save transfer → Export save**. Verify the JSON in Files. Open the new installation and choose **Save transfer → Import save**, review the details, then confirm. The backup contains the current battle and lifetime record. If the file contains only statistics, the current battle remains unchanged.

**V0.6.4 — HQ deliveries**

Player gatherers walk behind the headquarters, unload out of sight and emerge for their next trip. Only rendering changed. Payouts, route lengths, worker speed, combat, and the save format remain unchanged.

**V0.6.3 — Articulated units**

V0.6.3 adds articulated animation to the 45 playable unit designs and 8 Thornveil designs. The artist-defined pivots include hips, knees, ankles, shoulders, elbows, weapons, claws, wings and wheels where appropriate. The 50 ms simulation is unchanged. The renderer computes the pose for each display frame, blends in and out of strides, and finishes swings even after a target falls. The combat spacing is visual and does not move the simulation's hit points or change damage, cooldowns, costs or saves.

For a quick check, start a battle at 1×, build a Branch Lodge, tap FRONT and pinch to zoom in. A fully loaded game uses six animation atlases (one per faction or era), cached by the service worker. If the new assets are unavailable it can still use the previous sprite animations or the vector fallback. A single terrain cache avoids resampling scenery while the camera stands still.

**Animation maintenance:** Run `node test-motion.cjs` for per-pose bounds, joint motion and pause checks. The checked-in animation sheets and joint data are ready to play. Only after a change to art or pivots, install `@napi-rs/canvas` and `sharp` in the build environment, run `node pack-motion.cjs` to repack and update the embedded motion table in `game.js`, then run `node build.cjs`. Never load the packer in a browser.

**V0.6.2 — Painted battlefields**

V0.6.2 upgraded the graphics without changing the V0.6.1 simulation or save format. The five playable eras have their own panoramic landscapes, roads, troop and facility portraits, giants, citadels, turret sets and special effects. Thornveil has its own colony artwork and territory. Animated 2.5D sprites use the existing combat state, including flight, attack timing, training levels and construction progress.

Five playable eras: Monkeys, Tribal, Stone, Pirate and Renaissance. Steampunk, Modern and Future are planned. The current five-era match-length targets at 1× are Easy 13–25 min, Normal 19–38 min, Hard 25–56 min, Extreme 38–75 min. These are design goals, not minimums or promises; strategies and early victories vary.

Renaissance unlocks for 9,000 supplies, 1,700 research and 100 rival unit defeats. Its nine distinct units include the Gilded Juggernaut, plus three era-exclusive turrets and the Gilded Salvo special attack. Existing ongoing saves retain their progress; a zeroed fifth special cooldown is appended. Pirate's special now costs 425 research (25% of its newly available evolution).

The self-contained HTML shell has a vector fallback. For the full painted version, serve the repository over HTTP(S), including the art/ folder. The 20 WebP files are optional for startup; the service worker caches them for offline play. Layouts for the sprite sheets are embedded in the paint renderer in game.js. Factions 0–4 are the five playable eras; 5 is Thornveil. Each atlas uses frame indices 0–8 for units, 9–17 for troop facilities, 18–20 for turrets and 21 for the headquarters. The two unused giant frames in the rival atlas contain resource art.

Edit `engine.js`, `game.js`, `style.css`, and `index.template.html`, then run `node build.cjs` to regenerate `index.html`. The service worker updates the verified complete game shell and supports offline replay after initial loading.

V0.6.1: new app icons, key art, HUD, objective hints, improved lighting, attack impacts and low-health feedback. The optional artwork and icons are cached outside the self-contained playable shell. After the first evolution, income multipliers are 0.87 / 0.415 / 0.28 / 0.205 by difficulty. Towers compound base HP and firing frequency by 20% each era, with 150 base damage per shot and 87 secondary splash. Existing towers migrate at the same HP fraction. Rival towers retain 1.5x equivalent level-one HP. Player +10% applies to comparable starting HP and damage before difficulty, training, counters or special effects.

Run node balance.cjs to check stat formulas and live direct hits; node check.cjs ./engine.js to simulate an upgrade-first policy over five seeds per difficulty. This is a regression benchmark, not player telemetry.
