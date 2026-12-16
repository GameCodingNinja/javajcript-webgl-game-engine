# Player ship swap plan

Put the new 185×99 ship art (`blue_1_idle.png`) in the game at the same on-screen size as the old 45×25 ship
(90×50 px), by scaling only the ship's body sprite down, and refit the collision shape, fire tail and shot
position to the new art.

## How the ship is built now

The `player_ship` node in `data/objects/strategy/level1/playerShip.strategy`:

- **Head:** `null_player_ship`, a null sprite with `<scale x="2" y="2"/>`. Everything below it is drawn 2× bigger.
  It carries the ship's **collision polygon** (`level1DataList.lst`), written in the old art's 45×25 pixel
  space, and `<size width="45" height="25"/>`.
- **Children, all scaled 2× by the head:** the shield, boost and health bars (`UIShieldBar`, `UIBoostBar`,
  `UIProgressBar`), the fire tail (`player_fire_tail`, at x = −60), the body (`player_ship_body`, the
  `blue_1_idle.png` art) and the shield (`player_shield`, 64×40 art with its own oval collision).
- **Shots** (`player_shot`) are a separate node, spawned at x = 50, y = −3 (`<position>` in the strategy).

The new art is 185×99 instead of 45×25, about 4.1 times bigger, so without changes the ship would be four
times its size on screen.

## Recommended approach: scale only the body

Add `<scale x="0.243" y="0.243"/>` (45 ÷ 185) to the `player_ship_body` sprite. With the head's 2×, the body
draws at 0.486×: 185×99 becomes 90×48 on screen, the old size.

Why this over changing the head's scale:

- The head's 2× also scales the bars, shield, fire tail and collision. Changing it means re-tuning every one
  of them. Scaling the body touches one node.
- The collision polygon, shield oval and bar positions keep their current numbers and units.
- It works like wreck00, whose large art is scaled down (0.7) on its sprite node.

## Phase 1: swap and size

1. Add the scale to the `player_ship_body` sprite in `playerShip.strategy`.
2. Run the "Generate Sprite Sheet" task (the sheet still has the old 45×25 glyph). Check
   `STARTUP_ASSET_COUNT` isn't affected (same file, so it shouldn't be).
3. Test in headless Chrome: screenshots of the ship flying both ways, boosting, with the shield up, and at the
   wrap point. Check its size matches the old ship, and how it looks scaled down (see the open questions).

Code review and your commit before phase 2.

**Status:** steps 1 and 2 done: the body sprite has the 0.243 scale, and the sprite sheet has the 185×99 glyph.
`STARTUP_ASSET_COUNT` is unchanged (same file). Step 3, checking it in the game, is Howard's.

## Phase 2: fit the new shape

1. **Collision polygon** (`null_player_ship` in `level1DataList.lst`): redraw it around the new silhouette
   (top-left wings, orange body, pointed nose, gray lower fins), still in the 45×25 space. Same filter bits.
2. **Fire tail:** move `player_fire_tail` (x = −60, y = 0) so the flame comes out of the new engine nozzle,
   which sits a little lower and further in than the old ship's engine.
3. **Shots:** check the `player_shot` spawn point (x = 50, y = −3) still leaves the nose; move it if not.
4. **Shield:** check the shield oval still covers the new ship, including the wing tips and lower fins.
5. Test in headless Chrome: enemy shots hitting the wing tips, nose and fins; shots leaving the nose; flame at
   the nozzle while thrusting; shield coverage. Screenshots of each.
6. Update the Invaders AGENTS.md where it describes the player ship's art size.

Code review and your commit.

**Status:** done except the in-game test (step 5), which Howard is doing.
- Collision polygon: kept the original five points (Howard tried fitted versions; the original works best).
  A comment in the data list explains it belongs to the head sprite, in the head's 45×25 space.
- Fire tail: unchanged (x −60, y 0). The new nozzle is almost where the old engine was.
- Shots: x 50 → 53, so they still start 9 px ahead of the nose, which is 3 px further forward.
- Shield: unchanged. The wing tips, fin tips and nose all fall inside its oval.
- The sprite sheet list was regenerated, since it copies the collision data.
- AGENTS.md has a new "Player ship art" note (there was no existing note on the art size).

## Suggestions

- Keep the old ship's size (90×48) at first, so gameplay balance doesn't change. Making the ship bigger is a
  one-number change later.
- If the scaled-down ship looks jagged, see the first open question before changing anything else.

## Open questions

1. **Filtering:** the level sprite sheet uses `NEAREST` filtering. Drawing the art at about half size keeps
   only some of its pixels, so thin lines may break up or shimmer while the ship moves. wreck00 (at 0.7) is
   the closest example. If it looks bad: shrink the PNG ahead of time with smoothing (for example to
   90×48, drawn at 1×), or try `LINEAR` filtering, which applies to the whole sprite sheet. Phase 1's screenshots will
   show whether this matters.
2. **Size:** keep exactly the old 90×48, or make the new ship a bit bigger?
3. **Collision fit:** a tight fit around the wings and fins, or a slightly smaller, more forgiving shape like
   the old one?
