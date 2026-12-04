
// 
//  FILE NAME:  sprite.js
//  DESC:       Sprite class
//

"use strict";

import { GameObject } from '../common/gameobject';
import { VisualComponentQuad } from '../2d/visualcomponentquad';
import { VisualComponentSpriteSheet } from '../2d/visualcomponentspritesheet';
import { VisualComponentScaledFrame } from '../2d/visualcomponentscaledframe';
import { VisualComponentFont } from '../2d/visualcomponentfont';
import { VisualComponent3D } from '../3d/visualcomponent3d';
import { NullVisualComponent } from '../common/nullvisualcomponent';
import { CollisionComponent } from '../collision/collisioncomponent';
import { Matrix } from '../utilities/matrix';
import { Point } from '../common/point';
import * as defs from '../common/defs';

// The 2D physics component class. Set by the physics world manager, so only the games that
// import it bundle planck-js.
var gPhysicsComponent2D = null;

// 
//  DESC: Set the class used for the physics part of the 2D sprites
//
export function setPhysicsComponent2D( componentClass )
{
    gPhysicsComponent2D = componentClass;
}

export class Sprite extends GameObject
{
    constructor( objData, parentNode = null )
    {
        super( parentNode );

        // The object data
        this.objData = objData;
        
        // The visual part of the sprite
        this.visualComponent = null;
        
        // The physics part of the sprite
        this.physicsComponent = null;

        // Collision part of the sprite.
        this.collisionComponent = null;

        // The node a pooled sprite was last reset from and its parsed transform (see reset())
        this.resetXmlNode = null;
        this.resetTrans = null;
        
        // Allocate the sprite specific objects
        if( objData.is2D() )
        {
            if( objData.visualData.genType === defs.EGT_QUAD )
                this.visualComponent = new VisualComponentQuad( objData.visualData );
            
            else if( objData.visualData.genType === defs.EGT_SPRITE_SHEET )
                this.visualComponent = new VisualComponentSpriteSheet( objData.visualData );
            
            else if( objData.visualData.genType === defs.EGT_SCALED_FRAME )
                this.visualComponent = new VisualComponentScaledFrame( objData.visualData );
            
            else if( objData.visualData.genType === defs.EGT_FONT )
                this.visualComponent = new VisualComponentFont( objData.visualData );
            
            if( objData.physicsData.isActive() )
            {
                if( gPhysicsComponent2D === null )
                    throw new Error( `Object has physics but the game doesn't import physicsWorldManager (${objData.name})!` );

                this.physicsComponent = new gPhysicsComponent2D( objData.physicsData );
            }
        }
        else if( objData.is3D() )
        {
            // Matrix for rotations only, used for normal calculations
            this.rotMatrix = new Matrix;
            this.visualComponent = new VisualComponent3D( objData.visualData );
        }

        if( objData.collisionData.isActive() )
            this.collisionComponent = new CollisionComponent( objData, this );

        // Allocate the null component if no visual component was created
        if( this.visualComponent === null )
            this.visualComponent = new NullVisualComponent( objData );
    }
    
    // 
    //  DESC: Load from XML node
    //
    load( xmlNode )
    {
        // Load the transform data from node
        this.loadTransFromNode( xmlNode );

        // Load the script functions from node
        this.scriptComponent.initScriptIds( xmlNode );

        if( this.visualComponent.isFontSprite() )
            this.visualComponent.loadFontPropFromNode( xmlNode );

        // Set the frame of the animation
        let attr = xmlNode.getAttribute( 'frameIndex' );
        if( attr )
        {
            let index = Number( attr );
            if( !Number.isInteger( index ) || (index < 0) || (index >= this.getFrameCount()) )
                throw new Error( `Bad frameIndex (${attr}) for object (${this.objData.name})! It must be a whole number below the frame count (${this.getFrameCount()}).` );

            this.setFrame( index );
        }
    }

    // 
    //  DESC: Reload from XML node. A physics body starts over at the new transform, not moving.
    //
    reload( xmlNode )
    {
        // Load the sprite data
        this.load( xmlNode );

        // Init
        this.init();
        
        if( this.physicsComponent )
            this.physicsComponent.setTransform( this.pos.x, this.pos.y, this.rot.z, true );
    }

    // 
    //  DESC: Reset from XML node
    //
    reset( xmlNode )
    {
        // Reset to factory defaults
        this.parameters.clear();
        this.parameters.add( defs.VISIBLE );
        this.pos.clear();
        this.rot.clear();
        this.scale.setXYZ( 1, 1, 1 );
        this.matrix.initilizeMatrix();

        // Back to the default frame. A recycled sprite still shows the frame it ended on
        if( this.objData.visualData.genType === defs.EGT_SPRITE_SHEET )
            this.setFrame( this.objData.visualData.spriteSheet.defaultIndex );
        else
            this.setFrame( 0 );

        // Back to the default color. A recycled sprite still has any color a script gave it
        if( !(this.visualComponent instanceof NullVisualComponent) )
            this.setDefaultColor();

        if( this.collisionComponent && this.objData.collisionData.isActive() )
            this.collisionComponent.enable = true;

        // The body was turned off when the sprite went to the pool
        if( this.physicsComponent )
            this.physicsComponent.setActive( true );

        // Copy back the transform saved when the sprite was loaded from this node (saveResetTrans()), so
        // taking a sprite from the pool doesn't parse XML or allocate during gameplay. Another node is parsed.
        if( this.resetXmlNode !== xmlNode )
        {
            this.reload( xmlNode );
            this.saveResetTrans( xmlNode );
        }
        else
        {
            this.parameters.bitmask = this.resetTrans.parameters;
            this.pos.copy( this.resetTrans.pos );
            this.rot.copy( this.resetTrans.rot );
            this.scale.copy( this.resetTrans.scale );
            this.transPos.copy( this.pos );
            this.setFrame( this.resetTrans.frameIndex );

            if( this.visualComponent.isFontSprite() )
                this.visualComponent.loadFontPropFromNode( xmlNode );

            this.init();

            if( this.physicsComponent )
                this.physicsComponent.setTransform( this.pos.x, this.pos.y, this.rot.z, true );
        }

        // Prepare any script functions that are flagged to prepareOnInit
        this.prepareScriptOnInit();
    }
    
    // 
    //  DESC: Save the transform, visibility and frame just loaded from the node, for reset() to copy back
    //
    saveResetTrans( xmlNode )
    {
        if( this.resetTrans === null )
            this.resetTrans = { pos: new Point, rot: new Point, scale: new Point, parameters: 0, frameIndex: 0 };

        this.resetTrans.pos.copy( this.pos );
        this.resetTrans.rot.copy( this.rot );
        this.resetTrans.scale.copy( this.scale );
        this.resetTrans.parameters = this.parameters.bitmask;
        this.resetTrans.frameIndex = this.visualComponent.frameIndex;
        this.resetXmlNode = xmlNode;
    }

    // 
    //  DESC: Init the sprite
    //
    init()
    {
        if( this.visualComponent.isFontSprite() )
            this.visualComponent.createFontStringFromData();
    }
    
    //
    //  DESC: Do some cleanup
    //
    cleanUp()
    {
        if( this.visualComponent.isFontSprite() )
            this.visualComponent.deleteFontVBO();
        
        if( this.physicsComponent )
            this.physicsComponent.destroyBody();
    }
    
    // 
    //  DESC: Init the physics
    //
    initPhysics()
    {
        if( this.physicsComponent )
            this.physicsComponent.init( this );
    }
    
    // 
    //  DESC: Update the physics
    //
    physicsUpdate()
    {
        if( this.physicsComponent )
            this.physicsComponent.update();
    }

    //
    //  DESC: Transform
    //
    transform( object = null )
    {
        super.transform( object );

        if( this.collisionComponent )
            this.collisionComponent.transform();
    }
    
    // 
    //  DESC: do the render
    //
    render( camera )
    {
        if( this.isVisible() )
        {
            this.visualComponent.render( this, camera );

            return true;
        }

        return false;
    }
    
    // 
    //  DESC: Set the color
    //
    setColor( color )
    {
        this.visualComponent.color.copy( color );
    }

    // 
    //  DESC: Set the color from values between 0.0 and 1.0
    //
    setRGBA( r, g, b, a )
    {
        this.visualComponent.color.set( r, g, b, a );
    }
    
    // 
    //  DESC: Set the Alpha
    //
    setAlpha( alpha, allowToExceed = false )
    {
        if( allowToExceed || (alpha < this.objData.visualData.color.a) )
            this.visualComponent.color.a = alpha;
        else
            this.visualComponent.color.a = this.objData.visualData.color.a;
    }
    
    // 
    //  DESC: Get the Alpha
    //
    getAlpha()
    {
        return this.visualComponent.color.a;
    }
    
    // 
    //  DESC: Set the default color
    //
    setDefaultColor()
    {
        this.visualComponent.color.copy( this.objData.visualData.color );
    }

    // 
    //  DESC: Get the color
    //
    getColor()
    {
        return this.visualComponent.color;
    }

    // 
    //  DESC: Get the default color
    //
    getDefaultColor()
    {
        return this.objData.visualData.color;
    }
    
    // 
    //  DESC: Set the frame from index
    //
    setFrame( index = 0 )
    {
        if( this.visualComponent.frameIndex !== index )
            this.visualComponent.setFrame( index );
    }
    
    // 
    //  DESC: Get the frame count
    //
    getFrameCount()
    {
        return this.objData.visualData.getFrameCount();
    }

    //
    //  DESC: Is the physics active
    //
    isPhysicsActive()
    {
        return (this.physicsComponent !== null) && this.physicsComponent.isActive();
    }

    //
    //  DESC: Is the physics awake
    //
    isPhysicsAwake()
    {
        return this.isPhysicsActive() && this.physicsComponent.isAwake();
    }

    //
    //  DESC: Apply the rotation
    //
    applyRotation()
    {
        // 3D light calculations require a rotation matrix without scale
        if( this.objData.is3D() )
        {
            // Add in the rotation if this is NOT a physics transformation
            // NOTE: Don't have a 3D physics library yet
            //if( !this.parameters.isSet( defs.PHYSICS_TRANSFORM ) )
            {
                this.rotMatrix.initilizeMatrix();
                this.rotMatrix.rotate( this.rot );
            }

            // Since the rotation has already been done, multiply it into the matrix
            this.matrix.multiply3x3( this.rotMatrix.matrix );
        }
        else
            super.applyRotation();
    }

    //
    //  DESC: Get the scaled size of this sprite. Empty when the visual has no size.
    //
    getSize()
    {
        let vSize = this.visualComponent.getSize();
        let size = super.getSize();

        if( vSize !== null )
        {
            size.w = vSize.w * this.scale.x;
            size.h = vSize.h * this.scale.y;
        }
        
        return size;
    }
}
