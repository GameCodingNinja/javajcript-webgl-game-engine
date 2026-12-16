# Scroll box: snap to rows on the mouse wheel

Make the scroll box's mouse wheel move the list one whole row per notch, so the buttons snap into place like
the SoftwareRenderingEngine version (`library/gui/uiscrollbox.cpp`, `CUIScrollBox::onWheel`). Dragging the
scroll bar, with a mouse or with one finger on a trackpad, keeps today's smooth scrolling.

## How the C++ version does it

- Each wheel notch moves the list exactly one row (`wheel.y × controlHeight`), clamped to the ends. The
  position stays a whole number of rows, so the buttons land in place.
- It only scrolls when the mouse is over the box (`isPointInControl`).
- It ignores the wheel while a keyboard or page scroll is running (`m_scrollVector != 0`).

## What ours does now

`library/gui/uiscrollbox.js`, `onWheel()`:

- Moves `deltaY × 0.5` pixels. A Chrome mouse notch is about 100 px, so one notch moves 50 px, which isn't a
  whole row, and buttons are left cut off at the mask edge.
- Scrolls wherever the mouse is.
- Can interrupt a keyboard scroll in progress.

## Changes

1. **One row per wheel event.** Each wheel event moves the list one row (`controlHeight`) in the direction of
   `deltaY`, clamped to `0..maxMoveAmount`. If the list is between rows (after a scroll bar drag), it moves to
   the next row in that direction instead, so it always ends on a row. Then, as now, it deactivates the rows
   in view, moves the slider, sets the start and end positions and repositions the rows.
2. **Only over the box.** `eventManager.onWheel()` runs `filterMousePos()` on wheel events, as it does for the
   other mouse events, so the box can test `isPointInControl( event.gameAdjustedMouseX,
   event.gameAdjustedMouseY )`.
3. **Not during a scroll.** The wheel does nothing while `scrollVector` is set (a keyboard or page scroll is
   running).
4. **Dragging the scroll bar: unchanged.** It already scrolls smoothly: `onMouseMove()` sets the list to the
   slider's value while the slider is held, and nothing snaps it afterwards.

Two-finger trackpad scrolling isn't supported: the browser sends it as many small wheel events, so it would
step through the list quickly. Trackpad users drag the scroll bar.

## Checks

- Build Invaders and both templates; ESLint the changed files.
- Headless Chrome, Invaders' Key Bindings menu (the scroll box): send mouse wheel events over the box. Check
  that each one moves exactly one row, that it lands on a row after a scroll bar drag left it between rows,
  that it stops at both ends, and that the wheel does nothing with the mouse outside the box. Check that a
  scroll bar drag still moves smoothly. Screenshot the menu after scrolling.
- Update the library AGENTS.md menu notes with the wheel behavior.

## Result (done)

- The mouse wheel now moves the scroll box one row per notch, and the rows land in place. Dragging the scroll
  bar still scrolls smoothly.
- Tested in Invaders' Key Bindings menu (rows 50 px, 250 px of scrolling): each notch moved exactly 50 px,
  scrolling stopped at the top and bottom, the wheel did nothing with the mouse outside the box, and a list
  left between rows (at 73 px) moved to 100 px going down and to 50 px going up. Screenshots at the top and
  bottom showed no row cut off. No errors in the console.
- Invaders and both templates build, and ESLint passes. The templates weren't run in a browser.
- The library AGENTS.md menu notes describe the wheel behavior.
