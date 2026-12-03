
// 
//  FILE NAME:  visualcomponentspritesheet.js
//  DESC:       Class for handling the visual part of the sprite
//

"use strict";

import { VisualComponentQuad } from '../2d/visualcomponentquad';
import { Size } from '../common/size';
import { device } from '../system/device';

export class VisualComponentSpriteSheet extends VisualComponentQuad
{
    constructor( visualData )
    {
        super( visualData );

        this.glyph = null;
        this.vertexScale = null;
        
        if( visualData.isActive() )
        {
            this.glyphLocation = this.shaderData.getLocation( 'glyphRect' );

            this.glyph = visualData.spriteSheet.getGlyph();
            this.frameIndex = visualData.spriteSheet.defaultIndex;

            // Local vertex scale for sprite sheets that might have glyphs of different sizes
            this.vertexScale = new Size;
            this.vertexScale.copy( this.visualData.vertexScale );
        }
    }

    //
    //  DESC: Get the vertex scale of the current glyph
    //
    getVertexScale()
    {
        return this.vertexScale;
    }

    //
    //  DESC: Send the glyph rect
    //
    setUniforms()
    {
        device.gl.uniform4fv( this.glyphLocation, this.glyph.uv.data );
    }
    
    //
    //  DESC: Set the frame ID from index. An index past the last glyph is ignored.
    //
    setFrame( index )
    {
        if( index < this.visualData.spriteSheet.glyphAry.length )
        {
            this.frameIndex = index;
            
            this.glyph = this.visualData.spriteSheet.getGlyph( index );

            this.vertexScale.w = this.glyph.size.w * this.visualData.defaultUniformScale;
            this.vertexScale.h = this.glyph.size.h * this.visualData.defaultUniformScale;
        }
    }

    //
    //  DESC: Get the size of the current glyph
    //
    getSize()
    {
        if( this.glyph !== null )
            return this.glyph.size;

        return null;
    }
}
