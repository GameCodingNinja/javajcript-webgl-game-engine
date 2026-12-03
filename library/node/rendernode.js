
// 
//  FILE NAME: rendernode.js
//  DESC:      Node class with children that renders
//             NOTE: The recursive functions act on each child's object (get()) and walk the child's
//                   children themselves, rather than calling the child node's own function
//

"use strict";

import { Node } from './node';
import { Size } from '../common/size';
import * as defs from '../common/defs';

// Scratch size for adding up the sizes for the head node's radius
var gSize = new Size;

export class RenderNode extends Node
{
    // 
    //  DESC: Only called after node creation with all its children
    //
    init()
    {
        // Calculate the radius for frustum culling
        this.calcRadius();

        // Prepare any script functions that are flagged to prepareOnInit
        this.prepareScriptOnInit();
    }
    
    // 
    //  DESC: Do some cleanup
    //
    cleanUp()
    {
        this.cleanUpRecursive( this );
    }
    
    // 
    //  DESC: Recursive function to clean up nodes
    //
    cleanUpRecursive( node )
    {
        for( let i = 0; i < node.nodeAry.length; ++i )
        {
            let child = node.nodeAry[i];

            if( child.isLeaf() )
            {
                // Let the child leaf node handle the cleanUp
                child.cleanUp();
            }
            else
            {
                child.get().cleanUp();

                // Clean up the child's children
                this.cleanUpRecursive( child );
            }
        }
    }
    
    // 
    //  DESC: Update the nodes
    //
    update()
    {
        this.updateRecursive( this );
    }
    
    // 
    //  DESC: Recursive function to update nodes
    //
    updateRecursive( node )
    {
        for( let i = 0; i < node.nodeAry.length; ++i )
        {
            let child = node.nodeAry[i];

            if( child.isLeaf() )
            {
                // Let the child leaf node handle the update
                child.update();
            }
            else
            {
                child.get().update();
                child.get().physicsUpdate();

                // Update the child's children
                this.updateRecursive( child );
            }
        }
    }

    // 
    //  DESC: Transform the nodes
    //
    transform()
    {
        this.transformRecursive( this );
    }
    
    // 
    //  DESC: Recursive function to transform nodes
    //
    transformRecursive( node )
    {
        for( let i = 0; i < node.nodeAry.length; ++i )
        {
            let child = node.nodeAry[i];

            if( child.isLeaf() )
            {
                // Let the child leaf node handle the transform
                child.transform( node.get() );
            }
            else
            {
                child.get().transform( node.get() );

                // Transform the child's children
                this.transformRecursive( child );
            }
        }
    }
    
    //
    //  DESC: Render the nodes
    //
    render( camera )
    {
        this.renderRecursive( this, camera );
    }
    
    //
    //  DESC: Recursive function to render nodes. The children of a hidden node aren't rendered.
    //
    renderRecursive( node, camera )
    {
        for( let i = 0; i < node.nodeAry.length; ++i )
        {
            let child = node.nodeAry[i];

            if( child.isLeaf() )
            {
                // Let the child leaf node handle the render
                child.render( camera );
            }
            else if( child.get().render( camera ) )
            {
                // Render the child's children
                this.renderRecursive( child, camera );
            }
        }
    }

    // 
    //  DESC: Calculate the radius. This node's object and every child that uses its size,
    //        placed at its offset from this node and scaled by this node's scale.
    //
    calcRadius()
    {
        gSize.clear();

        // This node's own size. Its object's getSize() includes its scale
        this.calcSize( gSize, 0, 0, 1, 1 );

        let scale = this.get().scale;
        this.calcRadiusRecursive( this, gSize, 0, 0, scale.x, scale.y );

        this.radius = gSize.getLength() / 2;
    }

    // 
    //  DESC: Add the children's sizes and set each child's own radius.
    //        x, y is the node's offset from the head node.
    //
    calcRadiusRecursive( node, size, x, y, sx, sy )
    {
        for( let i = 0; i < node.nodeAry.length; ++i )
        {
            let child = node.nodeAry[i];
            let pos = child.get().pos;
            let childX = x + pos.x;
            let childY = y + pos.y;

            child.calcSize( size, childX, childY, sx, sy );

            // The child's own radius is its object only: no offset, not its children
            child.radius = child.get().getSize().getLength() / 2;

            if( !child.isLeaf() )
                this.calcRadiusRecursive( child, size, childX, childY, sx, sy );
        }
    }

    // 
    //  DESC: Prepare the prepareOnInit scripts of this node's object and its children's.
    //        UI controls prepare their own in their init().
    //
    prepareScriptOnInit()
    {
        if( this.type !== defs.ENT_UI_CONTROL )
            this.get().prepareScriptOnInit();

        this.prepareScriptOnInitRecursive( this );
    }

    // 
    //  DESC: Recursive function to prepare the children's prepareOnInit scripts
    //
    prepareScriptOnInitRecursive( node )
    {
        for( let i = 0; i < node.nodeAry.length; ++i )
        {
            let child = node.nodeAry[i];

            if( child.type !== defs.ENT_UI_CONTROL )
                child.get().prepareScriptOnInit();

            if( !child.isLeaf() )
                this.prepareScriptOnInitRecursive( child );
        }
    }
}
