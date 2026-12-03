// 
//  FILE NAME: keycodeaction.js
//  DESC:      Class for holding key codes to test for action events
//

"use strict";

export class KeyCodeAction
{
    constructor( id )
    {
        this.idAry = [];
        this.setId( id );
    }

    //
    //  DESC: Add an id. The unbound id (-1) isn't added.
    //
    setId( id )
    {
        if( id !== -1 && id !== '---' )
            this.idAry.push( id );
    }

    //
    //  DESC: Remove an id
    //
    removeId( id )
    {
        let index = this.idAry.indexOf( id );
        if( index > -1 )
            this.idAry.splice( index, 1 );
    }

    //
    //  DESC: Check for action
    //
    wasAction( id )
    {
        return this.idAry.indexOf( id ) > -1;
    }
}
