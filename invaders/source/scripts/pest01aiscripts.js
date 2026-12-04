//
//  FILE NAME: pest01aiscripts.js
//  DESC:      scripts for the pest01 AI (the swarm)
//             A swarm of drones that flies around as a flock, ignoring the buildings and the player, for about a
//             minute. Shoot one or fly into one (or wait the minute) and the swarm breaks apart: the members scatter,
//             fly off to regroup somewhere else on the map, then as an angry flock repeat a cycle: keep away from the
//             player for a while, then make an attack run past the player and away again (catching up with it sets off
//             the run). Members shoot at the player whenever they're in view. It only scatters once: after that it keeps
//             hunting until every member is killed.
//

"use strict";

import { highResTimer } from '../../../library/utilities/highresolutiontimer';
import { scriptManager } from '../../../library/script/scriptmanager';
import { settings } from '../../../library/utilities/settings';
import { aiNode } from '../../../library/node/ainode';
import { AICondition } from '../../../library/node/aibasenodes';
import * as genFunc from '../../../library/utilities/genfunc';
import * as defs from '../../../library/common/defs';
import * as easing from '../../../library/utilities/easingfunc';
import * as gameDefs from '../state/gamedefs';
import { gAIData } from './aidata';

var gWrapSpan = gameDefs.GAMEPLAY_LOOPING_WRAP_DIST * 2;
var gDegToRad = Math.PI / 180;
var gTwoPi = Math.PI * 2;

// Rates converted from degrees/sec to radians/ms
var gTurnRate = gameDefs.PEST01_TURN_RATE * gDegToRad / 1000;
var gWanderTurnRate = gameDefs.PEST01_WANDER_TURN_RATE * gDegToRad / 1000;
var gRunTurnRate = gameDefs.PEST01_RUN_TURN_RATE * gDegToRad / 1000;
var gFleeTurnRate = gameDefs.PEST01_FLEE_TURN_RATE * gDegToRad / 1000;
var gWiggleRateMin = gameDefs.PEST01_FLOCK_WIGGLE_RATE_MIN * gDegToRad / 1000;
var gWiggleRateMax = gameDefs.PEST01_FLOCK_WIGGLE_RATE_MAX * gDegToRad / 1000;

// The swarm center stays in the cruise band with room for the flock
var gCenterMinY = gameDefs.PEST00_MIN_Y + gameDefs.PEST01_FLOCK_RADIUS;
var gCenterMaxY = gameDefs.PEST00_MAX_Y - gameDefs.PEST01_FLOCK_RADIUS;

// Easing function allocated once (the get functions create a new closure on every call)
var gSineOut = easing.getSineOut();


//
//  DESC: The pest01 group: the swarm (one at a time), shared by its members (this.group in their nodes).
//        aiManager runs update() once a frame, before the members' trees: it moves the swarm center the
//        flock follows. Level1State starts a swarm with startSwarm() and addMember() (aiManager.getGroup( 'AI_Pest01' )).
//
class AI_Pest01_Group
{
    constructor()
    {
        this.easingY = new easing.ValueTo;
        this.descending = false;
        this.members = new Array( gameDefs.PEST01_MEMBERS ).fill( null );
        this.x = 0;
        this.y = 0;
        this.heading = 0;
        this.speed = 0;
        this.vx = 0;      // Velocity of the swarm center (px/s), which the flock follows
        this.vy = 0;
        this.wayX = 0;
        this.wayY = 0;
        this.needWaypoint = true;
        this.age = 0;
        this.disturbed = false;       // Shot, rammed or 60 s passed: it turns angry and hunts
        this.skipScatter = false;     // 60 s passed: no scatter or regroup, it attacks as it is
        this.regroupPicked = false;   // The regroup point has been picked (by the first member done scattering)
        this.regrouping = false;      // The swarm center waits at the regroup point until the members have joined
        this.regroupTime = 0;
        this.attackRun = false;   // Hunting: an attack run past the player (otherwise avoiding it)
        this.passed = false;      // The attack run has passed the player
        this.runDir = 1;          // Which way the attack run goes in X
        this.runOffsetY = 0;      // The attack run passes this far above or below the player
        this.modeTime = 0;        // ms in the current hunting mode
        this.avoidTime = 0;       // How long it avoids the player before the next attack run
        this.roaming = false;     // Docile or avoiding: roaming far (may lap the map), otherwise hovering around the player's area...
        this.roamTime = 0;        // ...until it switches (ms)
        this.chaseTime = 0;       // ms the player has been chasing it while it avoids...
        this.evadeTime = 0;       // ...until it circles back past the player (an attack run) and flees the other way
        this.lastShipX = 0;       // The player ship's X last frame (its speed toward the swarm tells if it's chasing)
        this.jinkTime = 0;        // Fleeing: ms until the next jink...
        this.jinkUp = 1;          // ...which way it jinks (1 up, -1 down)...
        this.jinkAngle = 0;       // ...and how sharply (radians off its course)
    }

    // 
    //  DESC: Clear the swarm (Level1State restartGame(), through aiManager.clearGroups())
    //
    clear()
    {
        this.disturbed = false;
        this.skipScatter = false;
        this.regroupPicked = false;
        this.regrouping = false;
        this.members.fill( null );
    }

    // 
    //  DESC: Start a new swarm above the screen at this X (Level1State creates its members with addMember()).
    //        It descends into the cruise band, then wanders.
    //
    startSwarm( x )
    {
        this.x = x;
        this.y = settings.deviceRes_half.h + gameDefs.PEST01_FLOCK_RADIUS + 60;
        this.vx = 0;
        this.vy = 0;
        this.descending = true;
        this.heading = -(Math.PI / 2);

        this.wayY = genFunc.randomInt( gCenterMinY, gCenterMaxY );
        this.easingY.init( this.y, this.wayY, (this.y - this.wayY) / gameDefs.PEST01_DESCEND_SPEED, gSineOut );
        this.speed = gameDefs.PEST01_WANDER_SPEED;
        this.needWaypoint = true;
        this.age = 0;
        this.setRoamMode( Math.random() >= gameDefs.PEST01_HOVER_CHANCE );   // Starts hovering or roaming, at random
        this.disturbed = false;
        this.skipScatter = false;
        this.regroupPicked = false;
        this.regrouping = false;
        this.members.fill( null );
    }

    // 
    //  DESC: Start roaming far or hovering around the player's area, for a random time
    //
    setRoamMode( roam )
    {
        this.roaming = roam;
        this.roamTime = roam ?
            genFunc.randomInt( gameDefs.PEST01_ROAM_TIME_MIN, gameDefs.PEST01_ROAM_TIME_MAX ) :
            genFunc.randomInt( gameDefs.PEST01_HOVER_TIME_MIN, gameDefs.PEST01_HOVER_TIME_MAX );
    }

    // 
    //  DESC: Add a member to the swarm, at a random point around the swarm center
    //
    addMember( slot, sprite )
    {
        this.members[slot] = sprite;
        sprite.slot = slot;
        sprite.swarmAlive = true;   // Cleared when it dies (Pest01Ship_Die)
        sprite.regrouped = false;   // A reused sprite may still have it set from its last swarm

        // Set here, not in a leaf: each member reads the others' velocity (flock()), and on the first frame
        // some haven't run their leaf yet (an unset velocity made the whole flock NaN, invisible)
        sprite.vx = 0;
        sprite.vy = 0;

        this._spawnR = gameDefs.PEST01_FLOCK_RADIUS * Math.sqrt( Math.random() );
        this._spawnA = Math.random() * gTwoPi;
        sprite.setPosXYZ( this.x + (Math.cos( this._spawnA ) * this._spawnR), this.y + (Math.sin( this._spawnA ) * this._spawnR) );
    }

    // 
    //  DESC: A player shot or the ship hit a member: the swarm scatters and regroups elsewhere. Only the first time:
    //        after that a hit just kills the member and the flock keeps hunting.
    //
    disturbSwarm()
    {
        if( this.disturbed )
            return;

        this.disturbed = true;
        this.regrouping = true;
        this.regroupTime = 0;   // The group's update() times the regroup from now on (a past swarm's time would end it at once)
    }

    // 
    //  DESC: Pick the next waypoint for the swarm center (docile, and hunting while it avoids the player): hovering
    //        around the player's area (within PEST01_WANDER_RANGE), or roaming PEST01_ROAM_STEP_MIN/MAX on the way it's
    //        flying, so it may go far and lap the map (this.roaming, switched by updateRoamMode()). Chased, it goes
    //        on away from the player.
    //
    pickWaypoint()
    {
        if( this._chased || this.roaming )
        {
            this._dir = this._chased ? ((this._shipDx < 0) ? 1 : -1) : ((Math.cos( this.heading ) < 0) ? -1 : 1);
            this.wayX = this.x + (this._dir * genFunc.randomInt( gameDefs.PEST01_ROAM_STEP_MIN, gameDefs.PEST01_ROAM_STEP_MAX ));
        }
        else
        {
            this.wayX = gAIData.playerShipSprite.pos.x + genFunc.randomInt( -gameDefs.PEST01_WANDER_RANGE, gameDefs.PEST01_WANDER_RANGE );
        }

        this.wayX = genFunc.wrapDelta( this.wayX, gWrapSpan );
        this.wayY = genFunc.randomInt( gCenterMinY, gCenterMaxY );
        this.needWaypoint = false;
    }

    // 
    //  DESC: Pick the regroup point after a scatter, somewhere else on the map: PEST01_REGROUP_DIST_MIN/MAX from the
    //        player on the side the swarm was on (off the screen). The swarm center waits there for the members.
    //
    pickRegroupPoint()
    {
        this._side = (genFunc.wrapDelta( this.x - gAIData.playerShipSprite.pos.x, gWrapSpan ) < 0) ? -1 : 1;

        this.x = gAIData.playerShipSprite.pos.x +
            (this._side * genFunc.randomInt( gameDefs.PEST01_REGROUP_DIST_MIN, gameDefs.PEST01_REGROUP_DIST_MAX ));
        if( this.x < -gameDefs.GAMEPLAY_LOOPING_WRAP_DIST )
            this.x += gWrapSpan;
        else if( this.x > gameDefs.GAMEPLAY_LOOPING_WRAP_DIST )
            this.x -= gWrapSpan;

        this.y = genFunc.randomInt( gCenterMinY, gCenterMaxY );
        this.vx = 0;
        this.vy = 0;
        this.descending = false;   // In case it was disturbed while dropping in
        this.heading = (this._side > 0) ? 0 : Math.PI;   // Heads on away from the player when it starts hunting
        this.regroupTime = 0;
        this.regroupPicked = true;
    }

    // 
    //  DESC: Switch between hovering around the player's area (PEST01_HOVER_TIME_MIN/MAX) and roaming far
    //        (PEST01_ROAM_TIME_MIN/MAX), docile or hunting, so it isn't predictable: a hover always ends in a roam,
    //        a roam is followed by a hover or another roam at random (PEST01_HOVER_CHANCE)
    //
    updateRoamMode()
    {
        this.roamTime -= highResTimer.elapsedTime;
        if( this.roamTime <= 0 )
        {
            this.setRoamMode( !this.roaming || (Math.random() >= gameDefs.PEST01_HOVER_CHANCE) );
            this.needWaypoint = true;
        }
    }

    // 
    //  DESC: The angry flock keeps away from the player for a while (PEST01_AVOID_TIME_MIN/MAX)
    //
    startAvoid()
    {
        this.attackRun = false;
        this.modeTime = 0;
        this.avoidTime = genFunc.randomInt( gameDefs.PEST01_AVOID_TIME_MIN, gameDefs.PEST01_AVOID_TIME_MAX );
        this.chaseTime = 0;
        this.lastShipX = gAIData.playerShipSprite.pos.x;
        this.evadeTime = genFunc.randomInt( gameDefs.PEST01_EVADE_TIME_MIN, gameDefs.PEST01_EVADE_TIME_MAX );
        this.speed = gameDefs.PEST01_WANDER_SPEED;
        this.needWaypoint = true;
    }

    // 
    //  DESC: The angry flock makes an attack run: a pass by the player, PEST01_RUN_OFFSET_Y above or below it
    //
    startRun()
    {
        this.attackRun = true;
        this.passed = false;
        this.modeTime = 0;
        this.runDir = (genFunc.wrapDelta( gAIData.playerShipSprite.pos.x - this.x, gWrapSpan ) < 0) ? -1 : 1;
        this.runOffsetY = (Math.random() < 0.5) ? -gameDefs.PEST01_RUN_OFFSET_Y : gameDefs.PEST01_RUN_OFFSET_Y;
        this.speed = gameDefs.PEST01_RUN_SPEED;
    }

    // 
    //  DESC: Where the angry swarm center heads (this._dx/_dy) and its turn rate (this._turnRate). It repeats a cycle:
    //        avoid the player, then an attack run past it and away again. Chased while it's avoiding, it flees faster
    //        than the ship, then circles back around the player (the attack run) and flees the other way; catching
    //        up with it sets that off right away.
    //
    huntTarget()
    {
        this.modeTime += highResTimer.elapsedTime;
        this._shipDx = genFunc.wrapDelta( gAIData.playerShipSprite.pos.x - this.x, gWrapSpan );

        // The player ship's X speed toward the swarm (px/s, wrap-aware)
        this._shipMoveX = genFunc.wrapDelta( gAIData.playerShipSprite.pos.x - this.lastShipX, gWrapSpan );
        this._shipToward = ((this._shipDx < 0) ? this._shipMoveX : -this._shipMoveX) * 1000 / Math.max( 1, highResTimer.elapsedTime );
        this.lastShipX = gAIData.playerShipSprite.pos.x;

        if( this.attackRun )
        {
            this._turnRate = gRunTurnRate;

            // Passed the player: carry on the same way until far enough past it, then back to avoiding
            if( !this.passed && (this._shipDx * this.runDir) <= 0 )
                this.passed = true;

            if( this.passed )
            {
                this.speed = gameDefs.PEST01_FLEE_SPEED;   // Gets away faster than the ship can follow without boost
                this._dx = this.runDir;
                this._dy = 0;
                this.evade();
                if( Math.abs( this._shipDx ) > gameDefs.PEST01_RUN_PAST_DIST )
                    this.startAvoid();
            }
            else
            {
                this._dx = this._shipDx;
                this._dy = Math.min( Math.max( gAIData.playerShipSprite.pos.y + this.runOffsetY, gCenterMinY ), gCenterMaxY ) - this.y;
            }

            if( this.modeTime > gameDefs.PEST01_RUN_MAX_TIME )
                this.startAvoid();

            return;
        }

        this._turnRate = gWanderTurnRate;

        // The player chasing it: within PEST01_CHASE_DIST and flying toward it at PEST01_CHASE_MIN_SPEED or more
        this._chased = (Math.abs( this._shipDx ) < gameDefs.PEST01_CHASE_DIST && this._shipToward > gameDefs.PEST01_CHASE_MIN_SPEED);
        this.chaseTime = this._chased ? (this.chaseTime + highResTimer.elapsedTime) : 0;

        // Avoided long enough, chased for a while, or the player caught up with it: attack run. When chased it's an
        // evade: it circles back around the player, passing it, and flees the other way.
        if( this.modeTime > this.avoidTime || this.chaseTime > this.evadeTime ||
            (this.modeTime > gameDefs.PEST01_AVOID_GRACE && Math.abs( this._shipDx ) < gameDefs.PEST01_CATCH_DIST) )
        {
            this.startRun();
            this.huntTarget();
            return;
        }

        this.updateRoamMode();

        if( this.needWaypoint )
            this.pickWaypoint();

        // The player coming after it: flee faster than the ship can follow without boost, to a waypoint farther
        // from the player than it is
        if( this._chased )
        {
            this.speed = gameDefs.PEST01_FLEE_SPEED;
            if( Math.abs( genFunc.wrapDelta( this.wayX - gAIData.playerShipSprite.pos.x, gWrapSpan ) ) < Math.abs( this._shipDx ) )
                this.pickWaypoint();
        }
        else
        {
            this.speed = gameDefs.PEST01_WANDER_SPEED;
        }

        this._dx = genFunc.wrapDelta( this.wayX - this.x, gWrapSpan );
        this._dy = this.wayY - this.y;

        if( ((this._dx * this._dx) + (this._dy * this._dy)) < (gameDefs.PEST01_WAYPOINT_DIST * gameDefs.PEST01_WAYPOINT_DIST) )
            this.pickWaypoint();

        if( this._chased )
            this.evade();
    }

    // 
    //  DESC: Fleeing from the player: zigzag, jinking up or down off its course (this._jink, PEST01_JINK_ANGLE_MIN/MAX)
    //        every PEST01_JINK_TIME_MIN/MAX, turning sharper (PEST01_FLEE_TURN_RATE), so the flock weaves and is harder
    //        to catch and shoot. Mostly flips each jink, always jinks back toward the middle near the edge of the band,
    //        and flips right away when it reaches the edge.
    //
    evade()
    {
        // Reached the edge of the band: jink the other way now (a zigzag, not a slide along the edge)
        this.jinkTime -= highResTimer.elapsedTime;
        if( (this.jinkUp > 0 && this.y >= gCenterMaxY) || (this.jinkUp < 0 && this.y <= gCenterMinY) )
            this.jinkTime = 0;

        if( this.jinkTime <= 0 )
        {
            this.jinkTime = genFunc.randomInt( gameDefs.PEST01_JINK_TIME_MIN, gameDefs.PEST01_JINK_TIME_MAX );
            this.jinkAngle = genFunc.randomInt( gameDefs.PEST01_JINK_ANGLE_MIN, gameDefs.PEST01_JINK_ANGLE_MAX ) * gDegToRad;

            if( this.y > gCenterMaxY - gameDefs.PEST01_JINK_EDGE )
                this.jinkUp = -1;
            else if( this.y < gCenterMinY + gameDefs.PEST01_JINK_EDGE )
                this.jinkUp = 1;
            else if( Math.random() < gameDefs.PEST01_JINK_FLIP_CHANCE )
                this.jinkUp = -this.jinkUp;
        }

        // A positive angle turns up going right and down going left
        this._jink = this.jinkUp * this.jinkAngle * ((this._dx < 0) ? -1 : 1);
        this._turnRate = gFleeTurnRate;
    }

    // 
    //  DESC: Have all the living members joined the regrouped flock?
    //
    allRegrouped()
    {
        for( let i = 0; i < this.members.length; ++i )
        {
            this._member = this.members[i];
            if( this._member !== null && this._member.swarmAlive && !this._member.regrouped )
                return false;
        }

        return true;
    }

    // 
    //  DESC: Once a frame (aiManager): move the swarm center in smooth curves. Docile, it
    //        wanders between waypoints around the player's area, and after PEST01_ATTACK_TIME the swarm breaks off
    //        anyway. After the scatter it waits at the regroup point until the members have joined, then hunts
    //        (huntTarget()).
    //
    update()
    {
        if( this.regrouping )
        {
            this.regroupTime += highResTimer.elapsedTime;
            if( this.allRegrouped() || this.regroupTime > gameDefs.PEST01_REGROUP_MAX_TIME )
            {
                this.regrouping = false;
                this.startAvoid();
            }

            return;
        }

        this.age += highResTimer.elapsedTime;

        // Drop in from above the screen, then wander off to the side
        if( this.descending )
        {
            this.easingY.execute();
            this.vx = 0;
            this.vy = (this.easingY.getValue() - this.y) * 1000 / highResTimer.elapsedTime;
            this.y = this.easingY.getValue();

            if( this.easingY.isFinished() )
            {
                this.descending = false;
                this.heading = (Math.random() < 0.5) ? 0 : Math.PI;
                this.needWaypoint = true;
            }

            return;
        }

        this._jink = 0;
        this._chased = false;

        if( this.disturbed )
        {
            this.huntTarget();
        }
        else
        {
            this.updateRoamMode();

            if( this.needWaypoint )
                this.pickWaypoint();

            this._dx = genFunc.wrapDelta( this.wayX - this.x, gWrapSpan );
            this._dy = this.wayY - this.y;

            if( ((this._dx * this._dx) + (this._dy * this._dy)) < (gameDefs.PEST01_WAYPOINT_DIST * gameDefs.PEST01_WAYPOINT_DIST) )
                this.pickWaypoint();

            this._turnRate = gWanderTurnRate;

            // Undisturbed long enough: the swarm turns angry and makes an attack run, without a scatter or regroup
            // (scattering for no reason looked odd)
            if( this.age > gameDefs.PEST01_ATTACK_TIME )
            {
                this.disturbed = true;
                this.skipScatter = true;
                this.regroupPicked = true;
                this.startAvoid();
                this.startRun();
            }
        }

        // Turn toward where it's heading (plus a jink when fleeing), limited by the turn rate
        this._turn = Math.atan2( this._dy, this._dx ) + this._jink - this.heading;
        if( this._turn > Math.PI )
            this._turn -= gTwoPi;
        else if( this._turn < -Math.PI )
            this._turn += gTwoPi;

        this._maxTurn = this._turnRate * highResTimer.elapsedTime;
        this.heading += Math.min( Math.max( this._turn, -this._maxTurn ), this._maxTurn );

        this.vx = Math.cos( this.heading ) * this.speed;
        this.vy = Math.sin( this.heading ) * this.speed;

        this._step = this.speed * highResTimer.elapsedTime / 1000;
        this.x += Math.cos( this.heading ) * this._step;
        this.y = Math.min( Math.max( this.y + (Math.sin( this.heading ) * this._step), gCenterMinY ), gCenterMaxY );

        if( this.x < -gameDefs.GAMEPLAY_LOOPING_WRAP_DIST )
            this.x += gWrapSpan;
        else if( this.x > gameDefs.GAMEPLAY_LOOPING_WRAP_DIST )
            this.x -= gWrapSpan;

    }
}


//
//  DESC: AI Pest01 base class - shared helpers
//
class AI_Pest01_base extends aiNode
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData );

        this.data = headNode.data;
        this.group = headNode.group;
        this.sprite = sprite;
        this.state = defs.EAIS_INIT;
    }

    // 
    //  DESC: Reset the node
    //
    reset()
    {
        this.state = defs.EAIS_INIT;
    }

    // 
    //  DESC: Wrap-aware X delta from this member to the player
    //
    shipDeltaX()
    {
        return genFunc.wrapDelta( this.data.playerShipSprite.pos.x - this.sprite.pos.x, gWrapSpan );
    }

    // 
    //  DESC: Is this member in view?
    //
    inView()
    {
        return this.data.camera.inViewWrapped( this.sprite.transPos, this.sprite.parentNode.radius, gWrapSpan );
    }

    // 
    //  DESC: Turn the nose (the art points right) toward the way it's flying, limited by PEST01_TURN_RATE.
    //        It may fly upside down going left.
    //
    face()
    {
        if( ((this.sprite.vx * this.sprite.vx) + (this.sprite.vy * this.sprite.vy)) > 400 )
            this.faceToward( Math.atan2( this.sprite.vy, this.sprite.vx ) );
        else
            this.sprite.setRotXYZ( 0, 0, this.sprite.faceAngle, false );
    }

    // 
    //  DESC: Turn the nose toward an angle, limited by PEST01_TURN_RATE
    //
    faceToward( angle )
    {
        this._turn = angle - this.sprite.faceAngle;
        if( this._turn > Math.PI )
            this._turn -= gTwoPi;
        else if( this._turn < -Math.PI )
            this._turn += gTwoPi;

        this._maxTurn = gTurnRate * highResTimer.elapsedTime;
        this.sprite.faceAngle += Math.min( Math.max( this._turn, -this._maxTurn ), this._maxTurn );
        if( this.sprite.faceAngle > Math.PI )
            this.sprite.faceAngle -= gTwoPi;
        else if( this.sprite.faceAngle < -Math.PI )
            this.sprite.faceAngle += gTwoPi;

        this.sprite.setRotXYZ( 0, 0, this.sprite.faceAngle, false );
    }

    // 
    //  DESC: Move by its velocity (sprite.vx/vy, px/s) and wrap at the map boundary. Nothing stops it at the top
    //        or bottom of the screen (a hard stop there looked like hitting an invisible wall): turnIntoBand()
    //        brings it back.
    //
    moveByVelocity()
    {
        this.sprite.incPosXYZ( this.sprite.vx * highResTimer.elapsedTime / 1000, this.sprite.vy * highResTimer.elapsedTime / 1000 );
        this.wrapX();
    }

    // 
    //  DESC: Turn back into the cruise band (PEST00_MIN_Y/MAX_Y) when out of it: a pull back in (PEST01_BAND_PULL per
    //        px out) plus a brake on its speed further out (PEST01_BAND_DAMP), so it curves back in quickly instead
    //        of coasting far above or below the screen. Its sideways speed is untouched, so it turns rather than
    //        stops (a hard stop and a speed cap at the edges both looked like hitting an invisible wall).
    //
    turnIntoBand()
    {
        if( this.sprite.pos.y > gameDefs.PEST00_MAX_Y )
            this.sprite.vy -= (((this.sprite.pos.y - gameDefs.PEST00_MAX_Y) * gameDefs.PEST01_BAND_PULL) +
                (Math.max( 0, this.sprite.vy ) * gameDefs.PEST01_BAND_DAMP)) * highResTimer.elapsedTime / 1000;
        else if( this.sprite.pos.y < gameDefs.PEST00_MIN_Y )
            this.sprite.vy += (((gameDefs.PEST00_MIN_Y - this.sprite.pos.y) * gameDefs.PEST01_BAND_PULL) +
                (Math.max( 0, -this.sprite.vy ) * gameDefs.PEST01_BAND_DAMP)) * highResTimer.elapsedTime / 1000;
    }

    // 
    //  DESC: Wrap the X position at the map boundary
    //
    wrapX()
    {
        if( this.sprite.pos.x < -gameDefs.GAMEPLAY_LOOPING_WRAP_DIST )
            this.sprite.incPosXYZ( gWrapSpan );
        else if( this.sprite.pos.x > gameDefs.GAMEPLAY_LOOPING_WRAP_DIST )
            this.sprite.incPosXYZ( -gWrapSpan );
    }


    // 
    //  DESC: Add a push away from the other members inside a distance (up to an amount, a speed or an
    //        acceleration) to this._wantX/Y
    //
    separate( dist, speed )
    {
        for( let i = 0; i < this.group.members.length; ++i )
        {
            this._member = this.group.members[i];
            if( this._member === null || this._member === this.sprite || !this._member.swarmAlive )
                continue;

            this._ox = genFunc.wrapDelta( this.sprite.pos.x - this._member.pos.x, gWrapSpan );
            this._oy = this.sprite.pos.y - this._member.pos.y;
            this._d = Math.sqrt( (this._ox * this._ox) + (this._oy * this._oy) );
            if( this._d < dist && this._d > 0.5 )
            {
                this._push = (1 - (this._d / dist)) * speed / this._d;
                this._wantX += this._ox * this._push;
                this._wantY += this._oy * this._push;
            }
        }
    }

    // 
    //  DESC: Add a push away from the player ship inside a distance (up to an amount, a speed or an
    //        acceleration) to this._wantX/Y
    //
    avoidShip( dist, amount )
    {
        this._ox = -this.shipDeltaX();
        this._oy = this.sprite.pos.y - this.data.playerShipSprite.pos.y;
        this._d = Math.sqrt( (this._ox * this._ox) + (this._oy * this._oy) );
        if( this._d < dist && this._d > 0.5 )
        {
            this._push = (1 - (this._d / dist)) * amount / this._d;
            this._wantX += this._ox * this._push;
            this._wantY += this._oy * this._push;
        }
    }

    // 
    //  DESC: Change the velocity (sprite.vx/vy) toward the wanted one (this._wantX/Y), limited by an acceleration (px/s/s)
    //
    steerVelocity( accel )
    {
        this._dvx = this._wantX - this.sprite.vx;
        this._dvy = this._wantY - this.sprite.vy;
        this._dv = Math.sqrt( (this._dvx * this._dvx) + (this._dvy * this._dvy) );
        this._maxDv = accel * highResTimer.elapsedTime / 1000;
        if( this._dv > this._maxDv )
        {
            this._dvx *= this._maxDv / this._dv;
            this._dvy *= this._maxDv / this._dv;
        }

        this.sprite.vx += this._dvx;
        this.sprite.vy += this._dvy;
    }

    // 
    //  DESC: Set the wanted velocity (this._wantX/Y) toward a point, up to a speed, slowing down near it
    //        (wanted speed = distance * arriveRate)
    //
    arriveAt( dx, dy, speed, arriveRate )
    {
        this._dist = Math.sqrt( (dx * dx) + (dy * dy) );
        this._wantX = 0;
        this._wantY = 0;
        if( this._dist > 1 )
        {
            this._speed = Math.min( speed, this._dist * arriveRate );
            this._wantX = dx / this._dist * this._speed;
            this._wantY = dy / this._dist * this._speed;
        }
    }

    // 
    //  DESC: Shoot at the player every so often while it's in view and the player is alive: straight at the
    //        player from wherever it is, whichever way it's facing (steering at the player to line its nose up
    //        didn't look good)
    //
    shoot()
    {
        this.sprite.fireTime -= highResTimer.elapsedTime;
        if( this.sprite.fireTime > 0 )
            return;

        if( !this.data.playerShipSprite.collisionComponent.enable || !this.inView() )
        {
            // Not in view: shoot soon after it comes into view (staggered, so they don't all fire together)
            this.sprite.fireTime = genFunc.randomInt( 200, 800 );
            return;
        }

        this._angle = Math.atan2( this.data.playerShipSprite.pos.y - this.sprite.pos.y, this.shipDeltaX() );
        this._shotSprite = this.data.enemyShotStrategy.create('pest01_shot').get();
        this._shotSprite.scriptComponent.prepare( 'shoot', this._shotSprite, this.sprite, this._angle );
        this.data.groupPlayer.play( 'pest01_shot' );

        this.sprite.fireTime = genFunc.randomInt( gameDefs.PEST01_FIRE_INTERVAL_MIN, gameDefs.PEST01_FIRE_INTERVAL_MAX );
    }

    // 
    //  DESC: Fly with the flock (boids): toward the middle of the other members (cohesion), matching their
    //        velocity (alignment), apart from the ones too close (separation), following the wandering swarm
    //        center (the leader), plus a slow wiggle so it never flies dead straight. Always moving, between
    //        PEST01_FLOCK_MIN_SPEED and PEST01_FLOCK_MAX_SPEED (PEST01_FAST_FLOCK_MAX_SPEED while the swarm
    //        center is faster than PEST01_WANDER_SPEED: attack run, fleeing). Used by the docile and the hunting (angry) flock.
    //
    flock()
    {
        // Middle and average velocity of the other members
        this._n = 0;
        this._cx = 0;
        this._cy = 0;
        this._avx = 0;
        this._avy = 0;
        for( let i = 0; i < this.group.members.length; ++i )
        {
            this._member = this.group.members[i];
            if( this._member === null || this._member === this.sprite || !this._member.swarmAlive )
                continue;

            this._n++;
            this._cx += genFunc.wrapDelta( this._member.pos.x - this.sprite.pos.x, gWrapSpan );
            this._cy += this._member.pos.y - this.sprite.pos.y;
            this._avx += this._member.vx;
            this._avy += this._member.vy;
        }

        // Acceleration (px/s/s) in this._wantX/Y
        this._wantX = 0;
        this._wantY = 0;
        if( this._n > 0 )
        {
            this._wantX += (this._cx / this._n) * gameDefs.PEST01_FLOCK_COHESION;
            this._wantY += (this._cy / this._n) * gameDefs.PEST01_FLOCK_COHESION;
            this._wantX += ((this._avx / this._n) - this.sprite.vx) * gameDefs.PEST01_FLOCK_ALIGNMENT;
            this._wantY += ((this._avy / this._n) - this.sprite.vy) * gameDefs.PEST01_FLOCK_ALIGNMENT;
        }

        // Follow the swarm center
        this._wantX += (genFunc.wrapDelta( this.group.x - this.sprite.pos.x, gWrapSpan ) * gameDefs.PEST01_FLOCK_LEADER) +
            ((this.group.vx - this.sprite.vx) * gameDefs.PEST01_FLOCK_LEADER_ALIGN);
        this._wantY += ((this.group.y - this.sprite.pos.y) * gameDefs.PEST01_FLOCK_LEADER) +
            ((this.group.vy - this.sprite.vy) * gameDefs.PEST01_FLOCK_LEADER_ALIGN);

        this.separate( gameDefs.PEST01_FLOCK_SEPARATION_DIST, gameDefs.PEST01_FLOCK_SEPARATION );

        // Part around the player ship, so the swarm doesn't fly into a ship that's sitting still
        // (only a shot or the player ramming it should set it off)
        this.avoidShip( gameDefs.PEST01_FLOCK_SHIP_CLEAR_DIST, gameDefs.PEST01_FLOCK_SHIP_CLEAR );

        // Wiggle
        this.sprite.wiggleAngle += this.sprite.wiggleRate * highResTimer.elapsedTime;
        this._wantX += Math.cos( this.sprite.wiggleAngle ) * gameDefs.PEST01_FLOCK_WIGGLE;
        this._wantY += Math.sin( this.sprite.wiggleAngle ) * gameDefs.PEST01_FLOCK_WIGGLE;

        // Limit the acceleration, apply it, and keep the speed in range
        this._a = Math.sqrt( (this._wantX * this._wantX) + (this._wantY * this._wantY) );
        if( this._a > gameDefs.PEST01_FLOCK_ACCEL )
        {
            this._wantX *= gameDefs.PEST01_FLOCK_ACCEL / this._a;
            this._wantY *= gameDefs.PEST01_FLOCK_ACCEL / this._a;
        }

        this.sprite.vx += this._wantX * highResTimer.elapsedTime / 1000;
        this.sprite.vy += this._wantY * highResTimer.elapsedTime / 1000;

        this._speed = Math.sqrt( (this.sprite.vx * this.sprite.vx) + (this.sprite.vy * this.sprite.vy) );
        this._maxSpeed = (this.group.speed > gameDefs.PEST01_WANDER_SPEED) ? gameDefs.PEST01_FAST_FLOCK_MAX_SPEED : gameDefs.PEST01_FLOCK_MAX_SPEED;
        if( this._speed > this._maxSpeed )
        {
            this.sprite.vx *= this._maxSpeed / this._speed;
            this.sprite.vy *= this._maxSpeed / this._speed;
        }
        else if( this._speed < gameDefs.PEST01_FLOCK_MIN_SPEED && this._speed > 0.01 )
        {
            this.sprite.vx *= gameDefs.PEST01_FLOCK_MIN_SPEED / this._speed;
            this.sprite.vy *= gameDefs.PEST01_FLOCK_MIN_SPEED / this._speed;
        }

        // Once the swarm has descended, turn back into the cruise band when it strays out (after the
        // acceleration limit, so it always works)
        if( !this.group.descending )
            this.turnIntoBand();

        this.sprite.incPosXYZ( this.sprite.vx * highResTimer.elapsedTime / 1000, this.sprite.vy * highResTimer.elapsedTime / 1000 );
        this.wrapX();
    }
}

//
//  DESC: AI Leaf node script. Set up the member when it spawns (passive art, nose down, its wiggle). Done at once.
//
class AI_Pest01_Spawn extends AI_Pest01_base
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData, headNode, sprite );
    }

    // 
    //  DESC: Init the per-member state
    //
    evaluate()
    {
        this.sprite.setFrame( 0 );                // Passive art
        this.sprite.faceAngle = -(Math.PI / 2);   // Nose down, it starts descending
        this.sprite.wiggleAngle = Math.random() * gTwoPi;
        this.sprite.wiggleRate = (gWiggleRateMin + (Math.random() * (gWiggleRateMax - gWiggleRateMin))) * ((Math.random() < 0.5) ? -1 : 1);

        return defs.EAIS_SUCCESS;
    }
}

//
//  DESC: AI Leaf node script. Fly as a flock around the swarm center (flock()), the docile swarm until it's disturbed
//        (AI_Pest01_Calm) and the angry one once it has regrouped. Never ends.
//
class AI_Pest01_Flock extends AI_Pest01_base
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData, headNode, sprite );
    }

    // 
    //  DESC: Fly with the flock
    //
    evaluate()
    {
        this.flock();
        this.face();

        return defs.EAIS_ACTIVE;
    }
}

//
//  DESC: AI Leaf node script. Disturbed: burst out from the swarm center (the tree times it: the scatter timeout in pest01.ai).
//        From here on it's angry: the tree shoots at the player in view (AI_Pest01_Shoot). The docile time ran out
//        (the swarm attacks without a scatter): done at once.
//
class AI_Pest01_Scatter extends AI_Pest01_base
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData, headNode, sprite );
    }

    // 
    //  DESC: Handle the scatter
    //
    evaluate()
    {
        if( this.state === defs.EAIS_INIT )
        {
            this.sprite.setFrame( 1 );   // Angry art
            this.sprite.regrouped = false;

            // The first shot (AI_Pest01_Shoot), staggered so they shoot during the scatter and while regrouping in view
            this.sprite.fireTime = genFunc.randomInt( gameDefs.PEST01_FIRST_SHOT_MIN, gameDefs.PEST01_FIRST_SHOT_MAX );

            // The docile time ran out: no scatter, it stays with the flock and attacks
            if( this.group.skipScatter )
            {
                this.sprite.regrouped = true;
                return this.state = defs.EAIS_SUCCESS;
            }

            // Out from the swarm center, give or take a bit (any way when it's right at the center)
            this._dx = genFunc.wrapDelta( this.sprite.pos.x - this.group.x, gWrapSpan );
            this._dy = this.sprite.pos.y - this.group.y;
            this._angle = ((Math.abs( this._dx ) + Math.abs( this._dy )) > 15) ? Math.atan2( this._dy, this._dx ) : Math.random() * gTwoPi;
            this._angle += (Math.random() - 0.5) * 0.6;

            this.sprite.vx = Math.cos( this._angle ) * gameDefs.PEST01_SCATTER_SPEED;
            this.sprite.vy = Math.sin( this._angle ) * gameDefs.PEST01_SCATTER_SPEED;
            this.state = defs.EAIS_ACTIVE;
        }

        if( this.state === defs.EAIS_ACTIVE )
        {
            this.turnIntoBand();
            this.moveByVelocity();
            this.face();
        }

        return this.state;
    }
}

//
//  DESC: AI Leaf node script. After the scatter, fly on its own to the regroup point somewhere else on the map (the
//        first member here picks it) until it joins the flock there. Kept apart from the other members and clear of
//        the ship. The docile time ran out (no scatter): already with the flock, done at once.
//
class AI_Pest01_Regroup extends AI_Pest01_base
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData, headNode, sprite );
    }

    // 
    //  DESC: Handle the regroup
    //
    evaluate()
    {
        if( this.state === defs.EAIS_INIT )
        {
            // The docile time ran out: already with the flock
            if( this.sprite.regrouped )
                return this.state = defs.EAIS_SUCCESS;

            if( !this.group.regroupPicked )
                this.group.pickRegroupPoint();

            this.state = defs.EAIS_ACTIVE;
        }

        if( this.state === defs.EAIS_ACTIVE )
        {
            // Close enough: it joins the flock (the Flock leaf moves it this frame, the tree hands over at once)
            this._dx = genFunc.wrapDelta( this.group.x - this.sprite.pos.x, gWrapSpan );
            this._dy = this.group.y - this.sprite.pos.y;
            if( ((this._dx * this._dx) + (this._dy * this._dy)) < (gameDefs.PEST01_REGROUP_JOIN_DIST * gameDefs.PEST01_REGROUP_JOIN_DIST) )
            {
                this.sprite.regrouped = true;
                this.state = defs.EAIS_SUCCESS;
                return this.state;
            }

            this.arriveAt( this._dx, this._dy, gameDefs.PEST01_REGROUP_SPEED, gameDefs.PEST01_ARRIVE_RATE );
            this.separate( gameDefs.PEST01_SEPARATION_DIST, gameDefs.PEST01_SEPARATION_SPEED );
            this.avoidShip( gameDefs.PEST01_SHIP_CLEAR_DIST, gameDefs.PEST01_SHIP_CLEAR_SPEED );
            this.steerVelocity( gameDefs.PEST01_REGROUP_ACCEL );
            this.turnIntoBand();
            this.moveByVelocity();
            this.face();
        }

        return this.state;
    }
}

//
//  DESC: AI Leaf node script. Angry: shoot at the player every so often while in view (shoot()). Runs in the
//        background next to the scatter, regroup and flock (a parallel); never ends.
//
class AI_Pest01_Shoot extends AI_Pest01_base
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData, headNode, sprite );
    }

    // 
    //  DESC: Shoot
    //
    evaluate()
    {
        this.shoot();

        return defs.EAIS_ACTIVE;
    }
}

//
//  DESC: AI condition. The swarm hasn't been disturbed (shot, rammed or the docile time ran out)
//
class AI_Pest01_Calm extends AICondition
{
    check()
    {
        return !this.group.disturbed;
    }
}

// 
//  DESC: Load scripts
//
export function loadScripts()
{
    scriptManager.set( 'AI_Pest01_Group',
        () => { return new AI_Pest01_Group(); } );

    scriptManager.set( 'AI_Pest01_Spawn',
        ( nodeData, headNode, sprite ) => { return new AI_Pest01_Spawn( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Pest01_Flock',
        ( nodeData, headNode, sprite ) => { return new AI_Pest01_Flock( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Pest01_Scatter',
        ( nodeData, headNode, sprite ) => { return new AI_Pest01_Scatter( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Pest01_Regroup',
        ( nodeData, headNode, sprite ) => { return new AI_Pest01_Regroup( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Pest01_Shoot',
        ( nodeData, headNode, sprite ) => { return new AI_Pest01_Shoot( nodeData, headNode, sprite ); } );

    scriptManager.set( 'AI_Pest01_Calm',
        ( nodeData, headNode, sprite ) => { return new AI_Pest01_Calm( nodeData, headNode, sprite ); } );
}
