# boss01: the Mothership (design notes)

Status: **design in progress.** No code yet. This file collects what has been decided so far and what's still open.

## The idea

A huge carrier (mothership) descends over the player and unloads its cargo: one wave of enemies. **The battle is about defeating the cargo, not the mothership.** That may still change.

## Decided

- **Arrival:** the mothership descends from above the screen, over the player. It's huge, mostly off the top of the screen (only its belly and bay doors show).
- **One wave:** it unloads its whole cargo once. No further waves.
- **The cargo is one enemy type** per battle, and it's a **new, cargo-only enemy** that isn't seen anywhere else in the game.
- **Cargo pool:** there are several cargo types. Each battle picks one at random, **with no repeats until every type has been used** (a shuffled list taken in order, reshuffled when used up, never repeating the last type back to back; see the library's `genFunc.shuffle( array, noRepeat )`).
- **Start with one cargo type** and add more to the pool over time. With one type, every battle has the same cargo until a second type is added.
- **Its own music,** different from boss00's (track to be provided).
- **No telegraphing:** don't show which cargo type the mothership carries.
- **The battle ends when every cargo enemy is destroyed.**
- **Leaves after unloading:** the mothership climbs away off the screen once its cargo is dropped.
- **Non-combat carrier:** it can't be attacked (no hit bar, no collision damage taken); it's just there to deliver the cargo.

## Open questions

1. **The first cargo enemy.** Not decided yet. Ideas so far:
   - **Hatchlings:** many small, weak drones, docile and clumped at first, getting bigger or more aggressive the longer they live (rewards clearing them fast).
   - **Pods:** armored capsules that crash into the city and crack open after a few seconds, releasing something nasty unless destroyed first (a race against the clock).
   - **Hunters:** a pack of 6–10 that splits up, some going for buildings and some for the player; the survivors speed up as their pack shrinks.
2. **How many cargo enemies:** a big crowd of weak ones or a handful of tough ones (may differ per cargo type).
3. **What the cargo attacks:** the player, the buildings, or both (may differ per cargo type).
4. ~~Leaves or stays / attackable?~~ — decided: leaves after unloading (climbs off-screen once the cargo is dropped). Non-combat carrier (can't be attacked).
5. **Does the mothership follow the player** (drift to stay overhead) or hold one spot while the cargo spreads out?
6. **Regular spawns during the battle:** stop them so only the cargo is out, or slow them like boss00's battle (`BOSS00_WRECK00_SPAWN_SLOWDOWN`)?
7. **Where it fits in the boss rotation:** alternate with boss00 for the boss turn, or come in at higher levels.
8. ~~Telegraphing the cargo~~ — decided: no (don't show which cargo type it carries).
9. ~~The music track~~ — decided: to be provided.

## How it fits the existing code

What's already there and how it would be reused (see AGENTS.md "Adding a New Enemy or Boss"):

- **Boss turn:** boss00 takes the mini-boss spawn turn once both mini-bosses have been fought (`handleEnemySpawn()`, `spawnBoss()`, `foughtMiniBoss00/01`). The mothership would plug into the same turn.
- **Battle state:** `bossBattleActive`, set and cleared by the boss music functions.
- **Ending:** today `EGE_BOSS_DEFEATED` comes from boss00's die script. For the mothership it would be sent when the cargo count reaches 0 (counted like `countPest01()` counts the swarm). The mothership itself leaves after unloading (not tied to cargo defeat).
- **Music:** a new pair of playlists modeled on `boss_battle_start`/`boss_battle_end` in `enemySound.lst` (save the current track on the `music` channel, fade in the boss track, restore the saved track at the end). The new track goes in `music.lst` with `stream="true"`, like the other music. It still downloads during the start-up load, so `STARTUP_ASSET_COUNT` and `STARTUP_ASSET_COUNT_MOBILE` each go up by one.
- **Mothership structure:** a null head sprite with visible parts as child nodes, like `boss00_ship`. Non-combat: no hit bar and no collision that deals/receives damage (can still be a simple visual-only entity).
- **Spawning cargo:** each cargo enemy is created with `enemyStrategy.create()` at the bay positions. The existing Descend leaves start above the screen, so cargo needs its own "dropped from a bay" start.
- **Cargo pool:** a list of cargo node names in `Level1State`, shuffled once and taken in order. Every cargo type shares the same hooks: spawn from the bays, count toward "cargo left", end the battle at 0. Adding a type then means the enemy itself plus one entry in the pool.
- **Size and wrap-around:** if the mothership is bigger than boss00 (culling radius about 389), `ENEMY_WRAP_RENDER_DIST` must come down to `5600 − (640 + radius)` (see AGENTS.md "Big enemies across the wrap point").
- **Each new cargo enemy** follows the usual checklist: art in `level1DataList.lst` plus a regenerated sprite sheet, a userId in `gamedefs.js`, a strategy node in `enemy.strategy`, a `.ai` tree, AI and hit/die scripts, and collision branches in `collisionCallBack()`.

## Rejected along the way

- **Bomber** (wreck01, drops bombs on buildings) and **Kamikaze** (wreck01, dive-bombs a building): considered as regular enemies, set aside for this boss.
- **Several waves** of escalating existing enemies: replaced by one wave of a new cargo-only enemy.
- **Breakable turrets and launch bays** on the mothership with a core phase: replaced by the cargo-only fight (could come back if the mothership becomes attackable).
