
// 
//  FILE NAME: uimeter.js
//  DESC:      Class for user interface meters
//

"use strict";

import { Timer } from '../utilities/timer';
import { highResTimer } from '../utilities/highresolutiontimer';
import { Size } from '../common/size';
import { UIControl } from './uicontrol';
import * as uiControlDefs from '../gui/uicontroldefs';

// EBangType
const EBT_RAMP_UP = 0,
      EBT_LINEAR  = 1,
      EBT_HYBRID  = 2;
    
// EScaleType
const EST_AXIS     = 0,
      EST_ACCURATE = 1;
      
class BangRange
{
    constructor( target, bangType, velocity, estimatedTime, slowStartTime )
    {
        this.target = target;
        this.bangType = bangType;
        this.velocity = velocity;
        this.estimatedTime = estimatedTime;
        this.slowStartTime = slowStartTime;
    }
}

export class UIMeter extends UIControl
{
    constructor( group )
    {
        super( group );
        
        this.type = uiControlDefs.ECT_METER;
        
        // Current value
        this.currentValue = 0;

        // Target value
        this.targetValue = 0;

        // Velocity value
        this.velocity = 0;

        // Terminal velocity value
        this.terminalVelocity = 0;

        // Acceleration value
        this.acceleration = 0;

        // Impulse value
        this.impulse = 0;

        // last value
        this.lastValue = 0;

        // fast bang time amount
        this.fastBangTime = 0;

        // bang up flag
        this.bangUp = false;

        // Slow start timer
        this.startUpTimer = new Timer;

        // Current bang range
        this.bangRange = new BangRange;

        // Sprite reference to font
        this.fontSprite = null;

        // Bang range value
        this.bangRangeAry = [];

        // Max font string size for this meter. Null means the string isn't fitted.
        this.maxFontStrSize = null;

        // Whole number shown in the meter. Null forces the next display.
        this.displayedValue = null;

        // The amount to scale the font by to fit within the meter
        this.bangScaleAdjustment = new Size(1, 1);

        // Scale on axis or accurate
        this.scaleType = EST_AXIS;
    }
    
    //
    //  DESC: Load the control info from XML node
    //
    loadFromNode( node )
    {
        super.loadFromNode( node );

        // Get the bang range info
        let bangRangeNode = node.querySelector( ':scope > bangRange' );
        if( bangRangeNode )
        {
            // Get the fast bang time
            this.fastBangTime = Number(bangRangeNode.getAttribute( 'fastBangTime' ));

            // Set the scale type - How the font is scaled to fit within the meter
            let attr = bangRangeNode.getAttribute( 'scaleType' );
            if( attr === 'accurate' )
                this.scaleType = EST_ACCURATE;
            else if( attr && (attr !== 'axis') )
                console.warn( `Unknown meter scaleType: "${attr}" in control "${this.name}"` );

            let rangeNode = bangRangeNode.querySelectorAll( ':scope > range' );
            if( rangeNode.length === 0 )
                throw new Error( `Meter <bangRange> needs at least one <range>! (${this.name})` );

            for( let i = 0; i < rangeNode.length; ++i )
            {
                attr = rangeNode[i].getAttribute( 'bangUpType' );
                let bangType = EBT_RAMP_UP;
                if( attr === 'linear' )
                    bangType = EBT_LINEAR;
                else if( attr === 'hybrid' )
                    bangType = EBT_HYBRID;
                else if( attr && (attr !== 'rampUp') )
                    console.warn( `Unknown meter bangUpType: "${attr}" in control "${this.name}"` );

                this.bangRangeAry.push( new BangRange(
                    Number(rangeNode[i].getAttribute( 'target' )),
                    bangType,
                    Number(rangeNode[i].getAttribute( 'velocity' )),
                    Number(rangeNode[i].getAttribute( 'estimatedTime' )),
                    Number(rangeNode[i].getAttribute( 'slowStartTime' )) ) );
            }
        }

        // Get the max size of the font string to fit within this meter.
        // As the string gets bigger, it will be scaled to fit.
        let sizeNode = node.querySelector( ':scope > size' );
        if( sizeNode )
        {
            this.maxFontStrSize = new Size( Number(sizeNode.getAttribute( 'width' )), Number(sizeNode.getAttribute( 'height' )) );

            if( !(this.maxFontStrSize.w > 0) || !(this.maxFontStrSize.h > 0) )
                throw new Error( `Meter <size> width and height must be above 0! (${this.name})` );
        }

        // Display the current value
        this.displayValue();
    }

    //
    //  DESC: Load the control specific info from XML node
    //
    loadControlFromNode( controlNode )
    {
        // Call the parent
        super.loadControlFromNode( controlNode );

        // Find the sprite that renders the font
        this.findFontSprite();
    }
    
    //
    //  DESC: Find the sprite that renders the font
    //        NOTE: Should always be the last font sprite in the sprite list
    //
    findFontSprite()
    {
        for( let i = 0; i < this.spriteAry.length; ++i )
        {
            if( this.spriteAry[i].visualComponent.isFontSprite() )
                this.fontSprite = this.spriteAry[i];
        }

        if( this.fontSprite === null )
            throw new Error( `UI Meter doesn't have a sprite for rendering a font string (${this.name}).` );
    }

    //
    //  DESC: Set the amount to the meter without banging up
    //
    set( amount )
    {
        if( amount !== this.currentValue )
        {
            this.lastValue = this.currentValue;
            this.currentValue = this.targetValue = amount;

            // Display the value in the meter at full size
            this.resetFitScale();
            this.displayValue();
        }
    }

    //
    //  DESC: Start the bang range
    //
    startBangUp( amount )
    {
        if( amount !== this.currentValue )
        {
            this.targetValue = amount;
            this.bangUp = true;

            this.setBangRange();
        }
    }

    //
    //  DESC: Increment the bang up target
    //
    incBangUp( amount )
    {
        this.targetValue += amount;
        this.bangUp = true;

        this.setBangRange();
    }

    //
    //  DESC: Set the bang range
    //
    setBangRange()
    {
        if( this.bangRangeAry.length === 0 )
            throw new Error( `Meter has no <bangRange> <range> to bang up with! (${this.name})` );

        for( let i = 0; i < this.bangRangeAry.length; ++i )
        {
            if( (this.targetValue - this.currentValue) <= this.bangRangeAry[i].target )
            {
                this.initBangRange( this.bangRangeAry[i] );
                return;
            }
        }

        this.initBangRange( this.bangRangeAry[this.bangRangeAry.length-1] );
    }

    //
    //  DESC: Init the bang range
    //
    initBangRange( bangRange )
    {
        this.bangRange = bangRange;
        this.terminalVelocity = 0.0;
        this.acceleration = 0.0;
        this.impulse = 0.0;

        // The string is drawn at full size until it's fitted again, so redraw it on the next update
        this.resetFitScale();
        this.displayedValue = null;

        this.velocity = bangRange.velocity / 1000.0;

        let range = this.targetValue - this.currentValue;

        // Ramp up from start to finish
        if( bangRange.bangType === EBT_RAMP_UP )
        {
            this.impulse = range / (bangRange.estimatedTime * bangRange.estimatedTime * 1000.0);
            this.acceleration = this.impulse;
        }
        // Linear bang up from the start
        else if( bangRange.bangType === EBT_LINEAR )
        {
            this.acceleration = range / (bangRange.estimatedTime * 1000.0);
        }
        // combination of ramp up and linear
        else if( bangRange.bangType === EBT_HYBRID )
        {
            this.terminalVelocity = range / (bangRange.estimatedTime * 1000.0);
            this.impulse = range / (bangRange.estimatedTime * bangRange.estimatedTime * 500.0);
            this.acceleration = this.impulse;
        }

        // Set the timer to allow the bang-up to start off slowly
        this.startUpTimer.set( bangRange.slowStartTime );

        // Prepare the start script function if one exists
        this.fontSprite.scriptComponent.prepare( 'start', this.fontSprite );
    }

    //
    //  DESC: Do a fast bang
    //
    fastBang()
    {
        if( this.bangUp )
        {
            let acceleration = (this.targetValue - this.currentValue) / this.fastBangTime;

            // use the fast bang acceleration if the current one is less
            if( this.acceleration < acceleration )
                this.acceleration = acceleration;
        }
    }

    //
    //  DESC: Update the control
    //
    update()
    {
        super.update();

        if( this.bangUp )
        {
            // Ramp up from start to finish
            if( this.bangRange.bangType === EBT_RAMP_UP )
            {
                this.currentValue += this.velocity * highResTimer.elapsedTime;

                if( this.startUpTimer.expired() )
                {
                    this.velocity += this.acceleration * highResTimer.elapsedTime;
                    this.acceleration += this.impulse * highResTimer.elapsedTime;
                }
                else
                {
                    this.velocity += this.acceleration * highResTimer.elapsedTime;
                }
            }
            // Linear bang up from the start
            else if( this.bangRange.bangType === EBT_LINEAR )
            {
                this.currentValue += this.velocity * highResTimer.elapsedTime;

                if( this.startUpTimer.expired() )
                    this.velocity += this.acceleration * highResTimer.elapsedTime;
            }
            // combination of ramp up and linear
            else if( this.bangRange.bangType === EBT_HYBRID )
            {
                this.currentValue += this.velocity * highResTimer.elapsedTime;

                if( this.startUpTimer.expired() )
                {
                    if( this.terminalVelocity > this.acceleration )
                    {
                        this.velocity += this.acceleration * highResTimer.elapsedTime;
                        this.acceleration += this.impulse * highResTimer.elapsedTime;
                    }
                    else
                    {
                        this.velocity += this.acceleration * highResTimer.elapsedTime;
                    }
                }
                else
                {
                    this.velocity += this.acceleration * highResTimer.elapsedTime;
                }
            }

            // Only update the meter if the value is different
            if( this.lastValue !== this.currentValue )
            {
                this.lastValue = this.currentValue;

                // check if the bang up has finished
                if( this.currentValue > this.targetValue )
                {
                    this.currentValue = this.targetValue;
                    this.bangUp = false;

                    // Prepare the stop script function if one exists
                    this.fontSprite.scriptComponent.prepare( 'stop', this.fontSprite );
                }

                // Display the value in the meter when the shown whole number changes
                if( Math.trunc(this.currentValue) !== this.displayedValue )
                    this.displayValue();
            }
        }
    }

    //
    //  DESC: Display the value in the meter
    //
    displayValue()
    {
        // Display the new value
        this.displayedValue = Math.trunc(this.currentValue);
        this.fontSprite.visualComponent.createFontString( this.displayedValue.toString() );

        // Without a max size, the font string isn't fitted
        if( this.maxFontStrSize === null )
            return;

        // Get the font size
        let size = this.fontSprite.visualComponent.getSize();

        // Check if the font string size is greater than what is allowed
        if( (size.w > this.maxFontStrSize.w) || (size.h > this.maxFontStrSize.h) )
        {
            let difW = this.maxFontStrSize.w / size.w;
            let difH = this.maxFontStrSize.h / size.h;

            // Is the difference less than the last size change
            if( (difW < this.bangScaleAdjustment.w) || (difH < this.bangScaleAdjustment.h) )
            {
                this.bangScaleAdjustment.set( difW, difH );

                let scaleX = this.fontSprite.scale.x;
                let scaleY = this.fontSprite.scale.y;
                if( difW < difH )
                {
                    scaleX = difW;
                    
                    if( this.scaleType !== EST_AXIS )
                        scaleY = difW;
                }
                else
                {
                    scaleY = difH;
                    
                    if( this.scaleType !== EST_AXIS )
                        scaleX = difH;
                }

                this.fontSprite.setScaleXYZ( scaleX, scaleY );
            }
        }
    }

    //
    //  DESC: Reset the font scale that fits the string within the meter
    //
    resetFitScale()
    {
        this.bangScaleAdjustment.set( 1, 1 );
        this.fontSprite.setScaleXYZ( 1, 1, 1 );
    }

    //
    //  DESC: Clear the meter
    //
    clear()
    {
        this.lastValue = this.currentValue = this.targetValue = 0;
        this.bangUp = false;
        this.resetFitScale();
        
        // A clear script displays the meter itself
        if( this.fontSprite.scriptComponent.prepare( 'clear', this.fontSprite ) )
            this.displayedValue = null;
        else
            this.displayValue();
    }
    
    //
    //  DESC: Is the meter banging
    //
    isBanging()
    {
        return this.bangUp;
    }
}
