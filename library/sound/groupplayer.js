// 
//  FILE NAME: groupplayer.js
//  DESC:      Class to hold music group to play sound ids
//

"use strict";

export class GroupPlayer
{
    constructor( soundMap, playListMap )
    {
        // Map containing a group of map of sound ID's
        this.soundMap = soundMap;

        // Map containing a group of map of play list ID's
        // Do not free the sounds copied to the play list
        this.playListMap = playListMap;
    }

    //
    //  DESC: Get the sound
    //
    getSound( soundID )
    {
        if( this.playListMap )
        {
            // Check if this is a playlist sound ID
            let playLst = this.playListMap.get( soundID );
            if( playLst )
                return playLst.getSound();
        }

        let snd = this.soundMap.get( soundID );
        if( snd === undefined )
            throw new Error( `Sound ID can't be found (${soundID})!` );

        return snd;
    }

    //
    //  DESC: Get the playlist, or the sound when the ID isn't a playlist (see soundManager.getSoundOrPlayList)
    //
    getSoundOrPlayList( soundID )
    {
        if( this.playListMap )
        {
            let playLst = this.playListMap.get( soundID );
            if( playLst )
                return playLst;
        }

        return this.getSound( soundID );
    }

    //
    //  DESC: Play a sound or playlist
    //
    play( soundID, loop = false, offset = 0, resetVolume = false )
    {
        this.getSoundOrPlayList( soundID ).play( loop, offset, resetVolume );
    }

    //
    //  DESC: Pause a sound
    //
    pause( soundID )
    {
        this.getSoundOrPlayList( soundID ).pause();
    }

    //
    //  DESC: Resume a sound
    //
    resume( soundID )
    {
        this.getSoundOrPlayList( soundID ).resume();
    }

    //
    //  DESC: Stop a sound
    //
    stop( soundID )
    {
        this.getSoundOrPlayList( soundID ).stop();
    }
    
    //
    //  DESC: Set/Get the volume of a sound (a playlist: the sound it played last)
    //
    setVolume( soundID, volume )
    {
        this.getSoundOrPlayList( soundID ).setVolume( volume );
    }

    getVolume( soundID )
    {
        return this.getSoundOrPlayList( soundID ).getVolume();
    }

    //
    //  DESC: Is a sound or playlist playing?
    //
    isPlaying( soundID )
    {
        return this.getSoundOrPlayList( soundID ).isPlaying();
    }

    //
    //  DESC: Is a sound or playlist paused?
    //
    isPaused( soundID )
    {
        return this.getSoundOrPlayList( soundID ).isPaused();
    }
}