
//
//  FILE NAME: scriptcomponent.js
//  DESC:      Class for handling game scripting
//

"use strict";
import { scriptManager } from '../script/scriptmanager';
import { aiManager } from '../managers/aimanager';
import { ScriptPrepareFunc } from '../script/scriptpreparefunc';
import * as parseHelper from '../utilities/xmlparsehelper';
import * as genFunc from '../utilities/genfunc';

export class ScriptComponent
{
    constructor()
    {
        this.scriptAry = [];
        this.removeAry = [];

        // Script object map. Prepare scripts by name
        this.scriptFactoryMap = null;

        // The keys of the scripts to prepare when the object is made or reused
        this.prepareOnInitAry = [];

        // Script pool
        this.scriptRecycleMap = new Map;
    }

    // 
    //  DESC: Init the script Ids from the owner's own <scriptList> and add them to the map.
    //        Each <script> has one key attribute, the name the game prepares it by, set to the script's
    //        registered name, plus the optional prepareOnInit, forceUpdate and ai flags.
    //        Any other element in the list throws.
    //
    initScriptIds( xmlNode )
    {
        let scriptNode = xmlNode.querySelectorAll( ':scope > scriptList > *' );

        for( let i = 0; i < scriptNode.length; ++i )
        {
            let desc = `Script (<${xmlNode.nodeName}> script ${i + 1})`;
            let key = null;

            if( scriptNode[i].nodeName !== 'script' )
                throw new Error( `${desc}: <scriptList> takes only <script> elements, not <${scriptNode[i].nodeName}>!` );

            for( let j = 0; j < scriptNode[i].attributes.length; ++j )
            {
                let attr = scriptNode[i].attributes[j];
                if( attr.name !== 'prepareOnInit' && attr.name !== 'forceUpdate' && attr.name !== 'ai' )
                {
                    if( key !== null )
                        throw new Error( `${desc}: has two script keys (${key.name}, ${attr.name})!` );

                    key = attr;
                }
            }

            if( key === null )
                throw new Error( `${desc}: needs a script key, like <script hit="Script_Name"/>!` );

            this.setScriptInfo(
                key.name,
                key.value,
                parseHelper.loadBool( scriptNode[i], 'prepareOnInit', desc ),
                parseHelper.loadBool( scriptNode[i], 'forceUpdate', desc ),
                parseHelper.loadBool( scriptNode[i], 'ai', desc ) );
        }
    }

    // 
    //  DESC: Set script info to the map. A key that's already set keeps its script.
    //
    setScriptInfo( key, funcName, prepareOnInit = false, forceUpdate = false, ai = false )
    {
        if( this.scriptFactoryMap === null )
            this.scriptFactoryMap = new Map;

        if( !this.scriptFactoryMap.has(key) )
        {
            // This allocates the script info to the map
            this.scriptFactoryMap.set( key, new ScriptPrepareFunc(funcName, prepareOnInit, forceUpdate, ai) );

            if( prepareOnInit )
                this.prepareOnInitAry.push( key );
        }
    }

    // 
    //  DESC: Recycle all the active scripts
    //
    recycleActiveScripts()
    {
        if( this.scriptAry.length )
        {
            for( let i = 0; i < this.scriptAry.length; i++ )
                this.setScriptToRecycle(this.scriptAry[i]);

            this.scriptAry.length = 0;
        }
    }

    // 
    //  DESC: Prepare a script to run by its key, passing up to 5 arguments to the script
    //        (a recycled one gets them in its recycle()). Returns the script, or null when the key isn't set.
    //
    //  NOTE: A script can prepare another script while it runs (forceUpdate runs it right away),
    //        so this function only uses locals.
    //
    prepare( name, a0, a1, a2, a3, a4 )
    {
        if( arguments.length > 6 )
            throw new Error( `Script prepare takes a script name and up to 5 arguments, not ${arguments.length - 1} (${name})!` );

        if( this.scriptFactoryMap === null )
            return null;

        let scriptPrepareFunc = this.scriptFactoryMap.get( name );
        if( scriptPrepareFunc === undefined )
            return null;

        // See if this script was recycled
        let activeScript = this.getScriptFromRecycle( scriptPrepareFunc.funcName );
        if( activeScript )
        {
            activeScript.recycle( a0, a1, a2, a3, a4 );
        }
        // Create one if none is in recycle
        else
        {
            if( scriptPrepareFunc.ai )
                activeScript = aiManager.get( scriptPrepareFunc.funcName, a0 );
            else
                activeScript = scriptManager.get( scriptPrepareFunc.funcName )( a0, a1, a2, a3, a4 );

            activeScript.name = scriptPrepareFunc.funcName;
        }

        // A forceUpdate script runs once right away and is recycled if that finished it
        if( scriptPrepareFunc.forceUpdate && activeScript.execute() )
            this.setScriptToRecycle( activeScript );
        else
            this.scriptAry.push( activeScript );

        return activeScript;
    }

    // 
    //  DESC: Prepare the scripts flagged prepareOnInit for the object
    //
    prepareOnInit( object )
    {
        for( let i = 0; i < this.prepareOnInitAry.length; ++i )
            this.prepare( this.prepareOnInitAry[i], object );
    }

    // 
    //  DESC: Update the script
    //
    update()
    {
        // Call the active scripts
        for( let i = this.scriptAry.length - 1; i > -1; --i )
        {
            // If the script is finished, recycle it
            if( this.scriptAry[i].execute() )
            {
                this.setScriptToRecycle(this.scriptAry[i]);
                genFunc.removeAt( this.scriptAry, i );
            }
        }

        if( this.removeAry.length )
        {
            for( let i = 0; i < this.removeAry.length; i++ )
            {
                for( let j = 0; j < this.scriptAry.length; j++ )
                {
                    // Recycle the removed script
                    if( this.scriptAry[j].name === this.removeAry[i] )
                    {
                        this.setScriptToRecycle(this.scriptAry[j]);
                        genFunc.removeAt( this.scriptAry, j );
                        break;
                    }
                }
            }

            this.removeAry.length = 0;
        }
    }

    // 
    //  DESC: Remove a running script by its registered name (at the end of the next update)
    //
    remove( name )
    {
        this.removeAry.push( name );
    }
    
    // 
    //  DESC: Is this component active?
    //
    isActive()
    {
        return (this.scriptAry.length > 0);
    }

    // 
    //  DESC: Add a script to recycle
    //
    setScriptToRecycle(script)
    {
        let recycleAry = this.scriptRecycleMap.get(script.name);

        if( recycleAry === undefined )
            this.scriptRecycleMap.set(script.name, [script]);
        else
            recycleAry.push(script);
    }

    // 
    //  DESC: Get a script from recycle
    //
    getScriptFromRecycle(key)
    {
        let recycleAry = this.scriptRecycleMap.get(key);

        if( recycleAry === undefined || recycleAry.length === 0 )
            return null;

        return recycleAry.pop();
    }
}

export var scriptSingleton = new ScriptComponent;
