
// 
//  FILE NAME: xmlparsehelper.js
//  DESC:      General xml parse helper functions
//             NOTE: Nonexistent attributes return null. The helpers that look for a child node
//                   only read the node's own (direct) children, not those of nodes inside it.
//

"use strict";
import { Color } from '../common/color';
import { Size } from '../common/size';
import { Point } from '../common/point';
import { Line } from '../common/line';
import { Rect } from '../common/rect';
import { Polygon } from '../common/polygon';
import { Vertex2d } from '../common/vertex2d';
import { DynamicOffset } from '../common/dynamicoffset';
import * as defs from '../common/defs';

// 
//  DESC: Load the 2d vertex
//
export function loadVertex2d( xmlNode )
{
    if( xmlNode )
    {
        let vert2d = new Vertex2d;
        
        let attr = xmlNode.getAttribute('x');
        if( attr )
            vert2d.x = Number( attr );

        attr = xmlNode.getAttribute('y');
        if( attr )
            vert2d.y = Number( attr );

        attr = xmlNode.getAttribute('z');
        if( attr )
            vert2d.z = Number( attr );

        attr = xmlNode.getAttribute('u');
        if( attr )
            vert2d.u = Number( attr );

        attr = xmlNode.getAttribute('v');
        if( attr )
            vert2d.v = Number( attr );
        
        return vert2d;
    }

    return null;
}

// 
//  DESC: Load the x, y, z values of the node into a point
//
export function loadPoint( xmlNode, point = new Point )
{
    let attr = xmlNode.getAttribute('x');
    if( attr )
        point.x = Number( attr );

    attr = xmlNode.getAttribute('y');
    if( attr )
        point.y = Number( attr );

    attr = xmlNode.getAttribute('z');
    if( attr )
        point.z = Number( attr );

    return point;
}

// 
//  DESC: Load the x, y, z values of the named child node. Null if there's no such child.
//
function loadChildPoint( xmlNode, tag )
{
    let childNode = xmlNode.querySelector( `:scope > ${tag}` );
    
    return childNode ? loadPoint( childNode ) : null;
}

// 
//  DESC: Load the position
//
export function loadPosition( xmlNode )
{
    return loadChildPoint( xmlNode, 'position' );
}

// 
//  DESC: Load the rotation
//
export function loadRotation( xmlNode )
{
    return loadChildPoint( xmlNode, 'rotation' );
}

// 
//  DESC: Load the scale
//
export function loadScale( xmlNode )
{
    return loadChildPoint( xmlNode, 'scale' );
}

// 
//  DESC: Load the center position
//
export function loadCenterPos( xmlNode )
{
    return loadChildPoint( xmlNode, 'centerPos' );
}

// 
//  DESC: Load the line from its two <point> nodes
//
export function loadLine( xmlNode )
{
    let pointNode = xmlNode.querySelectorAll( ':scope > point' );
    if( pointNode.length < 2 )
        throw new Error( `A <line> needs two <point> nodes! (found ${pointNode.length})` );

    let line = new Line;
    line.head = loadPoint( pointNode[0] );
    line.tail = loadPoint( pointNode[1] );

    return line;
}

// 
//  DESC: Load the polygon from its <point> nodes
//
export function loadPolygon( xmlNode )
{
    let pointNode = xmlNode.querySelectorAll( ':scope > point' );
    if( pointNode.length < 3 )
        throw new Error( `A <polygon> needs at least three <point> nodes! (found ${pointNode.length})` );

    let polygon = new Polygon;
    for( let i = 0; i < pointNode.length; ++i )
        polygon.pointAry.push( loadPoint( pointNode[i] ) );

    return polygon;
}

// 
//  DESC: Load the color
//
export function loadColor( xmlNode, currentColor = null )
{
    let color = new Color;
    
    if( currentColor )
        color.copy( currentColor );

    let colorNode = xmlNode.querySelector( ':scope > color' );
    if( colorNode )
    {
        let attr = colorNode.getAttribute('r');
        if( attr )
            color.r = Number(attr);

        attr = colorNode.getAttribute('g');
        if( attr )
            color.g = Number(attr);

        attr = colorNode.getAttribute('b');
        if( attr )
            color.b = Number(attr);

        attr = colorNode.getAttribute('a');
        if( attr )
            color.a = Number(attr);

        // Convert if in RGBA format
        color.convert();
    }

    return color;
}

// 
//  DESC: Load the size
//
export function loadSize( xmlNode, currentSize = null )
{
    let size = new Size;
    
    if( currentSize )
        size.copy( currentSize );

    let sizeNode = xmlNode.querySelector( ':scope > size' );
    if( sizeNode )
    {
        let attr = sizeNode.getAttribute('width');
        if( attr )
            size.w = Number(attr);

        attr = sizeNode.getAttribute('height');
        if( attr )
            size.h = Number(attr);
    }

    return size;
}

// 
//  DESC: Load the rect from a <rect> node
//
export function loadRectFromNode( xmlNode )
{
    let rect = new Rect;
    
    let attr = xmlNode.getAttribute('x1');
    if( attr )
        rect.x1 = Number(attr);
        
    attr = xmlNode.getAttribute('y1');
    if( attr )
        rect.y1 = Number(attr);
        
    attr = xmlNode.getAttribute('x2');
    if( attr )
        rect.x2 = Number(attr);

    attr = xmlNode.getAttribute('y2');
    if( attr )
        rect.y2 = Number(attr);

    return rect;
}

// 
//  DESC: Load the horizontal alignment
//
export function loadHorzAlignment( xmlNode, aHorzAlign )
{
    let horzAlign = aHorzAlign;

    let horzAlignAttr = xmlNode.getAttribute( 'horzAlign' );
    if( horzAlignAttr )
    {
        if( horzAlignAttr === 'left' )
            horzAlign = defs.EHA_HORZ_LEFT;

        else if( horzAlignAttr === 'center' )
            horzAlign = defs.EHA_HORZ_CENTER;

        else if( horzAlignAttr === 'right' )
            horzAlign = defs.EHA_HORZ_RIGHT;

        else
            console.warn( `Unknown horzAlign: "${horzAlignAttr}"` );
    }

    return horzAlign;
}

// 
//  DESC: Load the vertical alignment
//
export function loadVertAlignment( xmlNode, aVertAlign )
{
    let vertAlign = aVertAlign;

    let vertAlignAttr = xmlNode.getAttribute( 'vertAlign' );
    if( vertAlignAttr )
    {
        if( vertAlignAttr === 'top' )
            vertAlign = defs.EVA_VERT_TOP;

        else if( vertAlignAttr === 'center' )
            vertAlign = defs.EVA_VERT_CENTER;

        else if( vertAlignAttr === 'bottom' )
            vertAlign = defs.EVA_VERT_BOTTOM;

        else
            console.warn( `Unknown vertAlign: "${vertAlignAttr}"` );
    }

    return vertAlign;
}

// 
//  DESC: Load the dynamic offset
//
export function loadDynamicOffset( xmlNode )
{
    let dynamicOffsetNode = xmlNode.querySelector( ':scope > dynamicOffset' );

    if( dynamicOffsetNode )
    {
        let dynamicOffset = new DynamicOffset;
        let attr;
        
        // Horizontal offset: left, right or horzCenter, the first one found
        if( (attr = dynamicOffsetNode.getAttribute('left')) )
        {
            dynamicOffset.add( defs.EDO_LEFT );
            dynamicOffset.setX( Number( attr ) );
        }
        else if( (attr = dynamicOffsetNode.getAttribute('right')) )
        {
            dynamicOffset.add( defs.EDO_RIGHT );
            dynamicOffset.setX( Number( attr ) );
        }
        else if( (attr = dynamicOffsetNode.getAttribute('horzCenter')) )
        {
            dynamicOffset.add( defs.EDO_HORZ_CENTER );
            dynamicOffset.setX( Number( attr ) );
        }
        
        // Vertical offset: top, bottom or vertCenter, the first one found
        if( (attr = dynamicOffsetNode.getAttribute('top')) )
        {
            dynamicOffset.add( defs.EDO_TOP );
            dynamicOffset.setY( Number( attr ) );
        }
        else if( (attr = dynamicOffsetNode.getAttribute('bottom')) )
        {
            dynamicOffset.add( defs.EDO_BOTTOM );
            dynamicOffset.setY( Number( attr ) );
        }
        else if( (attr = dynamicOffsetNode.getAttribute('vertCenter')) )
        {
            dynamicOffset.add( defs.EDO_VERT_CENTER );
            dynamicOffset.setY( Number( attr ) );
        }
        
        return dynamicOffset;
    }

    return null;
}

// 
//  DESC: Load a number attribute. A missing or empty attribute returns defaultValue.
//        Throws, naming desc (ex: the object), when it isn't a number.
//
export function loadNumber( xmlNode, attrName, desc, defaultValue = 0 )
{
    let attr = xmlNode.getAttribute( attrName );
    if( !attr )
        return defaultValue;

    let value = Number( attr );
    if( Number.isNaN( value ) )
        throw new Error( `${desc}: <${xmlNode.nodeName} ${attrName}="${attr}"> isn't a number!` );

    return value;
}

// 
//  DESC: Load a true/false attribute. A missing or empty attribute returns defaultValue.
//        Throws, naming desc, for any other value.
//
export function loadBool( xmlNode, attrName, desc, defaultValue = false )
{
    let attr = xmlNode.getAttribute( attrName );
    if( !attr )
        return defaultValue;

    if( attr !== 'true' && attr !== 'false' )
        throw new Error( `${desc}: <${xmlNode.nodeName} ${attrName}="${attr}"> must be true or false!` );

    return (attr === 'true');
}

// 
//  DESC: Load an attribute whose allowed values are the keys of valueMap, returning the mapped value.
//        A missing or empty attribute returns defaultValue. Throws, naming desc, for any other value.
//
export function loadEnum( xmlNode, attrName, valueMap, desc, defaultValue )
{
    let attr = xmlNode.getAttribute( attrName );
    if( !attr )
        return defaultValue;

    let value = valueMap.get( attr );
    if( value === undefined )
        throw new Error( `${desc}: <${xmlNode.nodeName} ${attrName}="${attr}"> isn't one of ${[...valueMap.keys()].join( ', ' )}!` );

    return value;
}
