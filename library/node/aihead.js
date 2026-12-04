
//
//  FILE NAME: aihead.js
//  DESC:      AI head (root) node base class. A game's head extends it, passes its shared AI data
//             to the constructor and puts its first-time setup in init().
//

"use strict";

import { aiNode } from './ainode';
import { aiManager } from '../managers/aimanager';
import * as defs from '../common/defs';

export class AIHead extends aiNode
{
    constructor( nodeData, data = null )
    {
        super( nodeData );

        // The game's AI data, shared by every node of the tree (they copy headNode.data)
        this.data = data;

        // Set by aiManager.get(): the tree's group (shared by every instance of the tree, null for none),
        // the tree, the sprite and this instance's number (for the debug trace)
        this.group = null;
        this.tree = null;
        this.sprite = null;
        this.instanceId = 0;

        // The last running path the debug trace logged
        this.debugPathStr = '';

        this.started = false;
    }

    // 
    //  DESC: Recycle the script (the sprite respawned): clear the respawn state (cooldowns) and reset the tree
    //
    recycle()
    {
        this.respawnTree();
        this.resetTree();
    }

    // 
    //  DESC: Evaluate the tree. Returns true once it has finished (SUCCESS or FAILURE).
    //
    execute()
    {
        // The first time: the game's setup
        if( !this.started )
        {
            this.started = true;
            this.init();
        }

        // Advance the AI clock and run the tree's group update, once a frame
        aiManager.tick( this );

        let childState = this.nodeAry[0].evaluate();

        if( aiManager.debugTarget !== null )
            aiManager.trace( this );

        // Finished on success or failure (a leaf still in EAIS_INIT is running, as composites treat it)
        return (childState === defs.EAIS_SUCCESS) || (childState === defs.EAIS_FAILURE);
    }

    // 
    //  DESC: The running path (debug only, allocates)
    //
    debugPath()
    {
        return this.nodeAry[0].debugPath();
    }
}
