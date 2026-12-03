
//
//  FILE NAME: strategy.js
//  DESC:      Strategy class
//

"use strict";

import { GameObject } from '../common/gameobject';
import { StrategyNodeDataList } from '../node/strategynodedatalist';
import { cameraManager } from '../managers/cameramanager';
import { objectDataManager } from '../objectdatamanager/objectdatamanager';
import * as nodeFactory from '../node/nodefactory';
import * as defs from '../common/defs';
import * as genFunc from '../utilities/genfunc';

export class Strategy extends GameObject
{
    constructor()
    {
        super();

        // Camera
        this.camera = cameraManager.getDefault();

        // Map of the node data
        this.dataMap = new Map;

        // Active Array of nodes
        this.nodeAry = [];

        // Map of nodes with instance names
        this.nodeMap = new Map;

        // Array of nodes to be added to the active vector
        this.activateAry = [];
        
        // Array of nodes to be removed from the active vector
        this.deactivateAry = [];
        
        // Array of nodes to be removed from the active vector and deleted
        this.deleteAry = [];

        // Array of nodes to be removed from the active vector and added to the pool
        this.recycleAry = [];

        // Clear all array
        this.clearAllAry = [];

        // Clear all nodes flag
        this.clearAllNodesFlag = false;

        // Pool map for sprite recycle
        this.recycleMap = new Map;

        // Pre-bound sort function to avoid GC from closure creation
        this.sortByZDesc = this.sortByZDesc.bind(this);
    }

    //
    //  DESC: Load the stratagy node data from xml
    //
    loadFromNode( xmlNode, filePath )
    {
        let defaultGroup = '';
        let defaultObjName = '';
        let defaultId = defs.DEFAULT_ID;

        let attr = xmlNode.getAttribute( 'defaultGroup' );
        if( attr !== null )
            defaultGroup = attr;

        attr = xmlNode.getAttribute( 'defaultObjectName' );
        if( attr !== null )
            defaultObjName = attr;

        attr = xmlNode.getAttribute( 'defaultId' );
        if( attr !== null )
        {
            defaultId = Number(attr);
            if( Number.isNaN( defaultId ) )
                throw new Error( `Strategy defaultId (${attr}) isn't a number! (${filePath})` );
        }

        attr = xmlNode.getAttribute( 'defaultCamera' );
        if( attr !== null )
            this.setCamera( attr );

        // Load any transforms for the strategy
        //this.loadTransFromNode( xmlNode );

        let xmlNodeLst = xmlNode.children;

        for( let i = 0; i < xmlNodeLst.length; ++i )
        {
            if( xmlNodeLst[i].nodeName === 'node' )
            {
                // There must be a name associated with this node data
                let nodeName = xmlNodeLst[i].getAttribute( 'name' );
                if( !nodeName )
                    throw new Error( `Strategy missing node name! (${filePath})` );

                if( this.dataMap.has( nodeName ) )
                    throw new Error( `Strategy has two nodes named ${nodeName}! (${filePath})` );

                // Allocate the node data list and add it to the map
                this.dataMap.set( nodeName, new StrategyNodeDataList( xmlNodeLst[i], defaultGroup, defaultObjName, defaultId ) );
            }
            else if( xmlNodeLst[i].nodeName === 'object' )
            {
                this.loadTransFromNode( xmlNodeLst[i] );
            }
        }
    }

    //
    //  DESC: Clear out all nodes
    //
    clear()
    {
        for( let i = 0; i < this.nodeAry.length; ++i )
            this.deleteAry.push( this.nodeAry[i] );
    }

    //
    //  DESC: Do some cleanup: every node the strategy holds, active, waiting to be activated,
    //        inactive with an instance name or in the pool. Cleaning up a node twice is harmless.
    //
    cleanUp()
    {
        for( let node of this.nodeMap.values() )
            node.cleanUp();

        for( let i = 0; i < this.nodeAry.length; ++i )
            this.nodeAry[i].cleanUp();

        for( let i = 0; i < this.activateAry.length; ++i )
            this.activateAry[i].cleanUp();

        for( let poolNodeAry of this.recycleMap.values() )
        {
            for( let i = 0; i < poolNodeAry.length; ++i )
                poolNodeAry[i].cleanUp();
        }
    }

    //
    //  DESC: Get the sprite data container by name
    //
    getData( name, group = '' )
    {
        // If the data can't be found, this could be a simple one-off sprite node 
        // which can be generated from the group and object data name
        let data = this.dataMap.get( name );
        if( data === undefined )
        {
            // If we can't find the data and the group param is empty, see if we can find the group 
            // in the Object Data Manager as a last attemp. 
            if( !group )
            {
                group = objectDataManager.findGroup( name );
                if( group )
                    console.debug( `Simple Strategy node sprite auto generated from group search (${group}, ${name})!` );
            }
            else
                console.debug( `Simple Strategy node sprite auto generated from group and object name (${group}, ${name})!` );

            // If we found group that has an object of the same name, create the data and pass it along
            if( group )
            {
                this.loadFromNode( 
                    genFunc.stringLoadXML(`<strategy defaultGroup="${group}"><node name="${name}"><sprite/></node></strategy>`).getElementsByTagName( 'strategy' )[0],
                    'Dynamic generation');
                data = this.dataMap.get( name );
            }
            else
                throw new Error( `Error finding node data (${name})!` );
        }

        return data;
    }

    //
    //  DESC: create the sprite node, from the pool when it has one
    //
    create( dataName, instanceName = null, makeActive = true, group = '' )
    {
        // Get the data for this data name
        let nodeDataAry = this.getData( dataName, group ).dataAry;

        // Check for duplicate names
        if( instanceName && this.nodeMap.has( instanceName ) )
            throw new Error( `Duplicate node instance name (${instanceName})!` );

        let headNode = null;

        // Do we have any nodes from the pool to draw from?
        let poolNodeAry = this.recycleMap.get( nodeDataAry[0].nodeName );
        if( poolNodeAry !== undefined && poolNodeAry.length )
        {
            headNode = poolNodeAry.pop();
            headNode.resetTree();
        }
        else
        {
            // Build the node list
            for( let i = 0; i < nodeDataAry.length; ++i )
            {
                let node = nodeFactory.create( nodeDataAry[i] );

                if( headNode === null )
                    headNode = node;

                else if( !headNode.addNode( node ) )
                    throw new Error( `Parent node not found or node does not support adding children (${nodeDataAry[i].nodeName}, ${node.parentId})!` );
            }

            // Init the head node
            headNode.init();

            // Set the strategy for easy reference
            headNode.strategy = this;
        }

        // Add the node to the array for adding to the active list
        if( !instanceName || makeActive )
            this.activateAry.push( headNode );

        // If there is an instance name with this node, add it to the map
        if( instanceName )
            this.nodeMap.set( instanceName, headNode );

        return headNode;
    }

    //
    //  DESC: Count of active nodes
    //
    activateCount()
    {
        return this.nodeAry.length;
    }

    //
    //  DESC: Count of awake nodes
    //
    awakeCount()
    {
        let result = 0;

        for( let i = 0; i < this.nodeAry.length; ++i )
        {
            if( this.nodeAry[i].get().isPhysicsAwake() )
                ++result;
        }

        return result;
    }

    //
    //  DESC: Is any node awake
    //
    isPhysicsAwake()
    {
        for( let i = 0; i < this.nodeAry.length; ++i )
        {
            if( this.nodeAry[i].get().isPhysicsAwake() )
                return true;
        }

        return false;
    }

    //
    //  DESC: activate node
    //
    activateNode( instanceName )
    {
        let node = this.nodeMap.get( instanceName );
        if( node === undefined )
            throw new Error( `Node can't be found (${instanceName})!` );

        if( genFunc.indexOf( this.nodeAry, node ) === -1 && genFunc.indexOf( this.activateAry, node ) === -1 )
            this.activateAry.push( node );
        else
            console.warn( `Node is already active (${instanceName})!` );
        
        return node;
    }
    
    //
    //  DESC: deactivate node
    //
    deactivateNode( instanceName )
    {
        let node = this.nodeMap.get( instanceName );
        if( node === undefined )
            throw new Error( `Node can't be found (${instanceName})!` );

        if( genFunc.indexOf( this.nodeAry, node ) !== -1 )
            this.deactivateAry.push( node );
        else
            console.warn( `Node is not active (${instanceName})!` );
    }

    //
    //  DESC: deactivate all the nodes
    //
    deactivateAll()
    {
        for( let i = 0; i < this.nodeAry.length; ++i )
            this.deactivateAry.push( this.nodeAry[i] );
    }

    //
    //  DESC: Add the node to the delete list
    //
    destroy( node )
    {
        if( typeof node === 'string' )
        {
            for( let i = 0; i < this.nodeAry.length; ++i )
            {
                if( this.nodeAry[i].name === node )
                {
                    this.deleteAry.push( this.nodeAry[i] );
                    break;
                }
            }
        }
        else
            this.deleteAry.push( node );
    }

    //
    //  DESC: Add the node to the recycle list
    //
    recycle( node )
    {
        if( typeof node === 'string' )
        {
            for( let i = 0; i < this.nodeAry.length; ++i )
            {
                if( this.nodeAry[i].name === node )
                {
                    this.recycleAry.push( this.nodeAry[i] );
                    break;
                }
            }
        }
        else
            this.recycleAry.push( node );
    }

    //
    //  DESC: Get the node by instance name or by user id (the first active node with it)
    //
    get( id )
    {
        if( typeof id === 'string' )
        {
            let node = this.nodeMap.get( id );
            if( node === undefined )
                throw new Error( `Node instance name can't be found (${id})!` );

            return node;
        }

        for( let i = 0; i < this.nodeAry.length; ++i )
        {
            if( this.nodeAry[i].userId === id )
                return this.nodeAry[i];
        }

        throw new Error( `Node id can't be found (${id})!` );
    }

    //
    //  DESC: Update the nodes
    //
    update()
    {
        for( let i = 0; i < this.nodeAry.length; ++i )
            this.nodeAry[i].update();

        // Remove nodes from the active list
        this.removeFromActiveList();
        
        // Remove deleted nodes from the active list and map
        this.deleteFromActiveList();

        // Remove recycled nodes from the active list and add to pool
        this.recycleFromActiveList();

        // Add created nodes to the active list
        this.addToActiveList();
    }

    //
    //  DESC: Transform the nodes
    //
    transform()
    {
        super.transform();

        for( let i = 0; i < this.nodeAry.length; ++i )
            this.nodeAry[i].transform( this );
    }

    //
    //  DESC: Render the nodes
    //
    render( overrideCamera = null )
    {
        let camera = this.camera;
        if( overrideCamera )
            camera = overrideCamera;

        // Cull frustum on the head node
        if( camera.cull === defs.CULL_NULL )
        {
            for( let i = 0; i < this.nodeAry.length; ++i )
                this.nodeAry[i].render( camera );
        }
        else
        {
            if( camera.cull === defs.CULL_FULL )
            {
                for( let i = 0; i < this.nodeAry.length; ++i )
                {
                    if( camera.inView( this.nodeAry[i].get().transPos, this.nodeAry[i].radius ) )
                        this.nodeAry[i].render( camera );
                }
            }
            else if( camera.cull === defs.CULL_X_ONLY )
            {
                for( let i = 0; i < this.nodeAry.length; ++i )
                {
                    if( camera.inViewX( this.nodeAry[i].get().transPos, this.nodeAry[i].radius ) )
                        this.nodeAry[i].render( camera );
                }
            }
            else if( camera.cull === defs.CULL_Y_ONLY )
            {
                for( let i = 0; i < this.nodeAry.length; ++i )
                {
                    if( camera.inViewY( this.nodeAry[i].get().transPos, this.nodeAry[i].radius ) )
                        this.nodeAry[i].render( camera );
                }
            }
        }
    }

    //
    //  DESC: Add created nodes to the active list
    //
    addToActiveList()
    {
        if( this.activateAry.length )
        {
            for( let i = 0; i < this.activateAry.length; ++i )
            {
                // Do a transform if any scripts are to execute upon first update
                this.activateAry[i].transform( this );
                this.activateAry[i].update();
                this.nodeAry.push( this.activateAry[i] );
            }

            this.activateAry.length = 0;
        }
    }

    //
    //  DESC: Remove deactivated nodes from the active list
    //
    removeFromActiveList()
    {
        if( this.deactivateAry.length )
        {
            for( let i = 0; i < this.deactivateAry.length; ++i )
            {
                let index = genFunc.indexOf( this.nodeAry, this.deactivateAry[i] );

                if( index !== -1 )
                    genFunc.removeAt( this.nodeAry, index );
                else
                    throw new Error( `Node id can't be found to remove from active list!` );
            }

            this.deactivateAry.length = 0;
        }
    }

    //
    //  DESC: Take a node out of the active list, or out of the list waiting to be activated
    //        (created this frame). Returns false when it's in neither.
    //
    removeNode( node )
    {
        let index = genFunc.indexOf( this.nodeAry, node );
        if( index !== -1 )
        {
            genFunc.removeAt( this.nodeAry, index );
            return true;
        }

        index = genFunc.indexOf( this.activateAry, node );
        if( index !== -1 )
        {
            genFunc.removeAt( this.activateAry, index );
            return true;
        }

        return false;
    }
    
    //
    //  DESC: Remove deleted nodes from the active list and map.
    //        A node can be active, waiting to be activated or inactive with an instance name.
    //
    deleteFromActiveList()
    {
        if( this.deleteAry.length )
        {
            for( let i = 0; i < this.deleteAry.length; ++i )
            {
                let node = this.deleteAry[i];
                let key = genFunc.getKey( this.nodeMap, node );

                if( !this.removeNode( node ) && key === undefined )
                    throw new Error( `Node can't be found to delete (${node.name})!` );

                // Clean up if font or physics sprite
                node.cleanUp();
                
                // If this same node is in the map, delete it here too.
                if( key !== undefined )
                    this.nodeMap.delete( key );
            }

            this.deleteAry.length = 0;
        }
    }

    //
    //  DESC: Remove recycled nodes from the active list and add to pool.
    //        A node can be active, waiting to be activated or inactive with an instance name.
    //
    recycleFromActiveList()
    {
        if( this.recycleAry.length )
        {
            for( let i = 0; i < this.recycleAry.length; ++i )
            {
                let node = this.recycleAry[i];

                if( this.removeNode( node ) || genFunc.getKey( this.nodeMap, node ) !== undefined )
                    this.setNodeToRecycle( node );
                else
                    console.warn( `Node can't be found to recycle!: ${node.name}` );
            }

            this.recycleAry.length = 0;
        }
    }

    //
    //  DESC: Set all the ids to the default id
    //
    setAllToDefaultId()
    {
        for( let i = 0; i < this.nodeAry.length; ++i )
            this.nodeAry[i].userId = defs.DEFAULT_ID;
    }

    // 
    //  DESC: Set the camera
    //
    setCamera( cameraId )
    {
        this.camera = cameraManager.get( cameraId );
    }

    //
    //  DESC: Sort the active nodes based on sort function
    //
    sortActive( sortFunc = null )
    {
        if( sortFunc )
            this.nodeAry.sort( sortFunc );

        // If sort function is not provided, sort on z order
        // For this to render as expected, sort in descending order. 
        else
            this.nodeAry.sort( this.sortByZDesc );
    }

    //
    //  DESC: Sort the nodes waiting to be activated based on sort function
    //
    sortPending( sortFunc = null )
    {
        if( sortFunc )
            this.activateAry.sort( sortFunc );

        // If sort function is not provided, sort on z order
        // For this to render as expected, sort in descending order. 
        else
            this.activateAry.sort( this.sortByZDesc );
    }

    //
    //  DESC: Add a node to the pool. Its instance name, if it has one, is freed.
    //
    setNodeToRecycle( node )
    {
        this.stopTree( node );

        let key = genFunc.getKey( this.nodeMap, node );
        if( key !== undefined )
            this.nodeMap.delete( key );

        let poolNodeAry = this.recycleMap.get( node.name );
        if( poolNodeAry === undefined )
            this.recycleMap.set( node.name, [node] );
        else
            poolNodeAry.push( node );
    }

    //
    //  DESC: Stop a node going to the pool, with all its children: recycle the active scripts
    //        and turn off the physics bodies (Sprite.reset() turns them back on)
    //
    stopTree( node )
    {
        let object = node.get();

        object.scriptComponent.recycleActiveScripts();

        if( object.physicsComponent )
            object.physicsComponent.setActive( false );

        if( !node.isLeaf() )
        {
            for( let i = 0; i < node.nodeAry.length; ++i )
                this.stopTree( node.nodeAry[i] );
        }
    }

    //
    //  DESC: Sort comparator for z-order descending
    //
    sortByZDesc(a, b)
    {
        if(a.get().transPos.z > b.get().transPos.z)
            return -1;

        else if(a.get().transPos.z < b.get().transPos.z)
            return 1;

        return 0;
    }
}
