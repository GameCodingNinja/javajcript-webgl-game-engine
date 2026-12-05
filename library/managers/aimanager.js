//
//  FILE NAME: aimanager.js
//  DESC:      AI class singleton
//

"use strict";

import { AINodeDataList } from '../node/ainodedatalist';
import { AIComposite, AIDecorator, AIWait } from '../node/aibasenodes';
import { scriptManager } from '../script/scriptmanager';
import { highResTimer } from '../utilities/highresolutiontimer';
import * as defs from '../common/defs';

class AIManager
{
    constructor()
    {
        // Map of the node data
        this.aiMap = new Map;

        // The AI clock (ms): advanced once a frame by the first AI head to run (tick()), so it only runs
        // while AI runs (it stops with the gameplay update: pause menu, game over)
        this.time = 0;
        this.frameTime = -1;

        // Debug trace (setDebug()): a tree name, a sprite or null (off)
        this.debugTarget = null;

        // The generic nodes any AI tree can use (the default scripts of <composite>, <decorator> and <wait>)
        scriptManager.set( 'AI_Composite',
            ( nodeData, headNode ) => { return new AIComposite( nodeData, headNode ); } );

        scriptManager.set( 'AI_Decorator',
            ( nodeData, headNode, sprite ) => { return new AIDecorator( nodeData, headNode, sprite ); } );

        scriptManager.set( 'AI_Wait',
            ( nodeData, headNode ) => { return new AIWait( nodeData, headNode ); } );
    }

    // 
    //  DESC: Load the AI trees from a parsed <ai> XML document or an array of them
    //        NOTE: Register the game's AI scripts first: the trees are checked
    //              at load, including that every script name is registered.
    //
    loadFromXml( xmlNode )
    {
        if( xmlNode instanceof Array )
        {
            for( let i = 0; i < xmlNode.length; ++i )
                this.loadFromNode( xmlNode[i].children[0] );
        }
        else
        {
            this.loadFromNode( xmlNode.children[0] );
        }
    }

    //
    //  DESC: Load the AI trees from the <ai> node
    //
    loadFromNode( xmlNode )
    {
        for( let i = 0; i < xmlNode.children.length; ++i )
        {
            if( xmlNode.children[i].nodeName !== 'node' )
                throw new Error( `AI: unknown element <${xmlNode.children[i].nodeName}> in <ai> (expected node)!` );

            // There must be a name associated with this node data
            let nodeName = xmlNode.children[i].getAttribute( 'name' );
            if( !nodeName )
                throw new Error( 'AI: a top <node> in <ai> is missing its name!' );

            // Check for duplicate AI names
            if( this.aiMap.has( nodeName ) )
                throw new Error( `Duplicate AI name (${nodeName})!` );

            // Allocate the node data list and add it to the map
            let tree = new AINodeDataList( xmlNode.children[i], nodeName );

            // The tree's group: one object shared by every instance of the tree, updated once a frame
            tree.group = null;
            tree.groupFrame = -1;
            tree.instanceCount = 0;
            if( tree.dataAry[0].groupScript !== null )
            {
                tree.group = scriptManager.get( tree.dataAry[0].groupScript )( nodeName );

                if( !tree.group || typeof tree.group.update !== 'function' || typeof tree.group.clear !== 'function' )
                    throw new Error( `AI "${nodeName}": group script "${tree.dataAry[0].groupScript}" must return an object with update() and clear()!` );
            }

            this.aiMap.set( nodeName, tree );
        }
    }

    //
    //  DESC: Create the AI script
    //
    get( name, object )
    {
        this._tree = this.aiMap.get( name );
        if( !this._tree )
            throw new Error( `Error finding ai node data (${name})!` );

        this._aiNodeDataAry = this._tree.dataAry;

        // The first node is always the head (checked at load)
        this._headNode = scriptManager.get( this._aiNodeDataAry[0].scriptName )(this._aiNodeDataAry[0]);
        this._headNode.name = name;

        // Set before the children are made: they copy what they need from the head
        this._headNode.tree = this._tree;
        this._headNode.group = this._tree.group;
        this._headNode.sprite = (object === undefined) ? null : object;
        this._headNode.instanceId = ++this._tree.instanceCount;

        for( let i = 1; i < this._aiNodeDataAry.length; i++ )
        {
            // The leaf and condition nodes act on the object, so they get it (and decorators, for a guard's check)
            if( this._aiNodeDataAry[i].behavior === defs.EAIB_LEAF_TASK || this._aiNodeDataAry[i].behavior === defs.EAIB_CONDITION ||
                this._aiNodeDataAry[i].behavior === defs.EAIB_DECORATOR )
            {
                this._node = scriptManager.get( this._aiNodeDataAry[i].scriptName )(this._aiNodeDataAry[i], this._headNode, object);
            }
            else
            {
                this._node = scriptManager.get( this._aiNodeDataAry[i].scriptName )(this._aiNodeDataAry[i], this._headNode);
            }

            if( !this._headNode.addNode( this._node ) )
            {
                throw new Error( `Parent node not found or node does not support adding children (${this._aiNodeDataAry[i].scriptName}, ${this._node.parentId})!` );
            }
        }

        // Initialize the tree by doing a reset
        this._headNode.resetTree();

        return this._headNode;
    }

    //
    //  DESC: Once a frame (the first head to call it): advance the AI clock. Once a frame per tree: its group's update().
    //        Called by AIHead.execute() before it evaluates the tree.
    //
    tick( head )
    {
        if( this.frameTime !== highResTimer.lastTime )
        {
            this.frameTime = highResTimer.lastTime;
            this.time += highResTimer.elapsedTime;
        }

        this._tree = head.tree;
        if( this._tree !== null && this._tree.group !== null && this._tree.groupFrame !== highResTimer.lastTime )
        {
            this._tree.groupFrame = highResTimer.lastTime;
            this._tree.group.update();
        }
    }

    //
    //  DESC: Get a tree's group (null when it has none)
    //
    getGroup( name )
    {
        this._tree = this.aiMap.get( name );
        if( !this._tree )
            throw new Error( `Error finding ai node data (${name})!` );

        return this._tree.group;
    }

    //
    //  DESC: Clear every tree's group (ex: on a restart)
    //
    clearGroups()
    {
        for( const tree of this.aiMap.values() )
        {
            if( tree.group !== null )
            {
                tree.group.clear();
                tree.groupFrame = -1;
            }
        }
    }

    //
    //  DESC: Debug trace: log the running path of every instance of a tree (its name), of one sprite's tree
    //        (the sprite), or turn it off (null). It logs only when the path changes, plus every abort.
    //
    setDebug( target = null )
    {
        this.debugTarget = target;

        if( target === null )
            console.log( 'AI debug: off' );
        else
            console.log( `AI debug: tracing ${(typeof target === 'string') ? target : 'one sprite'}` );
    }

    //
    //  DESC: Is this head traced?
    //
    isTracing( head )
    {
        return (this.debugTarget !== null) && ((this.debugTarget === head.name) || (this.debugTarget === head.sprite));
    }

    //
    //  DESC: Log a head's running path when it changed (debug only, allocates)
    //
    trace( head )
    {
        if( this.isTracing( head ) )
        {
            let path = head.debugPath();
            if( path !== head.debugPathStr )
            {
                head.debugPathStr = path;
                console.log( `${head.name} #${head.instanceId}: ${path}` );
            }
        }
    }

    //
    //  DESC: Log an abort (debug only, allocates)
    //
    traceAbort( head, node, reason )
    {
        if( this.isTracing( head ) )
            console.log( `${head.name} #${head.instanceId}: abort ${node.debugPath()} (${reason})` );
    }

    //
    //  DESC: A sprite's running AI path (debug only, allocates). Null if it has no AI tree.
    //
    getActivePath( sprite )
    {
        if( sprite.scriptComponent )
        {
            for( let i = 0; i < sprite.scriptComponent.scriptAry.length; ++i )
            {
                if( sprite.scriptComponent.scriptAry[i].behavior === defs.EAIB_HEAD )
                    return sprite.scriptComponent.scriptAry[i].debugPath();
            }
        }

        return null;
    }

    //
    //  DESC: Delete all the AI
    //
    clear()
    {
        this.aiMap.clear();
    }

    //
    //  DESC: Delete ai by name
    //
    deleteAI( aiName )
    {
        // Check for the AI name
        if( this.aiMap.has( aiName ) )
        {
            this.aiMap.delete( aiName );
        }
        else
            console.warn( `AI can't be found to delete (${aiName})!` );
    }
    
}

export var aiManager = new AIManager;
