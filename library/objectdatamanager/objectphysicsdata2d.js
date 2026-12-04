
// 
//  FILE NAME:  objectphysicsdata2d.js
//  DESC:       Class containing the 2D object's physics data
//

"use strict";

import { Point } from '../common/point';
import * as parseHelper from '../utilities/xmlparsehelper';

// The allowed body types and fixture shapes (planck's names, the ones the physics component creates)
var gBodyTypeMap = new Map( [['static', 'static'], ['dynamic', 'dynamic'], ['kinematic', 'kinematic']] );
var gShapeMap = new Map( [['circle', 'circle'], ['polygon', 'polygon'], ['edge', 'edge'], ['chain', 'chain']] );

// The most verts a polygon fixture can have (Box2D's limit; planck allows 12)
const MAX_POLYGON_VERTS = 8;

export class Fixture
{
    constructor()
    {
        // Shape of the fixture
        this.shape = null;

        // Radius if shape is a circle
        this.radius = 0.0;

        // The friction is how much drag this object has on another object  
        this.friction = 0.2;

        // The density is how much the object resists movement  
        this.density = 0.2;

        // The percetange of velocity retained upon colliding with this object
        this.restitution = 0.2;

        // Amount to adjust the top, bottom, left, and right side size of the mesh
        this.topMod = 0;
        this.bottomMod = 0;
        this.leftMod = 0;
        this.rightMod = 0;

        // Flag to define if chain shape is a loop
        this.chainLoop = false;

        // Flag to indicate if fixture is a sensor. Reports collision but doesn't react to it
        this.sensor = false;

        // Collision filter
        this.filterGroupIndex = 0;
        this.filterCategoryBits = 1;
        this.filterMaskBits = 65535;

        // Polygon point vector
        this.vertAry = [];
    }
    
    // 
    //  DESC: Copy the passed in data
    //
    copy( obj )
    {
        this.shape = obj.shape;
        this.radius = obj.radius;
        this.friction = obj.friction;
        this.density = obj.density;
        this.restitution = obj.restitution;
        this.topMod = obj.topMod;
        this.bottomMod = obj.bottomMod;
        this.leftMod = obj.leftMod;
        this.rightMod = obj.rightMod;
        this.chainLoop = obj.chainLoop;
        this.sensor = obj.sensor;
        this.filterGroupIndex = obj.filterGroupIndex;
        this.filterCategoryBits = obj.filterCategoryBits;
        this.filterMaskBits = obj.filterMaskBits;
        
        for( let i = 0; i < obj.vertAry.length; ++i )
        {
            let vert = obj.vertAry[i];
            this.vertAry.push( new Point( vert.x, vert.y ) );
        }
    }

    // 
    //  DESC: Dispose of fixture resources
    //
    dispose()
    {
        this.vertAry = [];
        this.shape = null;
    }
}

export class ObjectPhysicsData2D
{
    constructor()
    {
        // The name of the physics world
        this.world = null;

        // Type of physics body
        this.bodyType = null;

        // The constant decceleration of movement and rotation
        this.linearDamping = 0;
        this.angularDamping = 0;

        // If we want to prevent the object from rotating due to physicss
        this.fixedRotation = false;

        // vector of fixtures
        this.fixtureAry = [];
    }
    
    // 
    //  DESC: Copy the passed in data
    //
    copy( obj )
    {
        this.world = obj.world;
        this.bodyType = obj.bodyType;
        this.linearDamping = obj.linearDamping;
        this.angularDamping = obj.angularDamping;
        this.fixedRotation = obj.fixedRotation;
        
        for( let i = 0; i < obj.fixtureAry.length; ++i )
        {
            let fixture = new Fixture;
            fixture.copy( obj.fixtureAry[i] );
            this.fixtureAry.push(fixture);
        }
    }
    
    // 
    //  DESC: Load the object data. desc names the object in the load errors.
    //
    loadObjData( node, desc )
    {
        let physicsNode = node.querySelector( ':scope > physics' );

        // Check if the object has any physics data
        if( physicsNode === null )
            return;

        let attr = physicsNode.getAttribute( 'world' );
        if( attr )
            this.world = attr;

        // The body of the physics sprite used for physics
        let bodyNode = physicsNode.querySelector( ':scope > body' );
        if( bodyNode )
        {
            // Get the body type. Without one (null) the object has no body (physics isn't active)
            this.bodyType = parseHelper.loadEnum( bodyNode, 'type', gBodyTypeMap, desc, this.bodyType );

            // The damping is the constant decceleration of movement
            this.linearDamping = parseHelper.loadNumber( bodyNode, 'linearDamping', desc, this.linearDamping );

            // The angular damping is the constant decceleration of rotation
            this.angularDamping = parseHelper.loadNumber( bodyNode, 'angularDamping', desc, this.angularDamping );

            // Whether the rotation due to physicss is fixed
            this.fixedRotation = parseHelper.loadBool( bodyNode, 'fixedRotation', desc, this.fixedRotation );
        }

        // The fixtures of the body. They update the default's fixtures in order.
        let fixtureNode = physicsNode.querySelectorAll( ':scope > fixtureLst > fixture' );

        for( let i = 0; i < fixtureNode.length; ++i )
        {
            let fixture = this.fixtureAry[i];

            if( fixture === undefined )
            {
                fixture = new Fixture;
                this.fixtureAry.push(fixture);
            }

            // Get the fixture shape
            fixture.shape = parseHelper.loadEnum( fixtureNode[i], 'shape', gShapeMap, desc, fixture.shape );

            // The friction is how much drag this object has on another object
            fixture.friction = parseHelper.loadNumber( fixtureNode[i], 'friction', desc, fixture.friction );

            // The density is how much the object resists movement
            fixture.density = parseHelper.loadNumber( fixtureNode[i], 'density', desc, fixture.density );

            // The restitution is the percentage of velocity retained upon physics
            fixture.restitution = parseHelper.loadNumber( fixtureNode[i], 'restitution', desc, fixture.restitution );

            // Radius if shape is a circle
            fixture.radius = parseHelper.loadNumber( fixtureNode[i], 'radius', desc, fixture.radius );

            // Is chain shape a loop?
            fixture.chainLoop = parseHelper.loadBool( fixtureNode[i], 'chainLoop', desc, fixture.chainLoop );

            // Is fixture a sensor?
            fixture.sensor = parseHelper.loadBool( fixtureNode[i], 'sensor', desc, fixture.sensor );

            // See if there is a vert list. It replaces the default's. The physics component converts them to planck
            // vectors in meters, so this data doesn't need planck-js (only games that use physics bundle it).
            let vertNode = fixtureNode[i].querySelectorAll( ':scope > vertLst > vert' );
            if( vertNode.length )
            {
                fixture.vertAry.length = 0;

                for( let j = 0; j < vertNode.length; ++j )
                {
                    fixture.vertAry.push( 
                        new Point(
                            parseHelper.loadNumber( vertNode[j], 'x', desc ),
                            parseHelper.loadNumber( vertNode[j], 'y', desc ) ) );
                }
            }

            // See if the filter is defined
            let filterNode = fixtureNode[i].querySelector( ':scope > collisionFilter' );
            if( filterNode )
            {
                fixture.filterCategoryBits = parseHelper.loadNumber( filterNode, 'categoryBits', desc, fixture.filterCategoryBits );
                fixture.filterMaskBits = parseHelper.loadNumber( filterNode, 'maskBits', desc, fixture.filterMaskBits );
                fixture.filterGroupIndex = parseHelper.loadNumber( filterNode, 'groupIndex', desc, fixture.filterGroupIndex );
            }

            // The size mod is how much the mesh size should be adjusted on each side
            let sizeModNode = fixtureNode[i].querySelector( ':scope > sizeMod' );
            if( sizeModNode )
            {
                fixture.topMod = parseHelper.loadNumber( sizeModNode, 'top', desc, fixture.topMod );
                fixture.bottomMod = parseHelper.loadNumber( sizeModNode, 'bottom', desc, fixture.bottomMod );
                fixture.leftMod = parseHelper.loadNumber( sizeModNode, 'left', desc, fixture.leftMod );
                fixture.rightMod = parseHelper.loadNumber( sizeModNode, 'right', desc, fixture.rightMod );
            }
        }

        if( this.isActive() )
            this.checkFixtures( desc );
    }

    // 
    //  DESC: Check that every fixture of an active body can be created
    //
    checkFixtures( desc )
    {
        if( !this.world )
            throw new Error( `${desc}: a physics body needs a <physics world>!` );

        for( let i = 0; i < this.fixtureAry.length; ++i )
        {
            let fixture = this.fixtureAry[i];
            let count = fixture.vertAry.length;

            if( fixture.shape === null )
                throw new Error( `${desc}: fixture ${i + 1} needs a shape (circle, polygon, edge or chain)!` );

            else if( (fixture.shape === 'edge') && (count !== 2) )
                throw new Error( `${desc}: an edge fixture needs 2 verts, not ${count}!` );

            else if( (fixture.shape === 'chain') && (count < 2) )
                throw new Error( `${desc}: a chain fixture needs at least 2 verts, not ${count}!` );

            else if( (fixture.shape === 'polygon') && (count !== 0) && ((count < 3) || (count > MAX_POLYGON_VERTS)) )
                throw new Error( `${desc}: a polygon fixture needs no verts (a box from the size) or 3 to ${MAX_POLYGON_VERTS}, not ${count}!` );
        }
    }
    
    // 
    //  DESC: Is this genType active
    //
    isActive()
    {
        return (this.bodyType !== null);
    }

    // 
    //  DESC: Dispose of physics resources
    //
    dispose()
    {
        this.fixtureAry = [];
        this.world = null;
        this.bodyType = null;
    }
}
