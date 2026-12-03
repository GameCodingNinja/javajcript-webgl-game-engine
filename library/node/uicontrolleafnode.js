
// 
//  FILE NAME: uicontrolleafnode.js
//  DESC:      UI Control node class for a ui control with no children
//

"use strict";

import { iNode } from './inode';
import * as defs from '../common/defs';

export class UIControlLeafNode extends iNode
{
    constructor( uiControl, nodeData )
    {
        super( nodeData );
        
        this.name = nodeData.nodeName;
        this.uiControl = uiControl;
        this.userId = nodeData.userId;
        this.type = defs.ENT_UI_CONTROL;
    }

    // 
    //  DESC: Only called after node creation. The control prepared its scripts in its init().
    //
    init()
    {
        // Calculate the radius for frustum culling
        this.calcRadius();
    }
    
    // 
    //  DESC: Update the control
    //
    update()
    {
        this.uiControl.update();
    }
    
    //
    //  DESC: Transform the control
    //
    transform( object = null )
    {
        if( object )
            this.uiControl.transform( object );
        else
            this.uiControl.transform();
    }
    
    //
    //  DESC: Render the control
    //
    render( camera )
    {
        this.uiControl.render( camera );
    }
    
    // 
    //  DESC: Get the control
    //
    get()
    {
        return this.uiControl;
    }
    
    // 
    //  DESC: Clean up any control
    //
    cleanUp()
    {
        this.uiControl.cleanUp();
    }

    // 
    //  DESC: Is this a leaf node
    //
    isLeaf()
    {
        return true;
    }
}
