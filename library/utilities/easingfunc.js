
// 
//  FILE NAME: easingfunc.js
//  DESC:      Class for holding easing scripts
//

"use strict";
import { highResTimer } from './highresolutiontimer';

export const CLEAR_EASING_FUNC = true,
             KEEP_EASING_FUNC = false;

// Used by the elastic functions
const PI2 = Math.PI * 2;

// The getters that take no parameters return one shared function, so they don't allocate
// (ex: easing.getLinear() during gameplay). The ones with parameters build a new one per call.

// 
//  DESC: linear
//
const LINEAR = (time) => time;
export function getLinear()
{
    return LINEAR;
}

// 
//  DESC: Pow functions - default parameter, 2, 3, 4, 5
//
export function getPowIn( pow )
{
    return (time) => Math.pow( time, pow );
}

export function getPowOut( pow )
{
    return (time) => 1 - Math.pow( 1-time, pow );
}

export function getPowInOut( pow )
{
    return (time) =>
        {
            if( (time *= 2) < 1 )
                return 0.5 * Math.pow(time, pow);

            return 1-0.5 * Math.abs( Math.pow( 2-time, pow ) );
        }
}

// 
//  DESC: Quad functions
//

// Accelerating from zero velocity
const QUAD_IN = (time) => time * time;
export function getQuadIn()
{
    return QUAD_IN;
}

// Decelerating to zero velocity
const QUAD_OUT = (time) => time * (2 - time);
export function getQuadOut()
{
    return QUAD_OUT;
}

// Acceleration until halfway, then deceleration
const QUAD_IN_OUT = (time) => time < 0.5 ? 2 * time * time : - 1 + ( 4 - 2 * time ) * time;
export function getQuadInOut()
{
    return QUAD_IN_OUT;
}

// 
//  DESC: Cube functions
//

// Accelerating from zero velocity
const CUBIC_IN = (time) => time * time * time;
export function getCubicIn()
{
    return CUBIC_IN;
}

// Decelerating to zero velocity
const CUBIC_OUT = (time) => (--time) * time * time + 1;
export function getCubicOut()
{
    return CUBIC_OUT;
}

// Acceleration until halfway, then deceleration
const CUBIC_IN_OUT = (time) => time < 0.5 ? 4 * time * time * time : ( time - 1 ) * ( 2 * time - 2 ) * ( 2 * time - 2 ) + 1;
export function getCubicInOut()
{
    return CUBIC_IN_OUT;
}

// 
//  DESC: Quart functions
//

// Accelerating from zero velocity
const QUART_IN = (time) => time * time * time * time;
export function getQuartIn()
{
    return QUART_IN;
}

// Decelerating to zero velocity
const QUART_OUT = (time) => 1 - (--time) * time * time * time;
export function getQuartOut()
{
    return QUART_OUT;
}

// Acceleration until halfway, then deceleration
const QUART_IN_OUT = (time) => time < 0.5 ? 8 * time * time * time * time : 1 - 8 * (--time) * time * time * time;
export function getQuartInOut()
{
    return QUART_IN_OUT;
}

// 
//  DESC: Sine functions
//
const SINE_IN = (time) => -1 * Math.cos( time * ( Math.PI / 2 ) ) + 1;
export function getSineIn()
{
    return SINE_IN;
}

const SINE_OUT = (time) => Math.sin( time * ( Math.PI / 2 ) );
export function getSineOut()
{
    return SINE_OUT;
}

const SINE_IN_OUT = (time) => -0.5 * ( Math.cos( Math.PI * time ) - 1 ); ;
export function getSineInOut()
{
    return SINE_IN_OUT;
}

// 
//  DESC: Back functions - default parameter, 1.7
//
export function getBackIn( amount )
{
    return (time) =>  time * time * ((amount + 1) * time - amount);
}

export function getBackOut( amount )
{
    return (time) => (--time * time * ((amount + 1) * time + amount) + 1);
}

export function getBackInOut( amount )
{
    amount *= 1.525;
    
    return (time) =>
        {
            if( (time *= 2) < 1 )
                return 0.5 * (time * time * ((amount + 1) * time-amount));

            return 0.5*((time -= 2) * time * ((amount + 1) * time + amount) + 2);
        }
}

// 
//  DESC: Circle functions
//
const CIRCLE_IN = (time) => -(Math.sqrt(1 - time * time) - 1);
export function getCircleIn()
{
    return CIRCLE_IN;
}

const CIRCLE_OUT = (time) => Math.sqrt(1-(--time) * time);
export function getCircleOut()
{
    return CIRCLE_OUT;
}

const CIRCLE_IN_OUT = (time) =>
{
    if( (time *= 2) < 1 )
        return -0.5 * (Math.sqrt(1 - time * time) - 1);

    return 0.5 * (Math.sqrt(1 - (time -= 2) * time) + 1);
};
export function getCircleInOut()
{
    return CIRCLE_IN_OUT;
}

// 
//  DESC: Bounce functions
//
function bounce( time )
{
    if( time < 1 / 2.75 )
    {
        return (7.5625 * time * time);
    }
    else if( time < 2 / 2.75)
    {
        return (7.5625 * (time -= 1.5/2.75) * time + 0.75);
    }
    else if( time < 2.5 / 2.75 )
    {
        return (7.5625 * (time -= 2.25 / 2.75) * time + 0.9375);
    }
    else
    {
        return (7.5625 * (time -= 2.625 / 2.75) * time + 0.984375);
    }
}

const BOUNCE_IN = (time) => 1 - bounce( 1 - time );
export function getBounceIn()
{
    return BOUNCE_IN;
}

const BOUNCE_OUT = (time) => bounce( time );
export function getBounceOut()
{
    return BOUNCE_OUT;
}

const BOUNCE_IN_OUT = (time) =>
{
    // First half: bounce in (mirrored bounce out) over half the time
    if( time < 0.5 )
        return (1 - bounce( 1 - (time * 2) )) * 0.5;

    return bounce( time * 2-1 ) * 0.5 + 0.5;
};
export function getBounceInOut()
{
    return BOUNCE_IN_OUT;
}

// 
//  DESC: Elastic functions - default parameter, 1, 0.3. An amplitude below 1 is taken as 1
//        (asin( 1 / amplitude ) has no value below it, which made every point NaN).
//
export function getElasticIn( amplitude, period )
{
    let amp = Math.max( amplitude, 1 );
    let s = period / PI2 * Math.asin( 1 / amp );

    return (time) =>
        { 
            if( time == 0 || time == 1 )
                return time;
            
            return -(amp * Math.pow(2, 10 * (time -= 1)) * Math.sin((time - s) * PI2 / period));
        }
}

export function getElasticOut( amplitude, period )
{
    let amp = Math.max( amplitude, 1 );
    let s = period / PI2 * Math.asin( 1 / amp );

    return (time) =>
        {
            if( time == 0 || time == 1 )
                return time;
            
            return (amp * Math.pow(2, -10 * time) * Math.sin((time - s) * PI2 / period )+1);
        }
}

export function getElasticInOut( amplitude, period )
{
    let amp = Math.max( amplitude, 1 );
    let s = period / PI2 * Math.asin( 1 / amp );

    return (time) =>
        {
            if( time == 0 || time == 1 )
                return time;
            
            if( (time *= 2) < 1)
                return -0.5 * (amp * Math.pow(2, 10 * (time -= 1)) * Math.sin( (time - s) * PI2 / period ));
            
            return amp * Math.pow( 2, -10 * (time -= 1)) * Math.sin((time - s) * PI2 / period) * 0.5 + 1;
        }
}

//
//  DESC: Easing class for singular value
//
export class ValueTo
{
    constructor()
    {
        this.clear();
        this.easingFunc = null;
    }

    // 
    //  DESC: Set back to a pre-init state
    //
    clear(clearEasingFunc = false)
    {
        this.start = 0;
        this.end = 0;
        this.current = 0.0;
        this.time = 0.0;
        this.totalTime = 0;
        this.dif = 0;
        this.finished = false;

        if(clearEasingFunc === CLEAR_EASING_FUNC)
            this.easingFunc = null;
    }
    
    // 
    //  DESC: Init the script for use
    //  NOTE: totalTime in seconds
    //
    init( start, end, totalTime, easingFunc, resetCurrent = false )
    {
        if(resetCurrent)
            this.current = 0.0;
        else
            this.current = start;

        this.start = start;
        this.end = end;
        this.time = 0.0;
        this.totalTime = totalTime * 1000;
        this.dif = end - start;
        this.finished = false;
        this.easingFunc = easingFunc;
    }
    
    // 
    //  DESC: Advance the easing by the frame time
    //
    execute()
    {
        this.time += highResTimer.elapsedTime;

        if( this.time < this.totalTime )
            this.current = (this.dif * this.easingFunc( this.time / this.totalTime )) + this.start;
        
        else
            this.finished = true;
    }
    
    // 
    //  DESC: Get the current value
    //
    getValue()
    {
        if( this.finished )
            return this.end;
        else
            return this.current;
    }

    // 
    //  DESC: Force the easing to finish
    //
    finish()
    {
        this.time = this.totalTime;
        this.finished = true;
        this.current = this.end;
    }
    
    // 
    //  DESC: Finished access function
    //
    isFinished() { return this.finished; }

    // 
    //  DESC: Is this class initialized
    //
    isInitialized() { return this.easingFunc !== null; }
}