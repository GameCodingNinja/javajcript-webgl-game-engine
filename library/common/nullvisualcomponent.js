
// 
//  FILE NAME:  nullvisualcomponent.js
//  DESC:       Visual component for sprites that have nothing to render
//

"use strict";

import { ivisualComponent } from '../common/ivisualcomponent';

export class NullVisualComponent extends ivisualComponent
{
    constructor( objData )
    {
        super();
        this.objData = objData;
    }

    //
    //  DESC: do the render
    //
    render( /*object, camera*/ )
    {
    }
    
    //
    //  DESC: Is rendering allowed?
    //
    allowRender()
    {
        return false;
    }
    
    //
    //  DESC: Get the frame count
    //
    getFrameCount()
    {
        return 0;
    }

    //
    //  DESC: Get the size specified in the object data
    //
    getSize()
    {
        return this.objData.size;
    }
}
