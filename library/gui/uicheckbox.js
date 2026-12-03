
// 
//  FILE NAME: uicheckbox.js
//  DESC:      Class for user interface check box buttons
//

"use strict";
import { UIControl } from './uicontrol';
import * as uiControlDefs from '../gui/uicontroldefs';

export class UICheckBox extends UIControl
{
    constructor( group )
    {
        super( group );
        
        this.type = uiControlDefs.ECT_CHECK_BOX;
        
        // Checked state
        this.toggleState = false;
    }

    // 
    //  DESC: Load the control info from XML node
    //
    loadFromNode( node )
    {
        super.loadFromNode( node );

        // The last sprite is the check mark, so something else has to show when unchecked
        if( this.spriteAry.length < 2 )
            throw new Error( `Check box needs at least two sprites, the last being the check mark! (${this.name})` );
    }
    
    // 
    //  DESC: Handle OnSelectExecute message
    //
    onSelectExecute( event )
    {
        if( this.state === uiControlDefs.ECS_SELECT )
            this.toggleState = !this.toggleState;

        super.onSelectExecute( event );
    }

    // 
    //  DESC: Render the control
    //        The last sprite is the check mark, only rendered when checked
    //
    render( camera )
    {
        for( let i = 0; i < this.spriteAry.length-1; ++i )
            this.spriteAry[i].render( camera );

        if( this.toggleState )
            this.spriteAry[this.spriteAry.length-1].render( camera );
    }
}
