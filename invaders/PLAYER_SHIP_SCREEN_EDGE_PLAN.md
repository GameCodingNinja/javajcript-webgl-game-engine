# Player ship leaving the screen edge: plan

Status: **Phases 1 and 2 implemented (smooth edge brake at `CAMERA_EASING_SOFT_LIMIT` = 400, hard safety clamp at `PLAYER_SCREEN_EDGE` = 60), waiting for review.** Phase 3 not started.

## The report

A player, flying back and forth and shooting at regular enemies: *"when you change directions the ship falls of the edge of the screen temporarily."*

## What I found

The ship's on-screen X is `ship.pos.x + levelCamera.pos.x` (a camera's `pos` is its negated world position). While thrusting, `update()` moves the camera by `easingX + cameraEasingX` (line 2288) and the ship by `easingX` (line 2360), so **only `cameraEasingX` moves the ship on screen**, sliding it toward the edge behind it.

The code meant to stop that at the edge (`update()`, "Handle camera easing when at the other end of the screen", lines 2333-2358):

- only runs while `moveDirX` is set (the direction last pressed),
- only checks the edge on the side the ship currently faces,
- sets `moveDirX = MOVE_NULL` itself (line 2340), switching itself off while the easing is still pushing.

So when the player changes direction, `cameraEasingX` still points at the **old** edge for up to a second (longer in a boss battle: speed 25, ramp 0.5 s), while the stop now watches the **other** edge. The ship drifts past the old edge and comes back: "temporarily". On release (lines 1629-1631) the camera easing is eased out over 1 s while the ship's own easing takes 3 s, so the same drift happens with no stop at all.

Measured by bot-playing the game in headless Chrome (screen half-width is 640 in world units, half-height 360):

| Scenario | Ship screen X |
|---|---|
| Long hold in one direction | settles at ±400 |
| 90 s weaving with OS key repeat | -471 … +475 |
| Same fuzz with the boss battle camera speed | -630 … +680, **44 frames fully past the edge** |
| Vertical limits | +264 up, -331 down |

The one that actually leaves the screen is the boss-speed case (2.5x camera easing during a whole boss battle, even with the boss off screen and only regular enemies around). At normal speed the ship stays on screen but hangs far out at the side for a moment.

## Goal

The ship never leaves the screen in X, whatever the input, **and every stop is smooth**: no wall-like clamp, no snap back.

## How a smooth stop works

The ship's screen velocity is exactly `-cameraEasingX`, a value the game owns. Instead of letting it run and then easing it to 0 over a fixed time (today), brake on a curve based on the remaining distance `d` to the limit:

- cap `|cameraEasingX|` at `sqrt( 2 * a * d )` every frame (a braking curve: it decelerates at a constant `a` and lands exactly on the limit), or
- when braking starts, ease linearly to 0 over `t = 2 * d / |v|` seconds, which covers exactly `d`.

Both are smooth by construction: the velocity goes to 0 as the ship arrives, instead of overshooting and being pulled back. The cap is re-applied every frame, so a key repeat or a re-press can't override it. If the player reverses mid-brake, the easing points away from the edge, the brake releases, and the ship accelerates away normally - not a wall.

A hard clamp can still exist as a last resort, but with the brake in place it should never be reached (so it never looks like a wall).

## Phases

Each phase ends with the playtest below and your review.

### Phase 1 - Smooth edge brake

- In `update()`, drive the brake from the ship's screen X and `cameraEasingX` itself, not from `moveDirX`: the edge watched is the one the easing is pushing toward, and the brake is applied whatever key is held (held, released or reversed).
- Replace the fixed-duration ease-out with the distance-based brake above.
- Stop using `moveDirX` to gate it (and stop clearing it there). Decide whether `moveDirX` is still needed at all (open question 5).
- Keep the press-side condition in `handleShipMovement()` unless the limit changes (then it has to match).
- Update `AGENTS.md` if the behavior described there changes (it only describes the boss screen lock today).

### Phase 2 - Hard safety clamp

- After the ship moves (next to the boss screen lock clamp, lines 2363-2372), clamp its screen X to a hard limit (new constant), shifting the ship back like the boss lock clamp does. With Phase 1 working this is a net that never triggers.
- Optionally the same for Y at the existing limits: on mobile (and with key repeat) the Y stop resets `easingY` every frame but the touch/repeat handler re-inits it, so the ship creeps a few px/s past the limit (the down limit is already 5 px from the screen edge).

### Phase 3 - Tuning (only if wanted)

- Release: ease the camera easing out faster than 1 s.
- Boss battle: only use the fast camera easing when the boss is near or in view, not during the whole battle.
- Pick the brake limit (see open question 2): the current soft limit (290, ship would rest there instead of today's ~410), the screen edge (ship would sit near the edge), or today's cruise stop kept as is with the brake only at the screen edge.

## Testing (every phase)

Per AGENTS.md "Playtesting in Chrome": temporary `window.gLvl = this; // AMP-DEBUG`, `npx webpack --mode development`, local server, headless Chrome, remove the debug line and rebuild afterwards.

Bot scenarios, recording min/max screen X every frame:
1. Long hold each way (crosses the wrap point).
2. 90 s weaving with OS key repeat.
3. Reverse exactly when the edge stop triggers (camera easing at max).
4. Release and immediately reverse.
5. Boss-speed fuzz with a fake boss: count frames past the edge (must be 0).
6. Mobile Y: call `onLeftTouch()` with a finger above/below the limits (must not creep past).

Also check the feel with screenshots at the extremes: the ship must stay fully visible and the stop must not snap (log `cameraEasingX` over time around a stop).

## Suggestions

- Keep the clamp correction in one place: a small helper that takes the ship's screen X and eases/stops the camera easing, so the brake and any hard clamp can't disagree.
- Unify the press limit (350) and the stop limit (290): the 60 px band between them is where a held key keeps re-starting the easing that the stop is killing.
- The brake should only act while `cameraEasingX` pushes toward that edge, never when it pushes away, or normal flight would be braked on the wrong side.

## Open questions

1. Was the player in a boss battle (or on mobile) when it happened? It changes which case is the common one, though the fix covers all of them.
2. Which limit should the smooth brake land on? Today the ship rests at about ±400 (240 px from the edge). Options: keep the cruise stop as is and brake only at the screen edge, brake at the current soft limit (rest at 290), or brake at the screen edge (rest near the edge).
3. Should the boss battle's fast camera easing apply all the time, or only when the boss is near the view?
4. ~~Should the hard clamp cover Y too (mobile creep), or X only?~~ - decided: X only.
5. Is `moveDirX` still needed after Phase 1, or should it be removed?

## Rejected for now

- **Hard clamp only, without fixing the stop**: the ship would stick at the clamp - exactly the wall feel to avoid.
- **Only lowering `CAMERA_EASING_SPEED` / the boss speed**: hides the bug and changes the feel.
- **Clamping the camera instead of the ship**: the ship's screen position is the thing that must be bounded; the camera is just what moves it.
