
//
//  FILE NAME: vertexbuffermanager.js
//  DESC:      vertex buffer manager class singleton
//

"use strict";

import { device } from '../system/device';
import { Point } from '../common/point';
import { Size } from '../common/size';
import { Quad2d } from '../common/quad2d';

// The unique verts of a scaled frame's 8 quads, as quad index, vert index pairs
const SCALED_FRAME_VERT_ARY = [
    0,0, 0,1, 0,2, 0,3,
    1,1, 1,2,
    2,1, 2,3,
    3,1, 3,3,
    4,0, 4,3,
    5,0, 5,3,
    6,0,
    7,0 ];

class VertexBufferManager
{
    constructor()
    {
        // Map containing a group of VBO handles
        this.vertexBufMapMap = new Map;

        // Map containing a group of IBO handles
        this.indexBufMapMap = new Map;

        // Current vbo
        this.currentVBO = null;

        // Current ibo
        this.currentIBO = null;

        // Current dynamic font IBO indices size
        this.currentMaxFontIndices = 0;

        // Group of the dynamic font IBO
        this.fontIBOGroup = null;
    }

    //
    //  DESC: Get the group map from the passed in map, creating it if it doesn't exist
    //
    getGroupMap( mapMap, group )
    {
        let groupMap = mapMap.get( group );
        if( groupMap === undefined )
        {
            groupMap = new Map;
            mapMap.set( group, groupMap );
        }

        return groupMap;
    }

    //
    //  DESC: Create a VBO from the vertex array, if one by this name doesn't exist
    //
    createVBO( group, name, vertAry )
    {
        let groupMap = this.getGroupMap( this.vertexBufMapMap, group );

        // See if this vertex buffer ID has already been created
        let vboID = groupMap.get( name );
        if( vboID === undefined )
        {
            vboID = device.gl.createBuffer();
            this.bindVBO( vboID );
            device.gl.bufferData( device.gl.ARRAY_BUFFER, new Float32Array(vertAry), device.gl.STATIC_DRAW );
            this.bindVBO( null );

            groupMap.set( name, vboID );
        }

        return vboID;
    }

    //
    //  DESC: Create an IBO from the index array, if one by this name doesn't exist
    //
    createIBO( group, name, indexAry, intAs8bit )
    {
        let groupMap = this.getGroupMap( this.indexBufMapMap, group );

        // See if this index buffer ID has already been created
        let iboID = groupMap.get( name );
        if( iboID === undefined )
        {
            iboID = device.gl.createBuffer();
            this.bindIBO( iboID );

            if( intAs8bit )
                device.gl.bufferData( device.gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(indexAry), device.gl.STATIC_DRAW );
            else
                device.gl.bufferData( device.gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indexAry), device.gl.STATIC_DRAW );

            this.bindIBO( null );

            groupMap.set( name, iboID );
        }

        return iboID;
    }
    
    //
    //  DESC: Create a dynamic font IBO buffer
    //
    createDynamicFontIBO( group, name, indexAry, maxIndicies )
    {
        let groupMap = this.getGroupMap( this.indexBufMapMap, group );

        // If it's not found, create the index buffer and add it to the list
        let iboID = groupMap.get( name );
        if( iboID === undefined )
        {
            iboID = device.gl.createBuffer();

            groupMap.set( name, iboID );

            // Remember the group so deleting it resets the index count
            this.fontIBOGroup = group;
        }    

        // If the new indices are greater then the current, init the IBO with the newest
        if( maxIndicies > this.currentMaxFontIndices )
        {
            this.bindIBO( iboID );
            device.gl.bufferData( device.gl.ELEMENT_ARRAY_BUFFER, indexAry, device.gl.STATIC_DRAW );
            this.bindIBO( null );

            // Save the number of indices for later to compare and expand this size of this IBO
            this.currentMaxFontIndices = maxIndicies;
        }

        return iboID;
    }

    //
    //  DESC: Create a scaled frame VBO, if one by this name doesn't exist
    //
    createScaledFrame( group, name, scaledFrame, textureSize, glyphSize, frameSize, spriteSheetOffset, meshFileVertAry = null )
    {
        // See if this vertex buffer ID has already been created
        let vboID = this.getVBO( group, name );
        if( vboID !== null )
            return vboID;

        let vertAry = [];
        
        // Generate the scaled frame
        this.generateScaledFrame( vertAry, scaledFrame, textureSize, glyphSize, frameSize, spriteSheetOffset );
        
        if( meshFileVertAry !== null )
            Array.prototype.push.apply( vertAry, meshFileVertAry );

        return this.createVBO( group, name, vertAry );
    }
    
    //
    //  DESC: Generate the unique verts of a scaled frame into the vertex array
    //
    generateScaledFrame( vertAry, scaledFrame, textureSize, glyphSize, frameSize, spriteSheetOffset )
    {
        // Offsets to center the mesh
        let center = new Point(frameSize.w / 2, frameSize.h / 2);
        let frameLgth = new Size( frameSize.w - (scaledFrame.frame.w * 2.0), frameSize.h - (scaledFrame.frame.h * 2.0) );
        let uvLgth = new Size( glyphSize.w - (scaledFrame.frame.w * 2.0), glyphSize.h - (scaledFrame.frame.h * 2.0) );

        let quadBuf = [new Quad2d, new Quad2d, new Quad2d, new Quad2d, new Quad2d, new Quad2d, new Quad2d, new Quad2d];

        // Left frame
        this.createQuad( 
            new Point(-center.x, center.y-scaledFrame.frame.h),
            new Size(scaledFrame.frame.w, -frameLgth.h),
            new Size(0, scaledFrame.frame.h),
            new Size(scaledFrame.frame.w, uvLgth.h),
            textureSize,
            frameSize,
            spriteSheetOffset,
            quadBuf[0] );

        // top left
        this.createQuad(
            new Point(-center.x, center.y),
            new Size(scaledFrame.frame.w, -scaledFrame.frame.h),
            new Size(0, 0),
            new Size(scaledFrame.frame.w, scaledFrame.frame.h),
            textureSize,
            frameSize,
            spriteSheetOffset,
            quadBuf[1] );

        // top
        this.createQuad(
            new Point(-(center.x-scaledFrame.frame.w), center.y),
            new Size(frameLgth.w, -scaledFrame.frame.h),
            new Size(scaledFrame.frame.w, 0),
            new Size(uvLgth.w, scaledFrame.frame.h),
            textureSize,
            frameSize,
            spriteSheetOffset,
            quadBuf[2] );

        // top right
        this.createQuad(
            new Point(center.x-scaledFrame.frame.w, center.y),
            new Size(scaledFrame.frame.w, -scaledFrame.frame.h),
            new Size(scaledFrame.frame.w + uvLgth.w, 0),
            new Size(scaledFrame.frame.w, scaledFrame.frame.h),
            textureSize,
            frameSize,
            spriteSheetOffset,
            quadBuf[3] );

        // right frame
        this.createQuad(
            new Point(center.x-scaledFrame.frame.w, center.y-scaledFrame.frame.h),
            new Size(scaledFrame.frame.w, -frameLgth.h),
            new Size(scaledFrame.frame.w + uvLgth.w, scaledFrame.frame.h),
            new Size(scaledFrame.frame.w, uvLgth.h),
            textureSize,
            frameSize,
            spriteSheetOffset,
            quadBuf[4] );

        // bottom right
        this.createQuad(
            new Point(center.x-scaledFrame.frame.w, -(center.y-scaledFrame.frame.h)),
            new Size(scaledFrame.frame.w, -scaledFrame.frame.h),
            new Size(scaledFrame.frame.w + uvLgth.w, scaledFrame.frame.h + uvLgth.h),
            new Size(scaledFrame.frame.w, scaledFrame.frame.h),
            textureSize,
            frameSize,
            spriteSheetOffset,
            quadBuf[5] );

        // bottom frame
        this.createQuad(
            new Point(-(center.x-scaledFrame.frame.w), -(center.y-scaledFrame.frame.h)),
            new Size(frameLgth.w, -scaledFrame.frame.h),
            new Size(scaledFrame.frame.w, scaledFrame.frame.h + uvLgth.h),
            new Size(uvLgth.w, scaledFrame.frame.h),
            textureSize,
            frameSize,
            spriteSheetOffset,
            quadBuf[6] );

        // bottom left
        this.createQuad(
            new Point(-center.x, -(center.y-scaledFrame.frame.h)),
            new Size(scaledFrame.frame.w, -scaledFrame.frame.h),
            new Size(0, scaledFrame.frame.h + uvLgth.h),
            new Size(scaledFrame.frame.w, scaledFrame.frame.h),
            textureSize,
            frameSize,
            spriteSheetOffset,
            quadBuf[7] );

        // Piece together the needed unique verts
        for( let i = 0; i < SCALED_FRAME_VERT_ARY.length; i += 2 )
            Array.prototype.push.apply( vertAry, quadBuf[SCALED_FRAME_VERT_ARY[i]].vert[SCALED_FRAME_VERT_ARY[i+1]].data );
    }
    
    //
    //  DESC: Create a quad
    //
    createQuad( vert, vSize, uv, uvSize, textureSize, frameSize, spriteSheetOffset, quadBuf )
    {
        // For OpenGL pixel perfect rendering is an even size graphic,
        // for DirectX, it's an odd size graphic.

        // Check if the width or height is odd. If so, we offset 
        // by 0.5 for proper orthographic rendering
        // speed enhancement - if( Math.trunc(frameSize.w) % 2 != 0 )
        let additionalOffsetX = 0;
        if( (Math.trunc(frameSize.w) & 1) != 0 )
            additionalOffsetX = 0.5;

        let additionalOffsetY = 0;
        if( (Math.trunc(frameSize.h) & 1) != 0 )
            additionalOffsetY = 0.5;

        // Calculate the third vertex of the first face
        quadBuf.vert[0].x = vert.x + additionalOffsetX;
        quadBuf.vert[0].y = vert.y + additionalOffsetY + vSize.h;
        quadBuf.vert[0].u = spriteSheetOffset.x1 + (uv.u / textureSize.w);
        quadBuf.vert[0].v = spriteSheetOffset.y1 + ((uv.v + uvSize.h) / textureSize.h);

        // Calculate the second vertex of the first face
        quadBuf.vert[1].x = vert.x + additionalOffsetX + vSize.w;
        quadBuf.vert[1].y = vert.y + additionalOffsetY;
        quadBuf.vert[1].u = spriteSheetOffset.x1 + ((uv.u + uvSize.w) / textureSize.w);
        quadBuf.vert[1].v = spriteSheetOffset.y1 + (uv.v / textureSize.h);

        // Calculate the first vertex of the first face
        quadBuf.vert[2].x = quadBuf.vert[0].x;
        quadBuf.vert[2].y = quadBuf.vert[1].y;
        quadBuf.vert[2].u = quadBuf.vert[0].u;
        quadBuf.vert[2].v = quadBuf.vert[1].v;

        // Calculate the second vertex of the second face
        quadBuf.vert[3].x = quadBuf.vert[1].x;
        quadBuf.vert[3].y = quadBuf.vert[0].y;
        quadBuf.vert[3].u = quadBuf.vert[1].u;
        quadBuf.vert[3].v = quadBuf.vert[0].v;
    }
    
    //
    //  DESC: Delete the group of buffers
    //
    deleteGroup( group )
    {
        let groupAry = (group instanceof Array) ? group : [group];

        for( let grp = 0; grp < groupAry.length; ++grp )
        {
            let group = groupAry[grp];

            let groupMap = this.vertexBufMapMap.get( group );
            if( groupMap !== undefined )
            {
                for( let vboID of groupMap.values() )
                    device.gl.deleteBuffer( vboID );
                
                this.vertexBufMapMap.delete( group );
            }
            
            groupMap = this.indexBufMapMap.get( group );
            if( groupMap !== undefined )
            {
                for( let iboID of groupMap.values() )
                    device.gl.deleteBuffer( iboID );
                
                this.indexBufMapMap.delete( group );
            }

            // The dynamic font IBO is gone, so the next font has to fill a new one
            if( group === this.fontIBOGroup )
                this.currentMaxFontIndices = 0;
        }
    }
    
    //
    //  DESC: Get the VBO if it exists, null if it doesn't
    //
    getVBO( group, name )
    {
        // See if the group exists
        let groupMap = this.vertexBufMapMap.get( group );
        if( groupMap === undefined )
            return null;

        // See if this vertex buffer ID has already been created
        let vboID = groupMap.get( name );
        if( vboID === undefined )
            return null;

        return vboID;
    }

    //
    //  DESC: Bind the VBO, keeping the bind cache in sync
    //
    bindVBO( vbo )
    {
        if( this.currentVBO !== vbo )
        {
            // save the current binding
            this.currentVBO = vbo;

            // Have OpenGL bind this buffer now
            device.gl.bindBuffer( device.gl.ARRAY_BUFFER, vbo );
        }
    }

    //
    //  DESC: Bind the IBO, keeping the bind cache in sync
    //
    bindIBO( ibo )
    {
        if( this.currentIBO !== ibo )
        {
            // save the current binding
            this.currentIBO = ibo;

            // Have OpenGL bind this buffer now
            device.gl.bindBuffer( device.gl.ELEMENT_ARRAY_BUFFER, ibo );
        }
    }

    //
    //  DESC: Bind the buffers
    //
    bind( vbo, ibo )
    {
        this.bindVBO( vbo );
        this.bindIBO( ibo );
    }
    
    //
    //  DESC: Unbind the buffers and reset the cache
    //
    unbind()
    {
        this.currentVBO = null;
        this.currentIBO = null;
        device.gl.bindBuffer( device.gl.ARRAY_BUFFER, null );
        device.gl.bindBuffer( device.gl.ELEMENT_ARRAY_BUFFER, null );
    }
}

export var vertexBufferManager = new VertexBufferManager;
