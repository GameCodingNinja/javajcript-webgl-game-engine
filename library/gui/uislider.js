
// 
//  FILE NAME: uislider.js
//  DESC:      Class for user interface slider
//

"use strict";
import { UISubControl } from './uisubcontrol';
import { Point } from '../common/point';
import { settings } from '../utilities/settings';
import { eventManager } from '../managers/eventmanager';
import { menuManager } from '../gui/menumanager';
import { Matrix } from '../utilities/matrix';
import * as uiControlDefs from '../gui/uicontroldefs';
import * as menuDefs from '../gui/menudefs';
import * as defs from '../common/defs';
import * as parseHelper from '../utilities/xmlparsehelper';

// The <settings> orientation attribute's values
const SLIDER_ORIENTATION_MAP = new Map( [['HORZ', defs.EO_HORIZONTAL], ['VERT', defs.EO_VERTICAL]] );

var gTempMatrix = new Matrix;

export class UISlider extends UISubControl
{
    constructor( group )
    {
        super( group );
        
        this.type = uiControlDefs.ECT_SLIDER;
        
        // Slider travel distance in pixels
        this.travelDistPixels = 0;

        // The value last shown in the label (the label is only rebuilt when it changes)
        this.lastDisplayValue = null;

        // Slider Orientation
        this.orientation = defs.EO_HORIZONTAL;

        // Min value
        this.minValue = 0;

        // Max value
        this.maxValue = 0;

        // Current value
        this.curValue = 0;

        // inc value
        this.incValue = 0;

        // Flag to indicate to display the value as an int
        this.displayValueAsInt = false;

        // Amount of decimal places
        this.displayValueDecimalPlaces = 2;

        // Default position of the slider button
        this.defaultPos = new Point;

        // slider button hold flag
        this.sliderBtnHold = false;

        // The current press type
        this.pressType = defs.EAP_IDLE;

        // Last mouse position of a drag, in the same units as the mouse events
        this.dragMouseX = 0;
        this.dragMouseY = 0;
    }
    
    // 
    //  DESC: Load the control info from XML node
    //
    loadFromNode( node )
    {
        super.loadFromNode( node );

        // Get the slider specific settings. Only the slider's own node, not one from its button.
        let settingsNode = node.querySelectorAll( ':scope > settings' );
        if( settingsNode.length )
        {
            let desc = `Slider (${this.name})`;
            this.orientation = parseHelper.loadEnum( settingsNode[0], 'orientation', SLIDER_ORIENTATION_MAP, desc, this.orientation );
            this.minValue = parseHelper.loadNumber( settingsNode[0], 'minValue', desc, this.minValue );
            this.maxValue = parseHelper.loadNumber( settingsNode[0], 'maxValue', desc, this.maxValue );
            this.incValue = parseHelper.loadNumber( settingsNode[0], 'incValue', desc, this.incValue );
            this.curValue = parseHelper.loadNumber( settingsNode[0], 'defValue', desc, this.curValue );
            this.displayValueAsInt = parseHelper.loadBool( settingsNode[0], 'displayValueAsInt', desc, this.displayValueAsInt );
            this.displayValueDecimalPlaces = parseHelper.loadNumber( settingsNode[0], 'displayValueDecimalPlaces', desc, this.displayValueDecimalPlaces );
        }
    }

    // 
    //  DESC: Load the control specific info from XML node
    //
    loadControlFromNode( node )
    {
        // Have the parent load its stuff
        super.loadControlFromNode( node );

        // The first sub control is the slider button
        if( this.subControlAry.length === 0 )
            throw new Error( `Slider needs a slider button in its <subControlList>! (${this.name})` );

        // Get the position of the slider button as the default position
        this.defaultPos.copy( this.subControlAry[0].pos );

        // Get the slider specific settings. Only the slider's own node, not one from its button.
        let settingsNode = node.querySelectorAll( ':scope > settings' );
        if( settingsNode.length )
        {
            this.travelDistPixels = parseHelper.loadNumber( settingsNode[0], 'maxTravelDistPixels', `Slider (${this.name})`, this.travelDistPixels );
        }

        // Positioning the button and dragging it both divide by the travel distance
        if( !(this.travelDistPixels > 0) )
            throw new Error( `Slider needs a maxTravelDistPixels greater than 0 in its <settings>! (${this.name})` );
    }

    // 
    //  DESC: Init the control
    //
    init()
    {
        super.init();

        this.updateSlider();
    }

    // 
    //  DESC: Handle the up, down, left and right action messages
    //
    onUpAction( event )
    {
        this.onSliderAction( event, defs.EO_VERTICAL, -this.incValue );
    }

    onDownAction( event )
    {
        this.onSliderAction( event, defs.EO_VERTICAL, this.incValue );
    }

    onLeftAction( event )
    {
        this.onSliderAction( event, defs.EO_HORIZONTAL, -this.incValue );
    }

    onRightAction( event )
    {
        this.onSliderAction( event, defs.EO_HORIZONTAL, this.incValue );
    }

    // 
    //  DESC: Handle an action in this slider's orientation: move it on the press, execute on the release
    //
    onSliderAction( event, orientation, value )
    {
        if( this.orientation === orientation )
        {
            // Handle the slider change
            if( event.arg[0] === defs.EAP_DOWN )
                this.handleSliderChange( value, true );

            else if( event.arg[0] === defs.EAP_UP )
                // Prepare script function associated with handling this game event
                this.prepareControlScript( uiControlDefs.ECS_EXECUTE );
        }
    }

    // 
    //  DESC: Handle OnUpScroll message
    //
    onUpScroll( /*event*/ )
    {
        if( this.orientation === defs.EO_VERTICAL )
            this.handleSliderChange( -this.incValue );
    }

    // 
    //  DESC: Handle OnDownScroll message
    //
    onDownScroll( /*event*/ )
    {
        if( this.orientation === defs.EO_VERTICAL )
            this.handleSliderChange( this.incValue );
    }

    // 
    //  DESC: Handle OnLeftScroll message
    //
    onLeftScroll( /*event*/ )
    {
        if( this.orientation === defs.EO_HORIZONTAL )
            this.handleSliderChange( -this.incValue );
    }

    // 
    //  DESC: Handle OnRightScroll message
    //
    onRightScroll( /*event*/ )
    {
        if( this.orientation === defs.EO_HORIZONTAL )
            this.handleSliderChange( this.incValue );
    }

    // 
    //  DESC: Handle OnMouseMove message
    //
    onMouseMove( event )
    {
        let result = super.onMouseMove( event );

        if( this.isActive() && (this.pressType === defs.EAP_DOWN) )
        {
            // Move by the change in the mouse position, like the click does. The movement values
            // of the event aren't used: their units differ between browsers and the touch bridge.
            if( this.orientation === defs.EO_HORIZONTAL )
                this.incSliderMovePos( (event.gameAdjustedMouseX - this.dragMouseX) * this.getPixelScale() );
            else
                this.incSliderMovePos( (event.gameAdjustedMouseY - this.dragMouseY) * this.getPixelScale() );

            this.dragMouseX = event.gameAdjustedMouseX;
            this.dragMouseY = event.gameAdjustedMouseY;
        }

        return result;
    }

    // 
    //  DESC: Get the factor that converts a mouse distance on the screen into slider pixels
    //        along the slider's orientation. It handles the scaling of the control.
    //
    getPixelScale()
    {
        gTempMatrix.initilizeMatrix();
        gTempMatrix.mergeMatrix( this.matrix.matrix );
        gTempMatrix.mergeMatrix( menuManager.camera.matrix.matrix );
        gTempMatrix.scaleFromValue( settings.orthoAspectRatio.h );

        if( this.orientation === defs.EO_HORIZONTAL )
            return 1.0 / gTempMatrix.matrix[0];

        return 1.0 / gTempMatrix.matrix[5];
    }

    // 
    //  DESC: Handle the select action
    //
    handleSelectAction( event )
    {
        let result = this.isActive() &&
                     (event.arg[defs.ESMA_DEVICE_TYPE] === defs.MOUSE) &&
                     this.isPointInControl( event.arg[defs.ESMA_MOUSE_X], event.arg[defs.ESMA_MOUSE_Y] );
             
        if( result && (event.arg[defs.ESMA_PRESS_TYPE] === this.mouseSelectType) )
        {
            // Get the press type to know if we need to move the slider 
            // along with the mouse move
            this.pressType = this.mouseSelectType;

            if( event.arg[defs.ESMA_PRESS_TYPE] === defs.EAP_DOWN )
            {
                this.prepareControlScript( uiControlDefs.ECS_SELECT );

                // Start of a drag
                this.dragMouseX = event.arg[defs.ESMA_MOUSE_X];
                this.dragMouseY = event.arg[defs.ESMA_MOUSE_Y];

                // Move the button to the click
                if( this.orientation === defs.EO_HORIZONTAL )
                    this.incSliderMovePos( (event.arg[defs.ESMA_MOUSE_X] - this.subControlAry[0].collisionCenter.x) * this.getPixelScale() );
                else
                    this.incSliderMovePos( (event.arg[defs.ESMA_MOUSE_Y] - this.subControlAry[0].collisionCenter.y) * this.getPixelScale() );
            }
        }
        // The mouse was released after a press on the slider
        else if( (this.pressType === defs.EAP_DOWN) && (event.arg[defs.ESMA_PRESS_TYPE] !== this.mouseSelectType) )
        {
            // Prepare script function associated with handling this game event
            this.prepareControlScript( uiControlDefs.ECS_EXECUTE );
            
            this.pressType = defs.EAP_IDLE;
        }

        return result;
    }

    // 
    //  DESC: Deactivate the control
    //
    deactivateControl()
    {
        super.deactivateControl();

        this.endDrag();
    }

    // 
    //  DESC: Reset the control
    //
    reset( complete = false )
    {
        super.reset( complete );

        this.endDrag();
    }

    // 
    //  DESC: End a drag whose mouse release won't come to the slider
    //        (the mouse left it or the menu closed). Execute now to keep the new value.
    //
    endDrag()
    {
        if( this.pressType === defs.EAP_DOWN )
            this.prepareControlScript( uiControlDefs.ECS_EXECUTE );

        this.pressType = defs.EAP_IDLE;
    }

    // 
    //  DESC: Handle the slider change
    //
    handleSliderChange( value, prepareOnSelect = false )
    {
        if( this.isActive() )
        {
            if( prepareOnSelect )
                this.prepareControlScript( uiControlDefs.ECS_SELECT );

            // Send a message to blink the button
            eventManager.dispatchEvent( 
                menuDefs.EME_MENU_CONTROL_STATE_CHANGE,
                uiControlDefs.ECS_SELECT,
                this.subControlAry[0] );

            this.incSlider( value );
        }
    }

    // 
    //  DESC: Set the slider value
    //
    setSlider( value = 0 )
    {
        this.curValue = value;

        // Update the slider
        this.updateSlider();
    }

    // 
    //  DESC: Inc the slider value
    //
    incSlider( value = 0 )
    {
        this.curValue += value;

        // Update the slider
        this.updateSlider();
    }

    // 
    //  DESC: Inc the slider based on mouse movement
    //
    incSliderMovePos( value )
    {
        this.curValue += value * ((this.maxValue - this.minValue) / this.travelDistPixels);

        // Update the slider
        this.updateSlider();
    }

    // 
    //  DESC: Update the slider
    //
    updateSlider()
    {
        // Cap current value to its range
        this.capSliderValue();

        // Set the position of the slider
        this.setSliderPos();

        // Set the slider label if there is one
        if( this.stringAry.length )
        {
            // Format for display - only update if value changed to reduce GC
            let displayValue;
            if( this.displayValueAsInt )
                displayValue = Math.trunc(this.curValue);
            else
                displayValue = this.curValue.toFixed(this.displayValueDecimalPlaces);

            if( this.lastDisplayValue !== displayValue )
            {
                this.lastDisplayValue = displayValue;
                this.createFontString( this.stringAry[this.stringAry.length-1].replace(/%d/i, displayValue) );
            }
        }
    }

    // 
    //  DESC: Cap the slider value
    //
    capSliderValue()
    {
        // Cap current value to range
        if( this.curValue < this.minValue )
            this.curValue = this.minValue;

        else if( this.curValue > this.maxValue )
            this.curValue = this.maxValue;
    }

    // 
    //  DESC: Set the position of the slider
    //
    setSliderPos()
    {
        // No range (ex: a scroll box whose content fits) leaves the button where it is
        if( (this.maxValue - this.minValue) > 0.001 )
        {
            let startPos = -(this.travelDistPixels / 2);
            let pixelsPerValue = this.travelDistPixels / (this.maxValue - this.minValue);
            let pos = startPos + (pixelsPerValue * (this.curValue - this.minValue));

            if( this.orientation === defs.EO_HORIZONTAL )
                this.subControlAry[0].setPosXYZ( this.defaultPos.x + pos, this.defaultPos.y );
            else
                this.subControlAry[0].setPosXYZ( this.defaultPos.x, this.defaultPos.y + -pos );
        }
    }

    // 
    //  DESC: Is the mouse down
    //
    isMouseDown()
    {
        return (this.pressType === defs.EAP_DOWN);
    }
}
