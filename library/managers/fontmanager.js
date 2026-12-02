
//
//  FILE NAME: fontmanager.js
//  DESC:      font manager class singleton
//

"use strict";
import { Font } from '../2d/font';
import { textureManager } from '../managers/texturemanager';
import { device } from '../system/device';
import * as genFunc from '../utilities/genfunc';

class FontManager
{
    constructor()
    {
        // map list of fonts
        this.fontMap = new Map;

        // Group name
        this.group = '(font)';
    }
    
    //
    //  DESC: Load the fonts from the font list object
    //
    loadFromObj( obj )
    {
        let promiseAry = [];

        for( const each of obj )
        {
            // Sanity check to make sure the font has not already been added in
            if( this.fontMap.has( each.name ) )
                throw new Error( `Font name has already been loaded (${each.name}).` );

            // Check texture filtering
            let textureFilter = device.gl.LINEAR;
            if( each.filter === 'NEAREST' )
                textureFilter = device.gl.NEAREST;
            else if( each.filter !== undefined && each.filter !== 'LINEAR' )
                throw new Error( `Font filter must be LINEAR or NEAREST (${each.name}, ${each.filter}).` );
            
            // Add the font to our list
            let font = new Font;
            this.fontMap.set( each.name, font );

            // Load the texture file
            promiseAry.push( genFunc.downloadFile( 'img', each.file + '.png' )
                    .then(( image ) => { font.texture = textureManager.load( this.group, each.name, image, textureFilter ); })
                    .catch(( error ) => { console.error(error.stack); throw error; }) );

            // Load the xml file describing the font characteristics
            promiseAry.push( genFunc.downloadFile( 'xml', each.file + '.fnt' )
                    .then(( fontXmlNode ) => font.loadFromNode( fontXmlNode ))
                    .catch(( error ) => { console.error(error.stack); throw error; }) );
        }

        return Promise.all( promiseAry );
    }
    
    //
    //  DESC: Get the font. Throws an error if it's not loaded
    //
    getFont( name )
    {
        let font = this.fontMap.get( name );
        if( font === undefined )
            throw new Error( `Font name can't be found (${name}).` );

        return font;
    }
}

export var fontManager = new FontManager;
