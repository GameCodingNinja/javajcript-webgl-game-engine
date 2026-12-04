
// 
//  FILE NAME:  gameobject.js
//  DESC:       Game object class: the transform, visibility and scripts every object in the scene shares
//

"use strict";
import { Point } from './point';
import { Size } from './size';
import { BitMask } from '../utilities/bitmask';
import { Matrix } from '../utilities/matrix';
import { ScriptComponent } from '../script/scriptcomponent';
import * as parseHelper from '../utilities/xmlparsehelper';
import * as defs from '../common/defs';

// Reusable global objects so as to avoid excessive allocations and cleanup
var gDummyPoint = new Point;
var gSize = new Size;

export class GameObject
{
    constructor( parentNode = null )
    {
        // parent node of this object
        this.parentNode = parentNode;

        // local matrix
        this.matrix = new Matrix;

        // Bitmask settings to record if the object needs to be transformed
        this.parameters = new BitMask(defs.VISIBLE);
    
        // Local position
        this.pos = new Point;

        // Local Rotation in radians
        this.rot = new Point;

        // Local scale
        this.scale = new Point( 1, 1, 1 );

        // Translated position
        this.transPos = new Point;

        // The script part of the sprite
        this.scriptComponent = new ScriptComponent;

        // The transform loaded from the node, for a node taken from the pool (see saveResetTrans())
        this.resetTrans = null;
    }

    // 
    //  DESC: Save the transform and visibility just loaded from the node, for restoreResetTrans() to
    //        copy back when the node is taken from the pool (no XML parse or allocation then)
    //
    saveResetTrans()
    {
        if( this.resetTrans === null )
            this.resetTrans = { pos: new Point, rot: new Point, scale: new Point, parameters: 0 };

        this.resetTrans.pos.copy( this.pos );
        this.resetTrans.rot.copy( this.rot );
        this.resetTrans.scale.copy( this.scale );
        this.resetTrans.parameters = this.parameters.bitmask;
    }

    // 
    //  DESC: Copy back the transform and visibility saved by saveResetTrans()
    //
    restoreResetTrans()
    {
        this.parameters.bitmask = this.resetTrans.parameters;
        this.pos.copy( this.resetTrans.pos );
        this.rot.copy( this.resetTrans.rot );
        this.scale.copy( this.resetTrans.scale );
        this.transPos.copy( this.pos );
        this.matrix.initilizeMatrix();
    }

    // 
    //  DESC: Prepare any script functions that are flagged to prepareOnInit
    //
    prepareScriptOnInit()
    {
        this.scriptComponent.prepareOnInit( this );
    }

    // 
    //  DESC: Prepare a script by its key for this object. Script may also be recycled.
    //        The script name and up to 4 arguments, the most the script component passes on after the object.
    //
    prepareScript( name, a0, a1, a2, a3 )
    {
        if( arguments.length > 5 )
            throw new Error( `prepareScript takes a script name and up to 4 arguments, not ${arguments.length - 1} (${name})!` );

        return this.scriptComponent.prepare( name, this, a0, a1, a2, a3 );
    }

    // 
    //  DESC: Update the sprite
    //
    update()
    {
        this.scriptComponent.update();
    }

    // 
    //  DESC: Update the physics
    //
    physicsUpdate()
    {
        
    }

    //
    //  DESC: Set the object's position
    //
    setPos( pos )
    {
        this.parameters.add( defs.TRANSLATE | defs.TRANSFORM );

        this.pos.set( pos );
    }
    
    setPosXYZ( x = 0, y = 0, z = 0 )
    {
        this.parameters.add( defs.TRANSLATE | defs.TRANSFORM );

        this.pos.setXYZ( x, y, z );
    }
    
    incPos( pos )
    {
        this.parameters.add( defs.TRANSLATE | defs.TRANSFORM );

        this.pos.inc( pos );
    }
    
    incPosXYZ( x = 0, y = 0, z = 0 )
    {
        this.parameters.add( defs.TRANSLATE | defs.TRANSFORM );

        this.pos.incXYZ( x, y, z );
    }
    
    //
    //  DESC: Set the object's rotation, in degrees unless convertToRadians is false
    //
    setRot( rot, convertToRadians = true )
    {
        this.parameters.add( defs.ROTATE | defs.TRANSFORM );
        
        if( convertToRadians )
            this.rot.setXYZ( rot.x * defs.DEG_TO_RAD, rot.y * defs.DEG_TO_RAD, rot.z * defs.DEG_TO_RAD );
        else
            this.rot.set( rot );
    }
    
    setRotXYZ( x = 0, y = 0, z = 0, convertToRadians = true )
    {
        this.parameters.add( defs.ROTATE | defs.TRANSFORM );

        if( convertToRadians )
            this.rot.setXYZ( x * defs.DEG_TO_RAD, y * defs.DEG_TO_RAD, z * defs.DEG_TO_RAD );
        else
            this.rot.setXYZ( x, y, z );
    }
    
    incRot( rot, convertToRadians = true )
    {
        this.parameters.add( defs.ROTATE | defs.TRANSFORM );

        if( convertToRadians )
            this.rot.incXYZ( rot.x * defs.DEG_TO_RAD, rot.y * defs.DEG_TO_RAD, rot.z * defs.DEG_TO_RAD );
        else
            this.rot.inc( rot );
        
        this.rot.cap( 360 * defs.DEG_TO_RAD );
    }
    
    incRotXYZ( x = 0, y = 0, z = 0, convertToRadians = true )
    {
        this.parameters.add( defs.ROTATE | defs.TRANSFORM );

        if( convertToRadians )
            this.rot.incXYZ( x * defs.DEG_TO_RAD, y * defs.DEG_TO_RAD, z * defs.DEG_TO_RAD );
        else
            this.rot.incXYZ( x, y, z );
        
        this.rot.cap( 360 * defs.DEG_TO_RAD );
    }
    
    //
    //  DESC: Set the object's scale
    //
    setScale( scale )
    {
        this.parameters.add( defs.SCALE | defs.TRANSFORM );

        this.scale.set( scale );
    }
    
    setScaleXYZ( x = 1, y = 1, z = 1 )
    {
        this.parameters.add( defs.SCALE | defs.TRANSFORM );

        this.scale.setXYZ( x, y, z );
    }
    
    incScale( scale )
    {
        this.parameters.add( defs.SCALE | defs.TRANSFORM );

        this.scale.inc( scale );
    }
    
    incScaleXYZ( x = 0, y = 0, z = 0 )
    {
        this.parameters.add( defs.SCALE | defs.TRANSFORM );

        this.scale.incXYZ( x, y, z );
    }

    //
    //  DESC: Set the object visible
    //
    setVisible( value )
    {
        if( value )
            this.parameters.add( defs.VISIBLE );
        else
            this.parameters.remove( defs.VISIBLE );
    }

    //
    //  DESC: Is the object visible
    //
    isVisible()
    {
        return this.parameters.isSet( defs.VISIBLE );
    }
    
    //
    //  DESC: Copy the transform of the passed in object
    //
    copyTransform( object )
    {
        if( object.parameters.isSet( defs.TRANSLATE ) )
            this.setPos( object.pos );

        // Its rotation is already in radians
        if( object.parameters.isSet( defs.ROTATE ) )
            this.setRot( object.rot, false );

        if( object.parameters.isSet( defs.SCALE ) )
            this.setScale( object.scale );

        this.transPos.copy( this.pos );
    }
    
    //
    //  DESC: Load the transform data from xmlNode
    //
    loadTransFromNode( xmlNode )
    {
        // Set if visible. Is visible by default
        this.setVisible( parseHelper.loadBool( xmlNode, 'visible', 'Transform', this.isVisible() ) );

        let pos = parseHelper.loadPosition( xmlNode );
        if( pos )
            this.setPos( pos );

        let rot = parseHelper.loadRotation( xmlNode );
        if( rot )
            this.setRot( rot );

        let scale = parseHelper.loadScale( xmlNode );
        if( scale )
            this.setScale( scale );
        
        this.transPos.copy( this.pos );
    }

    //
    //  DESC: Transform the object in local space
    //
    transformLocal()
    {
        // Reset the matrix
        this.matrix.initilizeMatrix();

        // Apply the scale
        if( this.parameters.isSet( defs.SCALE ) )
            this.applyScale();

        // Apply the rotation
        if( this.parameters.isSet( defs.ROTATE ) )
            this.applyRotation();

        // Apply the translation
        if( this.parameters.isSet( defs.TRANSLATE ) )
            this.matrix.translate( this.pos );

        // Clear the check parameter
        this.parameters.remove( defs.TRANSFORM );

        // Indicate that translation was done
        this.parameters.add( defs.WAS_TRANSFORMED );
    }
    
    //
    //  DESC: Transform
    //  
    //  NOTE: Child objects that are intermittently transformed
    //        will need a transform even if it's just 0, 0, 0
    //        to force a transform with its parent
    //
    transform( object = null )
    {
        this.parameters.remove( defs.WAS_TRANSFORMED );
        
        if( object )
        {
            if( this.parameters.isSet( defs.TRANSFORM ) || object.wasWorldPosTransformed() )
            {
                this.transformLocal();
                this.matrix.mergeMatrix( object.matrix.matrix );
                this.matrix.transformPoint( this.transPos, gDummyPoint );
            }
        }
        else
        {
            if( this.parameters.isSet( defs.TRANSFORM ) )
            {
                this.transformLocal();
                this.transPos.copy( this.pos );
            }
        }
    }

    // 
    //  DESC: do the render
    //
    render( /* camera */ )
    {
        // Empty render function to help with recursion
        return this.isVisible();
    }

    //
    //  DESC: Do some cleanup
    //
    cleanUp()
    {
        // Empty cleanup function to help with recursion
    }
    
    //
    //  DESC: Apply the scale
    //
    applyScale()
    {
        this.matrix.setScaleFromPoint( this.scale );
    }

    //
    //  DESC: Apply the rotation
    //
    applyRotation()
    {
        this.matrix.rotate( this.rot );
    }

    //
    //  DESC: Was the world position transformed?
    //
    wasWorldPosTransformed()
    {
        return this.parameters.isSet( defs.WAS_TRANSFORMED );
    }

    //
    //  DESC: Force a transform on the next transform call
    //
    forceTransform()
    {
        this.parameters.add( defs.TRANSFORM );
    }

    //
    //  DESC: Get the size: the global reusable size scratch buffer, empty because an object has no size
    //
    getSize()
    {
        gSize.clear();
        return gSize;
    }
}
