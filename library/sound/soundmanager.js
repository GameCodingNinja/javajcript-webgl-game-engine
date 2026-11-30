
// 
//  FILE NAME: soundmanager.js
//  DESC:      Sound Manager class singleton
//

"use strict";

import { ManagerBase } from '../managers/managerbase';
import { Sound } from '../sound/sound';
import { PlayList } from '../sound/playlist';
import { GroupPlayer } from '../sound/groupplayer';
import { highResTimer } from '../utilities/highresolutiontimer';
import * as genFunc from '../utilities/genfunc';
import * as defs from '../common/defs';

// Output limiter: keeps overlapping sounds (ex: several voices of an explosion) from clipping.
// Only peaks above the threshold are turned down, so a normal mix passes through unchanged
const LIMITER_THRESHOLD = -3,     // dB
      LIMITER_KNEE      = 0,      // dB (hard knee)
      LIMITER_RATIO     = 20,     // the highest the compressor allows
      LIMITER_ATTACK    = 0.003,  // sec
      LIMITER_RELEASE   = 0.1;    // sec

class SoundManager extends ManagerBase
{
    constructor()
    {
        super();
        
        this.context = null;

        // Audio muted by the game portal (ex: CrazyGames muteAudio). Takes priority over resumeAllSounds(),
        // so regaining the window focus doesn't bring the audio back
        this.platformMuted = false;
        
        if( typeof AudioContext !== 'undefined' )
            this.context = new AudioContext();
        
        else
            throw new Error('AudioContext not supported.');

        // Output chain: each sound's gain -> its category's gain (by sound type) -> master gain -> limiter -> trim -> speakers.
        // All volumes start at 1 (100%)
        this.limiter = this.context.createDynamicsCompressor();
        this.limiter.threshold.value = LIMITER_THRESHOLD;
        this.limiter.knee.value = LIMITER_KNEE;
        this.limiter.ratio.value = LIMITER_RATIO;
        this.limiter.attack.value = LIMITER_ATTACK;
        this.limiter.release.value = LIMITER_RELEASE;

        // The compressor adds makeup gain to everything (Web Audio spec: (1 / its gain at 0 dB)^0.6, +1.7 dB here),
        // which would make the whole game louder. The trim takes it back out
        let fullRangeGainDb = LIMITER_THRESHOLD - (LIMITER_THRESHOLD / LIMITER_RATIO);
        this.limiterTrim = this.context.createGain();
        this.limiterTrim.gain.value = Math.pow( 10, (0.6 * fullRangeGainDb) / 20 );

        this.limiter.connect( this.limiterTrim );
        this.limiterTrim.connect( this.context.destination );

        this.masterGain = this.context.createGain();
        this.masterGain.connect( this.limiter );

        // Indexed by sound type (defs.ESND_EFFECT, ESND_MUSIC, ESND_DIALOG)
        this.categoryGainAry = [];
        for( let type = defs.ESND_EFFECT; type <= defs.ESND_DIALOG; ++type )
        {
            this.categoryGainAry[type] = this.context.createGain();
            this.categoryGainAry[type].connect( this.masterGain );
        }
        
        // Map containing a group of map of sound ID's
        this.soundMapMap = new Map;

        // Map containing a group of map of play list ID's
        // Do not free the sounds copied to the play list
        this.playListMapMap = new Map;

        // Sounds with a fade running (see Sound.fadeTo)
        this.fadeAry = [];
    }

    //
    //  DESC: Update the sound fades. Call once per frame
    //
    update()
    {
        for( let f = this.fadeAry.length - 1; f >= 0; --f )
        {
            this._fadeSnd = this.fadeAry[f];

            // Remove sounds whose fade finished or was canceled
            if( !this._fadeSnd.fading || this._fadeSnd.updateFade( highResTimer.elapsedTime ) )
            {
                this._fadeSnd.fadeListed = false;
                genFunc.removeAt( this.fadeAry, f );
            }
        }
    }
    
    //
    //  DESC: Load all XML's associated with this group
    //
    loadGroup( group )
    {
        if( group instanceof Array )
            return super.loadGroupAry( 'Sound', this.soundMapMap, group );
        
        return super.loadGroupAry( 'Sound', this.soundMapMap, [group] );
    }
    
    //
    //  DESC: Load sound data from an xml node
    //
    loadFromNode( group, xmlNode, filePath )
    {
        let promiseAry = [];

        // Get the group map
        this._groupMap = this.soundMapMap.get( group );
        
        // Get the node to the sound files to be loaded into a buffer
        this._loadFilesNode = xmlNode.getElementsByTagName( 'load' );
        
        // Load the buffered sounds
        for( let i = 0; i < this._loadFilesNode.length; ++i )
        {
            let id = this._loadFilesNode[i].getAttribute( 'id' );
            let filePath = this._loadFilesNode[i].getAttribute( 'file' );
            
            // Check for duplicate names
            if( this._groupMap.has(id) )
                throw new Error( `Duplicate sound group id (${id}, ${group}, ${filePath})!` );
            
            this._snd = new Sound( this.fadeAry );
            this._groupMap.set( id, this._snd );
            
            // Load from node
            this._snd.loadFromNode( this._loadFilesNode[i] );

            // Load the sound file
            promiseAry.push( 
                genFunc.downloadFile( 'binary', filePath )
                    .then(( binary ) => this.loadFromBinaryData( group, id, binary, filePath ))
                    .catch(( error ) => { console.error(error.stack); throw error; }));
        }
        
        // Get the node to the sound files
        this._playListNode = xmlNode.getElementsByTagName( 'playList' );
        if( this._playListNode.length )
        {
            // Create the group map if it doesn't already exist
            this._groupMap = this.playListMapMap.get( group );
            if( this._groupMap === undefined )
            {
                this._groupMap = new Map;
                this.playListMapMap.set( group, this._groupMap );
            }
            
            for( let i = 0; i < this._playListNode.length; ++i )
            {
                // Get the id
                this._id = this._playListNode[i].getAttribute( 'id' );
                
                // Check for duplicate names
                if( this._groupMap.has(this._id) )
                    throw new Error( `Duplicate playlist group id (${this._id}, ${group}, ${filePath})!` );
                
                // Add the playlist data to the map
                this._playLst = new PlayList;
                this._groupMap.set( this._id, this._playLst );
                
                // Load the playlist from node
                this._playLst.loadFromNode( this._playListNode[i], this.soundMapMap.get( group ), group, filePath );
            }
        }

        return Promise.all( promiseAry );
    }
    
    //
    //  DESC: Load from binary data
    //
    loadFromBinaryData( group, id, audioData, filePath )
    {
        // Get the group map
        this._groupMap = this.soundMapMap.get( group );
        
        // Get the sound
        let sound = this._groupMap.get( id );

        return this.context.decodeAudioData( audioData )
            .then(( soundBuffer ) => { sound.init( this.context, soundBuffer, this.categoryGainAry[sound.type] ); })
            .catch(( error ) => { throw new Error(`Error decoding audio data (${filePath}): ${(error && error.message) || error}`); });
    }
    
    //
    //  DESC: Free a group
    //
    freeGroup( group )
    {
        this._groupAry = group;
        if( !(group instanceof Array) )
            this._groupAry = [group];

        for( let grp = 0; grp < this._groupAry.length; ++grp )
        {
            this._group = this._groupAry[grp];
            
            // Make sure the group we are looking for exists
            if( this.listTableMap.get( this._group ) === undefined )
                throw new Error( `Sound group name can't be found (${this._group})!` );
            
            // Stop any currently playing files
            this._groupMap = this.soundMapMap.get( this._group );
            if( this._groupMap )
            {
                for( this._sound of this._groupMap.values() )
                    this._sound.dispose();
            }

            // Erase the group
            if( this.soundMapMap.has( this._group ) )
                this.soundMapMap.delete( this._group );
            
            if( this.playListMapMap.has( this._group ) )
                this.playListMapMap.delete( this._group );
        }
    }

    //
    //  DESC: Stop a group
    //
    stopGroup( group )
    {
        // Stop any currently playing files
        this._groupMap = this.soundMapMap.get( group );
        if( this._groupMap )
        {
            for( this._sound of this._groupMap.values() )
                this._sound.stop();
        }
    }

    //
    //  DESC: Pause the playing looping sounds of a group (ex: when the pause menu opens)
    //        resumeLoopingSounds() resumes only those, unless they were stopped or replayed since
    //
    pauseLoopingSounds( group )
    {
        this._groupMap = this.soundMapMap.get( group );
        if( this._groupMap )
        {
            for( this._sound of this._groupMap.values() )
                this._sound.pauseLooping();
        }
    }

    resumeLoopingSounds( group )
    {
        this._groupMap = this.soundMapMap.get( group );
        if( this._groupMap )
        {
            for( this._sound of this._groupMap.values() )
                this._sound.resumeLooping();
        }
    }

    //
    //  DESC: Create and return a group player
    //
    createGroupPlayer( group )
    {
        this._soundMap = this.soundMapMap.get( group );

        // At a minmum, a sound map group needs to exist
        if( this._soundMap === undefined )
            throw new Error( `Sound group name can't be found (${group})!` );

        return new GroupPlayer( this._soundMap, this.playListMapMap.get( group ) );
    }
    
    //
    //  DESC: Get the sound
    //
    getSound( group, soundID )
    {
        // Check if this is a playlist sound ID
        this._playLst = this.getPlayList( group, soundID );
        if( this._playLst )
            return this._playLst.getSound();

        this._groupMap = this.soundMapMap.get( group );
        if( this._groupMap === undefined )
            throw new Error( `Sound group name can't be found (${group})!` );

        this._snd = this._groupMap.get( soundID );
        if( this._snd === undefined )
            throw new Error( `Sound ID can't be found (${group}, ${soundID})!` );

        return this._snd;
    }

    //
    //  DESC: Pause all active sounds
    //
    suspendAllSounds()
    {
        if(this.context)
            this.context.suspend();
    }

    //
    //  DESC: Resume all active sounds
    //
    resumeAllSounds()
    {
        if(this.context && !this.platformMuted)
            this.context.resume();
    }

    //
    //  DESC: Mute/unmute all audio for the game portal (overrides the in-game sound settings)
    //
    setPlatformMuted( muted )
    {
        this.platformMuted = muted;

        if( muted )
            this.suspendAllSounds();
        else
            this.resumeAllSounds();
    }

    //
    //  DESC: Get the playlist
    //
    getPlayList( group, playLstID )
    {
        // Check if this is a playlist sound ID
        this._groupMap = this.playListMapMap.get( group );
        if( this._groupMap !== undefined )
            return this._groupMap.get( playLstID );
        
        return undefined;
    }
    
    //
    //  DESC: Play a sound
    //
    play( group, soundID, loop = false, offset = 0, resetVolume = false )
    {
        this.getSound( group, soundID ).play( loop, offset, resetVolume );
    }

    //
    //  DESC: Pause a sound
    //
    pause( group, soundID )
    {
        this.getSound( group, soundID ).pause();
    }

    //
    //  DESC: Resume a sound
    //
    resume( group, soundID )
    {
        this.getSound( group, soundID ).resume();
    }

    //
    //  DESC: Resume a sound
    //
    stop( group, soundID )
    {
        this.getSound( group, soundID ).stop();
    }
    
    //
    //  DESC: Set/Get the volume for music or channel
    //
    setVolume( group, soundID, volume )
    {
        this.getSound( group, soundID ).setVolume( volume );
    }

    getVolume( group, soundID )
    {
        return this.getSound( group, soundID ).getVolume();
    }

    //
    //  DESC: Set/Get the volume (0..1) of all the sounds of a type (defs.ESND_EFFECT, ESND_MUSIC, ESND_DIALOG).
    //        Multiplies each sound's own volume, so fades and default volumes keep working
    //
    setCategoryVolume( type, volume )
    {
        this.categoryGainAry[type].gain.value = genFunc.cap( volume, 0, 1 );
    }

    getCategoryVolume( type )
    {
        return this.categoryGainAry[type].gain.value;
    }

    //
    //  DESC: Set/Get the master volume (0..1) of all the sounds
    //
    setMasterVolume( volume )
    {
        this.masterGain.gain.value = genFunc.cap( volume, 0, 1 );
    }

    getMasterVolume()
    {
        return this.masterGain.gain.value;
    }

    //
    //  DESC: Fade a sound to the volume over time (ms). See Sound.fadeTo
    //
    fadeTo( group, soundID, volume, time, endAction )
    {
        this.getSound( group, soundID ).fadeTo( volume, time, endAction );
    }

    //
    //  DESC: Crossfade from one sound to another over time (ms)
    //        fromSnd fades to 0 then does fromEndAction (ESND_FADE_PAUSE by default)
    //        toSnd starts (or resumes if paused) and fades to its default volume.
    //        If toSnd is still playing (ex: fading out), it keeps playing from where it is
    //
    crossfade( fromSnd, toSnd, time, fromEndAction = defs.ESND_FADE_PAUSE, loop = true )
    {
        fromSnd.fadeTo( 0, time, fromEndAction );

        if( !toSnd.isPlaying() )
            toSnd.playOrResume( loop );

        toSnd.fadeTo( toSnd.defaultVolume, time );
    }

    //
    //  DESC: Is music or channel playing?
    //
    isPlaying( group, soundID )
    {
        return this.getSound( group, soundID ).isPlaying();
    }

    //
    //  DESC: Is music or channel paused?
    //
    isPaused( group, soundID )
    {
        return this.getSound( group, soundID ).isPaused();
    }
}

export var soundManager = new SoundManager;
