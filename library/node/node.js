
// 
//  FILE NAME: node.js
//  DESC:      Node class that allows for children
//

"use strict";

import { iNode } from './inode';

export class Node extends iNode
{
    constructor( nodeData )
    {
        super( nodeData );
        
        // Child node array
        this.nodeAry = [];
    }
    
    // 
    //  DESC: Add a node to its parent, found by the node's parent id
    //
    addNode( node )
    {
        let parentNode = this.findParent( node );

        if( parentNode !== null )
        {
            node.parentNode = parentNode;
            parentNode.nodeAry.push( node );

            return true;
        }

        return false;
    }
    
    // 
    //  DESC: Find the parent of the search node in this node's tree
    //
    findParent( searchNode )
    {
        if( this.nodeId === searchNode.parentId )
            return this;

        for( let i = 0; i < this.nodeAry.length; ++i )
        {
            let result = this.nodeAry[i].findParent( searchNode );
            if( result !== null )
                return result;
        }

        return null;
    }

    // 
    //  DESC: Reset the tree
    //
    resetTree()
    {
        this.reset();

        for( let i = 0; i < this.nodeAry.length; ++i )
            this.nodeAry[i].resetTree();
    }

    // 
    //  DESC: Find the child by name in this node's tree
    //
    findChild( childName )
    {
        if( childName === this.name )
            return this;

        for( let i = 0; i < this.nodeAry.length; ++i )
        {
            let result = this.nodeAry[i].findChild( childName );
            if( result !== null )
                return result;
        }

        return null;
    }
}
