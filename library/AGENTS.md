# Game Engine (Library) - AGENTS.md

## Overview
Component-based 2D/3D WebGL game engine with scene graph architecture, manager singletons, and XML-driven asset loading.

## Collaboration Rules
- **Don't edit code until the user says go.** Investigate and propose a plan first, then wait for the go-ahead.
- **Never stage, commit or push.** The user does all git operations. Move and delete files with plain `mv`/`rm`, not `git mv`/`git rm` (they stage the change).
- Ignore `obsolete/`: retired code and projects that will never be developed.

## Performance Goal
**Avoid triggering garbage collection (GC) during gameplay.** GC pauses cause frame drops and stuttering. All runtime code should:
- Reuse objects via global temp variables (e.g., `gTempMatrix`, `gTempPoint`, `gTempGroupAry`)
- Avoid creating temporary arrays/objects in hot paths (update, render, collision, physics loops)
- Use object pooling for frequently created/destroyed entities (sprites, projectiles, particles)
- Pre-allocate arrays and reuse them by setting `.length = 0` or direct index assignment
- Cache results instead of recalculating in loops

## Architecture
- **Node Layer**: Scene graph hierarchy (iNode → Node → SpriteNode/ObjectNode/UIControlNode)
- **Sprite Layer**: Entities compose visual, physics, collision, and script components
- **Strategy Layer**: Object pooling, culling, batch rendering
- **Manager Singletons**: Resource management (texture, shader, font, camera, event, sound, action)

## Directory Structure
| Directory | Purpose |
|-----------|---------|
| common/ | Core types: Object, Point, Size, Rect, Color, Camera, defs constants |
| 2d/ | 2D visual components (quad, spritesheet, font) |
| 3d/ | 3D visual components |
| node/ | Scene graph nodes and factory |
| sprite/ | Sprite class and spritesheet handling |
| managers/ | Singleton resource managers |
| gui/ | UI system (menus, buttons, sliders, checkboxes) |
| strategy/ | Entity lifecycle, pooling, culling, rendering |
| objectdatamanager/ | Object definition data loading with validation and dispose lifecycle |
| physics/ | Planck.js/Box2D physics integration (opt-in, see "Physics") |
| collision/ | Collision detection components |
| script/ | Generator-based scripting system |
| sound/ | Web Audio API sound system |
| utilities/ | Math helpers, matrix, timer, easing functions, definition validation |
| system/ | WebGL context (device singleton) |

## Code Conventions

### Naming
- **Classes**: PascalCase (`Sprite`, `UIControl`, `PhysicsComponent2D`)
- **Files**: lowercase, no separators (`objectdatamanager.js`, `visualcomponentspritesheet.js`)
- **Constants**: SCREAMING_SNAKE_CASE with prefix (`EGT_QUAD`, `ECT_CIRCLE`, `EAIS_ACTIVE`)
- **Private/temp vars**: Underscore prefix (`this._node`, `this._result`) - assumed to be pre-allocated cache variables to avoid GC, does not need to be defined in the constructor
- **Loop counters**: local `let` (`for( let i = 0; ... )`), not `this._i`. Numbers in locals never allocate, locals are faster than field writes, and a `this._` counter gets clobbered when the loop calls back into a method of the same object that loops on it (e.g. a node's update calling `create()` on the strategy whose `update()` loop is running). Only objects (`new`, `[]`, `{}`, closures) need the pre-allocated `this._`/`gTemp` treatment.
- **Singletons**: Lowercase exported instance (`export var device = new Device;`)

### Module Structure
```javascript
// 
//  FILE NAME: example.js
//  DESC:      Description of file
//

"use strict";

import { SomeClass } from '../common/someclass';
import * as defs from '../common/defs';

// Global reusable objects (GC optimization)
var gTempMatrix = new Matrix;

export class ExampleClass { ... }

// For managers - export singleton instance
export var exampleManager = new ExampleManager;
```

### Patterns
- **Singleton Managers**: All resource managers exported as pre-instantiated objects
- **Component Composition**: Sprites compose visual, physics, collision, script components
- **Object Recycling**: Strategy and ScriptComponent implement pooling to avoid GC
- **XML Configuration**: Game data from XML parsed via xmlparsehelper.js
- **Promise-based Loading**: Async asset loading with `genFunc.downloadFile()`
- **Bitmask Flags**: Transform dirty flags (`defs.TRANSLATE | defs.TRANSFORM`)
- **Generator Scripts**: JavaScript generators for coroutine-style behavior
- **Global temp variables**: Reuse objects to avoid allocations (e.g., `gTempGroupAry`, `gValidationContext`)
- **Pre-bound callbacks**: Sort comparators and other callbacks used in hot paths should be class methods bound once in constructor (e.g., `this.sortByZDesc = this.sortByZDesc.bind(this)`) to avoid closure allocation
- **Dispose Lifecycle**: All data classes implement `dispose()` for GPU/physics resource cleanup
- **Definition Validation**: XML definitions validated via `definitionValidator` before loading

### Style
- 4-space indentation
- Spaces around operators
- Comments above methods with `//  DESC:` format
- No trailing commas in object literals

### Linting
ESLint 10 with one flat config, `eslint.config.mjs` at the repo root, for the library, the games and their webpack configs (it replaced the per-folder `.eslintrc.json` files of ESLint 7; ESLint finds it from any folder below). `eslint:recommended` rules, browser globals, ES modules, and `ecmaVersion` pinned at **2022** (not `"latest"`, the user's choice): move it forward when newer syntax is wanted and the target browsers support it (there's no Babel, so the code ships as written). The webpack configs are linted as CommonJS with Node globals. Ignored: `obsolete/`, `bundle.js`, `development/`, `.amp/`. Run `npx eslint .` from the repo root, or `npx eslint <files>`.

## Device Singleton (system/device.js)
The `device` singleton manages WebGL context creation and provides:
- **Context attributes**: Default attrs in `DEFAULT_CONTEXT_ATTRS`; games can override by passing partial object to `device.create()` which merges with defaults
- **Capabilities**: `device.caps` object contains `maxTextureSize`, `maxAnisotropy`, `anisotropyExt`, `vaoExt` (WebGL1 only)
- **Context loss handling**: Listens for `webglcontextlost`/`webglcontextrestored` events; check `device.lost` flag
- **WebGL version**: `device.isWebGL2` indicates which context was obtained

Example game-level override:
```javascript
device.create('game-surface', { antialias: false }); // pixel-art games
```

### Canvas Sizing & Device Pixel Ratio (DPR)
`device._applyCanvasSize()` (called by `create()` and `handleResolutionChange()`) splits the canvas into two distinct sizes:
- **CSS / layout size** (`canvas.style.width/height`) = `settings.displayRes` in **logical/CSS pixels**. This is the coordinate space all game logic, ortho projection, cameras, and input math use.
- **Backing store / drawing buffer** (`canvas.width/height`) = `displayRes × device.pixelRatio` in **physical pixels**. The GL viewport matches this. This makes high-DPI (mobile) screens render crisp instead of being upscaled from a smaller buffer.
- `device.pixelRatio` = `Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO)` — capped at **2** to protect mobile fill-rate/frame-rate.

**Fullscreen** (`eventManager`: the `fullscreen_toggle` action, first touch on mobile) puts the **whole page** in fullscreen (`document.documentElement.requestFullscreen()`), not the canvas: the browser only shows the fullscreen element and its children, so with a fullscreen canvas page overlays (e.g. the GameMonetize ad player, a child of `<body>`) played hidden, only heard. `device.create()` adds a `:root:fullscreen #<canvasId>` style that stretches the canvas over the screen (fixed, 100%, `object-fit: contain`) the way the browser does for a fullscreen canvas, so it looks the same. The stretch is needed because `onFullScreenChange()` sizes the canvas from `window.innerWidth/innerHeight`, which can still be the window size when the event fires. Check for fullscreen with `document.fullscreenElement` being set, not equal to the canvas.

**Critical rule:** `canvas.width/height` is now the DPR-scaled backing store, NOT a CSS size. Any input/layout math that needs the on-screen (CSS) size must use `canvas.clientWidth/clientHeight` (or `settings.displayRes`), never `canvas.width/height`. Touch/mouse event coordinates (`clientX`, `offsetX`, etc.) are always in CSS pixels.

## Mouse Coordinates (managers/eventmanager.js)
Mouse events are filtered through `filterMousePos()` which adds game-adjusted properties:
- `event.gameAdjustedMouseX/Y`: Position scaled for fullscreen
- `event.gameAdjustedMovementX/Y`: Relative movement scaled for fullscreen (used by sliders)
- `event.gameAdjustedPixelRatio`: DPR value (1.0 in fullscreen)

Fullscreen scaling maps CSS-pixel event coords into logical space using `settings.displayRes.w / canvas.clientWidth` (NOT `canvas.width`, which is the DPR-scaled backing store, and NOT `devicePixelRatio`).

**Gameplay mouse:** the game calls `eventManager.setGameplayMouse( playing )` every frame (only a change touches the DOM). While playing, the cursor is hidden over the canvas (`cursor: none`) and a mouse down on the canvas locks the mouse to it (Pointer Lock), so mouse players can't click outside the game; keyboard and gamepad players never click, so they never get the browser's lock banner. Leaving gameplay shows the cursor and releases the lock. A lock the browser releases during gameplay (Escape, switching windows) dispatches `EME_USER_FOCUS_LOST`, so the game pauses. A refused lock request (portal iframe without pointer lock, too soon after Escape) is ignored and the next click tries again. Desktop only.

`filterMousePos()` delegates to `_applyGameAdjustedPointerData(event, x, y, dx, dy)` so the same scaling logic is reused by both real mouse events and the synthetic touch→mouse bridge (below).

### Touch → Menu Mouse Bridge (mobile)
Menu controls (sliders, buttons, scrollboxes) are driven by **mouse events**. On mobile the gameplay touch path (`touchPool`, d-pad, game callbacks) never reaches the menu system, and browser compatibility mouse events only fire a one-shot tap sequence (no continuous `mousemove` during a drag, `movementX/Y` == 0). So drag-based controls like `UISlider` could not be used by touch.

To fix this, `eventmanager` bridges touch into the menu system **only while `menuManager.active`**:
- `onTouchStart/Move/End` detect an active menu and capture a **single** touch (`menuTouchId`), calling `_menuTouchStart/Move/End` and `preventDefault()` (the `touchmove` listener is registered `{ passive: false }` for this).
- `_makeMenuMouseEvent(type, x, y, dx, dy)` builds a real `new MouseEvent('mousedown'|'mousemove'|'mouseup', {button:0})` (button 0 = `menu_select`), runs it through `_applyGameAdjustedPointerData`, and pushes it on the normal event queue — so `menuManager`/controls handle it exactly like a mouse.
- Touch only gives **absolute** position, so the movement delta (`gameAdjustedMovementX/Y`) is computed manually from the last touch position (`menuTouchLastX/Y`). Coords are canvas-local via `getBoundingClientRect()`. `UISlider` doesn't use the delta: it drags by the change in absolute `gameAdjustedMouseX/Y`, so mouse and touch drags move at the same speed at any DPR.
- A synthetic `mouseup` is always emitted on touch end/cancel so control `pressType` never sticks.
- This path is gated by `isMobile()` (touch listeners are only registered on mobile), so desktop behavior is unaffected.

## Menu System (gui/)
- **Menu XML is checked at load** and bad data throws an error naming the menu or control: a `.cfg` `<menu>` needs `name` and `file`, a tree's `root` and `default`, when set, must be menus in the group, control names must be unique within a menu (static, mouse-only and menu controls together), and a `to_menu` control must go to a menu in the same group. Controls that are `defaultState="disabled"` skip the `to_menu` check, so a mobile menu can keep a disabled button to a menu only the desktop config loads. A `<scroll>` needs both `startDelay` and `scrollDelay` greater than 0.
- Unknown `actionType` or `defaultState` values only warn. The action types are `to_idle`, `to_tree`, `to_menu`, `back`, `close`, `game_state_change` and `action_event`; a missing `defaultState` is inactive.
- Menus and controls read only their own direct-child `<scroll>` and `<scriptList>` nodes. A menu without its own `<scroll>` has no up/down key repeat; it no longer borrows one from a control inside it.
- Escape and Menu Toggle go to the active tree, or to the default tree when none is active. `menuManager` stops the key repeat timer when the menus close and on `EME_USER_FOCUS_LOST`.
- **Modal menus:** `<menu type="modal">` (it was `type="blocking"`, `EMT_MODAL` in `menudefs.js`) ignores Escape, Toggle and Back while it's idle, so only its own controls close it. An unknown `type` warns. A modal menu the game opens on its own (like a game start or game over menu) gets **its own tree** in the `.cfg`, with that menu as the tree's `default`: the game opens and closes it with `getTree( name ).transitionMenu()` and never changes a tree's default at runtime. Keep the pause menu's tree as the `defaultTree` in `menu_action.json`, so Escape and Toggle with no menu open only open the pause menu. A modal menu inside a tree (a confirmation reached with `to_menu`) needs no tree of its own.
- Several trees can transition at the same time (one closing while another opens), so `MenuTree` only handles `EME_MENU_TRANS_IN/OUT` for the menu on top of its own path and `Menu` ignores (and doesn't pass to its controls) the transitions of other menus. Transition events must carry their menu as the second argument, like the menu scripts' `dispatchEvent( EME_MENU_TRANS_IN, ETC_END, this.menu )`.
- **Exclusive key bindings:** Menu Toggle, Escape (`toggleAction`/`escapeAction` from `menu_action.json`, added by `menuManager.loadMenuActionFromObj()`) and `fullscreen_toggle` (added by `eventManager`) are checked on every input, even during gameplay, so they're in `actionManager.exclusiveActionSet`. `actionManager.resetAction()` refuses a key that an exclusive action would share with any other action on the same device, hidden bindings included, and returns `['', false]` like a non-configurable action, so the key-bind script leaves the binding unchanged. Other menu actions may share keys with gameplay actions, because they're only checked while a menu is open. An action checked outside the menus should be added to the set the same way.
- **Menu GC is accepted:** the menu code allocates (generator scripts, `eventManager.dispatchEvent()`, `scriptComponent.prepare()`), and the user keeps it that way for a simpler menu design, because players spend little time in menus. Don't rewrite menu code to remove allocations unless asked; gameplay code still must not allocate.

## Sound System (sound/)
Sound playback is managed by `soundManager` with per-type enable/disable via `settings.user`:
- **Sound Types** (defined in `common/defs.js`): `ESND_EFFECT` (1), `ESND_MUSIC` (2), `ESND_DIALOG` (3) — set from the `type` attribute in sound XML data
- **User Settings** (`utilities/settings.js` → `settings.user`): `soundEnabled` (master toggle), `soundEffectEnabled`, `soundMusicEnabled`, `soundDialogEnabled` — persisted via `localStorage.set('userSettings', settings.user)`
- Sounds only play when the master toggle AND the type-specific toggle are both enabled (see `sound/sound.js` play/resume logic)
- **Output chain** (built in the `soundManager` constructor): each sound's gain → its category's gain (`categoryGainAry[sound.type]`, passed to `Sound.init()`) → `masterGain` → `limiter` → `limiterTrim` → speakers. `soundManager.setCategoryVolume( defs.ESND_EFFECT | ESND_MUSIC | ESND_DIALOG, 0..1 )` and `setMasterVolume( 0..1 )` (with getters, capped to 0..1) multiply every sound's own volume, so fades and `defaultVolume` keep working. All start at 1 (100%). They aren't saved or shown in the settings menu yet (the user's choice for now); the on/off toggles in `settings.user` are separate. The **limiter** (a `DynamicsCompressorNode`: threshold −3 dB, hard knee, ratio 20, 3 ms attack, 100 ms release, `LIMITER_*` in `soundmanager.js`) keeps overlapping voices from clipping: three voices summing to 1.2 come out at about 0.73. The compressor adds makeup gain to everything (Web Audio spec: `(1 / gain at 0 dB)^0.6`, +1.7 dB with these values), so `limiterTrim` is computed from the same constants to take it back out; a mix below the threshold passes unchanged (measured: 0.300 in, 0.300 out). In 20 s of busy Invaders play the output peaked at 0.68 with at most 0.28 dB of limiting. Change the `LIMITER_*` values together: the trim follows them.
- **Voices:** a `Sound` plays through its `voiceAry`, one voice per play that can overlap: `maxVoices="N"` on a `<load>` (optional, a whole number of 1 or more, checked at load), default 1, so `voiceAry.length` is the count. Every play takes the same path: `play()` uses a free voice, or stops the oldest when all are busy, so with one voice playing again stops the play still going. A looping play plays alone, and any play ends a paused or looping play. Each voice keeps its own source, start time and pause state (offset, loop), and its `onended` handler (bound at load) frees it when its play ends, so `isPlaying()` turns false when a one-shot ends. `stop()`, `pause()` and `resume()` act on every voice; `isPlaying()`/`isPaused()` are true when any voice is. Each voice plays into its own gain node, then the sound's gain node, so the sound's volume and fades act on all of them. **Random pitch/volume per play:** `pitchRange="cents"` (± that many cents, 100 = a semitone; a voice's `source.playbackRate` = `2^(cents/1200)`) and `volumeRange="0..1"` (each play quieter by up to that fraction, on the voice's gain; only down, so `defaultVolume` stays the loudest) on a `<load>`, both default 0 (exactly rate 1 and gain 1), checked at load. `play()` picks them, not `startSource()`, so a resumed play keeps its pitch and volume. A voice's `startTime`/`offset` account for its rate (`offset` is seconds into the sound: `(now − startTime) × rate`), so pause/resume lands in the right place at any pitch. A pitch change also changes the play's length. A playlist's sounds use their own `maxVoices`, so `<playList>` has no attribute for it. Invaders sets `maxVoices` on its short repeated effects in `enemySound.lst` and `playerSound.lst` (shots, explosions, hits), and a random pitch (no `volumeRange`, the user's choice) on the shots (`Blaster_*`, `wreck00_gun`, `pest01_shot_*`: 50 cents) and the repeated explosions (`enemy_explosion_*`, the player-hit `EXPLOSION_*`: 100 cents). Two playlists that list the same sounds share their voices (`boss_rocket_launch` and `pest00_rocket_launch`).
- **Playlists** (`sound/playlist.js`, `<playList id playtype>` in a `.lst`): `random`/`sequential` pick one `<sound>` per play (unchanged). `together`/`inOrder` run their child **steps** as a script, so sound arrangements live in data: `together` starts every step at once, each after its own `delay`; `inOrder` starts each step after the one before it: when its one-shot sound ends, right away after a loop, a non-sound step or a line taking a channel's sound off, or `hold` ms after it started (`hold` is inOrder only). Steps that start at the same moment run in the order listed. Steps (times in ms): `<sound id group loop reset volume delay hold>` plays a sound at `volume` (its starting volume, 0..1 or `default`, the default, so a script is repeatable; `volume="0"` to fade in); `<fade id group to duration end delay hold>` fades a playing sound; `<stop id group delay hold>`; a `<sound channel>` acts on a channel (below). `reset="true"` stops the sound first, so it starts from the beginning instead of resuming where it was paused or carrying on (default `false`). **Volume changes are `<fade>` children** of a `<sound>`, never `<sound>` attributes (the user's rule, so each line reads as one sound and its volume steps): `<fade delay to duration end/>`, `delay` timed from when that line started (sorted at load), `to` 0..1 or `default`, `end` `none` (the default)/`pause`/`stop`. Nothing loops by default (every `<sound>` defaults to `loop="false"`, the user's rule): a script has to say `loop="true"`. Any sound reference (including in `random`/`sequential` lists) takes an optional `group` (default the playlist's own); it's resolved at load, so that group must be loaded first (groups loaded in the same `loadGroup()` call load in parallel), and `freeGroup()` throws while a playlist in another loaded group uses it. Unknown elements/attributes (including the old `at`/`time` fade names and `fade`/`end` on a `<sound>`) and bad values throw at load, naming the playlist. **Running:** `soundManager.play/stop/pause/resume/isPlaying/isPaused/setVolume/getVolume( group, id )` (plus `soundManager.fadeTo()`) and the `GroupPlayer` versions go to the playlist itself (`getSoundOrPlayList()`); for a pick list, all but play act on the sound it played last (they used to go through `getSound()`, which picked the next one); a script throws for the volume calls. `getSound()` throws for a script. `play()` starts delay-0 steps at once and adds the playlist to `soundManager.playListRunAry`; `soundManager.update()` advances it with the frame time (about ±16 ms, fine for delays, holds, fades and music changes; seamless music joins would need the audio clock) and drops it when every step started and it holds no sound. **Held sounds** (`PlayList.isHeld( step )`, on `step.target`, the sound the line acts on at run time): a plain `<sound>` while it plays or is paused; a sound a line put on a channel while it's still the channel's sound (and plays or is paused); a sound a line took off a channel while it has fade points left or its last fade is still running (`Sound.fadeId` tells it's the line's own fade, not one another playlist started, ex: fading it back in). Only held sounds get their fade points (a line that let go skips the rest), freeze, resume and stop with the playlist, and keep it running. Replaying a running script starts it over (sounds it started keep playing). `stop()` stops the sounds it holds. A `<sound>` whose type the player turned off (`Sound.isTypeEnabled()`) doesn't play (its `volume` is still set, so it starts there when the type is turned back on, and its channel and saved names are still updated); `<fade>` and `<stop>` steps still run, since a sound started before its type was turned off still needs them. `stopGroup( group )` stops the group's running playlists. No allocations at run time. **Pause:** `pauseLoopingSounds( group )` freezes the group's running playlists first (clock, pending steps and fade points stop; every held sound that's playing, one-shots too and in any group, pauses), and `resumeLoopingSounds()` continues them (resuming only the sounds still paused; one whose type the player turned off during the pause is stopped instead, so the playlist lets go of it rather than holding a sound that can't resume, ex: the boss alarm with effects turned off in the pause menu). A sound paused by the pause menu (`loopPaused`) or a frozen playlist (`Sound.fadeHold`) holds its fade until it resumes (`play()`/`stop()`/`resume()` clear the hold), so a fade-out with a stop can't finish during a pause. **Channels:** a channel names the one sound playing for a purpose; music is just the channel the game names `"music"` (any sound can use one, which is why there's no `<music>` step). A channel is a `Channel` (`sound/channel.js`: `sound`, the saved sounds' `memoryMap`, and `registerName()`, `remember()`, `take()` (returns a saved sound and clears the name), `clearMemory()`, `forget( snd )`). `soundManager` owns them: `channelMap` (name → `Channel`), created on first use by `getChannel( name )`, which playlists call at load and keep the reference (shared, so `boss_start` and `boss_end` see the same channel); the class is the home for future channel features (ex: per-channel volume or ducking). What needs the manager stays there (crossfades, freeing groups). Code (the game goes through these): `getChannelSound( channel )` (null when empty)/`setChannelSound( channel, snd )` (set it when the game plays the sound itself); `playOnChannel( channel, snd, ms, fromEndAction = ESND_FADE_STOP, loop = true, reset = false )` crossfades from the channel's sound to `snd` (to its `defaultVolume`) and makes it the channel's sound (type turned off: it only becomes the channel's sound, the old one's volume set to 0, where its fade-out would have left it); `clearChannelMemory( channel )` forgets a channel's saved sounds (no argument: every channel's, ex: on a restart). Names are per channel. `freeGroup()` clears the group's sounds from every channel (`Channel.forget()`). In a playlist **each `<sound channel>` line acts on exactly one sound** (the user's rule, so a line never hides a second sound's change), in one of three forms: `<sound channel id>` plays the sound and makes it the channel's sound (takes `group`, `loop`, `reset`, `volume`; not `rememberAs`); `<sound channel restoreTo="name">` does the same with the sound saved under the name, clearing the name (a paused one resumes where it was; without `volume` it keeps the volume it was left at, ex: 0 after the fade that took it off, unlike the other forms, which start at `default` so a script is repeatable; `loop` for one that has to start over, ex: stopped when the music was turned off and on; not `group` or `rememberAs`); `<sound channel [rememberAs="name"]>` with no `id` or `restoreTo` takes the channel's sound off the channel, saving it under the name first when `rememberAs` is given, and leaves the channel empty (its `<fade>` children act on that sound, ex: fade the music down without knowing what's playing; a sound that isn't playing, ex: its type is turned off, skips them but gets the volume the last one would have left it at, so a later `restoreTo` fades it in; not `group`, `loop`, `reset` or `volume`). `restoreTo`/`rememberAs` without `channel` and `id` with `restoreTo` throw at load. Lines don't crossfade by themselves: a swap is a going-out line and a coming-in line, each with its own `<fade>`. Channels and names in playlists are registered at load, so saving during play adds nothing to the maps. Nothing defaults to pausing (the user's rule: a pause menu is one game's case, and another game may not have one): `<fade end>` defaults to `none`, and `crossfade()`/`playOnChannel()` to `ESND_FADE_STOP`; a game that wants the old sound paused passes `ESND_FADE_PAUSE` (Invaders' pause menu and game over do). `crossfade()` takes null for either side (only fades the other). Example (boss battle), `boss_start` `together`: `<sound id="boss_alarm" loop="true"> <fade delay="5000" to="0" duration="2000" end="stop"/> </sound>`, `<sound channel="music" rememberAs="before_boss"> <fade to="0" duration="2000" end="pause"/> </sound>`, `<sound channel="music" group="(music)" id="LOOP_City-Showdown" loop="true" reset="true" volume="0"> <fade to="default" duration="2000"/> </sound>`; `boss_end`: `<sound channel="music"> <fade to="0" duration="2000" end="stop"/> </sound>`, `<sound channel="music" restoreTo="before_boss" loop="true"> <fade to="default" duration="2000"/> </sound>` (no `volume`: `boss_start` faded it to 0) (the alarm needs nothing there: `boss_start` keeps running until its fade point has stopped it, and lets go of City-Showdown once `boss_end` takes it off the channel). Invaders' boss music uses exactly these two (`boss_battle_start`/`boss_battle_end` in `enemySound.lst`), see its AGENTS.md "Boss music".

## Collision (collision/collisioncomponent.js)
- `checkForCollision( nodeAry, checkChildren = false )` tests the sprites of the top-level nodes in `nodeAry` and returns the first one hit (broadcasting the collision signal). With `checkChildren = true` it also recurses into each node's child nodes, so a child sprite with collision data (e.g. a shield that's a child of the player ship) can be hit. It's opt-in because it walks every child of every node on each check.
- `sweepForCollision( nodeAry, moveX, moveY, maxStep, checkChildren = false )` checks along a move in steps of at most `maxStep` (calling `checkForCollision()` at each), stopping at the first hit, and returns it like `checkForCollision()`. For fast objects that would jump past thin parts of a target between frames. It starts from the last transform's position (scripts check before this frame's transform) and the caller passes the move, because positions can jump (a strategy wrap shifts them by the map span). `offsetTransform( x, y )` shifts the transformed collision position in place until the next transform (the sweep uses it; also for checking a copy across a wrap point). Both support point and circle collision only and throw for other types. No allocations.
- Child nodes inherit the head node's `userId` (a child's own `id` attribute is ignored), so a collision callback has to tell a child hit apart by the sprite itself.
- Child sprites collide in world space: their `transPos` and collision matrix include the parent's transform.
- Every shape scales with the sprite, including a `<circle>` and every shape's broad-phase `radius`: `transform()` scales `radius` (`baseRadius`, the object's own units, squared, for every collision type) by the matrix scale (the sprite's and its parents'), every frame, only for sprites with collision enabled. So a circle radius is in the art's own pixels, like the other shapes' points. Before, circles didn't scale, and later only circles did: a polygon/rect/point sprite's broad-phase radius stayed at art size (too small on the 2× player ship, which could reject real hits; too big on the 0.7× wreck00).
- `radius` is stored **squared** (the loader squares the XML value), so compare it against squared distances. `radiusFromVisual` makes it the circle around the art: half the diagonal, squared (`size.getLengthSquared() / 4`; it used to be `/ 2`, √2 times too big). `circleToCircleCheck()` is the broad phase of the shape-vs-shape tests: fast, not exact. It compares the squared distance with `2 × (r1² + r2²)`, which is never less than `(r1 + r2)²`, so it never misses a hit and needs no sqrt (exact for equal radii, looser the more they differ). It used to compare with `r1² + r2²`, which was too tight (about 71% of the touching distance for equal circles) and missed hits near the edge. `lineToCircleCheck()` (circle vs a polygon edge or a line) measures to the closest point on the line **segment** (clamped to its ends). It used to measure to the endless line through the two points, so a circle anywhere along an edge's extension was a hit (wreck00 shots hit the player ship from about 60 px away, straight above or below its nose, once the ship's broad-phase radius was scaled). The full circle-vs-circle test uses the exact `circleToCircleCollision()` (one sqrt per radius; no circles collide with circles in Invaders). Point tests use `pointToCircleCheck()`.

## Physics (physics/)
- **Opt-in:** only a game that imports `physicsWorldManager` (`physics/physicsworldmanager.js`) bundles planck-js (about 200 KiB of the minified bundle). The manager's constructor registers `PhysicsComponent2D` with `setPhysicsComponent2D()` in `sprite/sprite.js`, which creates the component for objects with active physics data. Core modules (`sprite.js`, `objectdata2d.js`, `objectphysicsdata2d.js`) must not import planck-js or the physics component: fixture vertices are stored as `Point`s and converted to planck vectors in meters by `PhysicsComponent2D`. An object with active physics data in a game that doesn't import the manager throws a clear error. `gameTemplate` uses physics; Invaders and `gameTemplateSimple` don't.

## Wrap-Around (looping) Worlds
- `genFunc.wrapDelta( delta, span )` (utilities/genfunc.js): shortest delta to the nearest copy of a target on a looping axis, between -span/2 and span/2. `span` is the full loop length (2 × the wrap distance). Wrap-aware distance is `Math.abs( wrapDelta( x1 - x2, span ) )`.
- `camera.inViewWrapped( transPos, radius, span )` (common/camera.js): `inView()` that also tests the copies one span to either side on X. Uses a module temp point, no allocation.

## Platform SDKs (system/platform.js)
- `platform` wraps the optional game portal SDKs, detected at runtime: CrazyGames (`window.CrazyGames`: `init`, loading/gameplay start/stop, rewarded ads), YouTube Playables (`window.ytgame`: first frame/game ready, score, audio/pause/resume hooks) and GameMonetize (`window.SDK_OPTIONS` + `window.sdk`: ads).
- `hasRewardedAds()` = CrazyGames or GameMonetize, i.e. `requestRewardedAd( callbacks )` can play an ad.
- **GameMonetize** (`isGameMonetize()`: its `SDK_OPTIONS` script with a `gameId` is in `index.html`): the SDK has one call, `sdk.showBanner()` (a full-screen video ad, not a banner), and reports through `SDK_OPTIONS.onEvent`. The SDK copies `SDK_OPTIONS` when its async script loads (maybe before the bundle), so `index.html`'s `onEvent` forwards to `window.gameMonetizeOnEvent`, which the platform constructor sets.
  - It has no rewarded ad type: `requestRewardedAd()` calls `showBanner()` and reports `adFinished()` on `SDK_GAME_START` after `SDK_GAME_PAUSE` (watched or skipped, the SDK doesn't say). `adError( 'unfilled' )` when no ad plays: `window.sdk` missing (ad blocker), `SDK_GAME_START` without `SDK_GAME_PAUSE` (the SDK sends that when it plays no ad: no fill, ad error, or less than 130 s after the last ad, at least on GameMonetize's domains) or no `SDK_GAME_PAUSE` within `GAMEMONETIZE_AD_TIMEOUT` (15 s). `adError( 'error' )` on `SDK_ERROR`. Only one result per request.
  - The game must be paused and muted while any of its ads plays: `onAdPause( cb )` / `onAdResume( cb )` (called on `SDK_GAME_PAUSE`/`SDK_GAME_START`, also for ads the game didn't request; `onAdPause()` calls `cb` right away if an ad is already playing).
  - A click on the ad opens the advertiser's page and Google IMA pauses the ad (`PAUSED`). The SDK never resumes it and has no resume call, so the game was stuck on a paused ad. The platform resumes it through the SDK's IMA ads manager (`window.sdk.videoAdInstance.adsManager.resume()`, undocumented, guarded) on `visibilitychange` to visible or window `focus` (new tab or new window). `RESUMED` clears it.
  - On `localhost`/`127.0.0.1` the SDK plays Google's sample test ads (8 s "Linear Inline"), so the whole flow can be tested locally.
- Every method checks for its SDK and does nothing when it isn't there, so games call them unconditionally instead of writing `typeof window.X` checks. Wait for `platform.init()` before the other calls.
- `isCrazyGames()` is a flag set by `init()`: true only when the SDK script is loaded **and** `SDK.environment` isn't `disabled`. On any domain other than CrazyGames or localhost the SDK inits fine but reports `disabled`, and every call throws `sdkDisabled`, so the game runs as a plain browser game there (`window.localStorage` saves, no ads) even with the script tag in. It's false before `init()` finishes. Test the disabled path by serving on another loopback address, e.g. `http.server --bind 127.0.0.2` (its `init()` takes several seconds there).
- **Sitelock** (CrazyGames' recommendation against copies of the game on other sites): only when the CrazyGames SDK script is loaded, `init()` checks `isCrazyGamesHost()` (`crazygames.com`, `*.crazygames.com`, which also covers their iOS/Android apps, `localhost`, `127.0.0.1`) before the SDK init. On any other host it replaces the page with "Available only on CrazyGames" and rejects, so the game's `platform.init().then()` never runs. Without the SDK script (local dev, YouTube, other hosting) there's no lock. The lock blocks the hosts where the SDK would be `disabled`, so the `isCrazyGames()` environment check above is now only a fallback (it matters if the lock is removed or the SDK's host rules change). Test with `--bind 127.0.0.2` (locked) and DevTools request blocking of the SDK URL (not locked).
- Saves: `platform.loadData( key )`/`saveData( key, data )`/`clearData()` pick the store: YouTube Playables save data (loaded in `init()`), the CrazyGames Data Module, or the browser's `window.localStorage`. The library `localStorage` (utilities/localstorage.js) goes through them, so call its `init()` after `platform.init()`.
- Add new portal calls here rather than in game code.
- Portal mute (CrazyGames `muteAudio` via `isAudioMuted()`/`onAudioMutedChange()`, YouTube `onAudioEnabledChange()`): pass it to `soundManager.setPlatformMuted( muted )`, not `suspendAllSounds()`/`resumeAllSounds()`. While set, `resumeAllSounds()` does nothing, so the window focus handler (`eventManager` resumes the audio context when the page becomes visible) can't override the mute.

## Asset Caching (utilities/genfunc.js)
- Every runtime download goes through `genFunc.downloadFile()` (XML, text/shaders, JSON, binary/sounds, images), which adds `?cache_buster=<value>`. The value is the `version` of the game's script tag in `index.html` (`bundle.js?version=1.0.2`), read from `document.currentScript` when the bundle first runs, so browsers and portal servers cache the files between visits and download them all again when the version is bumped. Bump the version whenever the bundle **or any asset** changes. Without a `version` parameter it's a random number per page load (never cached).
- Files imported into the bundle (raw-loader `.lst`/`.loader`, JSON settings) come with `bundle.js` itself.

## GC Optimization Caveats
- **Do NOT reuse arrays in async/Promise contexts**: Instance variables for promise collection (e.g., `this._promiseAry`) cause race conditions when multiple loads occur concurrently. Use local variables for promise arrays.
- **Avoid `findIndex` with closures**: Use `genFunc.indexOf()` instead of `Array.findIndex((obj) => ...)` to avoid closure creation per call.

## Tools (../tools/)
Python scripts shared by all the games. Run them from the game folder (`python3 ../tools/<script>`); each game's `.vscode/tasks.json` has a task for each, except the font generator (it needs a font file and size).
- `generate_bitmap_font.py <font.ttf> <size> <output> [--chars 32-123,125-126] [--padding 1,0,0,1] [--spacing 1,1] [--outline 0] [--width 0]`: makes `<output>.fnt` (BMFont XML) and `<output>.png` from a TrueType/OpenType font, in the format `fontManager` loads. `size` is the line height in pixels like BMFont's (`lineHeight` = size), and metrics come out within a pixel of the existing BMFont files. Glyphs are white with coverage in alpha, shelf packed with `--spacing` transparent pixels between rects (default 1). The default padding matches the existing fonts; the engine reads only single-digit padding and adds the left/up values to the advance and line height. The default characters skip `|` (the line break). `--outline N` makes an outline font like the BMFont ones (`outline="N"`, `alphaChnl="1"`, color channels `0`): white glyph and black outline in the color channels, glyph grown N pixels in alpha, so the sprite color tints only the glyph. Each rect grows by N per side and the offsets shift by −N; advances don't change. Width 0 picks the smallest of 256, 512, … that keeps the texture no taller than wide. Add the new font to the game's `fontList.json`. Needs ImageMagick (`magick`); the font tables are read with the standard library.
- `generate_spritesheet_from_lst.py <source.lst> [out.lst] [out.png] [out.xml] [width]` (task **"Generate Sprite Sheet"**): packs the PNG textures of a source object data list into one sprite sheet and writes the sheet PNG, its glyph rect XML and a generated object data list that uses them. Edit only the source `.lst` and regenerate; never hand-edit the outputs. Load the generated `.lst` in `dataListTable.json` (not the source) for the sheet to be used. Width `0` searches for the smallest sheet. Only `.png` textures are packed (objects with other textures, like a `.jpg`, are copied as is), and it fails when the list has none. Needs ImageMagick (`magick`) on PATH. A GIMP sRGB profile dropped in `tools/profiles/` overrides the system one.
- `zip_game.py [zip_file] [--game-dir DIR] [--list-unused]` (task **"Zip Game"**, which runs "Make Production" first): zips the game folder (default: the current one) into `<Folder>.zip` with `index.html`, `bundle.js`, `favicon.ico` and only the data files the game loads. It follows every `data/...` path from `bundle.js` (which holds the imported JSON tables, `.lst`, `.loader`) through the data files (XML comments skipped; an extensionless path like a font name adds `name.*`). A file whose name is only built in JS code (other than fonts) would be missed. Bump the `bundle.js` version in `index.html` for every upload.

## External Dependencies
- **planck-js**: Box2D physics port
- **Web Audio API**: Sound system
- **WebGL2/WebGL**: Rendering context
