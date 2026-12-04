
// 
//  FILE NAME: strategyloader.js
//  DESC:      Helper class for loading strategies
//

"use strict";

import { ManagerBase } from '../managers/managerbase';
import { strategyManager } from '../strategy/strategymanager';
import { Strategy } from '../strategy/strategy';
import { Sprite } from '../sprite/sprite';

// 
//  DESC: Set the user id of a node and all its children
//
function setUserId( node, userId )
{
    node.userId = userId;

    if( !node.isLeaf() )
    {
        for( let i = 0; i < node.nodeAry.length; ++i )
            setUserId( node.nodeAry[i], userId );
    }
}

class Strategyloader extends ManagerBase
{
    constructor()
    {
        super();
    }

    //
    //  DESC: Load all XML's associated with this group
    //
    loadGroup( group )
    {
        if( group instanceof Array )
            return super.loadGroupAry( 'Strategy Loader', null, group );
        
        return super.loadGroupAry( 'Strategy Loader', null, [group] );
    }

    //
    //  DESC: Load strategy loader data from an xml node
    //  Note: This is called from managerbase.js
    //
    loadFromNode( group, xmlNode /*, filePath */ )
    {
        return this.loadFromXml( xmlNode );
    }

    // 
    //  DESC: Load from the XML node
    //        NOTE: The loading of strategies has to be broken up because
    //              they load their own XML that describes what is defined
    //              in the strategy.
    //
    loadFromXml( xmlNode )
    {
        let promiseAry = [];
        let strategyNode = xmlNode.querySelectorAll( ':scope > strategy' );

        // Have the load manager create the strategy
        for( let i = 0; i < strategyNode.length; ++i )
        {
            let strategyName = strategyNode[i].getAttribute( 'name' );
            if( !strategyName )
                throw new Error( `Strategy name not defined.` );

            promiseAry.push( strategyManager.addStrategy( strategyName, new Strategy ) );
        }

        // Preload the strategies
        return Promise.all( promiseAry )
            .then(() => this.loadStrategy( xmlNode ));
    }
    
    // 
    //  DESC: Load the strategies
    //        NOTE: The loading of strategies has to be broken up because
    //              they load their own XML that describes what is defined
    //              in the strategy.
    //
    loadStrategy( xmlNode )
    {
        let strategyNode = xmlNode.querySelectorAll( ':scope > strategy' );

        for( let i = 0; i < strategyNode.length; ++i )
        {
            let strategyName = strategyNode[i].getAttribute( 'name' );

            // Try to get the strategy
            let strategy = strategyManager.get( strategyName );
            if( !strategy )
                throw new Error( `Strategy name not defined (${strategyName}).` );

            // Apply a camera if one is defined
            let cameraId = strategyNode[i].getAttribute( 'camera' );
            if( cameraId )
                strategy.setCamera( cameraId );
            
            // Populate the strategies with their objects
            this.populateStrategy( strategyNode[i], strategy );
        }
    }
    
    // 
    //  DESC: Populate the strategies with their objects
    //
    populateStrategy( xmlNode, strategy )
    {
        let defaultName = xmlNode.getAttribute( 'defaultName' );
        let defaultGroup = xmlNode.getAttribute( 'defaultGroup' );
        let defaultId = xmlNode.getAttribute( 'defaultId' );

        let xmlNodeLst = xmlNode.children;

        for( let i = 0; i < xmlNodeLst.length; ++i )
        {
            if( xmlNodeLst[i].nodeName === 'node' )
            {
                // Get the name of the strategy node
                let name = xmlNodeLst[i].getAttribute( 'name' );
                if( !name )
                    name = defaultName;

                // See if a group has been specified
                let group = xmlNodeLst[i].getAttribute( 'group' );
                if( !group )
                    group = defaultGroup;

                // See if an id has been specified
                let id = xmlNodeLst[i].getAttribute( 'id' );
                if( !id )
                    id = defaultId;

                // Get the instance name if one is provided.
                // Nodes with instance names are stored in a map so that a reference can be returned
                let instance = xmlNodeLst[i].getAttribute( 'instance' );

                // Creating a node makes it active unless active="false"
                let active = xmlNodeLst[i].getAttribute( 'active' );
                if( active !== null && active !== 'true' && active !== 'false' )
                    throw new Error( `Strategy loader node (${name}) has active "${active}" (expected true or false)!` );

                let headNode = strategy.create( name, instance, (active !== 'false'), group );

                // Set the ID if one has been specified. The children have their head's id
                if( id )
                {
                    let userId = Number( id );
                    if( Number.isNaN( userId ) )
                        throw new Error( `Strategy loader node (${name}) id (${id}) isn't a number!` );

                    setUserId( headNode, userId );
                }

                for( let j = 0; j < xmlNodeLst[i].children.length; ++j )
                {
                    let xmlChildNode = xmlNodeLst[i].children[j];

                    // If the head node specified an object or sprite to init
                    if( xmlChildNode.nodeName === 'object' || xmlChildNode.nodeName === 'sprite' )
                    {
                        this.init( xmlChildNode, headNode.get() );
                    }

                    // If the head node specified a child node to init
                    else if( xmlChildNode.nodeName === 'node' )
                    {
                        // Get the name of the child node
                        let childName = xmlChildNode.getAttribute( 'name' );
                        if( childName )
                        {
                            let childNode = headNode.findChild( childName );
                            if( childNode )
                            {
                                let objectNode = xmlChildNode.querySelector( ':scope > sprite, :scope > object' );
                                if( objectNode === null )
                                    throw new Error( `Strategy loader: child node (${childName}) of ${name} needs a <sprite> or <object>!` );

                                this.init( objectNode, childNode.get() );
                            }
                            else
                            {
                                console.warn(`Strategy Loader Warning: Child node defined for ${name} but can not be found.`);
                            }
                        }
                        else
                        {
                            console.warn(`Strategy Loader Warning: Child node defined for ${name} but child node name not defined. Can't initialize.`);
                        }
                    }
                }

                // A scale on the head or a moved or scaled child changes the radius
                headNode.calcRadius();
            }
            else if( xmlNodeLst[i].nodeName === 'object' )
            {
                strategy.loadTransFromNode( xmlNodeLst[i] );
            }
        }
    }

    // 
    //  DESC: Init the object with the xmlNode data
    //
    init( xmlNode, object )
    {
        // Set any transforms
        if( object instanceof Sprite )
            object.reload( xmlNode );
        else
            object.loadTransFromNode( xmlNode );

        // See if there are any scripts that need to be prepared to run
        let scriptList = xmlNode.querySelectorAll( ':scope > script' );
        for( let i = 0; i < scriptList.length; ++i )
        {
            let attr = scriptList[i].getAttribute( 'prepare' );
            if( attr )
                object.scriptComponent.prepare( attr, object );
        }   
    }
}

export var strategyLoader = new Strategyloader;
