
// 
//  FILE NAME: objectvisualdata2d.js
//  DESC:      Class containing the 2D object's visual data
//

"use strict";

import { iObjectVisualData } from './iobjectvisualdata';
import { Rect } from '../common/rect';
import { Color } from '../common/color';
import { Size } from '../common/size';
import { ScaledFrame } from '../common/scaledframe';
import { SpriteSheet } from '../sprite/spritesheet';
import { textureManager } from '../managers/texturemanager';
import { vertexBufferManager } from '../managers/vertexbuffermanager';
import { spriteSheetManager } from '../managers/spritesheetmanager';
import { assetHolder } from '../utilities/assetholder';
import { device } from '../system/device';
import * as defs from '../common/defs';
import * as parseHelper from '../utilities/xmlparsehelper';

// The allowed values of the visual's attributes
var gGenTypeMap = new Map( [
    ['null', defs.EGT_NULL],
    ['quad', defs.EGT_QUAD],
    ['sprite_sheet', defs.EGT_SPRITE_SHEET],
    ['scaled_frame', defs.EGT_SCALED_FRAME],
    ['mesh_file', defs.EGT_MESH_FILE],
    ['font', defs.EGT_FONT]] );
var gMirrorMap = new Map( [
    ['horizontal', defs.EM_HORIZONTAL],
    ['vertical', defs.EM_VERTICAL],
    ['horizontal_vertical', defs.EM_HORIZONTAL_VERTICAL]] );
var gFilterMap = new Map( [['LINEAR', WebGLRenderingContext.LINEAR], ['NEAREST', WebGLRenderingContext.NEAREST]] );
var gWrapMap = new Map( [
    ['REPEAT', WebGLRenderingContext.REPEAT],
    ['CLAMP_TO_EDGE', WebGLRenderingContext.CLAMP_TO_EDGE],
    ['MIRRORED_REPEAT', WebGLRenderingContext.MIRRORED_REPEAT]] );

export class ObjectVisualData2D extends iObjectVisualData
{
    constructor()
    {
        super();
        
        // texture id
        this.textureAry = [];

        // VBO
        this.vbo = null;

        // IBO
        this.ibo = null;

        // VBO/IBO generation type
        this.genType = defs.EGT_NULL;

        // Name of the shader
        this.shaderID = null;

        // Initial color of the object
        this.color = new Color;

        // texture file path
        this.textureFilePath = '';

        // Texture parameters
        this.textureWrap = device.gl.CLAMP_TO_EDGE;
        this.textureFilter = device.gl.LINEAR;
        
        // Texture Sequence count
        this.textureSequenceCount = 0;

        // mesh file path
        this.meshFilePath = null;
        
        // Sprite sheet file path
        this.spriteSheetFilePath = null;

        // ibo count
        this.iboCount = 0;

        // The vertex scale of the object
        this.vertexScale = new Size;

        // Scaled frame
        this.scaledFrame = null;

        // Sprite Sheet
        this.spriteSheet = null;

        // String of glyph ids
        this.glyphIDs = null;

        // Default scale
        this.defaultUniformScale = 1;
        
        // Mirror value
        this.mirror = defs.EM_NULL;
    }
    
    // 
    //  DESC: Copy the passed in data
    //
    copy( obj )
    {
        this.genType = obj.genType;
        this.shaderID = obj.shaderID;
        this.textureFilePath = obj.textureFilePath;
        this.textureWrap = obj.textureWrap;
        this.textureFilter = obj.textureFilter;
        this.textureSequenceCount = obj.textureSequenceCount;
        this.meshFilePath = obj.meshFilePath;
        this.spriteSheetFilePath = obj.spriteSheetFilePath;
        this.defaultUniformScale = obj.defaultUniformScale;
        this.mirror = obj.mirror;
        this.color.copy( obj.color );
        
        if( obj.glyphIDs )
        {
            if( this.glyphIDs === null )
                this.glyphIDs = [];
            
            for( let i = 0; i < obj.glyphIDs.length; ++i )
                this.glyphIDs[i] = obj.glyphIDs[i];
        }
        
        if( obj.scaledFrame )
        {
            this.scaledFrame = new ScaledFrame;
            this.scaledFrame.copy( obj.scaledFrame );
        }
        
        if( obj.spriteSheet )
        {
            this.spriteSheet = new SpriteSheet;
            this.spriteSheet.copy( obj.spriteSheet );
        }
    }
    
    // 
    //  DESC: Load the object data. desc names the object in the load errors.
    //
    loadObjData( node, desc )
    {
        let visualNode = node.querySelector( ':scope > visual' );
        if( visualNode === null )
            return;

        this.defaultUniformScale = parseHelper.loadNumber( visualNode, 'defaultUniformScale', desc, this.defaultUniformScale );
        
        // See if we have a texture to load
        let textureNode = visualNode.querySelector( ':scope > texture' );
        if( textureNode )
        {
            let attr = textureNode.getAttribute( 'file' );
            if( attr !== null )
            {
                this.textureFilePath = attr;
                this.textureSequenceCount = 1;
            }

            this.textureSequenceCount = parseHelper.loadNumber( textureNode, 'count', desc, this.textureSequenceCount );
            this.textureFilter = parseHelper.loadEnum( textureNode, 'filter', gFilterMap, desc, this.textureFilter );
            this.textureWrap = parseHelper.loadEnum( textureNode, 'wrap', gWrapMap, desc, this.textureWrap );
        }

        // Get the mesh node
        let meshNode = visualNode.querySelector( ':scope > mesh' );
        if( meshNode )
        {
            this.genType = parseHelper.loadEnum( meshNode, 'genType', gGenTypeMap, desc, this.genType );
            this.mirror = parseHelper.loadEnum( meshNode, 'mirror', gMirrorMap, desc, this.mirror );
            
            let spriteSheetNode = meshNode.querySelector( ':scope > spriteSheet' );
            if( spriteSheetNode )
            {
                // Start from the default's sprite sheet, if it has one
                let sheet = this.spriteSheet;
                let defaultIndex = parseHelper.loadNumber( spriteSheetNode, 'defIndex', desc, sheet ? sheet.defaultIndex : 0 );
                let glyphCount = parseHelper.loadNumber( spriteSheetNode, 'glyphCount', desc, sheet ? sheet.glyphCount : 0 );
                let columns = parseHelper.loadNumber( spriteSheetNode, 'columns', desc, sheet ? sheet.columns : 0 );
                
                // Get the sprite sheet glyph file
                let attr = spriteSheetNode.getAttribute( 'file' );
                // Check for null because might want to replace with an empty string
                if( attr !== null )
                    this.spriteSheetFilePath = attr;

                // See if any glyph Id's have been defined
                let glyphNode = spriteSheetNode.querySelectorAll( ':scope > glyph' );
                if( glyphNode.length )
                {
                    this.glyphIDs = [];
                    for( let i = 0; i < glyphNode.length; ++i )
                        this.glyphIDs.push( glyphNode[i].getAttribute( 'id' ) );
                }
                
                if( sheet !== null )
                {
                    sheet.defaultIndex = defaultIndex;
                    sheet.glyphCount = glyphCount;
                    sheet.columns = columns;
                }
                // make sure this is a valid sprite sheet before allocating
                else if( this.glyphIDs || defaultIndex || glyphCount || columns )
                {
                    this.spriteSheet = new SpriteSheet( defaultIndex, glyphCount, columns );
                }
            }

            let scaledFrameNode = meshNode.querySelector( ':scope > scaledFrame' );
            if( scaledFrameNode )
            {
                if( this.scaledFrame === null )
                    this.scaledFrame = new ScaledFrame;

                let scaledFrame = this.scaledFrame;
                scaledFrame.frame.w = parseHelper.loadNumber( scaledFrameNode, 'thicknessWidth', desc, scaledFrame.frame.w );
                scaledFrame.frame.h = parseHelper.loadNumber( scaledFrameNode, 'thicknessHeight', desc, scaledFrame.frame.h );
                scaledFrame.centerQuad = parseHelper.loadBool( scaledFrameNode, 'centerQuad', desc, scaledFrame.centerQuad );
                scaledFrame.bottomFrame = parseHelper.loadBool( scaledFrameNode, 'frameBottom', desc, scaledFrame.bottomFrame );
            }

            let fileNode = meshNode.querySelector( ':scope > file' );
            if( fileNode )
                this.meshFilePath = fileNode.getAttribute( 'name' );
        }

        // The shader node determines which shader to use
        let shaderNode = visualNode.querySelector( ':scope > shader' );
        if( shaderNode )
            this.shaderID = shaderNode.getAttribute( 'id' );

        // Load the color
        this.color = parseHelper.loadColor( visualNode, this.color );

        // Raise an exception if there's a genType but no shader
        if( (this.genType !== defs.EGT_NULL) && !this.shaderID )
            throw new Error( `${desc}: a visual with a mesh genType needs a <shader id>!` );
    }
    
    // 
    //  DESC: Create the objects from data. desc names the object in the errors.
    //
    createFromData( group, size, desc )
    {
        // Set the texture ID if one exists
        if( this.textureFilePath.length )
        {
            // Get the texture(s) for this object
            if( this.textureSequenceCount )
            {
                for( let i = 0; i < this.textureSequenceCount; ++i )
                {
                    let filePath = this.textureFilePath.replace( '${NUM}', i );
                    this.textureAry.push( textureManager.get( group, filePath, this.textureFilter, this.textureWrap ) );
                }
            }
            else
                this.textureAry.push( textureManager.get( group, this.textureFilePath, this.textureFilter, this.textureWrap ) );
            
            // If the passed in size is empty, set it to the texture size
            if( size.isEmpty() )
                size.copy( this.textureAry[0].size );
        }
        
        if( this.genType === defs.EGT_QUAD )
        {
            this.generateQuad( group );
            
            this.vertexScale.w = size.w * this.defaultUniformScale;
            this.vertexScale.h = size.h * this.defaultUniformScale;
            size.w = Math.trunc(this.vertexScale.w);
            size.h = Math.trunc(this.vertexScale.h);
        }
        else if( this.genType === defs.EGT_SPRITE_SHEET )
        {
            if( this.spriteSheet === null )
                throw new Error( `${desc}: a sprite_sheet mesh needs <spriteSheet> data!` );

            // Build the simple (grid) sprite sheet from XML data (no file, or file="", like load2DAssets())
            if( !this.spriteSheetFilePath )
            {
                if( !this.spriteSheet.glyphCount || !this.spriteSheet.columns )
                    throw new Error( `${desc}: a <spriteSheet> without a file needs glyphCount and columns!` );

                this.spriteSheet.build( size );
            }

            // Load complex sprite sheet data from the manager. It's assumed
            // that string Id's are for complex sprite sheets that are shared
            // among many sprites
            else
            {
                if( this.glyphIDs === null )
                    throw new Error( `${desc}: sprite sheet glyph IDs missing (${this.spriteSheetFilePath})!` );

                // This will return the sprite sheet if it's been loaded
                let spriteSheet = spriteSheetManager.get( group, this.spriteSheetFilePath );

                // Copy the needed glyph data from the manager
                spriteSheet.copyTo( this.spriteSheet, this.glyphIDs );
            }

            // Generate a quad
            this.generateQuad( group );

            // For this generation type, the glyph size is the default scale
            let glyphSize = this.spriteSheet.getGlyph().size;

            this.vertexScale.w = glyphSize.w * this.defaultUniformScale;
            this.vertexScale.h = glyphSize.h * this.defaultUniformScale;
            size.w = Math.trunc(this.vertexScale.w);
            size.h = Math.trunc(this.vertexScale.h);
        }
        else if( this.genType === defs.EGT_SCALED_FRAME )
        {
            if( this.glyphIDs !== null )
            {
                // This will return the sprite sheet
                let spriteSheet = spriteSheetManager.get( group, this.spriteSheetFilePath );

                // Get the glyph to make the frame with
                let glyph = spriteSheet.findGlyph( this.glyphIDs[0] );
                
                // Create the scaled frame using glyph info
                if( this.meshFilePath )
                    this.generateScaledFrameMeshFile( group, this.textureAry[0].size, glyph.size, size, glyph.uv );
                else
                    this.generateScaledFrame( group, this.textureAry[0].size, glyph.size, size, glyph.uv );
            }
            else if( this.meshFilePath )
                this.generateScaledFrameMeshFile( group, this.textureAry[0].size, this.textureAry[0].size, size, new Rect );

            else
                // Generate a scaled frame
                this.generateScaledFrame( group, this.textureAry[0].size, this.textureAry[0].size, size, new Rect );
        }
    }
    
    // 
    //  DESC: Generate a quad
    //
    generateQuad( group )
    {
        // VBO data
        // The order of the verts is counter clockwise
        // 1----0
        // |   /|
        // |  / |
        // | /  |
        // 2----3
        let vertAry =
        [
             0.5,  0.5, 0.0,   1.0, 0.0,
            -0.5,  0.5, 0.0,   0.0, 0.0,
            -0.5, -0.5, 0.0,   0.0, 1.0,
             0.5, -0.5, 0.0,   1.0, 1.0
        ];
        
        let horzStr = '';
        let vertStr = '';
        
        if( (this.mirror === defs.EM_HORIZONTAL) || (this.mirror === defs.EM_HORIZONTAL_VERTICAL) )
        {
            horzStr = '_horz';
            
            vertAry[5 * 0 + 3] = 0.0;
            vertAry[5 * 1 + 3] = 1.0;
            vertAry[5 * 2 + 3] = 1.0;
            vertAry[5 * 3 + 3] = 0.0;
        }
        
        if( (this.mirror === defs.EM_VERTICAL) || (this.mirror === defs.EM_HORIZONTAL_VERTICAL) )
        {
            vertStr = '_vert';
            
            vertAry[5 * 0 + 4] = 1.0;
            vertAry[5 * 1 + 4] = 1.0;
            vertAry[5 * 2 + 4] = 0.0;
            vertAry[5 * 3 + 4] = 0.0;
        }
        
        this.vbo = vertexBufferManager.createVBO( group, 'quad_0011' + horzStr + vertStr, vertAry );
        this.ibo = vertexBufferManager.createIBO( group, 'quad_0123', [0, 1, 2, 3], true );
        
        this.iboCount = 4;
    }
    
    // 
    //  DESC: Generate a scaled frame
    //
    generateScaledFrame( group, textureSize, glyphSize, frameSize, textureOffset )
    {
        let frame = this.scaledFrame.frame;
        let tSize = textureSize;
        let gSize = glyphSize;
        let vboName = 'scaled_frame_' + frameSize.w + '_' + frameSize.h + '_' + frame.w + '_' + frame.h + '_' + tSize.w + '_' + tSize.h + '_' + gSize.w + '_' + gSize.h;

        this.vbo = vertexBufferManager.createScaledFrame(
            group, vboName, this.scaledFrame, textureSize, glyphSize, frameSize, textureOffset );

        let iboAry = [
            0,1,2,     0,3,1,
            2,4,5,     2,1,4,
            1,6,4,     1,7,6,
            7,8,6,     7,9,8,
            10,9,7,    10,11,9,
            12,11,10,  12,13,11,
            14,10,3,   14,12,10,
            15,3,0,    15,14,3,
            3,7,1,     3,10,7 ];

        // Create the reusable IBO buffer
        this.ibo = vertexBufferManager.createIBO( group, 'scaled_frame', iboAry, true );

        // Set the ibo count depending on the number of quads being rendered
        // If the center quad is not used, just adjust the ibo count because
        // the center quad is just reused verts anyways and is that last 6 in the IBO
        // If the frame bottom is not being use, just subtract.
        // Center quad and no frame bottom can't co-exist.
        this.iboCount = 6 * 8;
        if( this.scaledFrame.centerQuad )
            this.iboCount += 6;

        else if( !this.scaledFrame.bottomFrame )
            this.iboCount -= 6 * 3;
    }

    // 
    //  DESC: Generate a scaled frame with a mesh file
    //
    generateScaledFrameMeshFile( group, textureSize, glyphSize, frameSize, textureOffset )
    {
        // Construct the name used for vbo and ibo
        let name = 'scaled_frame_mesh_' + this.meshFilePath;
        
        let iboAry = [
                0,1,2,     0,3,1,
                2,4,5,     2,1,4,
                1,6,4,     1,7,6,
                7,8,6,     7,9,8,
                10,9,7,    10,11,9,
                12,11,10,  12,13,11,
                14,10,3,   14,12,10,
                15,3,0,    15,14,3 ];

        if( this.scaledFrame.centerQuad )
            Array.prototype.push.apply( iboAry, [ 3,7,1, 3,10,7 ] );

        // See if it already exists before loading the mesh file
        this.vbo = vertexBufferManager.getVBO( group, name );
        if( this.vbo === null )
        {
            // Load a mesh from XML file
            let meshFileVertAry = [];
            this.loadMeshFromXML( group, textureSize, frameSize, textureOffset, 16, meshFileVertAry, iboAry );

            // create the vbo
            this.vbo = vertexBufferManager.createScaledFrame(
                group, name, this.scaledFrame, textureSize, glyphSize, frameSize, textureOffset, meshFileVertAry );
        }
        
        // Create the reusable IBO buffer
        this.ibo = vertexBufferManager.createIBO( group, name, iboAry, true );
        this.iboCount = iboAry.length;
    }
    
    // 
    //  DESC: Load a mesh from XML file
    //
    loadMeshFromXML( group, textureSize, frameSize, textureOffset, iboOffset, vertAry, iboAry )
    {
        // Check if the width or height is odd. If so, we offset 
        // by 0.5 for proper orthographic rendering
        let additionalOffsetX = 0;
        if( Math.trunc(frameSize.w) % 2 !== 0 )
            additionalOffsetX = 0.5;

        let additionalOffsetY = 0;
        if( Math.trunc(frameSize.h) % 2 !== 0 )
            additionalOffsetY = 0.5;

        // This converts the data to a center aligned vertex buffer
        let centerAlignSize = new Size(-(frameSize.w / 2), (frameSize.h / 2));

        // The parsed XML file: <mesh> with <vbo> (verts) and <ibo> (indexes)
        let meshNode = assetHolder.get( group, this.meshFilePath );
        let vboNode = meshNode.querySelector( ':scope > vbo' );
        
        if( vboNode )
        {
            let vertNode = vboNode.querySelectorAll( ':scope > vert' );

            for( let i = 0; i < vertNode.length; ++i )
            {
                // Load the 2D vert
                let vert = parseHelper.loadVertex2d( vertNode[i] );
                
                // This converts the data to a center aligned vertex buffer
                vertAry.push( centerAlignSize.w + vert.x + additionalOffsetX );
                vertAry.push( centerAlignSize.h - vert.y + additionalOffsetY );
                vertAry.push( vert.z );
                vertAry.push( textureOffset.x1 + (vert.u / textureSize.w) );
                vertAry.push( textureOffset.y1 + (vert.v / textureSize.h) );
            }
        }

        let iboNode = meshNode.querySelector( ':scope > ibo' );
        if( iboNode )
        {
            let iNode = iboNode.querySelectorAll( ':scope > i' );
            
            for( let i = 0; i < iNode.length; ++i )
                iboAry.push( iboOffset + Number(iNode[i].childNodes[0].nodeValue) );
        }
    }
    
    // 
    //  DESC: Is this genType active
    //
    isActive()
    {
        return (this.genType !== defs.EGT_NULL);
    }
    
    // 
    //  DESC: Get the frame count
    //
    getFrameCount()
    {
        if( this.genType === defs.EGT_SPRITE_SHEET )
            return this.spriteSheet.getCount();

        return this.textureAry.length;
    }
    
    // 
    //  DESC: Get the texture
    //
    getTexture( index = 0 )
    {
        if( this.textureAry.length > index )
            return this.textureAry[index];

        return null;
    }
    
    // 
    //  DESC: Get the texture file paths
    //
    getTextureFilePathAry()
    {
        let filePathAry = [];

        // Get the texture(s) for this object
        if( this.textureSequenceCount )
        {
            for( let i = 0; i < this.textureSequenceCount; ++i )
            {
                filePathAry.push( this.textureFilePath.replace( '${NUM}', i ) );
            }
        }
        else if( this.textureFilePath.length )
            filePathAry.push( this.textureFilePath );

        return filePathAry;
    }

    // 
    //  DESC: Dispose of GPU resources
    //
    dispose()
    {
        this.textureAry = [];
        this.vbo = null;
        this.ibo = null;
    }
}
