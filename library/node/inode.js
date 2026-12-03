
// 
//  FILE NAME: inode.js
//  DESC:      Base node class
//

"use strict";

import * as defs from '../common/defs';

export class iNode
{
    constructor( nodeData )
    {
        // Parent node
        this.parentNode = null;
        
        // Node type
        this.type = defs.ENT_NULL;

        // user id
        this.userId = defs.DEFAULT_ID;

        // node id
        this.nodeId = nodeData.nodeId;

        // parent node id
        this.parentId = nodeData.parentId;

        // Node name
        this.name = '';

        // The node data
        this.nodeData = nodeData;

        // Is the size of this node's object part of the head node's radius
        this.useSizeForRadiusCalc = nodeData.useSizeForRadiusCalc;

        // Radius for culling. A head node's takes in the children that use their size,
        // a child's is only its own object (for hit spots on a complex design)
        this.radius = 0;
    }

    // 
    //  DESC: Only called after node creation
    //
    init()
    {
        // Empty by design
    }
    
    // 
    //  DESC: Find the parent
    //
    findParent( /*searchNode*/ )
    {
        return null;
    }

    // 
    //  DESC: Find the child
    //
    findChild( childName )
    {
        if( childName === this.name )
            return this;

        return null;
    }

    // 
    //  DESC: Reset the node
    //
    reset()
    {
        // Empty by design
    }

    // 
    //  DESC: Reset the tree
    //
    resetTree()
    {
        // Empty by design
    }

    // 
    //  DESC: Grow the size to take in this node's object, placed x, y from the head node's
    //        center and scaled by sx, sy (the head's scale). Only for nodes that use their size.
    //
    calcSize( size, x, y, sx, sy )
    {
        if( this.useSizeForRadiusCalc )
        {
            let objSize = this.get().getSize();

            // The object reaches |x| + w/2 from the center, so the size that holds it is 2|x| + w
            let w = (objSize.w + (2 * Math.abs( x ))) * sx;
            let h = (objSize.h + (2 * Math.abs( y ))) * sy;

            if( w > size.w )
                size.w = w;

            if( h > size.h )
                size.h = h;
        }
    }

    // 
    //  DESC: Calculate the radius from this node's object only
    //
    calcRadius()
    {
        this.radius = this.get().getSize().getLength() / 2;
    }

    // 
    //  DESC: Is this a leaf node
    //
    isLeaf()
    {
        return false;
    }

    // 
    //  DESC: Get the object
    //
    get()
    {
        return null;
    }
}
