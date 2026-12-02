
// 
//  FILE NAME: ainode.js
//  DESC:      AI Node class
//

"use strict";

import { Node } from './node';
import * as defs from '../common/defs';

export class aiNode extends Node
{
    constructor( nodeData )
    {
        super( nodeData );

        this.name = '';
        this.scriptName = nodeData.scriptName;
        this.behavior = nodeData.behavior;
        this.type = nodeData.type;
        this.order = nodeData.accessOrder;
        this.condition = nodeData.condition;
        this.repeatCount = nodeData.repeatCount;
    }

    // 
    //  DESC: A running node was cut short (an interrupt, a parallel that ended, a timeout): undo what it started.
    //        Called before the node is reset. Empty by default.
    //        NOTE: Only called on a node whose state is EAIS_ACTIVE. A leaf whose reset() sets EAIS_ACTIVE
    //              (instead of EAIS_INIT) may get it before it ever ran, so check that it started.
    //
    abort()
    {
        // Empty by design
    }

    // 
    //  DESC: The sprite was respawned (the head's recycle()): clear state that's kept across resetTree(),
    //        like a cooldown's ready time. Empty by default.
    //
    respawn()
    {
        // Empty by design
    }

    // 
    //  DESC: Cut this subtree short: abort() every running node in it, then reset it
    //
    abortTree()
    {
        this.abortRunning();
        this.resetTree();
    }

    // 
    //  DESC: Call abort() on this node if it's running and on its running children.
    //        The library composite and decorator only go down their running children.
    //
    abortRunning()
    {
        if( this.state === defs.EAIS_ACTIVE )
            this.abort();

        for( let i = 0; i < this.nodeAry.length; ++i )
            this.nodeAry[i].abortRunning();
    }

    // 
    //  DESC: Call respawn() on every node of this subtree
    //
    respawnTree()
    {
        this.respawn();

        for( let i = 0; i < this.nodeAry.length; ++i )
            this.nodeAry[i].respawnTree();
    }

    // 
    //  DESC: The running path below this node, for the debug trace (aiManager.setDebug()). Allocates: debug only.
    //
    debugPath()
    {
        return this.scriptName;
    }
}
