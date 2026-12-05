//
//  FILE NAME: ainodedata.js
//  DESC:      AI node data class
//

"use strict";

import { scriptManager } from '../script/scriptmanager';
import * as defs from '../common/defs';

// The attributes each behavior element allows
var gBehaviorAttrMap = new Map( [
    ['head',      ['script', 'group']],
    ['composite', ['script', 'condition', 'order', 'reactive', 'policy']],
    ['decorator', ['script', 'type', 'condition', 'repeatCount', 'time', 'timeMax', 'result', 'check']],
    ['leaf',      ['script']],
    ['condition', ['script']],
    ['wait',      ['script', 'time', 'timeMax']] ] );

// The library node a <composite>, <decorator> or <wait> uses when it has no script
var gDefaultScriptMap = new Map( [
    ['composite', 'AI_Composite'],
    ['decorator', 'AI_Decorator'],
    ['wait',      'AI_Wait'] ] );

export class AINodeData
{
    constructor(
        xmlNode,
        aiName,
        nodeId = defs.DEFAULT_ID,
        parentId = defs.DEFAULT_ID )
    {
        // Node Id
        this.nodeId = nodeId;

        // Parent Id
        this.parentId = parentId;

        // Node behavior
        this.behavior = defs.EAIB_NULL;

        // Node type
        this.type = defs.EAIT_NULL;

        // Repeat count
        this.repeatCount = 0;

        // Access order
        this.accessOrder = defs.EAO_SEQUENTIAL;

        // Condition (a parallel's policy too)
        this.condition = defs.EAIC_NULL;

        // Script name
        this.scriptName = null;

        // Composite: check the earlier children again every frame
        this.reactive = false;

        // Timeout, cooldown and wait: the time (ms), or a random time between time and timeMax
        this.time = 0;
        this.timeMax = 0;

        // Timeout: the result when the time runs out
        this.result = defs.EAIS_FAILURE;

        // Guard: the condition script it checks every frame
        this.checkScript = null;

        // Head: the tree's group script (null for none)
        this.groupScript = null;

        // Find the behavior element and the child nodes
        let behaviorNode = null;
        let childAry = [];
        for( let i = 0; i < xmlNode.children.length; ++i )
        {
            let child = xmlNode.children[i];

            if( child.nodeName === 'node' )
                childAry.push( child );

            else if( !gBehaviorAttrMap.has( child.nodeName ) )
                throw new Error( `AI "${aiName}": unknown element <${child.nodeName}> (expected node, head, composite, decorator, leaf, condition or wait)!` );

            else if( behaviorNode )
                throw new Error( `AI "${aiName}": a node has both <${behaviorNode.nodeName}> and <${child.nodeName}> (only one allowed)!` );

            else
                behaviorNode = child;
        }

        let childCount = childAry.length;

        if( !behaviorNode )
            throw new Error( `AI "${aiName}": a node has no head, composite, decorator, leaf, condition or wait!` );

        let element = behaviorNode.nodeName;
        let allowedAttrAry = gBehaviorAttrMap.get( element );
        for( let i = 0; i < behaviorNode.attributes.length; ++i )
        {
            if( allowedAttrAry.indexOf( behaviorNode.attributes[i].name ) === -1 )
                throw new Error( `AI "${aiName}": unknown attribute "${behaviorNode.attributes[i].name}" on <${element}>!` );
        }

        // The library nodes have a default script
        this.scriptName = behaviorNode.getAttribute( 'script' );
        if( this.scriptName === null && gDefaultScriptMap.has( element ) )
            this.scriptName = gDefaultScriptMap.get( element );

        if( !this.scriptName )
            throw new Error( `AI "${aiName}": <${element}> is missing its script attribute!` );

        if( !scriptManager.has( this.scriptName ) )
            throw new Error( `AI "${aiName}": script "${this.scriptName}" on <${element}> is not registered (register the game's AI scripts before loading the AI)!` );

        // Used in the error messages below
        let desc = `AI "${aiName}": <${element} script="${this.scriptName}">`;

        if( element === 'head' )
        {
            this.behavior = defs.EAIB_HEAD;

            if( childCount !== 1 )
                throw new Error( `${desc} needs exactly one child node (has ${childCount})!` );

            this.groupScript = behaviorNode.getAttribute( 'group' );
            if( this.groupScript !== null && !scriptManager.has( this.groupScript ) )
                throw new Error( `${desc}: group script "${this.groupScript}" is not registered!` );
        }
        else if( element === 'composite' )
        {
            this.behavior = defs.EAIB_COMPOSITE;
            this.loadComposite( behaviorNode, childAry, desc );
        }
        else if( element === 'decorator' )
        {
            this.behavior = defs.EAIB_DECORATOR;

            if( childCount !== 1 )
                throw new Error( `${desc} needs exactly one child node (has ${childCount})!` );

            this.loadDecorator( behaviorNode, desc );
        }
        else if( element === 'wait' )
        {
            this.behavior = defs.EAIB_WAIT;

            if( childCount !== 0 )
                throw new Error( `${desc} can't have child nodes!` );

            this.loadTime( behaviorNode, desc );
        }
        else
        {
            this.behavior = (element === 'leaf') ? defs.EAIB_LEAF_TASK : defs.EAIB_CONDITION;

            if( childCount !== 0 )
                throw new Error( `${desc} can't have child nodes!` );
        }
    }

    // 
    //  DESC: Load a composite's condition (or parallel policy), order and reactive
    //
    loadComposite( behaviorNode, childAry, desc )
    {
        let attr = behaviorNode.getAttribute( 'condition' );
        // A sequence or selector is decided by its condition (its type stays EAIT_NULL)
        if( attr === 'until_success' )
            this.condition = defs.EAIC_UNTIL_SUCCESS;

        else if( attr === 'until_failure' )
            this.condition = defs.EAIC_UNTIL_FAILURE;

        else if( attr === 'all_success' )
            this.condition = defs.EAIC_ALL_SUCCESS;

        else if( attr === 'all_failure' )
            this.condition = defs.EAIC_ALL_FAILURE;

        else if( attr === 'parallel' )
            this.type = defs.EAIT_PARALLEL;

        else
            throw new Error( `${desc} ${attr === null ? 'is missing its condition' : `has condition "${attr}"`} (expected until_success, until_failure, all_success, all_failure or parallel)!` );

        let policy = behaviorNode.getAttribute( 'policy' );
        let order = behaviorNode.getAttribute( 'order' );
        let reactive = behaviorNode.getAttribute( 'reactive' );

        if( this.type === defs.EAIT_PARALLEL )
        {
            if( policy === 'main' )
                this.condition = defs.EAIC_MAIN;
            else if( policy === 'all' )
                this.condition = defs.EAIC_ALL;
            else if( policy === 'any' )
                this.condition = defs.EAIC_ANY;
            else
                throw new Error( `${desc} ${policy === null ? 'is missing its policy' : `has policy "${policy}"`} (a parallel needs main, all or any)!` );

            if( childAry.length < 2 )
                throw new Error( `${desc} needs at least two child nodes (a parallel, has ${childAry.length})!` );

            if( order !== null || reactive !== null )
                throw new Error( `${desc}: a parallel can't have order or reactive!` );
        }
        else
        {
            if( policy !== null )
                throw new Error( `${desc}: policy is only for a parallel!` );

            if( childAry.length === 0 )
                throw new Error( `${desc} needs at least one child node!` );

            if( order === 'random' )
                this.accessOrder = defs.EAO_RANDOM;

            else if( order !== null && order !== 'sequential' )
                throw new Error( `${desc} has order "${order}" (expected sequential or random)!` );

            if( reactive === 'true' )
                this.reactive = true;

            else if( reactive !== null && reactive !== 'false' )
                throw new Error( `${desc} has reactive "${reactive}" (expected true or false)!` );

            if( this.reactive )
            {
                if( this.condition !== defs.EAIC_ALL_SUCCESS && this.condition !== defs.EAIC_UNTIL_SUCCESS )
                    throw new Error( `${desc}: reactive is only for all_success and until_success!` );

                if( this.accessOrder === defs.EAO_RANDOM )
                    throw new Error( `${desc}: a reactive composite can't have order="random"!` );

                // A reactive sequence checks its earlier children again every frame: they have to be conditions,
                // because checking an action again would start it over
                if( this.condition === defs.EAIC_ALL_SUCCESS )
                {
                    for( let i = 0; i < childAry.length - 1; ++i )
                    {
                        let isCondition = false;
                        for( let j = 0; j < childAry[i].children.length; ++j )
                        {
                            if( childAry[i].children[j].nodeName === 'condition' )
                                isCondition = true;
                        }

                        if( !isCondition )
                            throw new Error( `${desc}: in a reactive all_success every child but the last must be a <condition> (child ${i + 1} isn't)!` );
                    }
                }
            }
        }
    }

    // 
    //  DESC: Load a decorator's type and its attributes
    //
    loadDecorator( behaviorNode, desc )
    {
        let attr = behaviorNode.getAttribute( 'type' );
        let hasTime = behaviorNode.hasAttribute( 'time' ) || behaviorNode.hasAttribute( 'timeMax' );

        if( attr !== 'guard' && behaviorNode.hasAttribute( 'check' ) )
            throw new Error( `${desc}: check is only for a guard!` );

        if( attr === 'repeater' )
        {
            this.type = defs.EAIT_REPEATER;

            let condition = behaviorNode.getAttribute( 'condition' );
            let repeatCount = behaviorNode.getAttribute( 'repeatCount' );

            if( condition !== null && repeatCount !== null )
                throw new Error( `${desc} has both condition and repeatCount (a condition repeats until it's met, so the count would be ignored)!` );

            if( condition === 'until_success' )
                this.condition = defs.EAIC_UNTIL_SUCCESS;

            else if( condition === 'until_failure' )
                this.condition = defs.EAIC_UNTIL_FAILURE;

            else if( condition !== null )
                throw new Error( `${desc} has condition "${condition}" (expected until_success or until_failure)!` );

            else
            {
                // A repeat count of zero (the default) repeats endlessly
                this.condition = defs.EAIC_UNTIL_COUNT;

                if( repeatCount !== null )
                {
                    this.repeatCount = Number( repeatCount );
                    if( !Number.isInteger( this.repeatCount ) || this.repeatCount < 0 )
                        throw new Error( `${desc} has repeatCount "${repeatCount}" (expected a whole number, 0 = endless)!` );
                }
            }

            if( hasTime || behaviorNode.hasAttribute( 'result' ) )
                throw new Error( `${desc}: time, timeMax and result are only for a timeout or cooldown!` );

            return;
        }

        if( attr === 'inverter' )
            this.type = defs.EAIT_INVERTER;

        else if( attr === 'always_succeed' )
            this.type = defs.EAIT_ALWAYS_SUCCEED;

        else if( attr === 'always_fail' )
            this.type = defs.EAIT_ALWAYS_FAIL;

        else if( attr === 'timeout' )
            this.type = defs.EAIT_TIMEOUT;

        else if( attr === 'cooldown' )
            this.type = defs.EAIT_COOLDOWN;

        else if( attr === 'guard' )
        {
            this.type = defs.EAIT_GUARD;

            this.checkScript = behaviorNode.getAttribute( 'check' );
            if( !this.checkScript )
                throw new Error( `${desc} is missing its check (a condition script)!` );

            if( !scriptManager.has( this.checkScript ) )
                throw new Error( `${desc}: check script "${this.checkScript}" is not registered!` );
        }

        else
            throw new Error( `${desc} ${attr === null ? 'is missing its type' : `has type "${attr}"`} (expected repeater, inverter, always_succeed, always_fail, timeout, cooldown or guard)!` );

        if( behaviorNode.hasAttribute( 'condition' ) || behaviorNode.hasAttribute( 'repeatCount' ) )
            throw new Error( `${desc}: condition and repeatCount are only for a repeater!` );

        if( this.type === defs.EAIT_TIMEOUT || this.type === defs.EAIT_COOLDOWN )
        {
            this.loadTime( behaviorNode, desc );

            let result = behaviorNode.getAttribute( 'result' );
            if( result !== null && this.type !== defs.EAIT_TIMEOUT )
                throw new Error( `${desc}: result is only for a timeout!` );

            if( result === 'success' )
                this.result = defs.EAIS_SUCCESS;

            else if( result !== null && result !== 'failure' )
                throw new Error( `${desc} has result "${result}" (expected success or failure)!` );
        }
        else if( hasTime || behaviorNode.hasAttribute( 'result' ) )
        {
            throw new Error( `${desc}: time, timeMax and result are only for a timeout or cooldown!` );
        }
    }

    // 
    //  DESC: Load time (required, whole ms above 0) and timeMax (optional, whole ms, at least time)
    //
    loadTime( behaviorNode, desc )
    {
        let time = behaviorNode.getAttribute( 'time' );
        if( time === null )
            throw new Error( `${desc} is missing its time (ms)!` );

        this.time = Number( time );
        if( !Number.isInteger( this.time ) || this.time <= 0 )
            throw new Error( `${desc} has time "${time}" (expected whole ms above 0)!` );

        let timeMax = behaviorNode.getAttribute( 'timeMax' );
        if( timeMax !== null )
        {
            this.timeMax = Number( timeMax );
            if( !Number.isInteger( this.timeMax ) || this.timeMax < this.time )
                throw new Error( `${desc} has timeMax "${timeMax}" (expected whole ms, at least time)!` );
        }
    }
}
