
// 
//  FILE NAME: localstorage.js
//  DESC:      local storage class
//

"use strict";

import { settings } from '../utilities/settings';
import { platform } from '../system/platform';

class LocalStorage
{
    constructor()
    {
        this.buffer = {};

        // The platform storage key (game name and id), set by init()
        this.key = '';
    }

    // 
    //  DESC: Init the storage from the platform's saved data (browser localStorage, CrazyGames or YouTube)
    //        Call after platform.init(). Saved data that can't be read starts over empty (and is replaced
    //        by the next save) instead of blocking every save.
    //
    init()
    {
        this.key = `${settings.gameName}_${settings.gameId}`;
        this.buffer = {};

        try
        {
            // An empty string or null: data has never been saved
            let data = platform.loadData( this.key );
            if( data )
            {
                let buffer = JSON.parse( data );
                if( (buffer !== null) && (typeof buffer === 'object') && !Array.isArray( buffer ) )
                    this.buffer = buffer;
                else
                    console.warn( `Local storage: saved data isn't an object, starting over (${this.key})` );
            }
        }
        catch (e)
        {
            console.error( `Local storage error, starting over (${this.key}): ${e}` );
        }
    }

    // 
    //  DESC: Set the data to the storage object
    //
    set( key, value )
    {
        this.buffer[key] = value;
        this.save();
    }

    // 
    //  DESC: Get the data from the storage object
    //
    get( key )
    {
        return this.buffer[key];
    }

    // 
    //  DESC: Free the data from the storage object
    //
    free( key )
    {
        delete this.buffer[key];
        this.save();
    }

    // 
    //  DESC: Free all the data from the storage object
    //
    clear()
    {
        this.buffer = {};

        try
        {
            platform.clearData( this.key );
        }
        catch (e)
        {
            console.error( `Local storage clear error: ${e}` );
        }
    }

    // 
    //  DESC: Write the storage object to the platform's storage (it can throw, ex: storage full)
    //
    save()
    {
        try
        {
            platform.saveData( this.key, JSON.stringify(this.buffer) );
        }
        catch (e)
        {
            console.error( `Local storage save error: ${e}` );
        }
    }
}

export var localStorage = new LocalStorage;
