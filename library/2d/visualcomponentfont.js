
// 
//  FILE NAME:  visualcomponentfont.js
//  DESC:       Class for handling the visual part of the sprite
//

"use strict";

import { VisualComponentQuad } from '../2d/visualcomponentquad';
import { vertexBufferManager } from '../managers/vertexbuffermanager';
import { fontManager } from '../managers/fontmanager';
import { FontData } from '../common/fontdata';
import { device } from '../system/device';
import * as defs from '../common/defs';
import * as genFunc from '../utilities/genfunc';

// init with 50 characters that will satisfy most interface needs
var gVertAry = new Float32Array(50 * 4 * 5);
var gIndexAry = new Uint16Array(50 * 6);

// The x offset of each line of the font string being built, reused so building doesn't allocate
var gLineWidthOffsetAry = [];

export class VisualComponentFont extends VisualComponentQuad
{
    constructor( visualData )
    {
        super( visualData );

        // The font mesh is a list of triangles with 16 bit indices
        this.drawMode = WebGLRenderingContext.TRIANGLES;
        this.indexType = WebGLRenderingContext.UNSIGNED_SHORT;

        // Storage for the font. Null when the visual data isn't active.
        this.fontData = null;

        // The font string in the VBO. fontData.fontString can change without a rebuild
        this.builtFontString = null;
        
        if( visualData.isActive() )
        {
            this.uvLocation = this.shaderData.getLocation( 'in_uv' );
            this.text0Location = this.shaderData.getLocation( 'text0' );
            
            this.fontData = new FontData;
        }
    }
    
    //
    //  DESC: Delete the custom VBO for this font
    //
    deleteFontVBO()
    {
        // Delete the VBO if this is a font
        if( (this.visualData.genType === defs.EGT_FONT) && (this.vbo !== null) )
        {
            device.gl.deleteBuffer( this.vbo );
            this.vbo = null;
        }

        // The IBO for the font is managed by the vertex buffer manager.
        // Font IBO are all the same with the only difference being
        // length of the character string.
    }

    //
    //  DESC: The font mesh is built to size, so it isn't scaled
    //
    getVertexScale()
    {
        return null;
    }
    
    //
    //  DESC: Is rendering allowed?
    //
    allowRender()
    {
        return (this.fontData !== null) && (this.fontData.fontString !== '') && (this.vbo !== null);
    }
    
    //
    //  DESC: Is this a font sprite
    //
    isFontSprite()
    {
        return true;
    }
    
    //
    //  DESC: Load the font properties from XML node
    //
    loadFontPropFromNode( node )
    {
        if( this.fontData )
        {
            this.fontData.loadFromNode( node );

            // Rebuild on the next createFontString() with the loaded properties
            this.builtFontString = null;
        }
    }
    
    //
    //  DESC: Set the font properties
    //
    setFontProperties( fontName, hAlign = null, vAlign = null, kerning = null, sKern = null, lineWrapWidth = null, lineWrapHeight = null )
    {
        if( this.fontData )
        {
            this.fontData.fontProp.fontName = fontName;
            
            if( hAlign != null )
                this.fontData.fontProp.hAlign = hAlign;
            
            if( vAlign != null )
                this.fontData.fontProp.vAlign = vAlign;
            
            if( kerning != null )
                this.fontData.fontProp.kerning = kerning;
            
            if( sKern != null )
                this.fontData.fontProp.spaceCharKerning = sKern;
            
            if( lineWrapWidth != null )
                this.fontData.fontProp.lineWrapWidth = lineWrapWidth;
            
            if( lineWrapHeight != null )
                this.fontData.fontProp.lineWrapHeight = lineWrapHeight;

            // Rebuild on the next createFontString() with the new properties
            this.builtFontString = null;
        }
    }
    
    //
    //  DESC: Create the font string from data
    //
    createFontStringFromData()
    {
        if( (this.fontData !== null) && this.fontData.fontString )
            this.createFontString( this.fontData.fontString );
    }

    //
    //  DESC: Create the font string. A '\n' starts a new line.
    //
    createFontString( fontString )
    {
        // Qualify if we want to build the font string
        if( (this.fontData !== null) &&
            (fontString !== '') &&
            (this.fontData.fontProp.fontName !== null) &&
            ((fontString !== this.builtFontString) || (this.vbo === null)) )
        {
            let fontProp = this.fontData.fontProp;
            let fontStrSize = this.fontData.fontStrSize;

            fontStrSize.clear();
            let lastCharDif = 0;

            let font = fontManager.getFont( fontProp.fontName );

            this.texture = font.texture;

            this.fontData.fontString = fontString;

            // Spaces and line breaks don't get a quad
            let charCount = fontString.length -
                genFunc.countStrOccurrence( fontString, ' ' ) -
                genFunc.countStrOccurrence( fontString, '\n' );
            this.iboCount = charCount * 6;
            
            // All fonts share the same IBO because it's always the same and the only difference is its length.
            // Build it when this string needs more indices than it has.
            let buildFontIbo = (this.iboCount > vertexBufferManager.currentMaxFontIndices);
            
            // Allocate the vert array if necessary
            if( gVertAry.length < (charCount * 4 * 5) )
                gVertAry = new Float32Array(charCount * 4 * 5);

            if( buildFontIbo && (gIndexAry.length < this.iboCount) )
                gIndexAry = new Uint16Array(this.iboCount);
                
            let width = 0;
            let lineHeightOffset = 0;
            let lineHeightWrap = font.lineHeight + font.vertPadding + fontProp.lineWrapHeight;
            let initialHeightOffset = font.baselineOffset + font.vertPadding;
            let lineSpace = font.lineHeight - font.baselineOffset;

            let counter = 0;
            let vertAryIndex = 0;
            let lineCount = 0;

            // Get the size of the texture
            let textureSize = font.texture.size;

            // Handle the horizontal alignment
            let lineWidthOffsetAry = this.calcLineWidthOffset( font, fontString );

            // Set the initial line offset
            let xOffset = lineWidthOffsetAry[lineCount++];

            // Handle the vertical alignment
            if( fontProp.vAlign === defs.EVA_VERT_TOP )
            {
                lineHeightOffset = -initialHeightOffset;
            }
            else if( fontProp.vAlign === defs.EVA_VERT_CENTER )
            {
                lineHeightOffset = -(initialHeightOffset - ((font.baselineOffset - lineSpace) / 2) - font.vertPadding);

                if( lineWidthOffsetAry.length > 1 )
                    lineHeightOffset = ((lineHeightWrap * lineWidthOffsetAry.length) / 2) - font.baselineOffset;
            }
            else if( fontProp.vAlign === defs.EVA_VERT_BOTTOM )
            {
                lineHeightOffset = -(initialHeightOffset - font.baselineOffset - font.vertPadding);

                if( lineWidthOffsetAry.length > 1 )
                    lineHeightOffset += (lineHeightWrap * (lineWidthOffsetAry.length-1));
            }

            // Remove any fractional component of the line height offset
            lineHeightOffset = Math.trunc(lineHeightOffset);

            // Setup each character in the vertex buffer
            for( let i = 0; i < fontString.length; ++i )
            {
                let id = fontString.charCodeAt(i);

                // Start a new line
                if( id === defs.CHAR_CODE_NEWLINE )
                {
                    xOffset = lineWidthOffsetAry[lineCount];
                    width = 0;

                    lineHeightOffset -= lineHeightWrap;
                    ++lineCount;
                }
                else
                {
                    // See if we can find the character
                    let charData = font.getCharData(id);

                    // Ignore space characters
                    if( id !== defs.CHAR_CODE_SPACE )
                    {
                        let rect = charData.rect;

                        let yOffset = (font.lineHeight - rect.y2 - charData.offset.h) + lineHeightOffset;

                        // Check if the width or height is odd. If so, we offset
                        // by 0.5 for proper orthographic rendering
                        let additionalOffsetX = ((Math.trunc(rect.x2) & 1) !== 0) ? 0.5 : 0;
                        let additionalOffsetY = ((Math.trunc(rect.y2) & 1) !== 0) ? 0.5 : 0;
                        
                        gVertAry[vertAryIndex]   = xOffset + charData.offset.w + additionalOffsetX;
                        gVertAry[vertAryIndex+1] = yOffset + additionalOffsetY;
                        gVertAry[vertAryIndex+2] = 0;
                        gVertAry[vertAryIndex+3] = rect.x1 / textureSize.w;
                        gVertAry[vertAryIndex+4] = (rect.y1 + rect.y2) / textureSize.h;

                        // Calculate the second vertex of the first face
                        gVertAry[vertAryIndex+5] = xOffset + rect.x2 + charData.offset.w + additionalOffsetX;
                        gVertAry[vertAryIndex+6] = yOffset + rect.y2 + additionalOffsetY;
                        gVertAry[vertAryIndex+7] = 0;
                        gVertAry[vertAryIndex+8] = (rect.x1 + rect.x2) / textureSize.w;
                        gVertAry[vertAryIndex+9] = rect.y1 / textureSize.h;

                        // Calculate the third vertex of the first face
                        gVertAry[vertAryIndex+10] = gVertAry[vertAryIndex];
                        gVertAry[vertAryIndex+11] = gVertAry[vertAryIndex+6];
                        gVertAry[vertAryIndex+12] = 0;
                        gVertAry[vertAryIndex+13] = gVertAry[vertAryIndex+3];
                        gVertAry[vertAryIndex+14] = gVertAry[vertAryIndex+9];

                        // Calculate the second vertex of the second face
                        gVertAry[vertAryIndex+15] = gVertAry[vertAryIndex+5];
                        gVertAry[vertAryIndex+16] = gVertAry[vertAryIndex+1];
                        gVertAry[vertAryIndex+17] = 0;
                        gVertAry[vertAryIndex+18] = gVertAry[vertAryIndex+8];
                        gVertAry[vertAryIndex+19] = gVertAry[vertAryIndex+4];
                        
                        vertAryIndex += 20;

                        if( buildFontIbo )
                        {
                            // Create the indices into the VBO
                            let arrayIndex = counter * 6;
                            let vertIndex = counter * 4;

                            gIndexAry[arrayIndex]   = vertIndex;
                            gIndexAry[arrayIndex+1] = vertIndex+1;
                            gIndexAry[arrayIndex+2] = vertIndex+2;

                            gIndexAry[arrayIndex+3] = vertIndex;
                            gIndexAry[arrayIndex+4] = vertIndex+3;
                            gIndexAry[arrayIndex+5] = vertIndex+1;
                        }

                        ++counter;
                    }

                    // Inc the font position
                    let inc = charData.xAdvance + fontProp.kerning + font.horzPadding;

                    // Add in any additional spacing for the space character
                    if( id === defs.CHAR_CODE_SPACE )
                        inc += fontProp.spaceCharKerning;

                    width += inc;
                    xOffset += inc;

                    // Get the longest width of this font string
                    if( fontStrSize.w < width )
                    {
                        fontStrSize.w = width;

                        // This is the space between this character and the next.
                        // Save this difference so that it can be subtracted at the end
                        lastCharDif = inc - charData.rect.x2;
                    }

                    // Wrap to another line if the next word doesn't fit
                    if( (id === defs.CHAR_CODE_SPACE) && (fontProp.lineWrapWidth > 0) &&
                        (width + this.getNextWordWidth( font, fontString, i+1 ) >= fontProp.lineWrapWidth) )
                    {
                        xOffset = lineWidthOffsetAry[lineCount++];
                        width = 0;

                        lineHeightOffset -= lineHeightWrap;
                    }
                }
            }

            // Subtract the extra space after the last character
            fontStrSize.w -= lastCharDif;

            // The height of all the lines
            fontStrSize.h = font.lineHeight + ((lineWidthOffsetAry.length - 1) * lineHeightWrap);

            // Save the data
            // If one doesn't exist, create the VBO and IBO for this font
            if( this.vbo === null )
                this.vbo = device.gl.createBuffer();

            // Bind through the manager so its bind cache stays in sync.
            // DYNAMIC_DRAW because the text can change often (ex: a score)
            vertexBufferManager.bindVBO( this.vbo );

            // WebGL2 takes the length to upload, so no subarray view is allocated.
            // A length of 0 would upload the whole array.
            if( device.isWebGL2 && (vertAryIndex > 0) )
                device.gl.bufferData( device.gl.ARRAY_BUFFER, gVertAry, device.gl.DYNAMIC_DRAW, 0, vertAryIndex );
            else
                device.gl.bufferData( device.gl.ARRAY_BUFFER, gVertAry.subarray(0, vertAryIndex), device.gl.DYNAMIC_DRAW );

            vertexBufferManager.bindVBO( null );
            this.builtFontString = fontString;

            // All fonts share the same IBO because it's always the same and the only difference is its length
            // This updates the current IBO if it exceeds the current max
            this.ibo = vertexBufferManager.createDynamicFontIBO( fontManager.group, 'dynamic_font_ibo', gIndexAry, this.iboCount );
        }
        else if( (this.fontData !== null) &&
                 (fontString !== '') &&
                 (fontString !== this.fontData.fontString) &&
                 (this.vbo !== null) )
        {
            // The VBO already holds this string (built before a setFontString() changed fontString)
            this.fontData.fontString = fontString;
        }
    }

    //
    //  DESC: Get the width of the word that starts at the index, up to the next space or line break
    //
    getNextWordWidth( font, str, startIndex )
    {
        let width = 0;

        for( let i = startIndex; i < str.length; ++i )
        {
            let id = str.charCodeAt(i);

            // The space or line break isn't part of the word
            if( (id === defs.CHAR_CODE_SPACE) || (id === defs.CHAR_CODE_NEWLINE) )
                break;

            width += font.getCharData(id).xAdvance + this.fontData.fontProp.kerning + font.horzPadding;
        }

        return width;
    }

    //
    //  DESC: Get the x offset of each line based on the horizontal alignment.
    //        Returns a module array that the next call reuses.
    //
    calcLineWidthOffset( font, str )
    {
        let fontProp = this.fontData.fontProp;
        let firstCharOffset = 0;
        let lastCharOffset = 0;
        let spaceWidth = 0;
        let width = 0;
        let counter = 0;

        gLineWidthOffsetAry.length = 0;

        for( let i = 0; i < str.length; ++i )
        {
            let id = str.charCodeAt(i);

            // Start a new line
            if( id === defs.CHAR_CODE_NEWLINE )
            {
                // Add the line width to the array based on horz alignment
                this.addLineWidthToAry( font, gLineWidthOffsetAry, fontProp.hAlign, width, firstCharOffset, lastCharOffset );

                counter = 0;
                width = 0;
            }
            else
            {
                // Get the next character
                let charData = font.getCharData( id );

                if( counter === 0 )
                    firstCharOffset = charData.offset.w;

                spaceWidth = charData.xAdvance + fontProp.kerning + font.horzPadding;

                // Add in any additional spacing for the space character
                if( id === defs.CHAR_CODE_SPACE )
                    spaceWidth += fontProp.spaceCharKerning;

                width += spaceWidth;

                if( id !== defs.CHAR_CODE_SPACE )
                    lastCharOffset = charData.offset.w;

                ++counter;
            }

            // Wrap to another line if the next word doesn't fit
            if( (id === defs.CHAR_CODE_SPACE) && (fontProp.lineWrapWidth > 0) &&
                (width + this.getNextWordWidth( font, str, i+1 ) >= fontProp.lineWrapWidth) )
            {
                // Add the line width to the array based on horz alignment
                this.addLineWidthToAry( font, gLineWidthOffsetAry, fontProp.hAlign, width - spaceWidth, firstCharOffset, lastCharOffset );

                counter = 0;
                width = 0;
            }
        }

        // Add the line width to the array based on horz alignment
        this.addLineWidthToAry( font, gLineWidthOffsetAry, fontProp.hAlign, width, firstCharOffset, lastCharOffset );

        return gLineWidthOffsetAry;
    }

    //
    //  DESC: Add the line width to the array based on horz alignment
    //
    addLineWidthToAry( font, lineWidthOffsetAry, hAlign, width, firstCharOffset, lastCharOffset )
    {
        if( hAlign === defs.EHA_HORZ_LEFT )
            lineWidthOffsetAry.push(-(firstCharOffset + font.horzPadding));

        else if( hAlign === defs.EHA_HORZ_CENTER )
            lineWidthOffsetAry.push(-((width - font.horzPadding) / 2));

        else if( hAlign === defs.EHA_HORZ_RIGHT )
            lineWidthOffsetAry.push(-(width - lastCharOffset - font.horzPadding));

        // Remove any fractional component of the last index
        lineWidthOffsetAry[lineWidthOffsetAry.length-1] = Math.trunc(lineWidthOffsetAry[lineWidthOffsetAry.length-1]);
    }
    
    //
    //  DESC: Get/Set the displayed font string
    //
    getFontString()
    {
        if( this.fontData === null )
            throw new Error( `Can't ask for the font string from a sprite that is not a sprite font!` );

        return this.fontData.fontString;
    }

    setFontString( fontString )
    {
        if( this.fontData === null )
            throw new Error( `Can't set a font string for a sprite that is not a sprite font!` );
        
        this.fontData.fontString = fontString;
    }
    
    //
    //  DESC: Get the font size
    //
    getSize()
    {
        if( this.fontData === null )
            throw new Error( `Can't ask for the font size from a sprite that is not defined!` );

        return this.fontData.fontStrSize;
    }
}
