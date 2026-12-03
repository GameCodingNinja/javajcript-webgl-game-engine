
// 
//  FILE NAME:  sprite.js
//  DESC:       Sprite class
//

"use strict";

import { Object } from '../common/object';
import { VisualComponentQuad } from '../2d/visualcomponentquad';
import { VisualComponentSpriteSheet } from '../2d/visualcomponentspritesheet';
import { VisualComponentScaledFrame } from '../2d/visualcomponentscaledframe';
import { VisualComponentFont } from '../2d/visualcomponentfont';
import { VisualComponent3D } from '../3d/visualcomponent3d';
import { NullVisualComponent } from '../common/nullvisualcomponent';
import { CollisionComponent } from '../collision/collisioncomponent';
import { Matrix } from '../utilities/matrix';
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

export class Sprite extends Object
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

        // Offset for the default glyph of a cropped sprite sheet
        this.applyCropOffset();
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
    //  DESC: Reload from XML node
    //
    reload( xmlNode )
    {
        // Load the sprite data
        this.load( xmlNode );

        // Init
        this.init();
        
        if( this.physicsComponent )
            this.physicsComponent.setTransform(this.pos.x, this.pos.y, this.rot.z);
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

        // The cleared parameters dropped the crop offset flag and setFrame only applies it on a change
        this.applyCropOffset();

        // Back to the default color. A recycled sprite still has any color a script gave it
        if( !(this.visualComponent instanceof NullVisualComponent) )
            this.setDefaultColor();

        if( this.collisionComponent && this.objData.collisionData.isActive() )
            this.collisionComponent.enable = true;

        // Reload from XML node
        this.reload( xmlNode );

        // Prepare any script functions that are flagged to prepareOnInit
        this.prepareScriptOnInit();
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
    //  DESC: Handle events
    //
    handleEvent( event )
    {
        this.scriptComponent.handleEvent( event );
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
        {
            this.visualComponent.setFrame( index );

            this.applyCropOffset();
        }
    }

    // 
    //  DESC: Apply the crop offset of the current sprite sheet glyph
    //
    applyCropOffset()
    {
        if( (this.objData.visualData.genType === defs.EGT_SPRITE_SHEET) && (this.visualComponent.glyph !== null) )
            this.setCropOffset( this.visualComponent.glyph.cropOffset );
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
    applyRotation( matrix )
    {
        // 3D light calculations require a rotation matrix without scale
        if( this.objData.is3D() )
        {
            // Add in the center point prior to rotation
            if( this.parameters.isSet( defs.CENTER_POINT ) )
                this.matrix.translate( this.centerPos );
            
            // Add in the rotation if this is NOT a physics transformation
            // NOTE: Don't have a 3D physics library yet
            //if( !this.parameters.isSet( defs.PHYSICS_TRANSFORM ) )
            {
                this.rotMatrix.initilizeMatrix();
                this.rotMatrix.rotate( this.rot );
            }

            // Since the rotation has already been done, multiply it into the matrix
            matrix.multiply3x3( this.rotMatrix.matrix );

            // Subtract the center point after rotation to put back in original position
            // Doing two inverts keeps us from having to new up a point that would be garbage collected
            if( this.parameters.isSet( defs.CENTER_POINT ) )
            {
                this.centerPos.invert();
                this.matrix.translate( this.centerPos );
                this.centerPos.invert();
            }
        }
        else
            super.applyRotation( matrix );
    }

    //
    //  DESC: Get the size of this sprite from orgin 0,0. Empty when the visual has no size.
    //
    getSize()
    {
        let vSize = this.visualComponent.getSize();
        let size = super.getSize();

        if( vSize === null )
        {
            size.clear();
        }
        // If this sprite has a parent node, take the position into account
        // because it might add to the radius
        else if( this.parentNode && this.parentNode.isChild() )
        {
            size.w = (vSize.w + Math.abs(this.pos.x)) * this.scale.x;
            size.h = (vSize.h + Math.abs(this.pos.y)) * this.scale.y;
        }
        else
        {
            size.w = vSize.w * this.scale.x;
            size.h = vSize.h * this.scale.y;
        }
        
        return size;
    }
}
