
// 
//  FILE NAME: uibuttonlist.js
//  DESC:      Class for a user interface button list (a value picked with dec/inc arrow buttons)
//

"use strict";
import { UISubControl } from './uisubcontrol';
import { BitMask } from '../utilities/bitmask';
import { eventManager } from '../managers/eventmanager';
import * as uiControlDefs from '../gui/uicontroldefs';
import * as menuDefs from '../gui/menudefs';
import * as defs from '../common/defs';
import * as parseHelper from '../utilities/xmlparsehelper';

export class UIButtonList extends UISubControl
{
    constructor( group )
    {
        super( group );
        
        this.type = uiControlDefs.ECT_BUTTON_LIST;
        
        // Active index into the list
        this.activeIndex = 0;

        // Index of the image list
        this.imageLstIndex = -1;
        
        // Last font index used for the font list
        this.lastFontSpriteIndex = 0;

        // Indicates if the control responds to up, down, left or right
        this.actionMask = new BitMask;
    }
    
    // 
    //  DESC: Load the control info from XML node
    //
    loadFromNode( node )
    {
        // Call the parent
        super.loadFromNode( node );

        // See what the control will respond to. Only the control's own node, not one from its sub controls.
        let actionResponseNode = node.querySelectorAll( ':scope > actionResponse' );
        if( actionResponseNode.length === 0 )
            throw new Error( `Button list needs an <actionResponse> node! (${this.name})` );

        let desc = `Button list (${this.name})`;

        if( parseHelper.loadBool( actionResponseNode[0], 'up', desc ) )
            this.actionMask.add( uiControlDefs.EAR_UP );

        if( parseHelper.loadBool( actionResponseNode[0], 'down', desc ) )
            this.actionMask.add( uiControlDefs.EAR_DOWN );

        if( parseHelper.loadBool( actionResponseNode[0], 'left', desc ) )
            this.actionMask.add( uiControlDefs.EAR_LEFT );

        if( parseHelper.loadBool( actionResponseNode[0], 'right', desc ) )
            this.actionMask.add( uiControlDefs.EAR_RIGHT );
    }

    // 
    //  DESC: Load the control specific info from XML node
    //
    loadControlFromNode( node )
    {
        // Call the parent
        super.loadControlFromNode( node );

        // The dec and inc arrow buttons are found by their index (BTN_DEC, BTN_INC)
        if( this.subControlAry.length < 2 )
            throw new Error( `Button list needs the dec and inc buttons as its first two sub controls! (${this.name})` );

        // See if there is an image list
        for( let i = 0; i < this.spriteAry.length; ++i )
        {
            if( this.spriteAry[i].objData.visualData.getFrameCount() > 1 )
            {
                this.imageLstIndex = i;
                break;
            }
        }
        
        // Find the last font sprite in the list (its index among the font sprites)
        let fontSpriteCount = 0;
        for( let i = 0; i < this.spriteAry.length; ++i )
            if( this.spriteAry[i].visualComponent.isFontSprite() )
                ++fontSpriteCount;

        if( fontSpriteCount )
            this.lastFontSpriteIndex = fontSpriteCount - 1;
    }

    // 
    //  DESC: Select the inc or dec arrow button. Its state change then moves the list (see onStateChange).
    //
    inc()
    {
        eventManager.dispatchEvent(
            menuDefs.EME_MENU_CONTROL_STATE_CHANGE,
            uiControlDefs.ECS_SELECT,
            this.subControlAry[uiControlDefs.BTN_INC] );
    }

    dec()
    {
        eventManager.dispatchEvent(
            menuDefs.EME_MENU_CONTROL_STATE_CHANGE,
            uiControlDefs.ECS_SELECT,
            this.subControlAry[uiControlDefs.BTN_DEC] );
    }

    // 
    //  DESC: Handle the up, down, left and right action messages
    //
    onDownAction( event )
    {
        if( (event.arg[0] === defs.EAP_DOWN) && this.actionMask.isSet( uiControlDefs.EAR_DOWN ) )
            this.dec();
    }

    onUpAction( event )
    {
        if( (event.arg[0] === defs.EAP_DOWN) && this.actionMask.isSet( uiControlDefs.EAR_UP ) )
            this.inc();
    }

    onLeftAction( event )
    {
        if( (event.arg[0] === defs.EAP_DOWN) && this.actionMask.isSet( uiControlDefs.EAR_LEFT ) )
            this.dec();
    }

    onRightAction( event )
    {
        if( (event.arg[0] === defs.EAP_DOWN) && this.actionMask.isSet( uiControlDefs.EAR_RIGHT ) )
            this.inc();
    }

    // 
    //  DESC: Handle the up, down, left and right scroll messages
    //
    onDownScroll( /*event*/ )
    {
        if( this.actionMask.isSet( uiControlDefs.EAR_DOWN ) )
            this.dec();
    }

    onUpScroll( /*event*/ )
    {
        if( this.actionMask.isSet( uiControlDefs.EAR_UP ) )
            this.inc();
    }

    onLeftScroll( /*event*/ )
    {
        if( this.actionMask.isSet( uiControlDefs.EAR_LEFT ) )
            this.dec();
    }

    onRightScroll( /*event*/ )
    {
        if( this.actionMask.isSet( uiControlDefs.EAR_RIGHT ) )
            this.inc();
    }

    // 
    //  DESC: Handle OnStateChange message
    //
    onStateChange( event )
    {
        super.onStateChange( event );

        let state = event.arg[defs.EMSC_STATE];

        if( state === uiControlDefs.ECS_SELECT )
        {
            if( this.subControlAry[uiControlDefs.BTN_DEC] === event.arg[defs.EMSC_CONTROL] )
            {
                // Dec the list
                this.decList();

                // Update the display
                this.updateDisplay( this.activeIndex );
            }
            else if( this.subControlAry[uiControlDefs.BTN_INC] === event.arg[defs.EMSC_CONTROL] )
            {
                // Inc the list
                this.incList();

                // Update the display
                this.updateDisplay( this.activeIndex );
            }
        }
    }

    // 
    //  DESC: Inc the list
    //
    incList()
    {
        if( this.stringAry.length )
            this.activeIndex = (this.activeIndex + 1) % this.stringAry.length;
    }

    decList()
    {
        if( this.stringAry.length )
            this.activeIndex = (this.activeIndex - 1 + this.stringAry.length) % this.stringAry.length;
    }

    // 
    //  DESC: Update the display
    //
    updateDisplay( index )
    {
        this.activeIndex = index;

        this.createFontString( this.activeIndex, this.lastFontSpriteIndex );

        if( this.imageLstIndex > -1 )
            this.spriteAry[this.imageLstIndex].visualComponent.setFrame( this.activeIndex );
    }
}
