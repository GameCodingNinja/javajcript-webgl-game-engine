
// 
//  FILE NAME: uiscrollbox.js
//  DESC:      Class for user interface scroll boxes
//

"use strict";
import { UISubControl } from './uisubcontrol';
import { Point } from '../common/point';
import { Sprite } from '../sprite/sprite';
import { objectDataManager } from '../objectdatamanager/objectdatamanager';
import { eventManager } from '../managers/eventmanager';
import { highResTimer } from '../utilities/highresolutiontimer';
import { device } from '../system/device';
import * as UIControlFactory from './uicontrolfactory';
import * as uiControlDefs from '../gui/uicontroldefs';
import * as menuDefs from '../gui/menudefs';
import * as defs from '../common/defs';
import * as parseHelper from '../utilities/xmlparsehelper';

const IN_VIEWABLE_AREA = 1;
const NEW_ACTIVE_CTRL = 2;

export class UIScrollBox extends UISubControl
{
    constructor( group )
    {
        super( group );
        
        this.type = uiControlDefs.ECT_SCROLL_BOX;

        // Array list of controls in scroll box
        this.scrollControlAry = [];

        // Initial scroll box control offset
        this.initialOffset = new Point;

        // height of control
        this.controlHeight = 0;

        // Scroll move counter
        this.scrollCurPos = 0;

        // Number of controls visible in scroll box
        this.visibleCount = 0;

        // Visible start pos
        this.visStartPos = 0;
        this.visEndPos = 0;

        // Max scroll amount
        this.maxMoveAmount = 0;

        // stencil mask sprite
        this.stencilMaskSprite = null;

        // Active scroll control index in this control
        this.activeScrollCtrl = defs.NO_ACTIVE_CONTROL;

        // index of first control in scroll box
        this.firstScrollCtrlIndex = 0;

        // Default offsets
        this.defaultOffsetAry = [];

        // speed members
        this.scrollSpeed = 0.05;
        this.pageSpeed = 0.05;

        // Scroll vector to indicate the control is scrolling
        this.scrollVector = 0;

        // Flag to indicate the control is paging
        this.paging = false;

        // Scroll counter
        this.scrollCounter = 0;

        // Scroll distance
        this.scrollDistance = 0;

        // Flag to indicate scrolling needs to stop
        // but allows the scrolling to finish
        this.endScroll = false;

        // Flag to indicate that the scroll message has been sent
        this.scrollMsg = false;

        // Flag to allow for end scroll selection
        this.endScrollSelection = false;
    }
    
    // 
    //  DESC: Load the control info from XML node
    //
    loadFromNode( node )
    {
        super.loadFromNode( node );

        // The first sub control is the scroll slider
        if( (this.subControlAry.length === 0) || (this.subControlAry[0].type !== uiControlDefs.ECT_SLIDER) )
            throw new Error( `Scroll box needs a slider as the first control of its <subControlList>! (${this.name})` );

        // Init the slider
        this.subControlAry[0].maxValue = this.maxMoveAmount;
        this.subControlAry[0].setSlider();

        // Get the scrolling info
        let scrollNode = node.querySelector( ':scope > scroll' );
        if( scrollNode )
        {
            this.scrollSpeed = parseHelper.loadNumber( scrollNode, 'scrollSpeed', `Scroll box (${this.name})`, this.scrollSpeed );
            this.pageSpeed = parseHelper.loadNumber( scrollNode, 'pageSpeed', `Scroll box (${this.name})`, this.pageSpeed );

            // A speed of 0 would never reach the next row or page
            if( !(this.scrollSpeed > 0) || !(this.pageSpeed > 0) )
                throw new Error( `Scroll box <scroll> scrollSpeed and pageSpeed must be above 0! (${this.name})` );
        }

        // Calc the start and end positions of what should
        // be viewable in the scroll box
        this.setStartEndPos();
    }

    // 
    //  DESC: Load the control specific info from XML node
    //
    loadControlFromNode( node )
    {
        super.loadControlFromNode( node );

        // Get the scroll box control list node
        let scrollListNode = node.querySelector( ':scope > scrollBoxControlList' );
        if( scrollListNode === null )
            throw new Error( `Scroll box needs a <scrollBoxControlList> node! (${this.name})` );

        // Get the initial offset of the first control in the scroll box
        let positionNode = scrollListNode.querySelector( ':scope > position' );
        if( positionNode )
            parseHelper.loadPoint( positionNode, this.initialOffset );

        // Get the scroll box info node
        let controlInfoNode = scrollListNode.querySelector( ':scope > controlInfo' );
        if( controlInfoNode === null )
            throw new Error( `Scroll box needs a <controlInfo> node! (${this.name})` );

        this.controlHeight = parseHelper.loadNumber( controlInfoNode, 'height', `Scroll box (${this.name})` );
        this.visibleCount = parseHelper.loadNumber( controlInfoNode, 'visibleInScrollBox', `Scroll box (${this.name})` );

        if( !(this.controlHeight > 0) )
            throw new Error( `Scroll box <controlInfo> height must be above 0! (${this.name})` );

        if( !(this.visibleCount > 0) || !Number.isInteger( this.visibleCount ) )
            throw new Error( `Scroll box <controlInfo> visibleInScrollBox must be a whole number above 0! (${this.name})` );

        // Get the controls in this scroll box
        let scrollControlNode = scrollListNode.querySelectorAll( ':scope > control' );

        // Add the scroll control from node
        for( let i = 0; i < scrollControlNode.length; ++i )
            this.addScrollControlFromNode( scrollControlNode[i] );

        // Get the stencil mask node
        let stencilMaskNode = node.querySelector( ':scope > stencilMask' );
        if( stencilMaskNode )
        {
            let objectName = stencilMaskNode.getAttribute( "objectName" );

            this.stencilMaskSprite = new Sprite( objectDataManager.getData( this.group, objectName ) );

            // Load the transform data
            this.stencilMaskSprite.load( stencilMaskNode );
        }
        else
        {
            throw new Error( `Scroll box needs a <stencilMask> node! (${this.name})` );
        }
    }

    // 
    //  DESC: Add the scroll control from node
    //  NOTE: This function recalculates the scroll box members because
    //        it is also used for run-time dynamic scroll boxes
    //
    addScrollControlFromNode( node )
    {
        // The reference is placed within a array for all controls
        let ctrl = UIControlFactory.create( node, this.group );
        this.scrollControlAry.push( ctrl );

        // Get the position for this control
        let posY = this.initialOffset.y - (this.controlHeight * (this.scrollControlAry.length-1));

        // Record the default y offset
        this.defaultOffsetAry.push( posY );

        // Set the position
        ctrl.setPosXYZ( this.initialOffset.x, posY, this.initialOffset.z );

        // Init the control visual state
        ctrl.deactivateControl();

        // Calculate the maximum scroll amount in pixels
        if( this.scrollControlAry.length > this.visibleCount )
            this.maxMoveAmount = (this.scrollControlAry.length - this.visibleCount) * this.controlHeight;

        return ctrl;
    }

    // 
    //  DESC: Init the control
    //
    init()
    {
        super.init();

        // Init all controls
        for( let i = 0; i < this.scrollControlAry.length; ++i )
            this.scrollControlAry[i].init();
    }

    // 
    //  DESC: Do some cleanup
    //
    cleanUp()
    {
        super.cleanUp();

        // Clean up all controls
        for( let i = 0; i < this.scrollControlAry.length; ++i )
            this.scrollControlAry[i].cleanUp();
    }

    // 
    //  DESC: Handle events
    //
    handleEvent( event )
    {
        super.handleEvent( event );

        for( let i = this.visStartPos; i < this.visEndPos; ++i )
            this.scrollControlAry[i].handleEvent( event );
    }

    // 
    //  DESC: Handle OnUpAction message
    //
    onUpAction( event )
    {
        if( event.arg[0] === defs.EAP_DOWN )
            this.handleKeyboardGamepadScroll( -1 );

        else if( event.arg[0] === defs.EAP_UP )
            this.endScroll = true;
    }

    // 
    //  DESC: Handle OnDownAction message
    //
    onDownAction( event )
    {
        if( event.arg[0] === defs.EAP_DOWN )
            this.handleKeyboardGamepadScroll( 1 );

        else if( event.arg[0] === defs.EAP_UP )
            this.endScroll = true;
    }

    // 
    //  DESC: Handle OnUpScroll message
    //
    onUpScroll( /* event */ )
    {
        this.handleKeyboardGamepadScroll( -1 );
        this.scrollMsg = true;
    }

    // 
    //  DESC: Handle OnDownScroll message
    //
    onDownScroll( /* event */ )
    {
        this.handleKeyboardGamepadScroll( 1 );
        this.scrollMsg = true;
    }

    // 
    //  DESC: Handle OnTabLeft message
    //
    onTabLeft( event )
    {
        if( event.arg[0] === defs.EAP_DOWN )
            this.handlePageScroll( -1 );
    }

    // 
    //  DESC: Handle OnTabRight message
    //
    onTabRight( event )
    {
        if( event.arg[0] === defs.EAP_DOWN )
            this.handlePageScroll( 1 );
    }

    // 
    //  DESC: Handle the mouse move
    //
    onMouseMove( event )
    {
        // Invalidate the active control. onSubControlMouseMove sets the one under the mouse.
        this.activeScrollCtrl = defs.NO_ACTIVE_CONTROL;

        let result = super.onMouseMove( event );

        if( this.subControlAry[0].isMouseDown() )
        {
            // Don't leave an active control that scrolls out of view
            this.deactivateScrollControls();

            // Get the current scroll position
            this.scrollCurPos = this.subControlAry[0].curValue;

            // Set the bounds
            this.setStartEndPos();

            // Reposition the scroll controls
            this.repositionScrollControls();
        }

        return result;
    }

    // 
    //  DESC: Handle the wheel. It scrolls only the box under the mouse, one row per
    //        wheel event, so the rows snap into place. A list left between rows
    //        (ex: by a slider drag) moves to the next row in the wheel's direction.
    //
    onWheel( event )
    {
        if( (this.scrollVector !== 0) || (event.deltaY === 0) ||
            !this.isPointInControl( event.gameAdjustedMouseX, event.gameAdjustedMouseY ) )
            return;

        // +deltaY scrolls down, away from the first row
        let scrollCurPos = this.scrollCurPos - this.getControlAlignment();
        if( event.deltaY > 0 )
            scrollCurPos += this.controlHeight;
        else if( scrollCurPos === this.scrollCurPos )
            scrollCurPos -= this.controlHeight;

        // Handle bounds checking. The low cap is last: the high cap is negative when every row is in view.
        scrollCurPos = Math.max( Math.min( scrollCurPos, this.maxMoveAmount ), 0 );

        if( scrollCurPos === this.scrollCurPos )
            return;

        // Don't leave an active control that scrolls out of view
        this.deactivateScrollControls();
        
        // Set the current scroll position
        this.scrollCurPos = scrollCurPos;

        // Move the slider
        this.subControlAry[0].setSlider(this.scrollCurPos);

        // Set the bounds
        this.setStartEndPos();

        // Reposition the scroll controls
        this.repositionScrollControls();
    }

    // 
    //  DESC: Update the control
    //
    update()
    {
        super.update();

        // Update all controls
        for( let i = this.visStartPos; i < this.visEndPos; ++i )
            this.scrollControlAry[i].update();

        // Handle any scrolling
        this.handleScrollUpdate();
    }

    // 
    //  DESC: Transform the control
    //
    transform( object )
    {
        // Call the parent
        super.transform( object );

        // Transform all controls
        for( let i = this.visStartPos; i < this.visEndPos; ++i )
            this.scrollControlAry[i].transform( this );

        // Transform the mask
        this.stencilMaskSprite.transform( this );
    }

    // 
    //  DESC: Render the sub control
    //
    render( camera )
    {
        // Call the parent
        super.render( camera );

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

        for( let i = this.visStartPos; i < this.visEndPos; ++i )
            this.scrollControlAry[i].render( camera );

        // Finished using stencil
        device.gl.disable( device.gl.STENCIL_TEST );
    }

    // 
    //  DESC: Set the first inactive control to be active
    //  NOTE: Don't want this functionality for the scroll box buttons and slider
    //
    activateFirstInactiveControl()
    {
        // Not a stale index from the last time the menu was open
        this.activeScrollCtrl = defs.NO_ACTIVE_CONTROL;

        if( super.baseActivateFirstInactiveControl() )
        {
            // Only the rows in view: the box keeps its scroll position when the menu is opened again,
            // and a row out of view isn't updated, rendered or selectable
            let end = Math.min( this.firstScrollCtrlIndex + this.visibleCount, this.scrollControlAry.length );

            for( let i = this.firstScrollCtrlIndex; i < end; ++i )
            {
                if( this.scrollControlAry[i].activateFirstInactiveControl() )
                {
                    this.activeScrollCtrl = i;
                    break;
                }
            }
        }

        return this.activeScrollCtrl !== defs.NO_ACTIVE_CONTROL;
    }

    // 
    //  DESC: Handle the select action
    //
    handleSelectAction( event )
    {
        let result = super.handleSelectAction( event );

        // Only a click within the scroll box can select a scroll control. Parts of the
        // first and last visible controls are hidden by the stencil mask.
        if( !result && (event.arg[defs.ESMA_DEVICE_TYPE] === defs.MOUSE) &&
            !this.isPointInControl( event.arg[defs.ESMA_MOUSE_X], event.arg[defs.ESMA_MOUSE_Y] ) )
        {
            return false;
        }

        // Let the visible scroll controls handle any selection
        for( let i = this.visStartPos; i < this.visEndPos && !result; ++i )
        {
            result = this.scrollControlAry[i].handleSelectAction( event );
            if( result )
            {
                // Set the active scroll control to the one the mouse clicked
                if( event.arg[defs.ESMA_DEVICE_TYPE] === defs.MOUSE )
                    this.activeScrollCtrl = i;
                    
                break;
            }
        }

        if( result && (event.arg[defs.ESMA_DEVICE_TYPE] === defs.MOUSE) &&
            (event.arg[defs.ESMA_PRESS_TYPE] === defs.EAP_DOWN) )
        {
            // Get the current scroll position
            this.scrollCurPos = this.subControlAry[0].curValue;

            // Set the bounds
            this.setStartEndPos();

            // Reposition the scroll controls
            this.repositionScrollControls();
        }

        return result;
    }

    // 
    //  DESC: Handle the page scrolling
    //
    handlePageScroll( scrollVector )
    {
        if( this.scrollVector === 0 )
        {
            // If there's no controls to select or reposition, do the scroll
            if( !this.selectAndRepositionCtrl( scrollVector ) )
            {
                let scrollDown = (scrollVector > 0);
                let scrollUp = (scrollVector < 0);

                // Make sure we have some place to page to
                if( (scrollUp && (this.firstScrollCtrlIndex > 0)) ||
                    (scrollDown && (this.firstScrollCtrlIndex + this.visibleCount < this.scrollControlAry.length)) )
                {
                    let pageCount = this.visibleCount;

                    // Cap the scroll amount to what is capable
                    if( scrollUp && (pageCount > this.firstScrollCtrlIndex) )
                    {
                        pageCount = this.firstScrollCtrlIndex;
                    }
                    else if( scrollDown &&
                           ((pageCount + this.firstScrollCtrlIndex + this.visibleCount - 1) >= this.scrollControlAry.length) )
                    {
                        pageCount = this.scrollControlAry.length - this.firstScrollCtrlIndex - this.visibleCount;
                    }

                    // Init the scroll
                    this.initScrolling( scrollVector, this.controlHeight * pageCount, true, true );

                    // Deactivate the last control if the scrolling has been activated
                    if( this.scrollVector )
                    {
                        if( this.activeScrollCtrl !== defs.NO_ACTIVE_CONTROL )
                            this.scrollControlAry[this.activeScrollCtrl].deactivateControl();
                    }
                }
                else
                {
                    this.activeScrollCtrl = this.firstScrollCtrlIndex;

                    if( scrollDown )
                        this.activeScrollCtrl += this.visibleCount - 1;

                    // If the first control can't be selected, then find one that can
                    if( !this.activateScrollCtrl( this.activeScrollCtrl ) )
                        this.selectNextControl( -scrollVector );
                }
            }
        }
    }

    // 
    //  DESC: Handle the keyboard/Gamepad scrolling
    //
    handleKeyboardGamepadScroll( scrollVector )
    {
        // If there's no controls to select or reposition, do the scroll
        if( !this.selectAndRepositionCtrl( scrollVector ) )
        {
            // Try to select the next control
            let scrollResult = this.selectNextControl( scrollVector );

            // Scroll the contents of the scroll box if we need to activate a control
            // that's outside of the viewable area of the scroll box.
            if( !(scrollResult & IN_VIEWABLE_AREA) )
            {
                this.initScrolling( scrollVector, this.controlHeight );
            }
        }
    }

    // 
    //  DESC: Select the next control
    //
    selectNextControl( scrollVector )
    {
        // Set the active control to the viewable area
        this.setActiveCtrlToViewableArea( scrollVector );

        // Scroll to the next control in the viewable area
        let scrollResult = this.scrollToTheNextCtrlInViewableArea( scrollVector );

        // If we are still in the viewable area but have no active control,
        // try to activate the current control
        if( (scrollResult & IN_VIEWABLE_AREA) && !(scrollResult & NEW_ACTIVE_CTRL) )
        {
            eventManager.dispatchEvent(
                menuDefs.EME_MENU_CONTROL_STATE_CHANGE,
                uiControlDefs.ECS_ACTIVE,
                this.scrollControlAry[this.activeScrollCtrl] );
        }

        return scrollResult;
    }

    // 
    //  DESC: Do we need to select and reposition the control
    //
    selectAndRepositionCtrl( scrollVector )
    {
        // If there's no selected control, don't scroll
        // just select the first selectable control
        if( this.setActiveCtrlToViewableArea( scrollVector ) )
        {
            // If the first control can't be selected, then find one that can
            if( !this.activateScrollCtrl( this.activeScrollCtrl ) )
                this.selectNextControl( 1 );

            // Get the alignment to see if it needs to be adjusted
            let diff = this.getControlAlignment();
            if( diff > 0.1 )
            {
                let pos = this.scrollCurPos / this.controlHeight;

                let nextCtrl = (this.activeScrollCtrl - this.firstScrollCtrlIndex) * this.controlHeight;

                if( nextCtrl || (this.firstScrollCtrlIndex > pos) )
                    this.initScrolling( 1, this.controlHeight - diff, false );
                else
                    this.initScrolling( -1, diff, false );
            }

            return true;
        }

        return false;
    }

    // 
    //  DESC: Select the paged control
    //
    selectPagedControl( scrollVector )
    {
        this.activeScrollCtrl += scrollVector * this.visibleCount;

        // Cap the control index
        if( this.activeScrollCtrl <= 0 )
        {
            this.activeScrollCtrl = 0;
            scrollVector = 1;
        }
        else if( this.activeScrollCtrl >= this.scrollControlAry.length - 1 )
        {
            this.activeScrollCtrl = this.scrollControlAry.length - 1;
            scrollVector = -1;
        }

        // If the first control can't be selected, then find one that can
        if( !this.activateScrollCtrl( this.activeScrollCtrl ) )
            this.selectNextControl( scrollVector );
    }

    // 
    //  DESC: Set the active control to the viewable area
    //        This also deactivates the last known active control
    //
    setActiveCtrlToViewableArea( /* scrollVector */ )
    {
        // If the active control is not within the active area, make it so that it will be the first one selected
        if( (this.activeScrollCtrl < this.firstScrollCtrlIndex) || (this.activeScrollCtrl >= (this.firstScrollCtrlIndex + this.visibleCount)) )
        {
            if( this.activeScrollCtrl !== defs.NO_ACTIVE_CONTROL )
                this.scrollControlAry[this.activeScrollCtrl].deactivateControl();

            this.activeScrollCtrl = this.firstScrollCtrlIndex;

            return true;
        }

        return false;
    }

    // 
    //  DESC: Scroll to the next control in the viewable area
    //
    scrollToTheNextCtrlInViewableArea( scrollVector )
    {
        let newActiveCtrl = 0;
        let inView = this.inView( this.activeScrollCtrl, scrollVector );

        // Only scroll within the viewable area
        if( inView )
        {
            // Set a temp variable to the active scroll control
            let tmpScrollCtrl = this.activeScrollCtrl;

            // Loop until we hit a selectable control
            do
            {
                tmpScrollCtrl += scrollVector;

                if( this.activateScrollCtrl( tmpScrollCtrl ) )
                {
                    newActiveCtrl = NEW_ACTIVE_CTRL;

                    this.activeScrollCtrl = tmpScrollCtrl;
                    break;
                }

                inView = this.inView( tmpScrollCtrl, scrollVector );
            }
            while( inView );
        }

        return inView | newActiveCtrl;
    }

    // 
    //  DESC: See if we can activate this scroll control
    //
    activateScrollCtrl( scrollControlIndex )
    {
        if( (scrollControlIndex !== defs.NO_ACTIVE_CONTROL) &&
            (scrollControlIndex < this.scrollControlAry.length) &&
            !this.scrollControlAry[scrollControlIndex].isDisabled() )
        {
            eventManager.dispatchEvent(
                menuDefs.EME_MENU_CONTROL_STATE_CHANGE,
                uiControlDefs.ECS_ACTIVE,
                this.scrollControlAry[scrollControlIndex] );

            return true;
        }

        return false;
    }

    // 
    //  DESC: Init the variables that scroll the contents of the scroll box
    //
    initScrolling( scrollVector, distance, endScrollSelection = true, paging = false )
    {
        if( this.scrollVector === 0 )
        {
            if( ((scrollVector < 0) && (this.scrollCurPos > 0)) ||
                ((scrollVector > 0) && (this.scrollCurPos < this.maxMoveAmount)) )
            {
                this.scrollVector = scrollVector;
                this.scrollCounter = 0;
                this.endScroll = false;
                this.scrollMsg = false;
                this.paging = paging;
                this.endScrollSelection = endScrollSelection;
                this.scrollDistance = distance;
            }
        }
    }

    // 
    //  DESC: Handle the time based Scrolling of the contents of the scroll box
    //
    handleScrollUpdate()
    {
        if( this.scrollVector )
        {
            let dist = highResTimer.elapsedTime * (this.paging ? this.pageSpeed : this.scrollSpeed);

            if( this.scrollVector > 0 )
                this.scrollCurPos += dist;
            else
                this.scrollCurPos -= dist;

            this.subControlAry[0].setSlider(this.scrollCurPos);

            this.scrollCounter += dist;

            // Set the bounds
            this.setStartEndPos();

            if( this.scrollCounter >= this.scrollDistance )
            {
                if( this.endScroll || !this.scrollMsg || this.paging )
                {
                    this.alignScrollPosition();

                    if( this.endScrollSelection )
                    {
                        if( this.paging )
                            this.selectPagedControl( this.scrollVector );
                        else
                            this.selectNextControl( this.scrollVector );
                    }

                    // This has to be last
                    this.scrollVector = 0;
                }
                else
                {
                    this.scrollDistance += this.controlHeight;
                }
            }
            // Sanity check
            else if( (this.scrollCurPos < 0) || (this.scrollCurPos > this.maxMoveAmount) )
            {
                this.alignScrollPosition();
                this.scrollVector = 0;
            }

            // Reposition the scroll controls
            this.repositionScrollControls();
        }
    }

    // 
    //  DESC: Get the fractional amount the controls are off within the scroll box
    //
    getControlAlignment()
    {
        let pos = this.scrollCurPos / this.controlHeight;
        return this.controlHeight * (pos - Math.trunc(pos));
    }

    // 
    //  DESC: Is the scroll index in view
    //
    inView( scrollIndex, scrollVector )
    {
        return ((scrollVector < 0) && (scrollIndex > this.firstScrollCtrlIndex)) ||
               (((scrollVector > 0)) && (scrollIndex < (this.firstScrollCtrlIndex + this.visibleCount - 1)));
    }

    // 
    //  DESC: Get the reference to the subcontrol if found
    //
    findSubControlByName( name )
    {
        let ctrl = super.findSubControlByName( name );

        for( let i = this.visStartPos; i < this.visEndPos && (ctrl === null); ++i )
            ctrl = this.scrollControlAry[i].findControlByName( name );

        return ctrl;
    }

    // 
    //  DESC: Find the sub control via its reference
    //
    findSubControlByRef( control )
    {
        let ctrl = super.findSubControlByRef( control );

        for( let i = this.visStartPos; i < this.visEndPos && (ctrl === null); ++i )
            if( this.scrollControlAry[i] === control )
                ctrl = this.scrollControlAry[i];

        return ctrl;
    }

    // 
    //  DESC: Handle the sub control mouse move
    //
    onSubControlMouseMove( event )
    {
        let result = super.onSubControlMouseMove( event );

        // We only care about the scroll controls if the point is within the scroll box
        if( !result && this.isPointInControl( event.gameAdjustedMouseX, event.gameAdjustedMouseY ) )
        {
            // Keep the focus on the scroll slider while it's dragged
            if( this.subControlAry[0].isMouseDown() )
            {
                result = true;
            }
            else
            {
                for( let i = this.visStartPos; i < this.visEndPos && !result; ++i )
                {
                    result = this.scrollControlAry[i].onMouseMove( event );

                    if( result )
                        this.activeScrollCtrl = i;
                }
            }
        }

        return result;
    }

    // 
    //  DESC: Deactivate the sub control
    //
    deactivateSubControl()
    {
        super.deactivateSubControl();

        for( let i = this.visStartPos; i < this.visEndPos; ++i )
            this.scrollControlAry[i].deactivateControl();
    }

    // 
    //  DESC: Deactivate the visible scroll controls before scrolling with the mouse.
    //        Controls out of view aren't updated, so one left active could still be selected.
    //
    deactivateScrollControls()
    {
        for( let i = this.visStartPos; i < this.visEndPos; ++i )
            this.scrollControlAry[i].deactivateControl();

        this.activeScrollCtrl = defs.NO_ACTIVE_CONTROL;
    }

    // 
    //  DESC: Set the start and end positions
    //
    setStartEndPos()
    {
        let pos = this.scrollCurPos / this.controlHeight;

        // Push the ceiling so that the starting index is viewable
        this.firstScrollCtrlIndex = Math.trunc(pos + 0.7);

        this.visStartPos = Math.trunc(pos);
        this.visEndPos = this.visStartPos + this.visibleCount + 1;

        // Sanity checks
        if( this.visStartPos < 0 )
            this.visStartPos = 0;

        if( this.visEndPos > this.scrollControlAry.length )
            this.visEndPos = this.scrollControlAry.length;
    }

    // 
    //  DESC: Reposition the scroll controls
    //
    repositionScrollControls()
    {
        for( let i = this.visStartPos; i < this.visEndPos; ++i )
        {
            let pos = this.scrollControlAry[i].pos;
            this.scrollControlAry[i].setPosXYZ( pos.x, this.defaultOffsetAry[i] + this.scrollCurPos, pos.z );
        }
    }

    // 
    //  DESC: Align the scroll box to its proper stopping point
    //        to account for floating point movement
    //
    alignScrollPosition()
    {
        // Do bounds checking just for sanity reasons. The low cap is last
        // because the high cap is negative with fewer controls than are visible.
        if( (this.firstScrollCtrlIndex + this.visibleCount) > this.scrollControlAry.length )
            this.firstScrollCtrlIndex = this.scrollControlAry.length - this.visibleCount;

        if( this.firstScrollCtrlIndex < 0 )
            this.firstScrollCtrlIndex = 0;

        // Recalculate the scroll position which will wipe the fractional component
        this.scrollCurPos = this.firstScrollCtrlIndex * this.controlHeight;

        // Update the bounds and the slider to the aligned position
        this.setStartEndPos();
        this.subControlAry[0].setSlider( this.scrollCurPos );
    }

    // 
    //  DESC: Reset the control. A scroll still running (ex: Down held while the menu closes, so its key up
    //        is never handled) is ended at the aligned position, or it would keep going when reopened.
    //
    reset( complete )
    {
        super.reset( complete );

        if( this.scrollVector )
        {
            this.alignScrollPosition();
            this.repositionScrollControls();
            this.scrollVector = 0;
        }
    }

    // 
    //  DESC: Only deactivate sub controls
    //
    deactivateControl()
    {
        this.deactivateSubControl();
    }

    // 
    //  DESC: Set the alpha value of this control
    //
    setAlpha( alpha )
    {
        super.setAlpha( alpha );

        for( let i = this.visStartPos; i < this.visEndPos; ++i )
            this.scrollControlAry[i].setAlpha( alpha );
    }

    // 
    //  DESC: Get the pointer to the active control
    //
    getActiveControl()
    {
        let result = super.getActiveControl();

        if( result === null )
        {
            for( let i = this.visStartPos; i < this.visEndPos; ++i )
            {
                if( this.scrollControlAry[i].state > uiControlDefs.ECS_INACTIVE )
                {
                    result = this.scrollControlAry[i].getActiveControl();
                    break;
                }
            }
        }

        return result;
    }
}
