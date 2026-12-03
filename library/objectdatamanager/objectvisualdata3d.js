
// 
//  FILE NAME: objectvisualdata3d.js
//  DESC:      Class containing the 3D object's visual data
//

"use strict";

import { iObjectVisualData } from './iobjectvisualdata';
import { Color } from '../common/color';
import { textureManager } from '../managers/texturemanager';
import { device } from '../system/device';
import * as parseHelper from '../utilities/xmlparsehelper';

// Texture filter and wrap values
var gFilterMap = new Map( [['LINEAR', WebGLRenderingContext.LINEAR], ['NEAREST', WebGLRenderingContext.NEAREST]] );
var gWrapMap = new Map( [
    ['REPEAT', WebGLRenderingContext.REPEAT],
    ['CLAMP_TO_EDGE', WebGLRenderingContext.CLAMP_TO_EDGE],
    ['MIRRORED_REPEAT', WebGLRenderingContext.MIRRORED_REPEAT]] );

export class ObjectVisualData3D extends iObjectVisualData
{
    constructor()
    {
        super();
        
        // Mesh group object
        this.meshGrp = null;

        // Name of the shader
        this.shaderID = null;

        // Initial color of the object
        this.color = new Color;

        // mesh file path
        this.meshFilePath = null;

        // Texture parameters
        this.textureWrap = device.gl.CLAMP_TO_EDGE;
        this.textureFilter = device.gl.LINEAR;
    }
    
    // 
    //  DESC: Copy the passed in data
    //
    copy( obj )
    {
        this.shaderID = obj.shaderID;
        this.meshFilePath = obj.meshFilePath;
        this.color.copy( obj.color );
        this.meshGrp = obj.meshGrp;
        this.textureWrap = obj.textureWrap;
        this.textureFilter = obj.textureFilter;
    }
    
    // 
    //  DESC: Load the object data. desc names the object in the load errors.
    //
    loadObjData( node, desc )
    {
        let visualNode = node.querySelector( ':scope > visual' );
        if( visualNode )
        {
            let attr = visualNode.getAttribute('file');
            // Check for null because might want to replace with an empty string
            if( attr !== null )
                this.meshFilePath = attr;
                
            // The shader node determines which shader to use
            let shaderNode = visualNode.querySelector( ':scope > shader' );
            if( shaderNode )
                this.shaderID = shaderNode.getAttribute( 'id' );

            // Load the color
            this.color = parseHelper.loadColor( visualNode, this.color );

            this.textureFilter = parseHelper.loadEnum( visualNode, 'filter', gFilterMap, desc, this.textureFilter );
            this.textureWrap = parseHelper.loadEnum( visualNode, 'wrap', gWrapMap, desc, this.textureWrap );
        }
    }
    
    // 
    //  DESC: Add the textures to the mesh
    //
    addTexturesToMesh( group )
    {
        for( let i = 0; i < this.meshGrp.meshAry.length; ++i )
        {
            for( let j = 0; j < this.meshGrp.meshAry[i].textureIndexAry.length; ++j )
            {
                let textIndex = this.meshGrp.meshAry[i].textureIndexAry[j];
                
                let textPath = this.meshGrp.uniqueTexturePathAry[textIndex].path;
                
                this.meshGrp.meshAry[i].textureAry.push( textureManager.get( group, textPath, this.textureFilter, this.textureWrap ) );
            }
        }
    }
    
    // 
    //  DESC: Is this genType active
    //
    isActive()
    {
        return (this.meshGrp !== null);
    }

    // 
    //  DESC: Dispose of GPU resources
    //
    dispose()
    {
        this.meshGrp = null;
    }
}
