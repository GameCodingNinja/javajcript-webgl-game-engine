
// 
//  FILE NAME: camera.js
//  DESC:      class that holds the camera position and rotation
//

"use strict";

import { Matrix } from '../utilities/matrix';
import { GameObject } from '../common/gameobject';
import { Point } from '../common/point';
import { settings } from '../utilities/settings';
import * as parseHelper from '../utilities/xmlparsehelper';
import * as defs from './defs';

// Temp point for inViewWrapped() to avoid garbage collection
var gWrapPoint = new Point;

// The allowed projection types and cull modes
var gProjTypeMap = new Map( [['orthographic', defs.EPT_ORTHOGRAPHIC], ['perspective', defs.EPT_PERSPECTIVE]] );
var gCullMap = new Map( [['cull_full', defs.CULL_FULL], ['cull_x_only', defs.CULL_X_ONLY], ['cull_y_only', defs.CULL_Y_ONLY]] );

export class Camera extends GameObject
{
    constructor()
    {
        super();
        
        // Custom projection matrix
        this.projectionMatrix = new Matrix;

        // View matrix times the projection matrix
        this.finalMatrix = new Matrix;

        // Matrix for rotations only, used for normal calculations
        this.rotMatrix = new Matrix;
        
        this.projType = settings.projectionType;
        this.minZDist = settings.minZdist;
        this.maxZDist = settings.maxZdist;
        this.projWidth = settings.deviceRes.w;
        this.projHeight = settings.deviceRes.h;
        this.angle = settings.viewAngle;

        // cull flag
        this.cull = defs.CULL_NULL;

        // Setup the camera
        this.setup();

        // XML node for camera init
        this.xmlNode = null;
    }
    
    //
    //  DESC: Init the camera from XML
    //
    initFromXml( xmlNode )
    {
        if( xmlNode )
            this.xmlNode = xmlNode;
        else if( this.xmlNode )
            xmlNode = this.xmlNode;
        else
            throw new Error( 'Camera XML is NULL!' );

        let attr = xmlNode.getAttribute('id');
        if( attr )
            this.id = attr;

        let desc = `Camera (${this.id})`;

        this.projType = parseHelper.loadEnum( xmlNode, 'projectType', gProjTypeMap, desc, this.projType );
        this.minZDist = parseHelper.loadNumber( xmlNode, 'minZDist', desc, this.minZDist );
        this.maxZDist = parseHelper.loadNumber( xmlNode, 'maxZDist', desc, this.maxZDist );
        this.projWidth = parseHelper.loadNumber( xmlNode, 'projWidth', desc, this.projWidth );
        this.projHeight = parseHelper.loadNumber( xmlNode, 'projHeight', desc, this.projHeight );

        if( xmlNode.getAttribute('view_angle') )
            this.angle = parseHelper.loadNumber( xmlNode, 'view_angle', desc ) * defs.DEG_TO_RAD;

        this.cull = parseHelper.loadEnum( xmlNode, 'cull', gCullMap, desc, this.cull );

        // Load the transform data from node
        this.loadTransFromNode( xmlNode );

        // Load the script functions from node
        this.scriptComponent.initScriptIds( xmlNode );
        
        // Setup the camera
        this.setup();

        // Prepare any script functions that are flagged to prepareOnInit
        this.scriptComponent.prepareOnInit( this );
    }
    
    //
    //  DESC: Create the projection matrix
    //
    init( projType, minZDist, maxZDist, angle )
    {
        this.projType = projType;
        this.minZDist = minZDist;
        this.maxZDist = maxZDist;
        this.angle = angle;
        
        // Setup the camera
        this.setup();
    }

    //
    //  DESC: Setup the camera
    //
    setup()
    {
        // Create the projection matrix
        this.createProjectionMatrix();
        
        // Do the initial transform
        super.transform();
        
        // Calculate the final matrix
        this.calcFinalMatrix();
    }
    
    //
    //  DESC: Create the projection matrix
    //
    createProjectionMatrix()
    {
        //console.log(`Proj Width: ${this.projWidth}; Proj Height: ${this.projHeight}`);

        if( this.projType == defs.EPT_PERSPECTIVE )
        {
            this.projectionMatrix.perspectiveFovRH(
                this.angle,
                settings.screenAspectRatio.w,
                this.minZDist,
                this.maxZDist );
        }
        else
        {
            this.projectionMatrix.orthographicRH(
                this.projWidth,
                this.projHeight,
                this.minZDist,
                this.maxZDist );
        }
    }
    
    //
    //  DESC: Set the object's position
    //
    setPos( pos )
    {
        super.setPosXYZ( -pos.x, -pos.y, -pos.z );
    }
    
    setPosXYZ( x = 0, y = 0, z = 0 )
    {
        super.setPosXYZ( -x, -y, -z );
    }
    
    incPos( pos )
    {
        super.incPosXYZ( -pos.x, -pos.y, -pos.z );
    }
    
    incPosXYZ( x = 0, y = 0, z = 0 )
    {
        super.incPosXYZ( -x, -y, -z );
    }
    
    //
    //  DESC: Transform
    //
    transform()
    {
        let wasTransformed = this.parameters.isSet( defs.TRANSFORM );

        super.transform();

        if( wasTransformed )
            this.calcFinalMatrix();
    }
    
    //
    //  DESC: Calculate the final matrix
    //
    calcFinalMatrix()
    {
        this.finalMatrix.initilizeMatrix();
        this.finalMatrix.mergeMatrix( this.matrix.matrix );
        this.finalMatrix.mergeMatrix( this.projectionMatrix.matrix );
    }

    //
    //  DESC: Apply the rotation
    //
    applyRotation()
    {
        this.rotMatrix.initilizeMatrix();
        this.rotMatrix.rotate( this.rot );

        // Since the rotation has already been done, multiply it into the matrix
        this.matrix.multiply3x3( this.rotMatrix.matrix );
    }

    //
    //  DESC: Check if the radius is in the view frustum
    //
    inView( transPos, radius )
    {
        if(this.projType == defs.EPT_ORTHOGRAPHIC)
        {
            // Check the right and left sides of the screen
            if( Math.abs(-this.transPos.x - (this.scale.x * transPos.x)) > ((this.projWidth / 2) + (this.scale.x * radius)) )
                return false;

            // Check the top and bottom sides of the screen
            if( Math.abs(-this.transPos.y - (this.scale.y * transPos.y)) > ((this.projHeight / 2) + (this.scale.y * radius)) )
                return false;
        }
        else
        {
            // Check the right and left sides of the screen
            if( Math.abs(-this.transPos.x - (this.scale.x * transPos.x)) > ((Math.abs(transPos.z) * settings.screenAspectRatio.w) + (this.scale.x * radius)) )
                return false;

            // Check the top and bottom sides of the screen
            if( Math.abs(-this.transPos.y - (this.scale.y * transPos.y)) > ((Math.abs(transPos.z) * settings.screenAspectRatio.h) + (this.scale.y * radius)) )
                return false;
        }

        return true;
    }

    //
    //  DESC: Check if the radius is in the view frustum on a wrap-around (looping) X axis:
    //        tests the position and its copies one loop span to either side
    //        wrapSpan: the full length of the loop (ex: 2 * wrap distance)
    //
    inViewWrapped( transPos, radius, wrapSpan )
    {
        if( this.inView( transPos, radius ) )
            return true;

        gWrapPoint.copy( transPos );
        gWrapPoint.x = transPos.x + wrapSpan;
        if( this.inView( gWrapPoint, radius ) )
            return true;

        gWrapPoint.x = transPos.x - wrapSpan;
        return this.inView( gWrapPoint, radius );
    }

    //
    //  DESC: Check if the radius is in the view frustum of the Y
    //
    inViewY( transPos, radius )
    {
        if(this.projType == defs.EPT_ORTHOGRAPHIC)
        {
            // Check the top and bottom sides of the screen
            if( Math.abs(-this.transPos.y - (this.scale.y * transPos.y)) > ((this.projHeight / 2) + (this.scale.y * radius)) )
                return false;
        }
        else
        {
            // Check the top and bottom sides of the screen
            if( Math.abs(-this.transPos.y - (this.scale.y * transPos.y)) > ((Math.abs(transPos.z) * settings.screenAspectRatio.h) + (this.scale.y * radius)) )
                return false;
        }

        return true;
    }

    //
    //  DESC: Check if the radius is in the view frustum
    //
    inViewX( transPos, radius )
    {
        if(this.projType == defs.EPT_ORTHOGRAPHIC)
        {
            // Check the right and left sides of the screen
            if( Math.abs(-this.transPos.x - (this.scale.x * transPos.x)) > ((this.projWidth / 2) + (this.scale.x * radius)) )
                return false;
        }
        else
        {
            // Check the right and left sides of the screen
            if( Math.abs(-this.transPos.x - (this.scale.x * transPos.x)) > ((Math.abs(transPos.z) * settings.screenAspectRatio.w) + (this.scale.x * radius)) )
                return false;
        }

        return true;
    }
}
