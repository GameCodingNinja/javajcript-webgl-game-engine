
//
//  FILE NAME: aibasenodes.js
//  DESC:      The generic behavior tree nodes: composite, decorator, wait and the condition base class.
//             aiManager registers the first three as the 'AI_Composite', 'AI_Decorator' and 'AI_Wait'
//             scripts (the default script of <composite>, <decorator> and <wait>), so any AI tree can use them.
//             Times are in ms of the AI clock (aiManager.time), which only runs while AI runs.
//

"use strict";

import { aiNode } from './ainode';
import { aiManager } from '../managers/aimanager';
import { scriptManager } from '../script/scriptmanager';
import * as defs from '../common/defs';
import * as genFunc from '../utilities/genfunc';

// Names for the debug trace (aiManager.setDebug())
var gConditionNameAry = ['', 'until_success', 'until_failure', 'all_success', 'all_failure', '', 'main', 'all', 'any'];

//
//  DESC: Pick a time between time and timeMax (just time when there's no timeMax)
//
function pickTime( time, timeMax )
{
    return (timeMax > time) ? genFunc.randomInt( time, timeMax ) : time;
}

//
//  DESC: Is a child still running? Anything but SUCCESS or FAILURE counts as running, so a leaf that
//        returns EAIS_INIT (or nothing) can't make a composite loop forever in one frame
//
function isRunning( state )
{
    return (state !== defs.EAIS_SUCCESS) && (state !== defs.EAIS_FAILURE);
}

//
//  DESC: AI composite node
//        Sequence and selector: evaluates its children one at a time, sequentially or in random order,
//        until its condition decides the result. A child that finishes hands over to the next child in
//        the same frame.
//        Reactive (reactive="true"): the children before the running one are checked again every frame,
//        and the running one is aborted when the answer changes.
//        Parallel (condition="parallel"): evaluates every child each frame (see evaluateParallel()).
//
export class AIComposite extends aiNode
{
    constructor( nodeData, headNode )
    {
        super( nodeData );

        this.head = headNode;
        this.data = headNode.data;
        this.reactive = nodeData.reactive;
        this.state = defs.EAIS_ACTIVE;

        // The order the children are evaluated in
        this.childIndexAry = [];

        // Index into childIndexAry of the child being evaluated, and whether it has started
        this.childIndex = 0;
        this.childStarted = false;

        // Parallel: each child's state (EAIS_ACTIVE until it's done) and how many have succeeded
        this.childStateAry = [];
        this.doneCount = 0;
    }

    // 
    //  DESC: Reset the node
    //
    reset()
    {
        this.state = defs.EAIS_ACTIVE;
        this.childIndex = 0;
        this.childStarted = false;
        this.doneCount = 0;

        if( this.childIndexAry.length === 0 )
        {
            for( let i = 0; i < this.nodeAry.length; ++i )
                this.childIndexAry[i] = i;
        }

        if( this.order === defs.EAO_RANDOM )
            genFunc.shuffle( this.childIndexAry );

        if( this.type === defs.EAIT_PARALLEL )
        {
            for( let i = 0; i < this.nodeAry.length; ++i )
                this.childStateAry[i] = defs.EAIS_ACTIVE;
        }
    }
    
    // 
    //  DESC: Evaluate the children
    //
    evaluate()
    {
        // Only allow processing of the children if this node's state is ACTIVE
        if( this.state === defs.EAIS_ACTIVE )
        {
            if( this.type === defs.EAIT_PARALLEL )
                this.evaluateParallel();

            else if( !this.reactive || this.childIndex === 0 || !this.recheck() )
                this.evaluateSequence();
        }

        return this.state;
    }

    // 
    //  DESC: Sequence or selector: evaluate the current child, and move on when it finishes
    //
    evaluateSequence()
    {
        for(;;)
        {
            this.childStarted = true;

            let childState = this.nodeAry[this.childIndexAry[this.childIndex]].evaluate();

            if( isRunning( childState ) )
                return;

            // Until success - OR operation for success
            if( this.condition === defs.EAIC_UNTIL_SUCCESS )
            {
                if( childState === defs.EAIS_SUCCESS )
                    this.state = defs.EAIS_SUCCESS;

                else if( childState === defs.EAIS_FAILURE )
                    this.nextChild( defs.EAIS_FAILURE );
            }
            // Until failure - OR operation for failure
            else if( this.condition === defs.EAIC_UNTIL_FAILURE )
            {
                if( childState === defs.EAIS_FAILURE )
                    this.state = defs.EAIS_SUCCESS;

                else if( childState === defs.EAIS_SUCCESS )
                    this.nextChild( defs.EAIS_FAILURE );
            }
            // Until all success - AND operation for success
            else if( this.condition === defs.EAIC_ALL_SUCCESS )
            {
                if( childState === defs.EAIS_FAILURE )
                    this.state = defs.EAIS_FAILURE;

                else if( childState === defs.EAIS_SUCCESS )
                    this.nextChild( defs.EAIS_SUCCESS );
            }
            // Until all failure - AND operation for failure
            else if( this.condition === defs.EAIC_ALL_FAILURE )
            {
                if( childState === defs.EAIS_SUCCESS )
                    this.state = defs.EAIS_FAILURE;

                else if( childState === defs.EAIS_FAILURE )
                    this.nextChild( defs.EAIS_SUCCESS );
            }

            // The next child starts in the same frame
            if( this.state !== defs.EAIS_ACTIVE )
                return;
        }
    }

    // 
    //  DESC: Move on to the next child, or end with the result when there are no more
    //
    nextChild( endState )
    {
        this.childStarted = false;

        if( ++this.childIndex >= this.nodeAry.length )
            this.state = endState;
    }

    // 
    //  DESC: Reactive: check the children before the running one again (reset, then evaluate).
    //        A sequence fails, and aborts the running child, when one of them (conditions, checked at load) fails.
    //        A selector switches to the first of them that doesn't fail, aborting the running child.
    //        Returns true when it changed what's running (this frame is handled).
    //
    recheck()
    {
        for( let i = 0; i < this.childIndex; ++i )
        {
            this.nodeAry[i].resetTree();
            let childState = this.nodeAry[i].evaluate();

            if( this.condition === defs.EAIC_ALL_SUCCESS )
            {
                if( childState === defs.EAIS_FAILURE )
                {
                    this.abortChild( this.childIndex, -1 );
                    this.state = defs.EAIS_FAILURE;
                    return true;
                }
            }
            else if( childState !== defs.EAIS_FAILURE )
            {
                this.abortChild( this.childIndex, i );

                // The children between it and the aborted one failed before: reset them, so they run
                // again when their turn comes instead of handing back their old failure
                for( let j = i + 1; j < this.childIndex; ++j )
                    this.nodeAry[j].resetTree();

                this.childIndex = i;
                this.childStarted = true;

                if( childState === defs.EAIS_SUCCESS )
                    this.state = defs.EAIS_SUCCESS;

                return true;
            }
        }

        return false;
    }

    // 
    //  DESC: Abort a running child, for a guard that failed (branch -1) or a higher branch taking over
    //
    abortChild( index, branch )
    {
        if( this.childStarted )
        {
            let child = this.nodeAry[this.childIndexAry[index]];

            if( aiManager.debugTarget !== null )
                aiManager.traceAbort( this.head, child, (branch < 0) ? 'guard failed' : `interrupted by branch ${branch}` );

            child.abortTree();
        }
    }

    // 
    //  DESC: Parallel: evaluate every child each frame, in order
    //        main: the first child decides; the others run in the background and start again when they finish.
    //        all:  succeeds when every child has succeeded, fails as soon as one fails.
    //        any:  the first child to finish decides.
    //        When it ends, the children still running are aborted.
    //
    evaluateParallel()
    {
        for( let i = 0; i < this.nodeAry.length; ++i )
        {
            // 'all': this one already succeeded
            if( this.childStateAry[i] !== defs.EAIS_ACTIVE )
                continue;

            let childState = this.nodeAry[i].evaluate();

            if( isRunning( childState ) )
                continue;

            if( this.condition === defs.EAIC_MAIN && i > 0 )
            {
                // A background child finished: start it again next frame
                this.nodeAry[i].resetTree();
            }
            else if( this.condition === defs.EAIC_ALL && childState === defs.EAIS_SUCCESS )
            {
                this.childStateAry[i] = defs.EAIS_SUCCESS;

                if( ++this.doneCount === this.nodeAry.length )
                    this.state = defs.EAIS_SUCCESS;
            }
            else
            {
                // main: the main child finished. any: the first to finish. all: one failed.
                this.childStateAry[i] = childState;
                this.state = childState;

                for( let j = 0; j < this.nodeAry.length; ++j )
                {
                    if( this.childStateAry[j] === defs.EAIS_ACTIVE )
                    {
                        if( aiManager.debugTarget !== null )
                            aiManager.traceAbort( this.head, this.nodeAry[j], 'parallel ended' );

                        this.nodeAry[j].abortTree();
                    }
                }

                return;
            }
        }
    }

    // 
    //  DESC: Call abort() on the running children only
    //
    abortRunning()
    {
        if( this.state !== defs.EAIS_ACTIVE )
            return;

        if( this.type === defs.EAIT_PARALLEL )
        {
            for( let i = 0; i < this.nodeAry.length; ++i )
            {
                if( this.childStateAry[i] === defs.EAIS_ACTIVE )
                    this.nodeAry[i].abortRunning();
            }
        }
        else if( this.childStarted )
        {
            this.nodeAry[this.childIndexAry[this.childIndex]].abortRunning();
        }
    }

    // 
    //  DESC: The running path below this node (debug only, allocates)
    //
    debugPath()
    {
        if( this.type === defs.EAIT_PARALLEL )
        {
            let pathAry = [];
            for( let i = 0; i < this.nodeAry.length; ++i )
            {
                if( this.childStateAry[i] === defs.EAIS_ACTIVE )
                    pathAry.push( this.nodeAry[i].debugPath() );
            }

            return `parallel(${gConditionNameAry[this.condition]})[ ${pathAry.join( ' | ' )} ]`;
        }

        let label = gConditionNameAry[this.condition] + (this.reactive ? ' reactive' : '');
        if( this.state !== defs.EAIS_ACTIVE || !this.childStarted )
            return label;

        return `${label} > ${this.nodeAry[this.childIndexAry[this.childIndex]].debugPath()}`;
    }
}

//
//  DESC: AI decorator node
//        Has exactly one child: changes its result, repeats it, limits its time (timeout), how often it
//        can run (cooldown) or runs it only while a condition holds (guard)
//
export class AIDecorator extends aiNode
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData );

        this.head = headNode;
        this.data = headNode.data;
        this.repeatCounter = 1;
        this.state = defs.EAIS_ACTIVE;

        // Guard: its condition node (checked every frame, not part of the tree)
        this.checkNode = null;
        this.checkScript = nodeData.checkScript;
        if( this.type === defs.EAIT_GUARD )
            this.checkNode = scriptManager.get( nodeData.checkScript )( nodeData, headNode, sprite );

        // Timeout and cooldown
        this.time = nodeData.time;
        this.timeMax = nodeData.timeMax;
        this.result = nodeData.result;
        this.startTime = -1;    // AI clock time this run started, -1 until it does
        this.duration = 0;      // Timeout: this run's time
        this.readyTime = 0;     // Cooldown: can't run again until this AI clock time. Kept across resets, cleared on respawn.

        // Repeater: the frame (aiManager.frameTime) it last restarted its child in the same frame
        this.restartFrame = -1;
    }

    // 
    //  DESC: Reset the node
    //
    reset()
    {
        this.state = defs.EAIS_ACTIVE;
        this.repeatCounter = 1;
        this.startTime = -1;

        if( this.checkNode !== null )
            this.checkNode.reset();
    }

    // 
    //  DESC: The sprite respawned: the cooldown starts over
    //
    respawn()
    {
        this.readyTime = 0;
    }
    
    // 
    //  DESC: Evaluate the child
    //
    evaluate()
    {
        // Only allow processing of the child if this node's state is ACTIVE
        if( this.state !== defs.EAIS_ACTIVE )
            return this.state;

        // Guard: the check fails, so fail, aborting the child if it's running
        if( this.type === defs.EAIT_GUARD && this.checkNode.evaluate() === defs.EAIS_FAILURE )
        {
            if( this.startTime >= 0 )
            {
                if( aiManager.debugTarget !== null )
                    aiManager.traceAbort( this.head, this.nodeAry[0], 'guard failed' );

                this.nodeAry[0].abortTree();
            }

            this.state = defs.EAIS_FAILURE;
            return this.state;
        }

        // First frame of this run
        if( this.startTime < 0 )
        {
            // Cooling down: fail without running the child
            if( this.type === defs.EAIT_COOLDOWN && aiManager.time < this.readyTime )
            {
                this.state = defs.EAIS_FAILURE;
                return this.state;
            }

            this.startTime = aiManager.time;

            if( this.type === defs.EAIT_TIMEOUT )
                this.duration = pickTime( this.time, this.timeMax );
        }

        // A repeater starts its child again in the same frame, once a frame (so a child that always
        // finishes at once can't loop forever)
        let childState;
        for(;;)
        {
            childState = this.nodeAry[0].evaluate();

            if( !isRunning( childState ) && this.type === defs.EAIT_REPEATER && this.repeat( childState ) &&
                this.restartFrame !== aiManager.frameTime )
            {
                this.restartFrame = aiManager.frameTime;
                continue;
            }

            break;
        }

        if( isRunning( childState ) )
        {
            // Out of time: abort the child and end with the result
            if( this.type === defs.EAIT_TIMEOUT && (aiManager.time - this.startTime) >= this.duration )
            {
                if( aiManager.debugTarget !== null )
                    aiManager.traceAbort( this.head, this.nodeAry[0], `timed out after ${this.duration} ms` );

                this.nodeAry[0].abortTree();
                this.state = this.result;
            }

            return this.state;
        }

        // Repeat type: already handled by repeat() above
        if( this.type === defs.EAIT_REPEATER )
        {
            return this.state;
        }
        // Invert type
        else if( this.type === defs.EAIT_INVERTER )
        {
            // If the child returns FAILURE, set this node's state to SUCCESS
            if( childState === defs.EAIS_FAILURE )
            {
                this.state = defs.EAIS_SUCCESS;
            }
            // If the child returns SUCCESS, set this node's state to FAILURE
            else if( childState === defs.EAIS_SUCCESS )
            {
                this.state = defs.EAIS_FAILURE;
            }
        }
        // Always succeed type
        else if( this.type === defs.EAIT_ALWAYS_SUCCEED )
        {
            this.state = defs.EAIS_SUCCESS;
        }
        // Always fail type
        else if( this.type === defs.EAIT_ALWAYS_FAIL )
        {
            this.state = defs.EAIS_FAILURE;
        }
        // Cooldown: the child finished, it can't run again for a while
        else if( this.type === defs.EAIT_COOLDOWN )
        {
            this.readyTime = aiManager.time + pickTime( this.time, this.timeMax );
            this.state = childState;
        }
        // Timeout: the child finished in time. Guard: the child finished while the check held.
        else
        {
            this.state = childState;
        }

        return this.state;
    }

    // 
    //  DESC: Repeater: the child finished with childState. Reset it to run again (returns true), or end with the result.
    //
    repeat( childState )
    {
        // Repeat until condition
        if( this.condition === defs.EAIC_UNTIL_COUNT )
        {
            // A repeat count of zero will repeat indefinately 
            if( (this.repeatCount > 0) && (++this.repeatCounter > this.repeatCount) )
            {
                this.state = childState;
                return false;
            }
        }
        else if( this.condition === defs.EAIC_UNTIL_SUCCESS )
        {
            if( childState === defs.EAIS_SUCCESS )
            {
                this.state = childState;
                return false;
            }
        }
        else if( this.condition === defs.EAIC_UNTIL_FAILURE )
        {
            if( childState === defs.EAIS_FAILURE )
            {
                this.state = defs.EAIS_SUCCESS;
                return false;
            }
        }

        this.nodeAry[0].resetTree();
        return true;
    }

    // 
    //  DESC: Call abort() on the child if it's running
    //
    abortRunning()
    {
        if( this.state === defs.EAIS_ACTIVE && this.startTime >= 0 )
            this.nodeAry[0].abortRunning();
    }

    // 
    //  DESC: The running path below this node (debug only, allocates)
    //
    debugPath()
    {
        let label;
        if( this.type === defs.EAIT_REPEATER )
            label = (this.condition === defs.EAIC_UNTIL_COUNT) ? `repeater(${this.repeatCount || 'endless'})` : `repeater(${gConditionNameAry[this.condition]})`;
        else if( this.type === defs.EAIT_INVERTER )
            label = 'inverter';
        else if( this.type === defs.EAIT_ALWAYS_SUCCEED )
            label = 'always_succeed';
        else if( this.type === defs.EAIT_ALWAYS_FAIL )
            label = 'always_fail';
        else if( this.type === defs.EAIT_TIMEOUT )
            label = `timeout(${this.duration})`;
        else if( this.type === defs.EAIT_GUARD )
            label = `guard(${this.checkScript})`;
        else
            label = 'cooldown';

        if( this.state !== defs.EAIS_ACTIVE || this.startTime < 0 )
            return label;

        return `${label} > ${this.nodeAry[0].debugPath()}`;
    }
}

//
//  DESC: AI wait node: running for a time (time, or a random time up to timeMax), then succeeds
//
export class AIWait extends aiNode
{
    constructor( nodeData, headNode )
    {
        super( nodeData );

        this.head = headNode;
        this.time = nodeData.time;
        this.timeMax = nodeData.timeMax;
        this.state = defs.EAIS_ACTIVE;
        this.startTime = -1;
        this.duration = 0;
    }

    // 
    //  DESC: Reset the node
    //
    reset()
    {
        this.state = defs.EAIS_ACTIVE;
        this.startTime = -1;
    }

    // 
    //  DESC: Wait
    //
    evaluate()
    {
        if( this.state === defs.EAIS_ACTIVE )
        {
            if( this.startTime < 0 )
            {
                this.startTime = aiManager.time;
                this.duration = pickTime( this.time, this.timeMax );
            }

            if( (aiManager.time - this.startTime) >= this.duration )
                this.state = defs.EAIS_SUCCESS;
        }

        return this.state;
    }

    // 
    //  DESC: The running path (debug only, allocates)
    //
    debugPath()
    {
        return `wait(${this.duration})`;
    }
}

//
//  DESC: AI condition node base class (<condition script="..."/>): a game check that answers the same frame.
//        A game condition extends it and implements check(). Its factory gets (nodeData, headNode, sprite), like a leaf.
//
export class AICondition extends aiNode
{
    constructor( nodeData, headNode, sprite )
    {
        super( nodeData );

        this.data = headNode.data;
        this.group = headNode.group;
        this.sprite = sprite;
        this.state = defs.EAIS_INIT;
    }

    // 
    //  DESC: Reset the node
    //
    reset()
    {
        this.state = defs.EAIS_INIT;
    }

    // 
    //  DESC: The check. Return true for success, false for failure.
    //
    check()
    {
        return true;
    }

    // 
    //  DESC: Answer the check
    //
    evaluate()
    {
        this.state = this.check() ? defs.EAIS_SUCCESS : defs.EAIS_FAILURE;

        return this.state;
    }
}
