
// 
//  FILE NAME:  visualcomponentquad.js
//  DESC:       Class for handling the visual part of the sprite
//

"use strict";

import { ivisualComponent } from '../common/ivisualcomponent';
import { shaderManager } from '../managers/shadermanager';
import { textureManager } from '../managers/texturemanager';
import { vertexBufferManager } from '../managers/vertexbuffermanager';
import { statCounter } from '../utilities/statcounter';
import { Matrix } from '../utilities/matrix';
import { Color } from '../common/color';
import { device } from '../system/device';
import * as defs from '../common/defs';

// Bytes per vertex: x, y, z, u, v floats
const VERTEX_BUF_SIZE = 20;

// Global final matrix to be reused by every render call so that an object specific
// one doesn't have to be created each time a render call is made or a permanent one
// allocated and held within each class
var gFinalMatrix = new Matrix;

export class VisualComponentQuad extends ivisualComponent
{
    constructor( visualData )
    {
        super();
        
        this.visualData = visualData;
        this.shaderData = null;
        this.vertexLocation = null;
        this.text0Location = null;
        this.uvLocation = null;
        this.matrixLocation = null;
        this.colorLocation = null;
        this.frameIndex = 0;
        this.vbo = visualData.vbo;
        this.ibo = visualData.ibo;
        this.iboCount = visualData.iboCount;
        this.texture = visualData.getTexture();
        this.color = new Color;

        // How the IBO is drawn. Subclasses with other meshes change these.
        this.drawMode = WebGLRenderingContext.TRIANGLE_FAN;
        this.indexType = WebGLRenderingContext.UNSIGNED_BYTE;
        
        if( visualData.isActive() )
        {
            this.shaderData = shaderManager.getShaderData( visualData.shaderID );

            // Common shader members
            this.vertexLocation = this.shaderData.getLocation( 'in_position' );
            this.matrixLocation = this.shaderData.getLocation( 'cameraViewProjMatrix' );
            this.colorLocation = this.shaderData.getLocation( 'color' );
            
            // Do we have a texture? This could be a solid rect
            if( this.texture !== null )
            {
                this.uvLocation = this.shaderData.getLocation( 'in_uv' );
                this.text0Location = this.shaderData.getLocation( 'text0' );
            }
            
            this.color.copy( this.visualData.color );
        }
    }

    //
    //  DESC: do the render
    //
    render( object, camera )
    {
        if( this.allowRender() )
        {
            // Bind the VBO and IBO
            vertexBufferManager.bind( this.vbo, this.ibo );

            // Bind the shader.
            shaderManager.bind( this.shaderData );
            
            // Setup the vertex attribute shader data
            device.gl.vertexAttribPointer( this.vertexLocation, 3, device.gl.FLOAT, false, VERTEX_BUF_SIZE, 0 );

            // Increment our stat counter to keep track of what is going on.
            statCounter.vObjCounter++;
            
            if( this.texture )
            {
                // Bind the texture
                textureManager.bind( this.texture.id );
                device.gl.uniform1i( this.text0Location, 0 ); // 0 = TEXTURE0

                // Setup the UV attribute shade data
                device.gl.vertexAttribPointer( this.uvLocation, 2, device.gl.FLOAT, false, VERTEX_BUF_SIZE, 12 );
            }
            
            // Send the color to the shader
            device.gl.uniform4fv( this.colorLocation, this.color.data );
            
            // Calculate the final matrix
            gFinalMatrix.initilizeMatrix();

            let vertexScale = this.getVertexScale();
            if( vertexScale !== null )
                gFinalMatrix.setScaleFromSize( vertexScale );

            gFinalMatrix.mergeMatrix( object.matrix.matrix );
            gFinalMatrix.mergeMatrix( camera.finalMatrix.matrix );

            // Send the final matrix to the shader
            device.gl.uniformMatrix4fv( this.matrixLocation, false, gFinalMatrix.matrix );

            // Send any uniforms of the subclass
            this.setUniforms();
            
            // Do the render
            device.gl.drawElements( this.drawMode, this.iboCount, this.indexType, 0 );
        }
    }

    //
    //  DESC: Get the scale that sizes the unit mesh. Null when the mesh is built to size.
    //
    getVertexScale()
    {
        return this.visualData.vertexScale;
    }

    //
    //  DESC: Send the shader uniforms only this type of visual component uses
    //
    setUniforms()
    {
        // Empty by design
    }
    
    //
    //  DESC: Is rendering allowed?
    //
    allowRender()
    {
        return (this.visualData.genType !== defs.EGT_NULL);
    }
    
    //
    //  DESC: Set the frame ID from index
    //
    setFrame( index )
    {
        if( index < this.visualData.getFrameCount() )
        {
            this.frameIndex = index;
            this.texture = this.visualData.getTexture( index );
        }
    }
    
    //
    //  DESC: Get the frame count
    //
    getFrameCount()
    {
        return this.visualData.getFrameCount();
    }

    //
    //  DESC: Get the drawn size: the object's <size> (or its texture's) times defaultUniformScale.
    //        A solid quad (no texture) has one too.
    //
    getSize()
    {
        return this.visualData.vertexScale;
    }
}
