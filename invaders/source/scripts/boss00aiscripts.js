//
//  FILE NAME: boss00aiscripts.js
//  DESC:      scripts for the boss00 AI
//

"use strict";

import { highResTimer } from '../../../library/utilities/highresolutiontimer';
import { scriptManager } from '../../../library/script/scriptmanager';
import { aiNode } from '../../../library/node/ainode';
import { AICondition } from '../../../library/node/aibasenodes';
import * as genFunc from '../../../library/utilities/genfunc';
import * as defs from '../../../library/common/defs';
import * as easing from '../../../library/utilities/easingfunc';
import * as gameDefs from '../state/gamedefs';

// Easing functions, made once: each easing.getX() call creates a new function
var gSineIn = easing.getSineIn();
var gSineInOut = easing.getSineInOut();
var gSineOut = easing.getSineOut();


//
//  DESC: AI Boss00 base class - shared helpers
//
class AI_Boss00_base extends aiNode
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData );

        this.data = headNode.data;
        this.sprite = sprite;

        // Pre-allocated arrays for building selection (GC optimization)
        this._candAry = [];
    }

    // 
    //  DESC: Show/hide the boss health + hit bars (visible only while it can take damage)
    //
    setBarsVisible( visible )
    {
        if( this.sprite.healthBarCtrl )
            this.sprite.healthBarCtrl.setVisible( visible );
        if( this.sprite.hitBarCtrl )
            this.sprite.hitBarCtrl.setVisible( visible );
    }

    // 
    //  DESC: Fire a missile at the player about once a second while the boss is in view
    //
    shootPlayer()
    {
        if( this.data.playerShipSprite.collisionComponent.enable )
        {
            this.sprite.shootTime -= highResTimer.elapsedTime;

            if( this.sprite.shootTime < 0 )
            {
                if( this.data.camera.inViewWrapped( this.sprite.transPos, this.sprite.parentNode.radius, gameDefs.GAMEPLAY_LOOPING_WRAP_DIST * 2 ) )
                {
                    this._shootSprite = this.data.enemyShotStrategy.create('boss00_shot').get();
                    this._shootSprite.scriptComponent.prepare( 'shoot', this._shootSprite, this.sprite );

                    this.data.groupPlayer.play( 'boss_rocket_launch' );

                    this.sprite.shootTime = this.sprite.fireInterval;
                }
            }
        }
    }

    // 
    //  DESC: Step a beam easing and set the beam's width from it
    //
    stepBeam( beamEasing )
    {
        beamEasing.execute();
        if( this.sprite.beamSprite )
            this.sprite.beamSprite.setScaleXYZ( beamEasing.getValue(), 1 );
    }

    // 
    //  DESC: Restore the target building to its resting position
    //
    restoreBuilding()
    {
        if( this.sprite.targetBuilding !== null )
            this.sprite.targetBuilding.setPosXYZ( this.sprite.buildingBaseX, this.sprite.buildingBaseY );
    }

    // 
    //  DESC: Wrap-aware distance between two world X positions
    //
    wrapDistX( x1, x2 )
    {
        return Math.abs( genFunc.wrapDelta( x1 - x2, gameDefs.GAMEPLAY_LOOPING_WRAP_DIST * 2 ) );
    }

    // 
    //  DESC: Wrap-aware shortest delta from the boss to a target world X
    //
    wrapDeltaX( targetX )
    {
        return genFunc.wrapDelta( targetX - this.sprite.pos.x, gameDefs.GAMEPLAY_LOOPING_WRAP_DIST * 2 );
    }

    // 
    //  DESC: Gather the buildings the boss can target (not destroyed, not already targeted)
    //        into the pre-allocated candidate array. Returns the candidate count.
    //
    gatherTargets()
    {
        this._candAry.length = 0;
        for( let i = 0; i < this.data.buildings.length; ++i )
        {
            this._building = this.data.buildings[i].get();

            // Skip destroyed buildings
            if( this._building.destroyed !== undefined )
                continue;

            // Skip buildings already targeted by another entity
            this._taken = false;
            for( let j = 0; j < this.data.enemy.length; ++j )
            {
                if( this.data.enemy[j].get().targetBuilding === this._building )
                {
                    this._taken = true;
                    break;
                }
            }

            if( !this._taken )
                this._candAry.push( this._building );
        }

        return this._candAry.length;
    }

    // 
    //  DESC: Select the building for the first descent: far from the player.
    //        Randomly picks among the farthest candidates. Returns null if none are available.
    //
    selectDescendBuilding()
    {
        if( this.gatherTargets() === 0 )
            return null;

        // Find the farthest candidate distance from the player
        this._playerX = this.data.playerShipSprite.pos.x;
        this._maxDist = 0;
        for( let i = 0; i < this._candAry.length; ++i )
        {
            this._d = this.wrapDistX( this._candAry[i].pos.x, this._playerX );
            if( this._d > this._maxDist )
                this._maxDist = this._d;
        }

        // Collect the "far half" (>= half the max distance) by compacting in place
        this._farCount = 0;
        for( let i = 0; i < this._candAry.length; ++i )
        {
            if( this.wrapDistX( this._candAry[i].pos.x, this._playerX ) >= this._maxDist * 0.5 )
            {
                this._candAry[this._farCount] = this._candAry[i];
                ++this._farCount;
            }
        }

        // Randomly pick one of the far candidates
        return this._candAry[ genFunc.randomInt( 0, this._farCount - 1 ) ];
    }

    // 
    //  DESC: Select the next building to move to: a good distance (BOSS00_MIN_TARGET_DIST, wrap-aware)
    //        from the boss. If only nearby buildings are left, picks one of those and sets
    //        onlyNearTargets so the move goes the long way around. Returns null if none are available.
    //
    selectNextBuilding()
    {
        this.freeCount = this.gatherTargets();
        this.onlyNearTargets = false;
        if( this.freeCount === 0 )
            return null;

        // Keep only buildings a good distance from the boss (compacts in place)
        this._farCount = 0;
        for( let i = 0; i < this._candAry.length; ++i )
        {
            if( this.wrapDistX( this._candAry[i].pos.x, this.sprite.pos.x ) >= gameDefs.BOSS00_MIN_TARGET_DIST )
            {
                this._candAry[this._farCount] = this._candAry[i];
                ++this._farCount;
            }
        }

        // Only nearby buildings left - pick from all of them (the move goes the long way around)
        this.onlyNearTargets = (this._farCount === 0);
        if( this.onlyNearTargets )
            this._farCount = this._candAry.length;

        return this._candAry[ genFunc.randomInt( 0, this._farCount - 1 ) ];
    }

    // 
    //  DESC: Pick an empty spot on the map: a random X at least BOSS00_MIN_TARGET_DIST (wrap-aware) from fromX and
    //        BOSS00_SPOT_CLEAR_DIST from every standing building. After BOSS00_SPOT_TRIES it takes the last X tried
    //        that's far enough (any X if none was).
    //
    pickSpotX( fromX )
    {
        this._spotX = 0;
        this._farX = null;
        for( let i = 0; i < gameDefs.BOSS00_SPOT_TRIES; ++i )
        {
            this._x = genFunc.randomArbitrary( -gameDefs.GAMEPLAY_LOOPING_WRAP_DIST, gameDefs.GAMEPLAY_LOOPING_WRAP_DIST );
            this._spotX = this._x;

            if( this.wrapDistX( this._x, fromX ) >= gameDefs.BOSS00_MIN_TARGET_DIST )
            {
                this._farX = this._x;
                if( this.isSpotClear( this._x ) )
                    return this._x;
            }
        }

        return (this._farX !== null) ? this._farX : this._spotX;
    }

    // 
    //  DESC: Is no standing building within BOSS00_SPOT_CLEAR_DIST of this X?
    //
    isSpotClear( x )
    {
        for( let i = 0; i < this.data.buildings.length; ++i )
        {
            this._building = this.data.buildings[i].get();
            if( this._building.destroyed === undefined && this.wrapDistX( this._building.pos.x, x ) < gameDefs.BOSS00_SPOT_CLEAR_DIST )
                return false;
        }

        return true;
    }
}

//
//  DESC: AI Leaf node. Descend directly onto a far building and start destroying. No building free: it descends on
//        an empty spot (the tree holds there, then moves on).
//
class AI_Boss00_Descend extends AI_Boss00_base
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData, headNode, sprite );

        this.state = defs.EAIS_INIT;
        this.easingY = new easing.valueTo;
    }

    // 
    //  DESC: Handle post load init
    //
    init()
    {
        // Cache the boss progress bar controls and init the boss state
        this._healthNode = this.sprite.parentNode.findChild('UIBossHealthBar');
        this._hitNode = this.sprite.parentNode.findChild('UIBossHitBar');
        this.sprite.healthBarCtrl = this._healthNode ? this._healthNode.get() : null;
        this.sprite.hitBarCtrl = this._hitNode ? this._hitNode.get() : null;

        if( this.sprite.healthBarCtrl )
        {
            this.sprite.healthBarCtrl.setProgressBarMax( gameDefs.BOSS00_HEALTH_MAX );
            this.sprite.healthBarCtrl.setCurrentValue( gameDefs.BOSS00_HEALTH_MAX );
        }
        if( this.sprite.hitBarCtrl )
        {
            this.sprite.hitBarCtrl.setProgressBarMax( gameDefs.BOSS00_HIT_BAR_MAX );
            this.sprite.hitBarCtrl.setCurrentValue( gameDefs.BOSS00_HIT_BAR_MAX );
        }

        this.sprite.bossHealth = gameDefs.BOSS00_HEALTH_MAX;
        this.sprite.bossHitBar = gameDefs.BOSS00_HIT_BAR_MAX;
        this.sprite.fireInterval = gameDefs.BOSS00_FIRE_INTERVAL;
        this.sprite.vulnerable = false;
        this.sprite.interrupted = false;
        this.sprite.targetBuilding = null;

        // Not hittable while descending - hide the bars
        this.sprite.collisionComponent.enable = false;
        this.setBarsVisible( false );

        // Select a far building and descend directly onto it, or onto an empty spot far from the player when none is free
        this.sprite.targetBuilding = this.selectDescendBuilding();
        if( this.sprite.targetBuilding !== null )
            this.sprite.setPosXYZ( this.sprite.targetBuilding.pos.x, this.sprite.pos.y );
        else
            this.sprite.setPosXYZ( this.pickSpotX( this.data.playerShipSprite.pos.x ), this.sprite.pos.y );

        // Ease the boss down to its attack height over the building
        this._time = Math.abs( this.sprite.pos.y - gameDefs.BOSS00_RESTING_Y ) / gameDefs.BOSS00_DESCEND_PIXELS_PER_SEC;
        this.easingY.init( this.sprite.pos.y, gameDefs.BOSS00_RESTING_Y, this._time, gSineOut );
    }

    // 
    //  DESC: Reset the node
    //
    reset()
    {
        this.state = defs.EAIS_INIT;
        this.easingY.clear();
    }

    // 
    //  DESC: Handle the descend
    //
    evaluate()
    {
        if( this.state === defs.EAIS_INIT )
        {
            this.init();
            this.state = defs.EAIS_ACTIVE;
        }

        if( this.state === defs.EAIS_ACTIVE )
        {
            this.easingY.execute();
            this.sprite.setPosXYZ( this.sprite.pos.x, this.easingY.getValue() );

            if( this.easingY.isFinished() )
            {
                // Arrived over the building - now hittable, show the bars (not over an empty spot)
                this.sprite.collisionComponent.enable = true;
                if( this.sprite.targetBuilding !== null )
                {
                    this.sprite.vulnerable = true;
                    this.setBarsVisible( true );
                }
                this.state = defs.EAIS_SUCCESS;
            }
        }

        return this.state;
    }
}

//
//  DESC: AI Leaf node. Pick a far building and fast-move to it. No building free, or only a few (or only ones near
//        it, BOSS00_SPOT_*): an empty spot instead (always with none, BOSS00_SPOT_CHANCE with a few), so it keeps
//        moving around instead of going back and forth between the same few buildings.
//
class AI_Boss00_PickAndMoveToBuilding extends AI_Boss00_base
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData, headNode, sprite );

        this.easingX = new easing.valueTo;
    }

    // 
    //  DESC: Reset the node
    //
    reset()
    {
        this.state = defs.EAIS_ACTIVE;
        this.selected = false;
        this.easingX.clear( easing.CLEAR_EASING_FUNC );
    }

    // 
    //  DESC: Handle the building selection and fast move
    //
    evaluate()
    {
        if( this.state === defs.EAIS_ACTIVE )
        {
            if( !this.selected )
            {
                this.sprite.targetBuilding = this.selectNextBuilding();

                // An empty spot instead (no building free, or now and then with only a few, or only ones near it)
                if( this.sprite.targetBuilding === null ||
                    ((this.freeCount <= gameDefs.BOSS00_SPOT_FEW_BUILDINGS || this.onlyNearTargets) &&
                     genFunc.randomArbitrary( 0, 1 ) < gameDefs.BOSS00_SPOT_CHANCE) )
                {
                    this.sprite.targetBuilding = null;
                    this.onlyNearTargets = false;
                    this._destX = this.pickSpotX( this.sprite.pos.x );
                }
                else
                {
                    this._destX = this.sprite.targetBuilding.pos.x;
                }

                // Traveling - not vulnerable to shots (but still collides with player); hide the bars
                this.sprite.vulnerable = false;
                this.sprite.interrupted = false;
                this.setBarsVisible( false );

                // Fast move to the target building (wrap-aware shortest path)
                // (_moveX gets its own name: wrapDeltaX() overwrites _deltaX when checking the player's direction)
                this._moveX = this.wrapDeltaX( this._destX );

                // Only a few buildings are left and they're right next to the boss - always go the long way around
                if( this.onlyNearTargets )
                {
                    this._moveX -= ((this._moveX < 0) ? -1 : 1) * gameDefs.GAMEPLAY_LOOPING_WRAP_DIST * 2;
                }
                // Randomly charge: travel in the direction of the player instead, going the long way around
                // the map if needed (only if the player is alive and the boss is on screen to see it coming)
                else if( this.data.playerShipSprite.collisionComponent.enable &&
                    (genFunc.randomArbitrary( 0, 1 ) < gameDefs.BOSS00_CHARGE_CHANCE) &&
                    this.data.camera.inViewWrapped( this.sprite.transPos, this.sprite.parentNode.radius, gameDefs.GAMEPLAY_LOOPING_WRAP_DIST * 2 ) )
                {
                    this._playerDir = (this.wrapDeltaX( this.data.playerShipSprite.pos.x ) < 0) ? -1 : 1;
                    if( (this._moveX < 0 ? -1 : 1) !== this._playerDir )
                        this._moveX += this._playerDir * gameDefs.GAMEPLAY_LOOPING_WRAP_DIST * 2;
                }

                this._targetX = this.sprite.pos.x + this._moveX;
                this._time = Math.abs( this._moveX ) / gameDefs.BOSS00_MOVE_PIXELS_PER_SEC;
                this.easingX.init( this.sprite.pos.x, this._targetX, this._time, gSineInOut );

                this.selected = true;
            }
            else
            {
                this.easingX.execute();
                this.sprite.setPosXYZ( this.easingX.getValue(), this.sprite.pos.y );

                // Wrap the sprite position when crossing the map boundary
                if( this.sprite.pos.x < -gameDefs.GAMEPLAY_LOOPING_WRAP_DIST )
                    this.sprite.incPosXYZ( gameDefs.GAMEPLAY_LOOPING_WRAP_DIST * 2 );

                else if( this.sprite.pos.x > gameDefs.GAMEPLAY_LOOPING_WRAP_DIST )
                    this.sprite.incPosXYZ( -(gameDefs.GAMEPLAY_LOOPING_WRAP_DIST * 2) );

                if( this.easingX.isFinished() )
                {
                    // Arrived over a building - refill the hit bar, become hittable again, show the bars
                    // (over an empty spot it stays out of reach and the tree holds there)
                    if( this.sprite.targetBuilding !== null )
                    {
                        this.sprite.bossHitBar = gameDefs.BOSS00_HIT_BAR_MAX;
                        if( this.sprite.hitBarCtrl )
                            this.sprite.hitBarCtrl.setCurrentValue( gameDefs.BOSS00_HIT_BAR_MAX );
                        this.sprite.vulnerable = true;
                        this.setBarsVisible( true );
                    }
                    this.state = defs.EAIS_SUCCESS;
                }
            }
        }

        return this.state;
    }
}

//
//  DESC: AI Leaf node. Start the attack on the target building: cache its resting position, show the beam (thin)
//        and set the first missile about a second away. Done at once.
//
class AI_Boss00_StartAttack extends AI_Boss00_base
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData, headNode, sprite );
    }

    // 
    //  DESC: Start the attack
    //
    evaluate()
    {
        // Cached on the sprite so the death script can restore a building caught mid-attack
        this.sprite.buildingBaseX = this.sprite.targetBuilding.pos.x;
        this.sprite.buildingBaseY = this.sprite.targetBuilding.pos.y;

        this._beam = this.sprite.parentNode.findChild('boss00_beam');
        this.sprite.beamSprite = this._beam ? this._beam.get() : null;
        if( this.sprite.beamSprite )
        {
            this.sprite.beamSprite.setScaleXYZ( 1, 1 );
            this.sprite.beamSprite.setVisible( true );
        }

        // First missile about a second after the beam appears
        this.sprite.shootTime = this.sprite.fireInterval;

        return defs.EAIS_SUCCESS;
    }
}

//
//  DESC: AI Leaf node. Widen the beam to full width (the destroy countdown starts after it)
//
class AI_Boss00_GrowBeam extends AI_Boss00_base
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData, headNode, sprite );

        this.beamEasing = new easing.valueTo;
    }

    // 
    //  DESC: Reset the node
    //
    reset()
    {
        this.state = defs.EAIS_INIT;
    }

    // 
    //  DESC: Widen the beam
    //
    evaluate()
    {
        if( this.state === defs.EAIS_INIT )
        {
            if( !this.sprite.beamSprite )
                return this.state = defs.EAIS_SUCCESS;

            this.beamEasing.init( 1, gameDefs.BOSS00_BEAM_WIDTH / this.sprite.beamSprite.objData.size.w, gameDefs.BOSS00_BEAM_GROW_SEC, gSineOut );
            this.state = defs.EAIS_ACTIVE;
        }

        if( this.state === defs.EAIS_ACTIVE )
        {
            this.stepBeam( this.beamEasing );

            if( this.beamEasing.isFinished() )
                this.state = defs.EAIS_SUCCESS;
        }

        return this.state;
    }
}

//
//  DESC: AI Leaf node. The destroy countdown: shake the target building, progressively faster, then destroy it
//
class AI_Boss00_Destroy extends AI_Boss00_base
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData, headNode, sprite );
    }

    // 
    //  DESC: Reset the node
    //
    reset()
    {
        this.state = defs.EAIS_INIT;
    }

    // 
    //  DESC: Shake the target building, progressively faster as the attack progresses
    //
    shakeBuilding()
    {
        // Wait for the initial delay (while the beam forms) before shaking
        this._shakeWindow = gameDefs.BOSS00_DESTROY_TIME - gameDefs.BOSS00_SHAKE_DELAY;
        if( this.destroyTime > this._shakeWindow )
            return;

        this._progress = (this._shakeWindow - this.destroyTime) / this._shakeWindow;

        this.shakeTime -= highResTimer.elapsedTime;
        if( this.shakeTime <= 0 )
        {
            this._interval = gameDefs.BOSS00_SHAKE_INTERVAL_START +
                (gameDefs.BOSS00_SHAKE_INTERVAL_END - gameDefs.BOSS00_SHAKE_INTERVAL_START) * this._progress;
            this.shakeTime = this._interval;

            this._amp = Math.round( gameDefs.BOSS00_SHAKE_AMP_START +
                (gameDefs.BOSS00_SHAKE_AMP_END - gameDefs.BOSS00_SHAKE_AMP_START) * this._progress );

            // Only jitter downward - the building has no graphical height below it, so it
            // can't rise above its resting Y without exposing an empty gap.
            this.sprite.targetBuilding.setPosXYZ(
                this.sprite.buildingBaseX + genFunc.randomInt( -this._amp, this._amp ),
                this.sprite.buildingBaseY + genFunc.randomInt( -this._amp, 0 ) );
        }
    }

    // 
    //  DESC: Run the countdown
    //
    evaluate()
    {
        if( this.state === defs.EAIS_INIT )
        {
            this.destroyTime = gameDefs.BOSS00_DESTROY_TIME;
            this.shakeTime = 0;
            this.state = defs.EAIS_ACTIVE;
        }

        if( this.state === defs.EAIS_ACTIVE )
        {
            this.shakeBuilding();

            this.destroyTime -= highResTimer.elapsedTime;
            if( this.destroyTime <= 0 )
            {
                // Destroy the building (reuses the standard building death animation)
                this.restoreBuilding();
                if( this.sprite.targetBuilding !== null )
                    this.sprite.targetBuilding.prepareScript( 'die' );

                this.sprite.vulnerable = false;
                this.state = defs.EAIS_SUCCESS;
            }
        }

        return this.state;
    }
}

//
//  DESC: AI Leaf node. Fire a missile at the player about once a second (sprite.fireInterval) while the boss is in
//        view. Runs in the background next to the beam attack (a parallel); never ends.
//
class AI_Boss00_Shoot extends AI_Boss00_base
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData, headNode, sprite );

        this.state = defs.EAIS_ACTIVE;
    }

    // 
    //  DESC: Reset the node
    //
    reset()
    {
        this.state = defs.EAIS_ACTIVE;
    }

    // 
    //  DESC: Shoot
    //
    evaluate()
    {
        this.shootPlayer();

        return this.state;
    }
}

//
//  DESC: AI Leaf node. Narrow the beam back to thin
//
class AI_Boss00_RetractBeam extends AI_Boss00_base
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData, headNode, sprite );

        this.beamEasing = new easing.valueTo;
    }

    // 
    //  DESC: Reset the node
    //
    reset()
    {
        this.state = defs.EAIS_INIT;
    }

    // 
    //  DESC: Retract the beam
    //
    evaluate()
    {
        if( this.state === defs.EAIS_INIT )
        {
            if( !this.sprite.beamSprite )
                return this.state = defs.EAIS_SUCCESS;

            this.beamEasing.init( this.sprite.beamSprite.scale.x, 1, gameDefs.BOSS00_BEAM_RETRACT_SEC, gSineIn );
            this.state = defs.EAIS_ACTIVE;
        }

        if( this.state === defs.EAIS_ACTIVE )
        {
            this.stepBeam( this.beamEasing );

            if( this.beamEasing.isFinished() )
                this.state = defs.EAIS_SUCCESS;
        }

        return this.state;
    }
}

//
//  DESC: AI Leaf node. The player emptied the hit bar: the building is saved, stop shaking it. Done at once
//        (the tree then retracts the beam and pauses so the player sees the change).
//
class AI_Boss00_SaveBuilding extends AI_Boss00_base
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData, headNode, sprite );
    }

    // 
    //  DESC: Save the building
    //
    evaluate()
    {
        this.restoreBuilding();

        return defs.EAIS_SUCCESS;
    }
}

//
//  DESC: AI Leaf node. The attack is over (building destroyed or saved): hide the beam and let go of the building.
//        Done at once.
//
class AI_Boss00_EndAttack extends AI_Boss00_base
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData, headNode, sprite );
    }

    // 
    //  DESC: End the attack
    //
    evaluate()
    {
        if( this.sprite.beamSprite )
        {
            this.sprite.beamSprite.setVisible( false );
            this.sprite.beamSprite.setScaleXYZ( 1, 1 );
        }

        this.sprite.targetBuilding = null;
        this.sprite.interrupted = false;

        return defs.EAIS_SUCCESS;
    }
}

//
//  DESC: AI Leaf node. Over an empty spot: set the first missile about a second away (the tree holds there, firing
//        missiles, for a few seconds). Done at once.
//
class AI_Boss00_StartHold extends AI_Boss00_base
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData, headNode, sprite );
    }

    // 
    //  DESC: Start the hold
    //
    evaluate()
    {
        this.sprite.shootTime = this.sprite.fireInterval;

        return defs.EAIS_SUCCESS;
    }
}

//
//  DESC: AI condition. It's over a building (not an empty spot)
//
class AI_Boss00_OverBuilding extends AICondition
{
    check()
    {
        return this.sprite.targetBuilding !== null;
    }
}

//
//  DESC: AI condition. The player interrupted the attack (emptied the hit bar, a flag set by the collision handler)
//
class AI_Boss00_Interrupted extends AICondition
{
    check()
    {
        return this.sprite.interrupted;
    }
}

// 
//  DESC: Load scripts
//
export function loadScripts()
{
    scriptManager.set( 'AI_Boss00_Descend',
        ( nodeData, headNode, sprite ) => { return new AI_Boss00_Descend( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Boss00_PickAndMoveToBuilding',
        ( nodeData, headNode, sprite ) => { return new AI_Boss00_PickAndMoveToBuilding( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Boss00_StartHold',
        ( nodeData, headNode, sprite ) => { return new AI_Boss00_StartHold( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Boss00_OverBuilding',
        ( nodeData, headNode, sprite ) => { return new AI_Boss00_OverBuilding( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Boss00_StartAttack',
        ( nodeData, headNode, sprite ) => { return new AI_Boss00_StartAttack( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Boss00_GrowBeam',
        ( nodeData, headNode, sprite ) => { return new AI_Boss00_GrowBeam( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Boss00_Destroy',
        ( nodeData, headNode, sprite ) => { return new AI_Boss00_Destroy( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Boss00_Shoot',
        ( nodeData, headNode, sprite ) => { return new AI_Boss00_Shoot( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Boss00_RetractBeam',
        ( nodeData, headNode, sprite ) => { return new AI_Boss00_RetractBeam( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Boss00_SaveBuilding',
        ( nodeData, headNode, sprite ) => { return new AI_Boss00_SaveBuilding( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Boss00_EndAttack',
        ( nodeData, headNode, sprite ) => { return new AI_Boss00_EndAttack( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Boss00_Interrupted',
        ( nodeData, headNode, sprite ) => { return new AI_Boss00_Interrupted( nodeData, headNode, sprite ); } );
}
