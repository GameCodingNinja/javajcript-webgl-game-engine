
// 
//  FILE NAME: uiprogressbar.js
//  DESC:      Class for user interface progress bar
//

"use strict";
import { UIControl } from './uicontrol';
import { Sprite } from '../sprite/sprite';
import { Size } from '../common/size';
import { Point } from '../common/point';
import { objectDataManager } from '../objectdatamanager/objectdatamanager';
import { device } from '../system/device';
import * as uiControlDefs from '../gui/uicontroldefs';
import * as defs from '../common/defs';
import * as genFunc from '../utilities/genfunc';
import * as parseHelper from '../utilities/xmlparsehelper';

export class UIProgressBar extends UIControl
{
    constructor( group )
    {
        super( group );
        
        this.type = uiControlDefs.ECT_PROGRESS_BAR;
        
        // stencil mask sprite
        this.stencilMaskSprite = null;

        // current value of progress bar
        this.curValue = 0;

        // Total value not capped
        this.totalValue = 0;

        // Minimum value
        this.minValue = 0;

        // Max value of progress bar
        this.maxValue = 1;

        // Sprite index to apply stencil mask to
        this.spriteApplyIndex = -1;

        // Orientation
        this.orentation = defs.EO_HORIZONTAL;
        
        // alignment of this progress bar
        this.alignment = defs.EHA_HORZ_LEFT;

        // progress bar size
        this.progressBarSize = new Size;

        // progress bar pos
        this.progressBarPos = new Point;
        
        // progress bar scale
        this.progressBarScale = new Point;
    }
    
    //
    //  DESC: Load the control info from XML node
    //
    loadFromNode( xmlNode )
    {
        super.loadFromNode( xmlNode );

        // See if a range of values was specified
        let rangeNode = xmlNode.querySelector( ':scope > range' );
        if( rangeNode )
        {
            let attr = rangeNode.getAttribute( 'cur' );
            if( attr )
            {
                this.curValue = Number( attr );
                this.totalValue = this.curValue;
            }

            attr = rangeNode.getAttribute( 'min' );
            if( attr )
                this.minValue = Number( attr );

            attr = rangeNode.getAttribute( 'max' );
            if( attr )
                this.maxValue = Number( attr );

            if( !(this.maxValue > this.minValue) )
                throw new Error( `Progress bar <range> max must be above min! (${this.name})` );
        }

        let orentNode = xmlNode.querySelector( ':scope > orentation' );
        if( orentNode )
        {
            let attr = orentNode.getAttribute( 'type' );
            if( attr === 'vert' )
            {
                this.orentation = defs.EO_VERTICAL;
                this.alignment = defs.EVA_VERT_TOP;
            }
            else if( attr && (attr !== 'horz') )
            {
                console.warn( `Unknown progress bar orentation type: "${attr}" in control "${this.name}"` );
            }

            attr = orentNode.getAttribute( 'alignment' );
            if( attr )
            {
                if( this.orentation === defs.EO_HORIZONTAL )
                {
                    if( attr === 'left' )
                        this.alignment = defs.EHA_HORZ_LEFT;

                    else if( attr === 'right' )
                        this.alignment = defs.EHA_HORZ_RIGHT;

                    else if( attr === 'center' )
                        this.alignment = defs.EHA_HORZ_CENTER;

                    else
                        console.warn( `Unknown horizontal progress bar alignment: "${attr}" in control "${this.name}"` );
                }
                else
                {
                    if( attr === 'top' )
                        this.alignment = defs.EVA_VERT_TOP;

                    else if( attr === 'bottom' )
                        this.alignment = defs.EVA_VERT_BOTTOM;

                    else if( attr === 'center' )
                        this.alignment = defs.EVA_VERT_CENTER;

                    else
                        console.warn( `Unknown vertical progress bar alignment: "${attr}" in control "${this.name}"` );
                }
            }
        }

        // The sprite the progress is shown with
        if( (this.spriteApplyIndex < 0) || (this.spriteApplyIndex >= this.spriteAry.length) )
            throw new Error( `Progress bar needs a <stencilMask> node with the spriteIndex of one of its sprites! (${this.name})` );

        // Calculate the progress bar size and position
        this.setSizePos();
    }

    //
    //  DESC: Load the control specific info from XML node
    //
    loadControlFromNode( controlNode )
    {
        super.loadControlFromNode( controlNode );

        // Get the stencil mask node
        let stencilMaskNode = controlNode.querySelector( ':scope > stencilMask' );
        if( stencilMaskNode )
        {
            // Checked before initSizePosScale() uses it
            let index = parseHelper.loadNumber( stencilMaskNode, 'spriteIndex', `Progress bar (${this.name})`, -1 );
            if( !Number.isInteger( index ) || (index < 0) || (index >= this.spriteAry.length) )
                throw new Error( `Progress bar needs a <stencilMask> node with the spriteIndex of one of its sprites! (${this.name})` );

            this.spriteApplyIndex = index;
            
            this.initSizePosScale( this.spriteApplyIndex, stencilMaskNode );
        }
    }

    // 
    //  DESC: Set progress bar max
    //
    setProgressBarMax( max )
    {
        this.maxValue = max;
        this.curValue = genFunc.cap( this.totalValue, this.minValue, this.maxValue );
        this.setSizePos();
    }

    // 
    //  DESC: Inc progress bar max
    //
    incProgressBarMax( inc )
    {
        this.maxValue += inc;
        this.curValue = genFunc.cap( this.totalValue, this.minValue, this.maxValue );
        this.setSizePos();
    }

    // 
    //  DESC: Init the progress bar size, pos and scale
    //
    initSizePosScale( spriteApplyIndex, stencilMaskNode = null )
    {
        this.spriteApplyIndex = spriteApplyIndex;
        
        // An empty object name means no stencil mask
        let stencilMaskObjName = stencilMaskNode ? stencilMaskNode.getAttribute( "objectName" ) : null;
        
        if( stencilMaskObjName )
        {
            this.stencilMaskSprite = new Sprite( objectDataManager.getData( this.group, stencilMaskObjName ) );

            // Load the transform data
            this.stencilMaskSprite.load( stencilMaskNode );
            
            // Get the size
            this.progressBarSize.copy( this.stencilMaskSprite.objData.size );

            // Get the initial position
            this.progressBarPos.copy( this.stencilMaskSprite.pos );

            // Get the initial scale
            this.progressBarScale.copy( this.stencilMaskSprite.scale );
        }
        else
        {
            // Get the size
            this.progressBarSize.copy( this.spriteAry[this.spriteApplyIndex].objData.size );

            // Get the initial position
            this.progressBarPos.copy( this.spriteAry[this.spriteApplyIndex].pos );

            // Get the initial scale
            this.progressBarScale.copy( this.spriteAry[this.spriteApplyIndex].scale );
        }
    }

    // 
    //  DESC: Set the current value
    //
    setCurrentValue( cur )
    {
        this.totalValue = cur;
        this.curValue = genFunc.cap( cur, this.minValue, this.maxValue );
        this.setSizePos();
    }
    
    // 
    //  DESC: Inc the current value
    //
    incCurrentValue( value = 1 )
    {
        // From the shown value, so a full bar drops as soon as it's decreased (ex: health healed past full,
        // then damaged). The uncapped total follows it, so a later max change doesn't jump to an old overshoot.
        this.curValue = genFunc.cap( this.curValue + value, this.minValue, this.maxValue );
        this.totalValue = this.curValue;
        this.setSizePos();
    }

    // 
    //  DESC: Is the current value the min value?
    //
    isMinValue()
    {
        return (this.curValue === this.minValue);
    }

    // 
    //  DESC: Is the current value the max value?
    //
    isMaxValue()
    {
        return (this.curValue === this.maxValue);
    }

    //
    //  DESC: Transform the control
    //
    transform( object )
    {
        super.transform( object );

        if( this.stencilMaskSprite )
            this.stencilMaskSprite.transform( this );
    }
    
    // 
    //  DESC: Transform the collision
    //  NOTE: This object has no collision
    //
    transformCollision()
    {
        // Empty by design
    }

    //
    //  DESC: do the render. Returns if it's visible (see UIControl.render())
    //
    render( camera )
    {
        if( this.stencilMaskSprite )
        {
            for( let i = 0; i < this.spriteAry.length; ++i )
            {
                if( i === this.spriteApplyIndex )
                {
                    // Disable rendering to the color buffer
                    // NOTE: Using gl.FALSE or gl.TRUE causes a problem with this function call
                    device.gl.colorMask( false, false, false, false );

                    // Disable rendering to the depth mask
                    device.gl.depthMask( false );

                    // Start using the stencil
                    device.gl.enable( device.gl.STENCIL_TEST );

                    device.gl.stencilFunc( device.gl.ALWAYS, 0x1, 0x1 );
                    device.gl.stencilOp( device.gl.REPLACE, device.gl.REPLACE, device.gl.REPLACE );

                    this.stencilMaskSprite.render( camera );

                    // Re-enable color
                    // NOTE: Using gl.FALSE or gl.TRUE causes a problem with this function call
                    device.gl.colorMask( true, true, true, true );

                    // Where a 1 was not rendered
                    device.gl.stencilFunc( device.gl.EQUAL, 0x1, 0x1 );

                    // Keep the pixel
                    device.gl.stencilOp( device.gl.KEEP, device.gl.KEEP, device.gl.KEEP );

                    // Enable rendering to the depth mask
                    device.gl.depthMask( true );

                    this.spriteAry[i].render( camera );

                    // Finished using stencil
                    device.gl.disable( device.gl.STENCIL_TEST );
                }
                else
                    this.spriteAry[i].render( camera );
            }
        }
        else
        {
            super.render( camera );
        }

        // Like UIControl.render(), for a control node's children
        return this.isVisible();
    }

    //
    //  DESC: Calculate the progress bar size and position
    //
    setSizePos()
    {
        let scaleX = this.progressBarScale.x;
        let scaleY = this.progressBarScale.y;
        let posX = this.progressBarPos.x;
        let posY = this.progressBarPos.y;

        // Calculate the new scale for the progress bar. No range shows an empty bar.
        let range = this.maxValue - this.minValue;
        let scaler = (range > 0) ? (this.curValue - this.minValue) / range : 0;

        if( this.orentation === defs.EO_HORIZONTAL )
        {
            scaleX *= scaler;

            let offset = this.progressBarSize.w * scaler;

            if( this.alignment === defs.EHA_HORZ_LEFT )
                posX -= (this.progressBarSize.w - offset) / 2;

            else if( this.alignment === defs.EHA_HORZ_RIGHT )
                posX += (this.progressBarSize.w - offset) / 2;
        }
        else
        {
            scaleY *= scaler;

            let offset = this.progressBarSize.h * scaler;

            if( this.alignment === defs.EVA_VERT_TOP )
                posY += (this.progressBarSize.h - offset) / 2;

            else if( this.alignment === defs.EVA_VERT_BOTTOM )
                posY -= (this.progressBarSize.h - offset) / 2;
        }

        if( this.stencilMaskSprite )
        {
            this.stencilMaskSprite.setScaleXYZ( scaleX, scaleY, 1 );
            this.stencilMaskSprite.setPosXYZ( posX, posY, this.progressBarPos.z );
        }
        else
        {
            this.spriteAry[this.spriteApplyIndex].setScaleXYZ( scaleX, scaleY, 1 );
            this.spriteAry[this.spriteApplyIndex].setPosXYZ( posX, posY, this.progressBarPos.z );
        }
    }
}
