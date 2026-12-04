
//
//  FILE NAME: scriptpreparefunc.js
//  DESC:      Class for holding script attributes
//

"use strict";

export class ScriptPrepareFunc
{
    constructor(funcName, forceUpdate = false, ai = false)
    {
        // Function Id
        this.funcName = funcName;

        // Force Update flag
        this.forceUpdate = forceUpdate;

        // Indicates this is for AI
        this.ai = ai;
    }
}