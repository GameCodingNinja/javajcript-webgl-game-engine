
// 
//  FILE NAME: physicsworld2d.js
//  DESC:      Wrapper class for Box2D's b2World
//

"use strict";

import { highResTimer } from '../utilities/highresolutiontimer';
import * as parseHelper from '../utilities/xmlparsehelper';
import * as planck from 'planck-js';

// The most fixed steps one frame runs, so a long stall can't make the simulation fall further behind
const MAX_STEPS_PER_FRAME = 5;

export class PhysicsWorld2D
{
    constructor()
    {
        // Box2D world
        this.world = planck.World();
        
        // All bodies that are handled by this physics world
        this.bodyAry = [];

        // If we're actively running simulations
        this.active = false;

        // Timer to let us know when to do another step
        this.timer = 0;

        // The amount of time to simulate in milliseconds
        this.stepTime = 0;

        // The amount of time to simulate in Seconds
        this.stepTimeSec = 0;

        // The number of velocity and position steps to calculate
        this.velStepCount = 0;
        this.posStepCount = 0;

        // pixels per meter scaler
        this.pixelsPerMeter = 0;
    }
    
    //
    //  DESC: Load the physics world from XML node. Throws, naming the file, for bad data.
    //
    loadFromNode( node, filePath )
    {
        let desc = `Physics world (${filePath})`;

        // Get the world's settings, if any are set
        let settingsNode = node.querySelector( ':scope > settings' );
        if( settingsNode )
            this.active = parseHelper.loadBool( settingsNode, 'active', desc, this.active );

        // Get the world's gravity, if any are set
        let gravityNode = node.querySelector( ':scope > gravity' );
        if( gravityNode )
        {
            this.world.setGravity( planck.Vec2(
                parseHelper.loadNumber( gravityNode, 'x', desc ),
                parseHelper.loadNumber( gravityNode, 'y', desc ) ) );
        }

        // Get the stepping which determines how accurate the physics are
        let steppingNode = node.querySelector( ':scope > stepping' );
        if( steppingNode )
        {
            this.velStepCount = parseHelper.loadNumber( steppingNode, 'velocity', desc );
            this.posStepCount = parseHelper.loadNumber( steppingNode, 'position', desc );

            let fps = parseHelper.loadNumber( steppingNode, 'fps', desc );
            if( !(fps > 1) )
                throw new Error( `${desc}: <stepping fps="${fps}"> must be above 1!` );

            this.setFPS( fps );
        }

        // Get the conversion of pixels per meter because Box2D works in meters
        let conversionNode = node.querySelector( ':scope > conversion' );
        if( conversionNode )
            this.pixelsPerMeter = parseHelper.loadNumber( conversionNode, 'pixelsPerMeter', desc );

        if( !(this.pixelsPerMeter > 0) )
            throw new Error( `${desc}: needs <conversion pixelsPerMeter> above 0!` );
    }
    
    //
    //  DESC: Create a physics body
    //  NOTE: Function should only be called from physics component
    //
    createBody( def )
    {
        let body = this.world.createBody( def );

        if( body === null )
            throw new Error( `Error creating physics body!` );

        this.bodyAry.push( body );

        return body;
    }
    
    //
    //  DESC: Destroy a physics body
    //  NOTE: Function should only be called from physics component
    //
    destroyBody( body )
    {
        let index = this.bodyAry.indexOf( body );

        if( index !== -1 )
        {
            // Destroy the body
            this.world.destroyBody( body );

            // Remove the body from the array
            this.bodyAry.splice( index, 1 );
        }
    }
    
    //
    //  DESC: Perform fixed time step physics simulation: one step for every step time that passed
    //
    fixedTimeStep()
    {
        if( this.active )
        {
            // Increment the timer
            this.timer += highResTimer.elapsedTime;

            let steps = 0;
            while( this.timer >= this.stepTime && steps < MAX_STEPS_PER_FRAME )
            {
                this.world.step( this.stepTimeSec, this.velStepCount, this.posStepCount );
                this.timer -= this.stepTime;
                ++steps;
            }

            // Too far behind: drop the rest instead of catching up over the next frames
            if( this.timer >= this.stepTime )
                this.timer = 0;
        }
    }

    //
    //  DESC: Perform variable time step physics simulation
    //
    variableTimeStep()
    {
        if( this.active )
        {
            // Begin the physics world step
            this.world.step( highResTimer.elapsedTime / 1000.0, this.velStepCount, this.posStepCount );
        }
    }
    
    //
    //  DESC: Set the fps to run the simulation at
    //
    setFPS( fps )
    {
        // Make sure we don't have a negative or zero fps
        if( fps > 1.0 )
        {
            // Calculate the step parameters
            this.stepTimeSec = 1.0 / fps;
            this.stepTime = this.stepTimeSec * 1000.0;

            // Set the timer so that we'll begin a step next time we call Update
            this.timer = this.stepTime;
        }
    }
}
