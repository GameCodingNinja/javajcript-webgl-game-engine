
//
//  FILE NAME: levelscripts.js
//  DESC:      scripts for the level
//

"use strict";

import { scriptManager } from '../../../library/script/scriptmanager';
import { highResTimer } from '../../../library/utilities/highresolutiontimer';
import { strategyManager } from '../../../library/strategy/strategymanager';
import { settings } from '../../../library/utilities/settings';
import { eventManager } from '../../../library/managers/eventmanager';
import { cameraManager } from '../../../library/managers/cameramanager';
import { Point } from '../../../library/common/point';
import * as utilScripts from './utilityscripts';
import * as genFunc from '../../../library/utilities/genfunc';
import * as gameDefs from '../state/gamedefs';


//
//  DESC: Script for handling player ship explosion
//
class Explode_animation
{
    constructor( sprite, projectileSprite, shipSprite, offsetX = 0, offsetY = 0 )
    {
        // Setup the animation
        this.explodeAnim = new utilScripts.PlayAnim();

        // Allocate the dif point
        this.dif = new Point();

        // Continues the init
        this.recycle( sprite, projectileSprite, shipSprite, offsetX, offsetY );
    }

    // 
    //  DESC: Recycle the script
    //        offsetX/offsetY optionally shift the explosion from its computed position
    //
    recycle( sprite, projectileSprite, shipSprite, offsetX = 0, offsetY = 0 )
    {
        this.sprite = sprite;
        this.shipSprite = shipSprite

        // This resets the animation
        this.explodeAnim.init( 24, false, this.sprite );

        this._xPos = projectileSprite.pos.x;
        this._yPos = projectileSprite.pos.y

        // The ship's position at its last transform, where its collision shape was when the hit was detected.
        // Its pos may already be a frame's move ahead (the enemies update before the player shots, and the
        // player ship moves before both), which put the explosion behind a ship flying away and inside one
        // flying at the shooter.
        this._shipPos = shipSprite.transPos;

        if( shipSprite.parentNode.userId == gameDefs.PLAYER_SHIP_ID)
        {
            if(projectileSprite.parentNode.userId == gameDefs.WRECK00_SHIP_ID || projectileSprite.parentNode.userId == gameDefs.PEST00_SHIP_ID)
            {
                this._xPos += (this._shipPos.x - projectileSprite.pos.x) * 0.3;
                this._yPos += (this._shipPos.y - projectileSprite.pos.y) * 0.6;
            }
            else if(projectileSprite.parentNode.userId == gameDefs.MINI_BOSS_00_SHIP_ID ||
                    projectileSprite.parentNode.userId == gameDefs.MINI_BOSS_01_SHIP_ID ||
                    projectileSprite.parentNode.userId == gameDefs.BOSS00_SHIP_ID)
            {
                // mini_boss_00, mini_boss_01, boss: center the explosion on the player ship, then shift it
                // a little toward the enemy, i.e. the side of the collision (X and Y shifted separately)
                this._dx = genFunc.wrapDelta( projectileSprite.pos.x - this._shipPos.x, gameDefs.GAMEPLAY_LOOPING_WRAP_DIST * 2 );

                this._xPos = this._shipPos.x + ((this._dx < 0) ? -gameDefs.RAM_EXPLODE_SHIFT_X : gameDefs.RAM_EXPLODE_SHIFT_X);
                this._yPos = this._shipPos.y + ((projectileSprite.pos.y < this._shipPos.y) ? -gameDefs.RAM_EXPLODE_SHIFT_Y : gameDefs.RAM_EXPLODE_SHIFT_Y);
            }
        }
        else if(projectileSprite.parentNode.userId == gameDefs.PLAYER_SHOT_ID &&
                (shipSprite.parentNode.userId == gameDefs.WRECK00_SHIP_ID || shipSprite.parentNode.userId == gameDefs.PEST00_SHIP_ID))
        {
            this._xPos = this._shipPos.x;

            // Offset a bit relitive to where the projectile hit
            if(projectileSprite.rot.y > 1.0)
            {
                this._xPos += 10;
            }
            else
            {
                this._xPos -= 10;
            }
        }

        this._xPos += offsetX;
        this._yPos += offsetY;

        // Create an explode graphic node and translate it to the projectile sprite
        this.explodeAnim.sprite.setPosXYZ( this._xPos, this._yPos );
        this.explodeAnim.sprite.transform();

        // Its offset from the ship, measured where the hit was detected, so it stays on that spot as the ship moves.
        // Wrapped, because the ship's pos and transPos are a map span apart on the frame it wraps.
        // Use the NoGC approach that uses a temporary variable
        this.dif.copy( this._shipPos.getDistanceNoGC( this.explodeAnim.sprite.pos ) );
        this.dif.x = genFunc.wrapDelta( this.dif.x, gameDefs.GAMEPLAY_LOOPING_WRAP_DIST * 2 );

        this._yRot = projectileSprite.rot.y;
        if( projectileSprite.parentNode.name == 'player_ship' )
            this._yRot = projectileSprite.parentNode.nodeAry[2].object.rot.y;
    }
    
    // 
    //  DESC: Execute this script object
    //
    execute()
    {
        // Translate the position of the explosion to the object being hit
        this.explodeAnim.sprite.setPosXYZ( this.shipSprite.pos.x - this.dif.x, this.shipSprite.pos.y - this.dif.y);

        if( this.explodeAnim.execute() )
        {
            this.explodeAnim.sprite.parentNode.strategy.recycle( this.explodeAnim.sprite.parentNode );

            return true;
        }

        return false;
    }
}

//
//  DESC: Script for handling building being destroy
//
class Building_Die
{
    constructor( sprite )
    {
        this.rotDir = 0.005;

        // Continues the init
        this.recycle( sprite );
    }

    // 
    //  DESC: Recycle the script
    //
    recycle( sprite )
    {
        this.sprite = sprite;

        // Flag indicating this building was destroyed
        this.sprite.destroyed = true;

        if( genFunc.randomInt( 0, 1 ) === 0 )
            this.rotDir = -0.005;
    }
    
    // 
    //  DESC: Execute this script object
    //
    execute()
    {
        if( (this.sprite.pos.y + this.sprite.parentNode.radius) > -settings.deviceRes_half.h )
        {
            this.sprite.incPosXYZ( 0, -(0.05 * highResTimer.elapsedTime) );
            this.sprite.incRotXYZ( 0, 0, this.rotDir * highResTimer.elapsedTime );

            return false;
        }

        this.sprite.toBeDeleted = true;

        // We are done with this sprite, queue it up to be deleted
        strategyManager.get('_buildings_').recycle( this.sprite.parentNode );

        // Send a message to keep track of buildings being destroyed
        eventManager.dispatchEvent( gameDefs.EGE_BUILDING_DESTROYED );
        
        return true;
    }
}

//
//  DESC: Script for handling wreck00 ship colliding with the player ship
//
class EnemyShip_CheckForCollideWithPlayer
{
    constructor( sprite )
    {
        // Player ship
        this.playerShipStrategy = strategyManager.get('_player_ship_');
        this.camera = cameraManager.get('levelCamera');

        // Continues the init
        this.recycle( sprite );
    }

    // 
    //  DESC: Recycle the script
    //
    recycle( sprite )
    {
        this.sprite = sprite;
        this.playerShipSprite = this.playerShipStrategy.get('player_ship').get();
    }
    
    // 
    //  DESC: Execute this script object
    //
    execute()
    {
        // This wreck00 needs to be in view to possibly collide with the player
        if( this.camera.inView( this.sprite.transPos, this.sprite.parentNode.radius ) )
        {
            if( this.sprite.collisionComponent.checkForCollision( this.playerShipStrategy.nodeAry, this.playerShipSprite.shieldOn ) )
                if(this.sprite.collisionComponent.enable == false)
                    return true;
        }

        return false;
    }
}

//
//  DESC: Health character animation
//
class HealthCharacter_Animation
{
    constructor( sprite )
    {
        this.animate = new utilScripts.PlayAnim();

        // Continues the init
        this.recycle( sprite );
    }

    // 
    //  DESC: Recycle the script
    //
    recycle( sprite )
    {
        this.animate.init( 1.5, true, sprite );
    }
    
    // 
    //  DESC: Execute this script object
    //
    execute()
    {
        this.animate.execute();
        return false;
    }
}

//
//  DESC: Common script for handling enemy getting hit
//
class HealthCharacter_Hit
{
    constructor( sprite, projectileSprite )
    {
        // Get the enemy strategy to create the explosion animation
        this.enemyStrategy = strategyManager.get('_enemy_');

        // Continues the init
        this.recycle( sprite, projectileSprite );
    }

    // 
    //  DESC: Recycle the script
    //
    recycle( sprite, projectileSprite )
    {
        this.sprite = sprite;

        // Create an explode graphic node and translate it to the projectile sprite and execute the script
        this._explodeSprite = this.enemyStrategy.create('explode').get();
        this._explodeSprite.prepareScript( 'explode', projectileSprite, this.sprite );

        // Hide the projectile and allow it to be recycled from the script moving it
        if( projectileSprite.parentNode.name === 'player_shot' )
        {
            projectileSprite.setVisible( false );
            // The projectile sprite script will recycle itself
        }
    }
    
    // 
    //  DESC: Execute this script object
    //
    execute()
    {
        // We are done with these sprites, queue it up to be recycled
        this.enemyStrategy.recycle( this.sprite.parentNode );
        this.enemyStrategy.recycle( 'help' );

        return true;
    }
}

// 
//  DESC: Load scripts
//
export function loadScripts()
{
    scriptManager.set( 'Explode_animation',
            ( sprite, projectileSprite, shipSprite, offsetX, offsetY ) => { return new Explode_animation( sprite, projectileSprite, shipSprite, offsetX, offsetY ); } );

    scriptManager.set( 'EnemyShip_CheckForCollideWithPlayer',
        ( sprite ) => { return new EnemyShip_CheckForCollideWithPlayer( sprite ); } );

    scriptManager.set( 'Building_Die',
        ( sprite ) => { return new Building_Die( sprite ); } );

    scriptManager.set( 'HealthCharacter_Animation',
        ( sprite ) => { return new HealthCharacter_Animation( sprite ); } );

    scriptManager.set( 'HealthCharacter_Hit',
                ( sprite, projectileSprite ) => { return new HealthCharacter_Hit( sprite, projectileSprite ); } );
}
