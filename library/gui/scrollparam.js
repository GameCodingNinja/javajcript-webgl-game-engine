// 
//  FILE NAME: scrollparam.js
//  DESC:      Class for handling scroll parameter data
//

"use strict";
import * as menuDefs from '../gui/menudefs';
import * as parseHelper from '../utilities/xmlparsehelper';

export class ScrollParam
{
    constructor()
    {
        // Map of the scroll messages allowed by this menu or control
        this.scrollTypesMap = null;

        // The delay of the first scroll message
        this.startDelay = -1;

        // The delay of the rest of the scroll messages
        this.scrollDelay = -1;

        // The scroll message to send from the timer
        this.msg = -1;
    }
    
    // 
    //  DESC: Load the scroll data from the <scroll> node (null when there's none)
    //        ownerName is the name of the menu or control, for the error message
    //
    loadFromNode( node, ownerName )
    {
        if( node )
        {
            this.scrollTypesMap = new Map;
            
            let desc = `Scroll (${ownerName})`;
            this.startDelay = parseHelper.loadNumber( node, 'startDelay', desc );
            this.scrollDelay = parseHelper.loadNumber( node, 'scrollDelay', desc );

            // A missing delay would be 0, a timer that floods the event queue while a key is held
            if( !(this.startDelay > 0) || !(this.scrollDelay > 0) )
                throw new Error( `Scroll needs a startDelay and scrollDelay greater than 0! (${ownerName})` );
            
            if( parseHelper.loadBool( node, 'up', desc ) )
                this.scrollTypesMap.set( menuDefs.EME_MENU_UP_ACTION, menuDefs.EME_MENU_SCROLL_UP );

            if( parseHelper.loadBool( node, 'down', desc ) )
                this.scrollTypesMap.set( menuDefs.EME_MENU_DOWN_ACTION, menuDefs.EME_MENU_SCROLL_DOWN );

            if( parseHelper.loadBool( node, 'left', desc ) )
                this.scrollTypesMap.set( menuDefs.EME_MENU_LEFT_ACTION, menuDefs.EME_MENU_SCROLL_LEFT );

            if( parseHelper.loadBool( node, 'right', desc ) )
                this.scrollTypesMap.set( menuDefs.EME_MENU_RIGHT_ACTION, menuDefs.EME_MENU_SCROLL_RIGHT );
        }
    }
    
    // 
    //  DESC: Does this menu or control support scrolling this message?
    //
    canScroll( msg )
    {
        if( this.scrollTypesMap )
        {
            this.msg = -1;

            let scrollMsg = this.scrollTypesMap.get( msg );

            if( scrollMsg )
            {
                this.msg = scrollMsg;
                return true;
            }
        }

        return false;
    }
}