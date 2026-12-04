
// 
//  FILE NAME:  objectcollision2d.js
//  DESC:       Class containing the object's collision data
//

"use strict";

import * as parseHelper from '../utilities/xmlparsehelper';
import { Line } from '../common/line';
import { Rect } from '../common/rect';
import { Point } from '../common/point';
import { Polygon } from '../common/polygon';
import * as defs from '../common/defs';

export class ObjectCollisionData2D
{
    constructor()
    {
        this.reset();
    }

    // 
    //  DESC: Back to no collision
    //
    reset()
    {
        // Data type
        this.type = defs.ECT_NULL;

        // Collision filter
        this.filterCategoryBits = 0x00000001;
        this.filterMaskBits = 0xFFFFFFFF;

        // Send the collision signal
        this.collisionSignal = false;

        // Radius (squared, -1 when not defined), radius from the visual size and the radius modifier (not squared)
        this.radius = -1;
        this.radiusFromVisual = false;
        this.radiusModifier = 0;

        // Shape options
        this.pointsToModelView = false;
        this.optionalPointCheck = false;
        this.rectFromVisual = false;
        this.rectAsSizeModifier = false;
        this.rectToModelView = false;

        // The shapes
        this.lineAry = [];
        this.rectAry = [];
        this.polygonAry = [];
        this.pointAry = [];
    }
    
    // 
    //  DESC: Copy the passed in data
    //
    copy( obj )
    {
        this.type = obj.type;
        this.filterCategoryBits = obj.filterCategoryBits;
        this.filterMaskBits = obj.filterMaskBits;
        this.collisionSignal = obj.collisionSignal;
        this.radius = obj.radius;
        this.radiusFromVisual = obj.radiusFromVisual;
        this.radiusModifier = obj.radiusModifier;
        this.pointsToModelView = obj.pointsToModelView;
        this.optionalPointCheck = obj.optionalPointCheck;
        this.rectFromVisual = obj.rectFromVisual;
        this.rectAsSizeModifier = obj.rectAsSizeModifier;
        this.rectToModelView = obj.rectToModelView;

        this.lineAry = [];
        for( let i = 0; i < obj.lineAry.length; ++i )
            this.lineAry.push( new Line( obj.lineAry[i] ) );

        this.rectAry = [];
        for( let i = 0; i < obj.rectAry.length; ++i )
            this.rectAry.push( new Rect( obj.rectAry[i] ) );

        this.polygonAry = [];
        for( let i = 0; i < obj.polygonAry.length; ++i )
            this.polygonAry.push( new Polygon( obj.polygonAry[i] ) );

        this.pointAry = [];
        for( let i = 0; i < obj.pointAry.length; ++i )
            this.pointAry.push( new Point( obj.pointAry[i] ) );
    }
    
    // 
    //  DESC: Load the object data. An object's <collision> replaces the default's.
    //        desc names the object in the load errors.
    //
    loadObjData( xmlNode, desc )
    {
        let collisionNode = xmlNode.querySelector( ':scope > collision' );

        // Check if the object has any collision data
        if( collisionNode === null )
            return;

        this.reset();

        this.filterCategoryBits = parseHelper.loadNumber( collisionNode, 'filterCategoryBits', desc, this.filterCategoryBits );
        this.filterMaskBits = parseHelper.loadNumber( collisionNode, 'filterMaskBits', desc, this.filterMaskBits );
        this.collisionSignal = parseHelper.loadBool( collisionNode, 'collisionSignal', desc, this.collisionSignal );

        // The shape is the one element
        let shapeNode = collisionNode.firstElementChild;
        if( shapeNode === null )
            throw new Error( `${desc}: <collision> needs a lineList, rectList, circle, pointList or polygonList!` );

        if( collisionNode.childElementCount > 1 )
            throw new Error( `${desc}: <collision> takes one shape, not ${collisionNode.childElementCount} elements!` );

        // Load the radius data
        this.loadRadiusData( shapeNode, desc );

        if( shapeNode.nodeName === 'lineList' )
            this.loadLineData( shapeNode, desc );

        else if( shapeNode.nodeName === 'rectList' )
            this.loadRectData( shapeNode, desc );

        else if( shapeNode.nodeName === 'circle' )
            this.type = defs.ECT_CIRCLE;

        else if( shapeNode.nodeName === 'pointList' )
            this.loadPointData( shapeNode, desc );

        else if( shapeNode.nodeName === 'polygonList' )
            this.loadPolygonData( shapeNode, desc );

        else
            throw new Error( `${desc}: unknown <collision> element <${shapeNode.nodeName}> (expected lineList, rectList, circle, pointList or polygonList)!` );
    }

    // 
    //  DESC: Load the radius data
    //
    loadRadiusData( xmlNode, desc )
    {
        // Radius is calculated in square space
        let radius = parseHelper.loadNumber( xmlNode, 'radius', desc, -1 );
        if( radius !== -1 )
            this.radius = radius * radius;

        this.radiusFromVisual = parseHelper.loadBool( xmlNode, 'radiusFromVisual', desc );

        // Added to the radius (not squared) by the collision component
        this.radiusModifier = parseHelper.loadNumber( xmlNode, 'radiusModifier', desc );
    }

    // 
    //  DESC: Load the line data
    //
    loadLineData( xmlNode, desc )
    {
        this.type = defs.ECT_LINE;

        this.pointsToModelView = parseHelper.loadBool( xmlNode, 'pointsToModelView', desc );

        let lineNodeAry = xmlNode.querySelectorAll( ':scope > line' );
        for( let i = 0; i < lineNodeAry.length; ++i )
            this.lineAry.push( parseHelper.loadLine( lineNodeAry[i] ) );
    }

    // 
    //  DESC: Load the AABB data
    //
    loadRectData( xmlNode, desc )
    {
        this.type = defs.ECT_RECT;

        this.rectFromVisual = parseHelper.loadBool( xmlNode, 'rectFromVisual', desc );
        this.rectAsSizeModifier = parseHelper.loadBool( xmlNode, 'rectAsSizeModifier', desc );
        this.rectToModelView = parseHelper.loadBool( xmlNode, 'rectToModelView', desc );

        // Load any rects
        let rectNodeAry = xmlNode.querySelectorAll( ':scope > rect' );
        for( let i = 0; i < rectNodeAry.length; ++i )
            this.rectAry.push( parseHelper.loadRectFromNode( rectNodeAry[i] ) );
    }

    // 
    //  DESC: Load the polygon data
    //
    loadPolygonData( xmlNode, desc )
    {
        this.type = defs.ECT_POLYGON;

        this.pointsToModelView = parseHelper.loadBool( xmlNode, 'pointsToModelView', desc );
        this.optionalPointCheck = parseHelper.loadBool( xmlNode, 'optionalPointCheck', desc );

        let polygonNodeAry = xmlNode.querySelectorAll( ':scope > polygon' );
        for( let i = 0; i < polygonNodeAry.length; ++i )
            this.polygonAry.push( parseHelper.loadPolygon( polygonNodeAry[i] ) );
    }

    // 
    //  DESC: Load the point data
    //
    loadPointData( xmlNode, desc )
    {
        this.type = defs.ECT_POINT;

        this.pointsToModelView = parseHelper.loadBool( xmlNode, 'pointsToModelView', desc );

        let pointNodeAry = xmlNode.querySelectorAll( ':scope > point' );
        for( let i = 0; i < pointNodeAry.length; ++i )
            this.pointAry.push( parseHelper.loadPoint( pointNodeAry[i] ) );
    }
    
    // 
    //  DESC: Is this collision active
    //
    isActive()
    {
        return (this.type !== defs.ECT_NULL);
    }

    // 
    //  DESC: Dispose of collision resources
    //
    dispose()
    {
        this.reset();
    }
}
