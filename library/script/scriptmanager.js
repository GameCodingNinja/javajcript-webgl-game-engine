
//
//  FILE NAME: scriptmanager.js
//  DESC:      Class for managing game scripts
//

"use strict";

class ScriptManager
{
    constructor()
    {
        this.scriptMap = new Map;
    }
    
    //
    //  DESC: Set the script by name
    //
    set( name, factory )
    {
        // Sanity check to make sure the script has not already been added in
        if( this.scriptMap.has( name ) )
            throw new Error( `Script name has already been added (${name}).` );
        
        this.scriptMap.set( name, factory );
    }

    //
    //  DESC: Delete the script by name
    //
    delete( name )
    {
        this.scriptMap.delete( name );
    }
    
    //
    //  DESC: Is a script by this name registered?
    //
    has( name )
    {
        return this.scriptMap.has( name );
    }
    
    //
    //  DESC: Get the script by name
    //
    get( name )
    {
        this._scriptFactory = this.scriptMap.get( name );
        
        if( this._scriptFactory === undefined )
            throw new Error( `Script name could not be found! (${name})` );
        
        return this._scriptFactory;
    }
}

export var scriptManager = new ScriptManager;
