
//
//  FILE NAME: strategynodedata.js
//  DESC:      Node data class
//

"use strict";

import { SpriteNodeData } from './spritenodedata';
import * as uiControlDefs from '../gui/uicontroldefs';
import * as defs from '../common/defs';

export class StrategyNodeData extends SpriteNodeData
{
    constructor(
        xmlNode,
        nodeName,
        nodeId = defs.DEFAULT_ID,
        parentId = defs.DEFAULT_ID,
        defGroup = '',
        defObjName = '',
        userId = defs.DEFAULT_ID )
    {
        super();

        // node name
        this.nodeName = nodeName;

        // User Id
        this.userId = userId;

        // Node Id
        this.nodeId = nodeId;

        // Parent Id
        this.parentId = parentId;

        // Node type
        this.nodeType = defs.ENT_NULL;

        // Is this a node with children nodes?
        this.hasChildrenNodes = false;

        // The node's one object: <object>, <sprite>, <uiProgressBar> or <uiMeter>
        let typeNode = null;

        for( let i = 0; i < xmlNode.children.length; ++i )
        {
            let child = xmlNode.children[i];
            let nodeType = defs.ENT_NULL;

            if( child.nodeName === 'node' )
                this.hasChildrenNodes = true;

            else if( child.nodeName === 'object' )
                nodeType = defs.ENT_OBJECT;

            else if( child.nodeName === 'sprite' )
                nodeType = defs.ENT_SPRITE;

            else if( child.nodeName === 'uiProgressBar' || child.nodeName === 'uiMeter' )
                nodeType = defs.ENT_UI_CONTROL;

            if( nodeType !== defs.ENT_NULL )
            {
                if( typeNode !== null )
                    throw new Error( `Strategy node (${nodeName}) has more than one <object>, <sprite>, <uiProgressBar> or <uiMeter>!` );

                typeNode = child;
                this.nodeType = nodeType;
            }
        }

        if( typeNode === null )
            throw new Error( `Strategy node (${nodeName}) needs an <object>, <sprite>, <uiProgressBar> or <uiMeter>!` );

        if( typeNode.nodeName === 'uiProgressBar' )
            this.uiControlType = uiControlDefs.ECT_PROGRESS_BAR;

        else if( typeNode.nodeName === 'uiMeter' )
            this.uiControlType = uiControlDefs.ECT_METER;

        this.init( typeNode, nodeName, defGroup, defObjName );
    }
}
