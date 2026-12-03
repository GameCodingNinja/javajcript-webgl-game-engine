
// 
//  FILE NAME:  visualcomponentscaledframe.js
//  DESC:       Class for handling the visual part of the sprite
//

"use strict";

import { VisualComponentQuad } from '../2d/visualcomponentquad';

export class VisualComponentScaledFrame extends VisualComponentQuad
{
    constructor( visualData )
    {
        super( visualData );

        // The frame mesh is a list of triangles
        this.drawMode = WebGLRenderingContext.TRIANGLES;
    }

    //
    //  DESC: The frame mesh is built to size, so it isn't scaled
    //
    getVertexScale()
    {
        return null;
    }

    //
    //  DESC: Get the size of the frame
    //
    getSize()
    {
        if( this.visualData.size )
        {
            return this.visualData.size;
        }

        return null;
    }
}
