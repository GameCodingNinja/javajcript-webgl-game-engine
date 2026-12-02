
// 
//  FILE NAME: channel.js
//  DESC:      Channel class: names the one sound playing for a purpose (ex: the game's "music"),
//             plus the sounds saved by name to come back to. soundManager owns the channels (see getChannel)
//

"use strict";

export class Channel
{
    constructor()
    {
        // The channel's sound (null when none)
        this.sound = null;

        // Sounds saved by name (null when none saved). Playlists register their names at load (see registerName)
        this.memoryMap = new Map;
    }

    //
    //  DESC: Add the name, so saving under it later adds nothing to the map
    //
    registerName( name )
    {
        if( !this.memoryMap.has( name ) )
            this.memoryMap.set( name, null );
    }

    //
    //  DESC: Save the channel's sound under the name
    //
    remember( name )
    {
        this.memoryMap.set( name, this.sound );
    }

    //
    //  DESC: Get the sound saved under the name (null when none) and clear the name
    //
    take( name )
    {
        let snd = this.memoryMap.get( name );
        if( snd === undefined )
            return null;

        this.memoryMap.set( name, null );
        return snd;
    }

    //
    //  DESC: Forget the saved sounds (ex: on a game restart)
    //
    clearMemory()
    {
        for( const name of this.memoryMap.keys() )
            this.memoryMap.set( name, null );
    }

    //
    //  DESC: Forget the sound, as the channel's sound and under every name (ex: its group was freed)
    //
    forget( snd )
    {
        if( this.sound === snd )
            this.sound = null;

        for( const [ name, saved ] of this.memoryMap )
        {
            if( saved === snd )
                this.memoryMap.set( name, null );
        }
    }
}
