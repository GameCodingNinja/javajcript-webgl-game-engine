
//
//  FILE NAME: eventmanager.js
//  DESC:      event manager class singleton
//

"use strict";
import { Point } from '../common/point';
import { GenericEvent } from '../common/genericevent';
import { Gamepad } from '../common/gamepad';
import { actionManager } from '../managers/actionmanager';
import { settings } from '../utilities/settings';
import { device } from '../system/device';
import { isMobile } from '../system/device';
import { menuManager } from '../gui/menumanager';
import { cameraManager } from '../managers/cameramanager';
import * as gamepadevent from '../common/gamepadevent';
import { TouchEvent } from '../common/touchevent';
import * as touchevent from '../common/touchevent';
import * as genFunc from '../utilities/genfunc';
import { EME_USER_FOCUS_LOST, EME_USER_FOCUS_GAINED } from '../gui/menudefs';
import { soundManager } from '../sound/soundmanager';

const MAX_GAMEPAD_EVENT_QUEUE = 50;
const MAX_TOUCH_POOL = 5;
const MAX_TOUCH_EVENT_QUEUE = 20;

// A failed pointer lock request needs no handling (see lockGameplayMouse())
function ignorePointerLockError() {}

class EventManager
{
    constructor()
    {
        this.canvas = document.getElementById('game-surface');
        this.queue = [];
        this.touchPool = null;
        this.touchEventQueue = null;

        // The fullscreen toggle is checked on every key up (onKeyUp), so its key can't be shared with any other action
        actionManager.exclusiveActionSet.add( 'fullscreen_toggle' );
        
        // Init with the most common events

        // Event handlers
        this.canvas.addEventListener( 'mousedown', this.onMouseDown.bind(this) );
        this.canvas.addEventListener( 'mouseup', this.onMouseUp.bind(this) );
        this.canvas.addEventListener( 'mousemove', this.onMouseMove.bind(this) );
        //document.addEventListener( 'scroll', this.onScroll.bind(this) );
        
        // Using document for key listener because canvas needs the focus before
        // it will trap key events. There's no good solution for force the focus
        // onto the canvas
        document.addEventListener( 'keydown', this.onKeyDown.bind(this) );
        document.addEventListener( 'keyup', this.onKeyUp.bind(this) );
        
        //this.canvas.addEventListener('keydown', this.onKeyDown.bind(this) );
        //this.canvas.addEventListener('keyup', this.onKeyUp.bind(this) );

        // Gamepad event handlers
        window.addEventListener( "gamepadconnected", this.onGamepadconnected.bind(this) );
        window.addEventListener( "gamepaddisconnected", this.onGamepadDisconnected.bind(this) );

        // Resize even handler
        window.addEventListener( 'resize', this.onResize.bind(this) );

        // Wheel even handler
        window.addEventListener( 'wheel', this.onWheel.bind(this) );

        document.addEventListener('fullscreenchange', this.onFullScreenChange.bind(this) );
        document.addEventListener("visibilitychange", this.onVisibilityChange.bind(this) );

        // An uncaught exception gives the mouse back (see onUncaughtError)
        window.addEventListener( 'error', this.onUncaughtError.bind(this) );
        
        // Mouse move relative offset data types
        this.mouseAbsolutePos = new Point;
        this.mouseRelativePos = new Point;
        
        //this.mouseOffset = new Point();

        // Dictionary for holding all the gamepads
        this.gamePadList = [];

        // fullscreen change flag
        this.fullscreenChange = false;

        // Track focus state to avoid duplicate events
        this.hasFocus = true;

        // Reuable Gamepad event ques
        this.gamePadEventIndex = 0;
        this.gamePadEventQueue = [];
        for( let i = 0; i < MAX_GAMEPAD_EVENT_QUEUE; ++i )
            this.gamePadEventQueue.push( new gamepadevent.GamepadEvent() );

        this.gamepadDeadZone = gamepadevent.ANALOG_STICK_MSG_MAX;

        // For Mobile: Optional game-specific callback for left-side per-frame touch processing
        this.leftTouchCallback = null;

        // For Mobile: Optional game-specific callback for left-side touch end
        this.leftTouchEndCallback = null;

        // For Mobile: Optional game-specific callback for right-side touch end
        this.rightTouchEndCallback = null;

        // For Mobile: Optional game-specific callback for right-side per-frame touch processing
        this.rightTouchCallback = null;

        // For Mobile: Optional game-specific callback for whole-screen touch end (bypasses d-pad/side split)
        this.touchEndCallback = null;

        // For Mobile: Identifier of the single touch captured for menu interaction
        // (-1 = none). While captured, that touch is routed into the menu system
        // as synthetic mouse events instead of the gameplay touch path.
        this.menuTouchId = -1;
        this.menuTouchLastX = 0;
        this.menuTouchLastY = 0;

        // For Mobile: When true, swap which physical screen half is the 'left'
        // (movement/d-pad) vs 'right' (action) side, for left-handed players.
        this.leftHandedTouch = false;

        // Gameplay mouse (see setGameplayMouse()). Desktop only: mobile has no cursor.
        this.gameplayMouse = false;
        this.allowGameplayMouse = !isMobile();
        document.addEventListener( 'pointerlockchange', this.onPointerLockChange.bind(this) );
    }

    //
    //  DESC: Set by the game every frame: true while the game is being played (no menu up).
    //        During gameplay the cursor is hidden over the canvas and a click on the canvas locks
    //        the mouse to it (Pointer Lock), so mouse players can't click outside the game.
    //        Only a click locks it, so keyboard and gamepad players never get the browser's lock banner.
    //        Leaving gameplay shows the cursor and releases the lock. If the browser releases the lock
    //        during gameplay (Escape, switching windows), EME_USER_FOCUS_LOST is dispatched so the game pauses.
    //
    setGameplayMouse( gameplay )
    {
        if( gameplay !== this.gameplayMouse && this.allowGameplayMouse )
        {
            this.gameplayMouse = gameplay;
            this.canvas.style.cursor = gameplay ? 'none' : '';

            if( !gameplay && document.pointerLockElement === this.canvas )
                document.exitPointerLock();
        }
    }

    //
    //  DESC: An uncaught exception (it stops the game loop when it's thrown there): give the mouse back,
    //        so the player isn't left with a hidden or locked cursor. If the game loop is still running,
    //        its next setGameplayMouse( true ) hides the cursor again.
    //
    onUncaughtError()
    {
        this.setGameplayMouse( false );
    }

    //
    //  DESC: Lock the mouse to the canvas during gameplay (called on a mouse down on the canvas)
    //
    lockGameplayMouse()
    {
        if( this.gameplayMouse && document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock )
        {
            // Fails when not allowed (ex: a portal iframe without pointer lock, or right after the
            // player pressed Escape). Nothing to do: the next click tries again.
            this._lockPromise = this.canvas.requestPointerLock();
            if( this._lockPromise )
                this._lockPromise.catch( ignorePointerLockError );
        }
    }

    //
    //  DESC: Handle pointerlockchange events
    //
    onPointerLockChange()
    {
        // The browser released the lock during gameplay (Escape, switching windows): pause like a focus loss.
        // A release by setGameplayMouse( false ) clears gameplayMouse first, so it doesn't get here.
        if( this.gameplayMouse && document.pointerLockElement !== this.canvas )
            this.dispatchEvent( EME_USER_FOCUS_LOST );

        // A lock requested during gameplay that arrived after it ended (the request is async, ex: a click
        // and a menu opening in the same frames): release it, or the mouse stays locked in the menu
        else if( !this.gameplayMouse && document.pointerLockElement === this.canvas )
            document.exitPointerLock();
    }

    //
    //  DESC: Post init due to the need for settings.js
    //
    initTouchEventListeners()
    {
        if( isMobile() && settings.allowTouch )
        {
            this.canvas.addEventListener( 'touchstart',  this.onTouchStart.bind(this),  { passive: false } );
            this.canvas.addEventListener( 'touchmove',   this.onTouchMove.bind(this),   { passive: false } );
            this.canvas.addEventListener( 'touchend',    this.onTouchEnd.bind(this),    { passive: false } );
            this.canvas.addEventListener( 'touchcancel', this.onTouchEnd.bind(this),    { passive: false } );

            // Pre-allocated touch pool for mobile input
            this.touchPool = [];
            for( let i = 0; i < MAX_TOUCH_POOL; ++i )
                this.touchPool.push({ id: -1, startX: 0, startY: 0, currentX: 0, currentY: 0, startTime: 0, side: '',
                    dpadLeft: false, dpadRight: false, dpadUp: false, dpadDown: false });

            // Reusable touch event queue
            this.touchEventIndex = 0;
            this.touchEventQueue = [];
            for( let i = 0; i < MAX_TOUCH_EVENT_QUEUE; ++i )
                this.touchEventQueue.push( new TouchEvent() );
        }
    }
    
    //
    //  DESC: Poll events that have been queued up
    //
    pollEvent()
    {
        if( this.queue.length )
            return genFunc.removeAt(this.queue, 0);
        
        return null;
    }
    
    //
    //  DESC: Add an event to the event queue
    //
    dispatchEvent( type, ...args )
    {
        this.queue.push( new GenericEvent( type, args ) );
    }
    
    //
    //  DESC: Handle onScroll events
    //
    /*onScroll( event )
    {
        this.mouseOffset.setXYZ(settings
            document.documentElement.scrollLeft - this.canvas.offsetLeft,
            document.documentElement.scrollTop - this.canvas.offsetTop );
    }*/
    
    //
    //  DESC: Handle onMouseDown events
    //
    onMouseDown( event )
    {
        this.lockGameplayMouse();

        // Filter the mouse position and add a new membe to the event
        this.filterMousePos( event );

        // Add to the event queue
        this.queue.push( event );
        
        //console.log( event.type + ', ' + event.button );
    }
    
    //
    //  DESC: Handle onMouseUp events
    //
    onMouseUp( event )
    {
        // Filter the mouse position and add a new membe to the event
        this.filterMousePos( event );

        // Add to the event queue
        this.queue.push( event );

        //console.log( event.type + ', ' + event.button );
    }
    
    //
    //  DESC: Handle onMouseMove events
    //
    onMouseMove( event )
    {
        // Filter the mouse position and add a new membe to the event
        this.filterMousePos( event );

        // Add to the event queue
        this.queue.push( event );

        //console.log(`Mouse move - ClientX: ${event.clientX}, ClientY: ${event.clientY}, OffsetX: ${event.offsetX}, OffsetY: ${event.offsetY}, RelX: ${event.movementX}, RelY: ${event.movementY}`);
        //console.log(`Canvas Offset: ${this.canvas.offsetLeft} x ${this.canvas.offsetTop}`);
        //console.log(`Document Offset: ${document.documentElement.scrollLeft} x ${document.documentElement.scrollTop}`);
        //console.log(`Move; RelX: ${this.mouseMoveRelX} RelY ${this.mouseMoveRelY}; AbsX: ${this.lastMouseMoveX} absY ${this.lastMouseMoveY}`);
    }

    //
    //  DESC: Resize the canvas for a new window size and, when the display size changed,
    //        update the menus and cameras that depend on it
    //
    handleResolutionChange( width, height, fullscreenChange )
    {
        if( device.handleResolutionChange( width, height, fullscreenChange ) )
        {
            menuManager.resetTransform();
            menuManager.resetDynamicOffset();
            cameraManager.rebuild();
        }
    }

    //
    //  DESC: Handle a fullscreen change
    //
    onFullScreenChange()
    {
        console.log('onFullScreenChange');
        if (document.fullscreenElement)
        {
            this.fullscreenChange = true;
            this.handleResolutionChange( window.innerWidth, window.innerHeight, this.fullscreenChange );
        }
        else
        {
            this.handleResolutionChange( settings.lastDisplayRes.w, settings.lastDisplayRes.h, this.fullscreenChange );
            this.fullscreenChange = false;
        }
    }
    
    //
    //  DESC: Handle onKeyDown events
    //
    onKeyDown( event )
    {
        if( event.repeat === false )
        {
            this.queue.push( event );

            //console.log( event.type + ', ' + event.key + ', ' + event.keyCode + ', ' + event.code );
        }
    }
    
    //
    //  DESC: Handle onKeyUp events
    //
    onKeyUp( event )
    {
        this.queue.push( event );

        // Check for fullscreen toggle
        if( actionManager.wasAction( event, 'fullscreen_toggle' ) )
        {
            //console.log('onKeyDown');
            // The whole page goes fullscreen, not the canvas, so page overlays such as portal ads stay visible
            // (iPhone Safari has no requestFullscreen; a refused request, ex: a portal iframe without fullscreen, is ignored)
            if (!document.fullscreenElement)
            {
                if (document.documentElement.requestFullscreen)
                    document.documentElement.requestFullscreen().catch(() => {});
            }

            else if (document.exitFullscreen)
                document.exitFullscreen();
        }

        //console.log( event.type + ', ' + event.key + ', ' + event.keyCode + ', ' + event.code );
    }

    //
    //  DESC: onWheel even handler
    //
    onWheel( event )
    {
        // The game position of the mouse, so a scroll box only scrolls with the mouse over it.
        // Only over the canvas: offsetX/Y are relative to the element under the mouse.
        if( event.target === this.canvas )
            this.filterMousePos( event );

        // Add to the event queue
        this.queue.push( event );
    }

    //
    //  DESC: Handle the window resize event
    //
    onResize( event )
    {
        // Don't handle resize during a fullscreen
        if( !event.target.document.fullscreen && !this.fullscreenChange &&
            !settings.displayRes.isEqual( window.innerWidth, window.innerHeight ) )
        {
            console.log( "onResize handled" );
            this.handleResolutionChange( window.innerWidth, window.innerHeight, false );
            settings.lastDisplayRes.copy( settings.displayRes );
        }
    }

    //
    //  DESC: Handle onGamepadconnected events
    //
    onGamepadconnected( event )
    {
        if( settings.allowGamepad )
        {
            actionManager.initGamepadMapping( event.gamepad );
            this.gamePadList[event.gamepad.index] = new Gamepad( event.gamepad );
            this.queue.push( event );
            console.debug(`Gamepad connected: Index ${event.gamepad.index}; Id: ${event.gamepad.id}; Button Count: ${event.gamepad.buttons.length}; Axes: ${event.gamepad.axes.length}`);
        }
    }

    //
    //  DESC: Handle onGamepadDisconnected events
    //
    onGamepadDisconnected( event )
    {
        if( settings.allowGamepad )
        {
            this.releaseGamepad( event.gamepad );
            delete this.gamePadList[event.gamepad.index];
            this.queue.push( event );
            console.debug(`Gamepad disconnected: Index ${event.gamepad.index}; Id: ${event.gamepad.id}`);
        }
    }

    //
    //  DESC: Handle onVisibilityChange events
    //
    onVisibilityChange()
    {
        if( document.hidden )
            this._dispatchFocusLost();
        else
            this._dispatchFocusGained();
    }

    //
    //  DESC: Suspend all sounds and dispatch focus lost event (deduped)
    //
    _dispatchFocusLost()
    {
        if( this.hasFocus )
        {
            this.hasFocus = false;
            soundManager.suspendAllSounds();
            this.dispatchEvent( EME_USER_FOCUS_LOST );
        }
    }

    //
    //  DESC: Resume all sounds and dispatch focus gained event (deduped)
    //
    _dispatchFocusGained()
    {
        if( !this.hasFocus )
        {
            this.hasFocus = true;
            soundManager.resumeAllSounds();
            this.dispatchEvent( EME_USER_FOCUS_GAINED );
        }
    }

    //
    //  DESC: Filter the mouse position and add a new member to the event
    //
    filterMousePos( event )
    {
        this._applyGameAdjustedPointerData( event, event.offsetX, event.offsetY, event.movementX, event.movementY );
    }

    //
    //  DESC: Compute the game-adjusted pointer data (position, movement, pixel
    //        ratio) and attach it to the event. Shared by real mouse events and
    //        synthetic touch-driven mouse events (which supply absolute position
    //        and a caller-computed movement delta).
    //
    _applyGameAdjustedPointerData( event, x, y, movementX, movementY )
    {
        let pixelRatio = window.devicePixelRatio;

        if( document.fullscreenElement )
        {
            // Scale mouse coordinates from CSS display size into logical (displayRes)
            // space. Use displayRes (not canvas.width) since the backing store is
            // scaled by the device pixel ratio.
            let scaleX = settings.displayRes.w / device.canvas.clientWidth;
            let scaleY = settings.displayRes.h / device.canvas.clientHeight;
            x = Math.trunc(x * scaleX);
            y = Math.trunc(y * scaleY);
            movementX = movementX * scaleX;
            movementY = movementY * scaleY;

            // Since it's needed for fullscreen, nullify it for anyone else using it
            pixelRatio = 1.0; 
        }

        // Create a new event member to hold game custom values
        event.gameAdjustedMouseX = x;
        event.gameAdjustedMouseY = y;
        event.gameAdjustedMovementX = movementX;
        event.gameAdjustedMovementY = movementY;
        event.gameAdjustedPixelRatio = pixelRatio;
        this.mouseRelativePos.setXYZ( movementX, movementY );
        this.mouseAbsolutePos.setXYZ( x, y );
    }

    //
    //  DESC: Handle gamepad
    //
    handleGamepad()
    {
        this._gamepads = navigator.getGamepads();
        if( this._gamepads )
        {
            this.gamepadDeadZone = gamepadevent.ANALOG_STICK_MSG_MAX + settings.user.stickDeadZone;

            for ( let each = 0; each < this._gamepads.length; ++each )
            {
                this._gp = this._gamepads[each];

                if( !this._gp || !this._gp.connected )
                    continue;

                this._lastGp = this.gamePadList[each];

                if( this._lastGp )
                {
                    // Create Up/DOWN events for the buttons
                    for( let i = 0; i < this._gp.buttons.length; ++i)
                    {
                        if(!this._lastGp.pressed[i] && this._gp.buttons[i].pressed)
                            this.queueGamepadEvent(gamepadevent.GAMEPAD_BUTTON_DOWN, i);
                        
                        else if(this._lastGp.pressed[i] && !this._gp.buttons[i].pressed)
                            this.queueGamepadEvent(gamepadevent.GAMEPAD_BUTTON_UP, i);
                    }

                    // Process each stick axis direction independently (allows diagonal input)
                    this.processStickAxis(
                        gamepadevent.GAMEPAD_AXIS_LEFT_Y, -1,
                        gamepadevent.GAMEPAD_BUTTON_L_STICK_UP);
                        
                    this.processStickAxis(
                        gamepadevent.GAMEPAD_AXIS_LEFT_Y, 1,
                        gamepadevent.GAMEPAD_BUTTON_L_STICK_DOWN);
                        
                    this.processStickAxis(
                        gamepadevent.GAMEPAD_AXIS_LEFT_X, -1,
                        gamepadevent.GAMEPAD_BUTTON_L_STICK_LEFT);
                        
                    this.processStickAxis(
                        gamepadevent.GAMEPAD_AXIS_LEFT_X, 1,
                        gamepadevent.GAMEPAD_BUTTON_L_STICK_RIGHT);

                    this._lastGp.gamepad = this._gp;
                }
            }
        }
    }

    //
    //  DESC: Process a single stick axis direction for threshold crossing
    //
    processStickAxis( axisIndex, direction, buttonId )
    {
        let lastPast = this.isStickPast( this._lastGp.axes[axisIndex], direction );
        let nowPast = this.isStickPast( this._gp.axes[axisIndex], direction );

        if( !lastPast && nowPast )
            this.queueGamepadEvent(gamepadevent.GAMEPAD_BUTTON_DOWN, buttonId);
        
        else if( lastPast && !nowPast )
            this.queueGamepadEvent(gamepadevent.GAMEPAD_BUTTON_UP, buttonId);
    }

    //
    //  DESC: Is a stick axis value past the dead zone in this direction (-1 or 1)?
    //
    isStickPast( value, direction )
    {
        return direction > 0 ? value > this.gamepadDeadZone : value < -this.gamepadDeadZone;
    }

    //
    //  DESC: Queue an up event for every button and left stick direction a disconnected gamepad
    //        still had down, so nothing stays held (ex: the ship kept flying)
    //
    releaseGamepad( gp )
    {
        this._lastGp = this.gamePadList[gp.index];

        if( this._lastGp )
        {
            this._gp = gp;

            for( let i = 0; i < this._lastGp.pressed.length; ++i )
            {
                if( this._lastGp.pressed[i] )
                    this.queueGamepadEvent( gamepadevent.GAMEPAD_BUTTON_UP, i );
            }

            this.releaseStickAxis( gamepadevent.GAMEPAD_AXIS_LEFT_Y, -1, gamepadevent.GAMEPAD_BUTTON_L_STICK_UP );
            this.releaseStickAxis( gamepadevent.GAMEPAD_AXIS_LEFT_Y, 1, gamepadevent.GAMEPAD_BUTTON_L_STICK_DOWN );
            this.releaseStickAxis( gamepadevent.GAMEPAD_AXIS_LEFT_X, -1, gamepadevent.GAMEPAD_BUTTON_L_STICK_LEFT );
            this.releaseStickAxis( gamepadevent.GAMEPAD_AXIS_LEFT_X, 1, gamepadevent.GAMEPAD_BUTTON_L_STICK_RIGHT );
        }
    }

    //
    //  DESC: Queue an up event for a stick direction that was last past the dead zone
    //
    releaseStickAxis( axisIndex, direction, buttonId )
    {
        if( this.isStickPast( this._lastGp.axes[axisIndex], direction ) )
            this.queueGamepadEvent( gamepadevent.GAMEPAD_BUTTON_UP, buttonId );
    }

    //
    //  DESC: Queue a gamepad event
    //
    queueGamepadEvent( type, buttonId )
    {
        this.gamePadEventQueue[this.gamePadEventIndex].init(type, buttonId, this._gp);
        this.queue.push( this.gamePadEventQueue[this.gamePadEventIndex] );
        this.gamePadEventIndex = (this.gamePadEventIndex + 1) % MAX_GAMEPAD_EVENT_QUEUE;
    }

    //
    //  DESC: For Mobile: Handle touch - called once per frame like handleGamepad
    //        All touch event generation happens here
    //
    handleTouch()
    {
        let nowPast, tdx, tdy;

        if( this.touchPool )
        {
            for( let ti = 0; ti < MAX_TOUCH_POOL; ++ti )
            {
                this._slot = this.touchPool[ti];
                if( this._slot.id === -1 )
                    continue;

                // Process active left-side touches for d-pad
                if( this._slot.side === 'left' )
                {
                    tdx = this._slot.currentX - this._slot.startX;
                    tdy = this._slot.currentY - this._slot.startY;

                    if( settings.touchDpadLeftRight )
                    {
                        // Left
                        nowPast = (tdx < -settings.user.touchDeadZone);
                        if( !this._slot.dpadLeft && nowPast )
                            this.queueTouchEvent( touchevent.TOUCH_DPAD_LEFT, touchevent.TOUCH_BUTTON_DOWN );
                        else if( this._slot.dpadLeft && !nowPast )
                            this.queueTouchEvent( touchevent.TOUCH_DPAD_LEFT, touchevent.TOUCH_BUTTON_UP );
                        this._slot.dpadLeft = nowPast;

                        // Right
                        nowPast = (tdx > settings.user.touchDeadZone);
                        if( !this._slot.dpadRight && nowPast )
                            this.queueTouchEvent( touchevent.TOUCH_DPAD_RIGHT, touchevent.TOUCH_BUTTON_DOWN );
                        else if( this._slot.dpadRight && !nowPast )
                            this.queueTouchEvent( touchevent.TOUCH_DPAD_RIGHT, touchevent.TOUCH_BUTTON_UP );
                        this._slot.dpadRight = nowPast;
                    }

                    if( settings.touchDpadUpDown )
                    {
                        // Up (screen Y is inverted: negative = up)
                        nowPast = (tdy < -settings.user.touchDeadZone);
                        if( !this._slot.dpadUp && nowPast )
                            this.queueTouchEvent( touchevent.TOUCH_DPAD_UP, touchevent.TOUCH_BUTTON_DOWN );
                        else if( this._slot.dpadUp && !nowPast )
                            this.queueTouchEvent( touchevent.TOUCH_DPAD_UP, touchevent.TOUCH_BUTTON_UP );
                        this._slot.dpadUp = nowPast;

                        // Down (screen Y is inverted: positive = down)
                        nowPast = (tdy > settings.user.touchDeadZone);
                        if( !this._slot.dpadDown && nowPast )
                            this.queueTouchEvent( touchevent.TOUCH_DPAD_DOWN, touchevent.TOUCH_BUTTON_DOWN );
                        else if( this._slot.dpadDown && !nowPast )
                            this.queueTouchEvent( touchevent.TOUCH_DPAD_DOWN, touchevent.TOUCH_BUTTON_UP );
                        this._slot.dpadDown = nowPast;
                    }

                    // Delegate to game-specific per-frame callback
                    if( this.leftTouchCallback )
                        this.leftTouchCallback( this._slot );
                }
                // Right-side: delegate to game-specific per-frame callback
                else if( this._slot.side === 'right' && this.rightTouchCallback )
                {
                    this.rightTouchCallback( this._slot );
                }
            }
        }
    }
    
    //
    //  DESC: Find a touch pool slot by identifier
    //
    _findTouchSlot( identifier )
    {
        for( let si = 0; si < MAX_TOUCH_POOL; ++si )
        {
            if( this.touchPool[si].id === identifier )
                return this.touchPool[si];
        }
        return null;
    }

    //
    //  DESC: Find a free touch pool slot
    //
    _findFreeTouchSlot()
    {
        for( let si = 0; si < MAX_TOUCH_POOL; ++si )
        {
            if( this.touchPool[si].id === -1 )
                return this.touchPool[si];
        }
        return null;
    }

    //
    //  DESC: Handle onTouchStart events
    //
    onTouchStart( event )
    {
        // Request fullscreen on first touch if not already fullscreen (the whole page, see onKeyUp())
        // (iPhone Safari has no requestFullscreen, so check for it or every touch would throw)
        if( !document.fullscreenElement && document.documentElement.requestFullscreen )
            document.documentElement.requestFullscreen().catch(() => {});

        // While a menu is active, route the touch into the menu system as synthetic
        // mouse events so menu controls (sliders, buttons, etc.) work via touch.
        if( menuManager.active )
        {
            event.preventDefault();
            this._menuTouchStart( event );
            return;
        }

        event.preventDefault();

        // clientWidth (CSS size) matches the touch clientX values; canvas.width is
        // the DPR-scaled backing store and must not be used here.
        let halfWidth = device.canvas.clientWidth / 2;

        for( let ti = 0; ti < event.changedTouches.length; ++ti )
        {
            this._t = event.changedTouches[ti];
            this._slot = this._findFreeTouchSlot();
            if( this._slot )
            {
                this._slot.id = this._t.identifier;
                this._slot.startX = this._t.clientX;
                this._slot.startY = this._t.clientY;
                this._slot.currentX = this._t.clientX;
                this._slot.currentY = this._t.clientY;
                this._slot.startTime = performance.now();
                // 'left' = movement/d-pad role, 'right' = action role. The XOR with
                // leftHandedTouch swaps which physical half maps to which role.
                this._slot.side = ((this._t.clientX < halfWidth) !== this.leftHandedTouch) ? 'left' : 'right';
                this._slot.dpadLeft = false;
                this._slot.dpadRight = false;
                this._slot.dpadUp = false;
                this._slot.dpadDown = false;
            }
        }
    }

    //
    //  DESC: Handle onTouchMove events
    //
    onTouchMove( event )
    {
        // A touch captured for menu interaction is routed as synthetic mouse moves.
        if( this.menuTouchId !== -1 )
        {
            event.preventDefault();
            this._menuTouchMove( event );
            return;
        }

        for( let ti = 0; ti < event.changedTouches.length; ++ti )
        {
            this._t = event.changedTouches[ti];
            this._slot = this._findTouchSlot( this._t.identifier );
            if( this._slot )
            {
                this._slot.currentX = this._t.clientX;
                this._slot.currentY = this._t.clientY;
            }
        }
    }

    //
    //  DESC: Handle onTouchEnd and onTouchCancel events
    //
    onTouchEnd( event )
    {
        let dx, dy;

        // Release the menu-captured touch (always, even if the menu has since
        // closed) so the synthetic mouseup fires and the control state is reset.
        // Then free the gameplay touches that ended with it (the menu touch has no slot),
        // ex: a d-pad finger lifted while a menu finger is still down
        if( this.menuTouchId !== -1 )
        {
            event.preventDefault();
            this._menuTouchEnd( event );
        }

        for( let ti = 0; ti < event.changedTouches.length; ++ti )
        {
            this._t = event.changedTouches[ti];
            this._slot = this._findTouchSlot( this._t.identifier );
            if( this._slot )
            {
                // Whole-screen callback bypasses d-pad/side split
                if( this.touchEndCallback )
                {
                    dx = this._t.clientX - this._slot.startX;
                    dy = this._t.clientY - this._slot.startY;
                    this.touchEndCallback( this._slot, dx, dy );
                }
                // Left-side: release any active d-pad directions
                else if( this._slot.side === 'left' )
                {
                    if( settings.touchDpadLeftRight )
                    {
                        if( this._slot.dpadLeft )
                            this.queueTouchEvent( touchevent.TOUCH_DPAD_LEFT, touchevent.TOUCH_BUTTON_UP );

                        if( this._slot.dpadRight )
                            this.queueTouchEvent( touchevent.TOUCH_DPAD_RIGHT, touchevent.TOUCH_BUTTON_UP );
                    }

                    if( settings.touchDpadUpDown )
                    {
                        if( this._slot.dpadUp )
                            this.queueTouchEvent( touchevent.TOUCH_DPAD_UP, touchevent.TOUCH_BUTTON_UP );

                        if( this._slot.dpadDown )
                            this.queueTouchEvent( touchevent.TOUCH_DPAD_DOWN, touchevent.TOUCH_BUTTON_UP );
                    }

                    // Delegate to game-specific left-side touch end callback
                    if( this.leftTouchEndCallback )
                        this.leftTouchEndCallback( this._slot );
                }
                // Right-side: delegate to game-specific callback
                else if( this._slot.side === 'right' && this.rightTouchEndCallback )
                {
                    dx = this._t.clientX - this._slot.startX;
                    dy = this._t.clientY - this._slot.startY;
                    this.rightTouchEndCallback( this._slot, dx, dy, performance.now() - this._slot.startTime );
                }

                // Free the slot
                this._slot.id = -1;
            }
        }
    }

    //
    //  DESC: For Mobile: Build a synthetic mouse event from a touch so menu
    //        controls (which are driven by mouse events) respond to touch.
    //        x/y are canvas-local CSS pixels; dx/dy are the movement delta.
    //        NOTE: only used while a menu is active (gameplay is not in its
    //        hot loop), so the per-event allocation here is acceptable.
    //
    _makeMenuMouseEvent( type, x, y, dx, dy )
    {
        let mouseEvt = new MouseEvent( type, { button: 0 } );
        this._applyGameAdjustedPointerData( mouseEvt, x, y, dx, dy );
        return mouseEvt;
    }

    //
    //  DESC: For Mobile: Capture a single touch for menu interaction and queue a
    //        synthetic mousedown (preceded by a move to sync hover/active state).
    //
    _menuTouchStart( event )
    {
        // Only one touch drives the menu at a time
        if( this.menuTouchId !== -1 )
            return;

        this._mt = event.changedTouches[0];
        this._rect = this.canvas.getBoundingClientRect();
        let mtX = this._mt.clientX - this._rect.left;
        let mtY = this._mt.clientY - this._rect.top;

        this.menuTouchId = this._mt.identifier;
        this.menuTouchLastX = mtX;
        this.menuTouchLastY = mtY;

        this.queue.push( this._makeMenuMouseEvent( 'mousemove', mtX, mtY, 0, 0 ) );
        this.queue.push( this._makeMenuMouseEvent( 'mousedown', mtX, mtY, 0, 0 ) );
    }

    //
    //  DESC: For Mobile: Queue a synthetic mousemove for the captured menu touch,
    //        deriving the movement delta from the last touch position.
    //
    _menuTouchMove( event )
    {
        let mtX, mtY, mtdX, mtdY;

        for( let ti = 0; ti < event.changedTouches.length; ++ti )
        {
            this._mt = event.changedTouches[ti];
            if( this._mt.identifier === this.menuTouchId )
            {
                this._rect = this.canvas.getBoundingClientRect();
                mtX = this._mt.clientX - this._rect.left;
                mtY = this._mt.clientY - this._rect.top;
                mtdX = mtX - this.menuTouchLastX;
                mtdY = mtY - this.menuTouchLastY;
                this.menuTouchLastX = mtX;
                this.menuTouchLastY = mtY;

                this.queue.push( this._makeMenuMouseEvent( 'mousemove', mtX, mtY, mtdX, mtdY ) );
                break;
            }
        }
    }

    //
    //  DESC: For Mobile: Release the captured menu touch and queue a synthetic
    //        mouseup so controls (e.g. slider press) reset their state.
    //
    _menuTouchEnd( event )
    {
        let mtX, mtY;

        for( let ti = 0; ti < event.changedTouches.length; ++ti )
        {
            this._mt = event.changedTouches[ti];
            if( this._mt.identifier === this.menuTouchId )
            {
                this._rect = this.canvas.getBoundingClientRect();
                mtX = this._mt.clientX - this._rect.left;
                mtY = this._mt.clientY - this._rect.top;

                this.queue.push( this._makeMenuMouseEvent( 'mouseup', mtX, mtY, 0, 0 ) );

                this.menuTouchId = -1;
                break;
            }
        }
    }

    //
    //  DESC: Queue a touch event (the games queue their own touch gestures, ex: Invaders swipe to pause)
    //
    queueTouchEvent( type, action, value )
    {
        this.touchEventQueue[this.touchEventIndex].init( type, action, value );
        this.queue.push( this.touchEventQueue[this.touchEventIndex] );
        this.touchEventIndex = (this.touchEventIndex + 1) % MAX_TOUCH_EVENT_QUEUE;
    }

    // 
    //  DESC: Clear the event queue
    //
    clear()
    {
        this.queue.length = 0;
    }
}

export var eventManager = new EventManager;
