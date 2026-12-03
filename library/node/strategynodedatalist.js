
//
//  FILE NAME: strategynodedatalist.js
//  DESC:      Based on how the XML is written, creates a node
//             list so that the Parent/child nodes can be created
//

"use strict";

import { StrategyNodeData } from './strategynodedata';
import * as defs from '../common/defs';

export class StrategyNodeDataList
{
    constructor(
        xmlNode,
        defGroup = '',
        defObjName = '',
        userId = defs.DEFAULT_ID )
    {
        // Array of the node data
        this.dataAry = [];
        
        let defaultGroup = defGroup;
        let defaultObjName = defObjName;
        let nodeName = '';
        
        let attr = xmlNode.getAttribute( 'defaultGroup' );
        if( attr )
            defaultGroup = attr;
        
        attr = xmlNode.getAttribute( 'defaultObjectName' );
        if( attr )
            defaultObjName = attr;
        
        attr = xmlNode.getAttribute( 'name' );
        if( attr )
            nodeName = attr;

        attr = xmlNode.getAttribute( 'defaultId' );
        if( attr )
            userId = this.loadId( attr, nodeName );
        
        // Get the sprite's unique id number
        attr = xmlNode.getAttribute( 'id' );
        if( attr )
            userId = this.loadId( attr, nodeName );
        
        this.idCounter = defs.DEFAULT_ID;
        
        let nodeData = new StrategyNodeData( xmlNode, nodeName, this.idCounter++, defs.DEFAULT_ID, defaultGroup, defaultObjName, userId );
        this.dataAry.push( nodeData );
        
        // Call the recursive function to load the children
        this.loadNode( xmlNode, nodeData, defaultGroup, defaultObjName, userId );
    }
    
    // 
    //  DESC: Convert an id attribute to a number
    //
    loadId( attr, nodeName )
    {
        let id = Number( attr );
        if( Number.isNaN( id ) )
            throw new Error( `Strategy node (${nodeName}) id (${attr}) isn't a number!` );

        return id;
    }
    
    // 
    //  DESC: Load the node data recursively
    //
    loadNode( xmlNode, nodeData, defaultGroup, defaultObjName, userId )
    {
        for( let i = 0; i < xmlNode.children.length; ++i )
        {
            if( xmlNode.children[i].nodeName === 'node' )
            {
                let nodeName = '';
                let attr = xmlNode.children[i].getAttribute( 'name' );
                if( attr )
                    nodeName = attr;

                let childNodeData = new StrategyNodeData( xmlNode.children[i], nodeName, this.idCounter++, nodeData.nodeId, defaultGroup, defaultObjName, userId );
                this.dataAry.push( childNodeData );

                // Try to recursively load more children
                this.loadNode( xmlNode.children[i], childNodeData, defaultGroup, defaultObjName, userId );
            }
        }
    }
}
