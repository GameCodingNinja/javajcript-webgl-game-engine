
// 
//  FILE NAME: shadermanager.js
//  DESC:      shader class singleton
//

"use strict";

import { ShaderData } from '../common/shaderdata';
import { device } from '../system/device';
import * as genFunc from '../utilities/genfunc';

class ShaderManager
{
    constructor()
    {
        this.shaderMap = new Map;
        this.currentShaderData = null;
        this.currentAttributeCount = 0;
    }

    // 
    //  DESC: Load the shader from object
    //
    loadFromObj( obj )
    {
        let promiseAry = [];

        for( const [key, value] of Object.entries(obj) )
            promiseAry.push( this.createShader( key, value ) );

        return Promise.all( promiseAry );
    }

    // 
    //  DESC: Setup the load request to load the shader files from the server
    //
    createShader( name, data )
    {
        // Check for duplicate
        if( this.shaderMap.has(name) )
            throw new Error( `Shader of this name already exists (${name}).` );

        // Add an entry to the map
        let shaderData = new ShaderData(name);
        this.shaderMap.set( name, shaderData );

        // Create the vertex shader
        let vertPromise = genFunc.downloadFile( 'txt', data.vert.file )
            .then(( vertText ) => this.create( device.gl.VERTEX_SHADER, name, data.vert.file, vertText ) );

        // Create the frag shader
        let fragPromise = genFunc.downloadFile( 'txt', data.frag.file )
            .then(( fragText ) => this.create( device.gl.FRAGMENT_SHADER, name, data.frag.file, fragText ) );
        
        return Promise.all( [vertPromise, fragPromise] )
            .then(( [vertexId, fragmentId] ) =>
            {
                // Combine the shaders into a program
                this.createProgram( shaderData, vertexId, fragmentId, data.vert.dataType );
                
                // Find the location of the custom shader variables
                this.locateShaderVariables( shaderData, data.vert.dataType, data.frag.dataType );

            });
    }
    
    // 
    //  DESC: Compile a shader from its text and return its id
    //
    create( shaderType, name, filePath, shaderTxt )
    {
        let typeStr = (shaderType === device.gl.VERTEX_SHADER) ? 'vertex' : 'fragment';

        let id = device.gl.createShader(shaderType);
        if( !id )
            throw new Error( `Error creating ${typeStr} shader (${name}, ${filePath}).` );
        
        // Load the shader text
        device.gl.shaderSource(id, shaderTxt);
        
        // Compile the shader and check for error
        device.gl.compileShader(id);
        if( !device.gl.getShaderParameter(id, device.gl.COMPILE_STATUS) )
            throw new Error( `ERROR compiling ${typeStr} shader! (${name}, ${filePath}, ${device.gl.getShaderInfoLog(id)}).` );
        
        return id;
    }
    
    // 
    //  DESC: Create the programs
    //
    createProgram( shaderData, vertexId, fragmentId, vertObj )
    {
        // Combine the shaders into a program
        shaderData.programId = device.gl.createProgram();
        device.gl.attachShader( shaderData.programId, vertexId );
        device.gl.attachShader( shaderData.programId, fragmentId );

        // Give the attributes the locations from the shader data before linking.
        // bind() enables locations 0 to attributeCount - 1, so they must be 0, 1, 2...
        let attrCount = 0;
        for( const each of vertObj )
            if( each.location !== undefined )
                ++attrCount;

        let usedAry = [];
        for( const each of vertObj )
        {
            if( each.location !== undefined )
            {
                if( !Number.isInteger( each.location ) || each.location < 0 || each.location >= attrCount || usedAry[each.location] )
                    throw new Error( `Shader attribute locations must be 0 to ${attrCount - 1}, each used once (${shaderData.name}, ${each.name}, ${each.location}).` );

                usedAry[each.location] = true;
                device.gl.bindAttribLocation( shaderData.programId, each.location, each.name );
            }
        }
        
        // Link the shader program
        device.gl.linkProgram( shaderData.programId );
            
        if( !device.gl.getProgramParameter( shaderData.programId, device.gl.LINK_STATUS ) )
            throw new Error( `ERROR linking program! (${shaderData.name}, ${device.gl.getProgramInfoLog(shaderData.programId)}).` );

        // The program keeps the compiled code, so the shader objects can go
        device.gl.detachShader( shaderData.programId, vertexId );
        device.gl.detachShader( shaderData.programId, fragmentId );
        device.gl.deleteShader( vertexId );
        device.gl.deleteShader( fragmentId );

        device.gl.validateProgram( shaderData.programId );

        if( !device.gl.getProgramParameter( shaderData.programId, device.gl.VALIDATE_STATUS ) )
            throw new Error( `ERROR validating program! (${shaderData.name}, ${device.gl.getProgramInfoLog(shaderData.programId)}).` );
    }

    // 
    //  DESC: Locate the indexes of the shader variables
    //
    locateShaderVariables( shaderData, vertObj, fragObj )
    {
        for( const each of vertObj )
        {
            if( each.location !== undefined )
            {
                shaderData.locationMap.set( each.name, each.location );
                ++shaderData.attributeCount;
            }
            else
            {
                shaderData.locationMap.set( each.name, device.gl.getUniformLocation(shaderData.programId, each.name) );
            }
        }
        
        for( const each of fragObj )
            shaderData.locationMap.set( each.name, device.gl.getUniformLocation(shaderData.programId, each.name) );
    }
    
    // 
    //  DESC: Bind the shader program attribute variables
    //
    bind( shaderData )
    {
        if( this.currentShaderData !== shaderData )
        {
            if( this.currentShaderData === null )
            {
                this.currentAttributeCount = shaderData.attributeCount;
                
                for( let i = 0; i < this.currentAttributeCount; ++i )
                    device.gl.enableVertexAttribArray(i);
            }
            else if( this.currentAttributeCount !== shaderData.attributeCount )
            {
                if( this.currentAttributeCount < shaderData.attributeCount )
                {
                    for( let i = this.currentAttributeCount; i < shaderData.attributeCount; ++i )
                        device.gl.enableVertexAttribArray(i);
                }
                else
                {
                    for( let i = shaderData.attributeCount; i < this.currentAttributeCount; ++i )
                        device.gl.disableVertexAttribArray(i);
                }

                this.currentAttributeCount = shaderData.attributeCount;
            }
            
            // save the current binding
            this.currentShaderData = shaderData;
            
            // Have OpenGL bind this shader now
            device.gl.useProgram( shaderData.programId );
        }
    }
    
    // 
    //  DESC: Unbind the shader program attribute variables
    //
    unbind()
    {
        for( let i = 0; i < this.currentAttributeCount; ++i )
            device.gl.disableVertexAttribArray(i);
    
        this.currentShaderData = null;
        this.currentAttributeCount = 0;
        device.gl.useProgram( null );
    }
    
    // 
    //  DESC: Get the shader data
    //
    getShaderData( shaderId )
    {
        let shaderData = this.shaderMap.get( shaderId );
        if( shaderData !== undefined )
            return shaderData;
 
        throw new Error( `ERROR Shader has not been created! (${shaderId}).` );
    }
    
    // 
    //  DESC: Set the shader member varaible
    //
    setShaderValue4fv( shaderId, locationId, data )
    {
        let shaderData = this.getShaderData( shaderId );

        if( shaderData.hasLocation( locationId ) )
        {
            // Get the location of the variable
            let location = shaderData.getLocation( locationId );

            // Bind the shader so that we can change the value of the member
            this.bind( shaderData );

            device.gl.uniform4fv( location, data );
        }
    }
    
    // 
    //  DESC: Set the shader member varaible
    //
    setAllShaderValue4fv( locationId, data )
    {
        for( const key of this.shaderMap.keys() )
            this.setShaderValue4fv( key, locationId, data );
    }
}

export var shaderManager = new ShaderManager;
