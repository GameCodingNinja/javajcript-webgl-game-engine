
// 
//  FILE NAME: objectnode.js
//  DESC:      Object node that allows for children
//

"use strict";

import { GameObject } from '../common/gameobject';
import { RenderNode } from './rendernode';
import * as defs from '../common/defs';

export class ObjectNode extends RenderNode
{
    constructor( nodeData )
    {
        super( nodeData );
        
        this.name = nodeData.nodeName;
        this.object = new GameObject( this );
        this.type = defs.ENT_OBJECT;
        this.userId = nodeData.userId;
    }
    
    // 
    //  DESC: Reset a node taken from the pool: the transform it was loaded with and its prepareOnInit
    //        scripts (its active scripts were recycled when it went to the pool)
    //
    reset()
    {
        this.object.restoreResetTrans();
        this.object.prepareScriptOnInit();
    }

    // 
    //  DESC: Update the object
    //
    update()
    {
        this.object.update();

        // Call the parent but it has to be last
        super.update();
    }
    
    //
    //  DESC: Transform the object
    //
    transform( object )
    {
        if( object )
            this.object.transform( object );
        else
            this.object.transform();
        
        // Call the parent but it has to be last
        super.transform();
    }
    
    // 
    //  DESC: Get the object
    //
    get()
    {
        return this.object;
    }
}
