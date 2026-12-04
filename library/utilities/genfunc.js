
// 
//  FILE NAME: genfunc.js
//  DESC:      General mutipurpose functions
//

"use strict";

import { signalManager } from '../managers/signalmanager';

// Cache buster added to every downloaded file: the "version" of the game's script tag in index.html
// (bundle.js?version=1.0.2), so the files stay cached until the version is bumped. Without a version,
// a random number per session (always downloads). document.currentScript is only set while the bundle first runs.
var gCacheBustNo = (document.currentScript && document.currentScript.src &&
    new URL( document.currentScript.src ).searchParams.get( 'version' )) || Math.random();

var gDOMParser = new DOMParser();

// 
//  DESC: Load files via a promise
//
export function downloadFile( fileType, filePath )
{
    return new Promise((resolve, reject) => {
            
        let request = null;
        
        if( fileType !== 'img' )
            request = new XMLHttpRequest();
        
        if( fileType === 'xml' )
        {
            //console.log(`Load XML: ${filePath}`);
            request.responseType = 'document';
            request.overrideMimeType('text/xml');
        }
        else if( fileType === 'txt' )
        {
            //console.log(`Load Text: ${filePath}`);
            request.responseType = 'text';
            request.overrideMimeType('text/plain');
        }
        else if( fileType === 'json' )
        {
            //console.log(`Load Text: ${filePath}`);
            request.responseType = 'text';
            request.overrideMimeType('text/plain');
        }
        else if( fileType === 'binary' )
        {
            //console.log(`Load Binary: ${filePath}`);
            request.responseType = 'arraybuffer';
        }
        else if( fileType === 'img' )
        {
            //console.log(`Load Image: ${filePath}`);
        }
        else
        {
            throw new Error( `Unknown file type (${filePath})!` );
        }

        if( request )
        {
            // Asynchronous reading of an xml file. Synchronous has been deprecated
            request.onreadystatechange =
                function()
                {
                    if( this.readyState === 4 )
                    {
                        if( (this.status >= 200 && this.status < 300) || this.status === 304 ) 
                        {
                            // This need to be called before the "resolve" is
                            signalManager.broadcast_loadComplete();

                            // The root element (documentElement, not childNodes[0], which can be a comment).
                            // A document that isn't well-formed XML comes back as null.
                            if( fileType === 'xml' )
                            {
                                if( this.responseXML && this.responseXML.documentElement )
                                    resolve(this.responseXML.documentElement);
                                else
                                    reject( Error(`XML parse error, the file isn't well-formed XML (${filePath})!`) );
                            }
                            else if( fileType === 'json' && this.responseText )
                            {
                                // A throw here is outside the promise, so it would never settle
                                try
                                {
                                    resolve(JSON.parse(this.responseText));
                                }
                                catch( error )
                                {
                                    reject( Error(`JSON parse error (${filePath}): ${error.message}`) );
                                }
                            }

                            else if( fileType === 'txt' && this.responseText )
                                resolve(this.responseText);

                            else if( fileType === 'binary' && this.response && this.response.byteLength > 0 )
                                resolve(this.response);
                                
                            else
                                reject( Error(`Empty file (${filePath})!`) );
                        }
                        else
                        {
                            reject( Error(`HTTP Request failed: ${filePath}`) );
                        }
                    }
                }

            // Define which file to open and send the request. True = asynchronous
            request.open('GET', filePath + '?cache_buster=' + gCacheBustNo, true);
            request.send();
        }
        // Images are handled differently
        else
        {
            let image = new Image();
            
            image.onload = () => { signalManager.broadcast_loadComplete(); resolve(image); }
            image.onerror = () => reject( Error(`Error downloading file: ${filePath}`) );

            image.src = filePath + '?cache_buster=' + gCacheBustNo;
        }
    });
}

// 
//  DESC: Count the number of occurrences of sub string
//
export function countStrOccurrence( searchStr, subStr )
{
    let result = 0;
    let found = -1;

    do
    {
        found = searchStr.indexOf( subStr, found+1 );

        if( found != -1 )
            ++result;
    }
    while( found != -1 );

    return result;
}

// 
//  DESC: Perform a modulus operation on the passed in floats
//
export function modulus( v1, v2 )
{
    return (v1 - v2 * Math.floor(v1 / v2));
}

// 
//  DESC: Generate a random number
//
export function randomInt( min, max )
{
    min = Math.ceil(min);
    max = Math.floor(max);

    return Math.floor(Math.random() * (max - min + 1) + min);
}

export function randomArbitrary( min, max )
{
    return Math.random() * (max - min) + min;
}

// 
//  DESC: Shuffle the array in place (Fisher-Yates). noRepeat: the new first element isn't the old last one,
//        for a list that's played through and shuffled again (ex: a random playlist doesn't play the same
//        sound twice in a row across a shuffle; with 2 elements that keeps them alternating).
//
export function shuffle( array, noRepeat = false )
{
    let len = array.length;
    if( len < 2 )
        return;

    let oldLastElement = array[len - 1];

    for( let i = len - 1; i > 0; --i )
    {
        let j = Math.floor( Math.random() * (i + 1) );
        let temp = array[i];
        array[i] = array[j];
        array[j] = temp;
    }

    // Make sure the new first element is not the old last one (swap it with a random other one)
    if( noRepeat && (oldLastElement === array[0]) )
    {
        let j = 1 + Math.floor( Math.random() * (len - 1) );
        array[0] = array[j];
        array[j] = oldLastElement;
    }
}

// 
//  DESC: Load the XML string into a dom object
//
export function stringLoadXML( stringData )
{
    return gDOMParser.parseFromString( stringData, "application/xml" );
}

// 
//  DESC: Find a key based on map value
//
export function getKey(map, searchValue)
{
    // Keys and get() rather than entries, which builds a [key, value] array per element
    for( const key of map.keys() )
    {
        if( map.get( key ) === searchValue )
            return key;
    }

    return undefined;
}

// 
//  DESC: Check if an object is empty
//
export function isEmpty(obj)
{
    for( const property in obj )
        return false;

    return true;
}

// 
//  DESC: Cap the value to min or max
//
export function cap(value, min, max)
{
    if( value < min )
        return min;
    
    else if( value > max )
        return max;

    return value;
}

// 
//  DESC: Shortest delta on a wrap-around (looping) axis
//        delta: target - from. span: the full length of the loop (ex: 2 * wrap distance)
//        Returns the delta to the nearest copy of the target, between -span/2 and span/2
//
export function wrapDelta(delta, span)
{
    if( delta > span / 2 )
        delta -= span;
    
    else if( delta < -span / 2 )
        delta += span;

    return delta;
}

// 
//  DESC: Remove value from array without incuring garbage collection
//
export function removeAt(array, index)
{
    let len = array.length;
    let value = array[index];

    for( let i = index + 1; i < len; ++i )
        array[i - 1] = array[i];

    array.length = len - 1;

    return value;
}

// 
//  DESC: Find value from array without incuring garbage collection
//
export function indexOf(array, obj)
{
    for( let i = 0; i < array.length; ++i )
        if( array[i] === obj )
            return i;

    return -1;
}