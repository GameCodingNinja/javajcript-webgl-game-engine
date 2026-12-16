# Enemy ship style guide

How to generate new enemy ship art for Invaders. **The reference ship is `data/textures/enemyShip/tmp_boss01_1.png`**: every new enemy should look like it belongs in the same fleet. Use this guide when asking the painter tool (or an artist) for a new enemy, boss or variant.

![Reference ship](data/textures/enemyShip/tmp_boss01_1.png)

## The look in one line

A crisp 2D game sprite: cel-shaded with a pixel-art feel, a dark navy outline around every shape, hard-edged shading bands, steel blue-gray armor over deep blue wings, and a few small glowing cyan and red accents.

## Rendering rules (from tmp_boss01_1)

- Draw a dark navy (`#080E2F`) outline around every part, not only the silhouette. The outlines are what make the parts readable at game size.
- Shade in hard bands, three or four tones per material. Light comes from the top: the upper face of each plate is light (`#A8B1CA`), the side mid (`#5B6897`), the underside dark (`#44466D`). Avoid soft gradients, photoreal rendering, blur, bloom and lens effects.
- Build the armor from long angular plates layered over each other, with a bright highlight line on the top edge of each plate and panel lines between them.
- The wings are deep blue membranes stretched between metal ribs, shaded with straight streaks along the ribs.
- Make every ship left/right symmetrical. Shapes are aggressive and swept: a pointed central spine, blades sweeping back, curved blade tips, spikes and fins.
- Small pods or turrets (like its four engine pods) are rounded metal capsules with one red light at the front.
- Draw only the ship. No text, ground shadow, background, engine trails or explosions (the game adds those).
- The background must be transparent.

## Palette

Measured from `tmp_boss01_1.png` (transparent pixels left out):

| Role | Colors | Share of the ship |
|------|--------|-------------------|
| Outline and deepest shadow | `#080E2F`, `#0B081E` | |
| Wing membranes | `#16275C` (shadow), `#033195` (mid), `#2254B6` (lit) | about 60% with the outline and shadows |
| Steel armor | `#44466D` (dark), `#5B6897` (mid), `#A8B1CA` (highlight) | about 35% |
| Energy glow | cyan `#53A7D0` with a near-white core, on a darker blue rim | about 2–3% |
| Lights | red `#C34338` with an orange-yellow core | about 1% |

How the colors are used:

- The hull is two materials: cool steel armor and deep blue membranes. Nothing else covers large areas.
- Glows are thin slivers along the plate seams and one strip on the spine. They're accents: keep them under about 5% of the ship.
- Red is only on the small tip lights (pod fronts and blade tips). It's the "danger" color, so use it sparingly.
- **Variants:** a new enemy keeps the same rendering and the same steel armor, and changes the membrane and glow colors (for example purple membranes with magenta glows), so the player can tell enemies apart while the fleet still matches. Keep the hull mostly dark metal. A ship recolored all red (`tmp_boss01_2.png`) was too much red. Dark gunmetal with red membranes and glows (`tmp_boss01_3.png`) works as a darker, angrier variant.
- An "angry" animation frame (like `pest01-1.png`) keeps the hull and only brightens or swaps the glows.

## Orientation and size

- **Bosses and big top-down ships** (like tmp_boss01, boss00, wreck00): seen from the front/top, nose up, symmetrical left to right.
- **Free-flying enemies that turn to face their heading** (pest00, pest01, mini_boss_01): the nose points **right (+X)**. The game rotates the sprite with `Math.atan2( dy, dx )`.
- Draw at a higher resolution than needed and size it with the strategy node's `<scale>` in `enemy.strategy`, not by redrawing. Current source sizes and scales:

| Ship | Source px | Scale | On screen |
|------|-----------|-------|-----------|
| wreck00 | 72×88 | 0.70 | about 50 px wide |
| pest00 | 150×175 | 0.35 | about 52 px |
| pest01 | 150×107 | 0.25 | about 37 px |
| mini_boss_01 | 130×88 | 0.50 | about 65 px |
| mini_boss_00 | 163×522 | 1.08 | about 176×564 px |
| boss00 | 668×400 | 1.00 | 668 px |
| tmp_boss01_1 | 668×292 | (not in the game yet) | |

The screen is 1280 px wide. A boss source is 668 px wide; small enemies are about 150 px wide. Small enemies need simpler shapes and thicker relative outlines, because the plates and panel lines disappear when scaled to 40–60 px.

## Generating with the painter tool

1. Pass up to three references: the rough or placeholder art first (for shape) if there is one, then `tmp_boss01_1.png` (for style and palette), then the closest existing enemy in size or role.
2. Set `background: "transparent"`.
3. In the prompt, say what to keep from the shape reference, that the style and palette come from `tmp_boss01_1.png`, and which colors change for this enemy (membranes and glows).
4. For a color variant, pass the generated image again and say "keep the exact same shape, outlines and shading, change only the colors".

Prompt template:

```text
Draw <a new enemy ship: short description of its shape and parts | the spaceship in image 1, keeping its silhouette, proportions and layout> in the exact art style and palette of image 2.

Style: 2D game sprite, crisp cel-shaded pixel-art look, dark navy outline on every shape, hard-edged shading bands lit from the top (no soft photoreal rendering, no blur), long angular steel blue-gray armor plates with a bright highlight on each top edge and panel lines, deep <blue> wing membranes stretched between metal ribs, thin glowing <cyan> energy slivers along the plate seams, small glowing red lights on pod fronts and blade tips. Mostly steel armor and membranes; glows and red lights are small accents.

<Orientation: nose up, seen from the top/front | nose pointing right>. Symmetrical. Isolated sprite, no text, no ground shadow, centered with small padding, on a transparent background.
```

## Post-processing

The painter returns a large PNG (about 1900 px wide). Download it with `amp files get`, then clear the faint background haze, trim and resize in one step:

```bash
magick raw.png -channel A -fx 'a<0.03?0:a' +channel -trim +repage -resize 668x -strip PNG32:out.png
```

Use `-resize 668x` for a boss and about `150x` for a small enemy. Then check the result over dark and light backgrounds for halos, fringes or leftover haze:

```bash
magick out.png -background '#202020' -flatten check_dark.png
magick out.png -background '#e0e0e0' -flatten check_light.png
```

## Naming

- Name files after the enemy (`boss01.png`, `pest02.png`, `wreck01_0.png`), following AGENTS.md "Enemy categories".
- Number each new attempt instead of overwriting the last one: `tmp_boss01_1.png`, `tmp_boss01_2.png`, ... Keep the `tmp_` prefix until one is picked.
- Animation frames use `_0`, `_1` or `-0`, `-1` so `level1DataList.lst` can load them with `count` and `${NUM}`.

## Putting it in the game

Add the picked art to the source `data/objects/2d/objectDataList/level1DataList.lst` and run the "Generate Sprite Sheet" task (see AGENTS.md "Sprite Sheet Generation"). Once one is picked, rename it without `tmp_` and delete the other attempts from `data/`, since `data/` holds only files the game uses. Then point this guide's reference at the new file name.
