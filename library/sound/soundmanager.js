
// 
//  FILE NAME: soundmanager.js
//  DESC:      Sound Manager class singleton
//

"use strict";

import { ManagerBase } from '../managers/managerbase';
import { Sound } from '../sound/sound';
import { PlayList } from '../sound/playlist';
import { GroupPlayer } from '../sound/groupplayer';
import { Channel } from '../sound/channel';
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

        // Playlist scripts running (together/inOrder, see PlayList.play)
        this.playListRunAry = [];

        // Channels by name (see Channel): each holds one sound at a time and swaps by crossfading (ex: the game's "music"),
        // plus the sounds saved by name to come back to. See getChannel and playOnChannel
        this.channelMap = new Map;

        // Streamed sounds (see Sound.initStream). Their elements play only while the context runs, so they
        // stop with it (window focus lost, platform mute) and start when it starts (the first input after load)
        this.streamAry = [];
        this.context.onstatechange = () =>
        {
            for( let i = 0; i < this.streamAry.length; ++i )
                this.streamAry[i].syncStream();
        };
    }

    //
    //  DESC: Update the playlist scripts and the sound fades. Call once per frame
    //
    update()
    {
        // Playlists first, so a fade a step starts this frame begins now
        for( let p = this.playListRunAry.length - 1; p >= 0; --p )
        {
            this._runLst = this.playListRunAry[p];

            // Remove playlists that are done or were stopped
            if( this._runLst.update( highResTimer.elapsedTime ) )
            {
                this._runLst.listed = false;
                genFunc.removeAt( this.playListRunAry, p );
            }
        }

        for( let f = this.fadeAry.length - 1; f >= 0; --f )
        {
            this._fadeSnd = this.fadeAry[f];

            // Remove sounds whose fade finished or was canceled
            if( !this._fadeSnd.fading )
            {
                this._fadeSnd.fadeListed = false;
                genFunc.removeAt( this.fadeAry, f );
            }
            // A sound paused by the pause menu or a frozen playlist holds its fade
            else if( !this._fadeSnd.loopPaused && !this._fadeSnd.fadeHold && this._fadeSnd.updateFade( highResTimer.elapsedTime ) )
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

            // A streamed sound keeps the whole downloaded file (compressed) and its element decodes it as it plays
            if( this._snd.stream )
            {
                let snd = this._snd;
                this.streamAry.push( snd );

                promiseAry.push(
                    genFunc.downloadFile( 'binary', filePath )
                        .then(( binary ) => snd.initStream( this.context, URL.createObjectURL( new Blob( [binary] ) ), this.categoryGainAry[snd.type] ))
                        .catch(( error ) => { console.error(error.stack); throw error; }));

                continue;
            }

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
                this._playLst.loadFromNode( this._playListNode[i], this, group, filePath );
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

            // A playlist in another group can't be left with this group's freed sounds
            for( const [ plGroup, plMap ] of this.playListMapMap )
            {
                if( plGroup !== this._group )
                {
                    for( const playLst of plMap.values() )
                    {
                        if( playLst.groupRefSet.has( this._group ) )
                            throw new Error( `Can't free a sound group a playlist in another group uses (${this._group}, ${playLst.id}, ${plGroup})!` );
                    }
                }
            }

            // Stop the group's playlists and take them off the run list
            for( let p = this.playListRunAry.length - 1; p >= 0; --p )
            {
                if( this.playListRunAry[p].group === this._group )
                {
                    this.playListRunAry[p].stop();
                    this.playListRunAry[p].listed = false;
                    genFunc.removeAt( this.playListRunAry, p );
                }
            }
            
            // Stop any currently playing files
            this._groupMap = this.soundMapMap.get( this._group );
            if( this._groupMap )
            {
                for( this._sound of this._groupMap.values() )
                {
                    // Forget the freed sound in every channel
                    for( const channel of this.channelMap.values() )
                        channel.forget( this._sound );

                    if( this._sound.stream )
                        genFunc.removeAt( this.streamAry, this.streamAry.indexOf( this._sound ) );

                    this._sound.dispose();
                }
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
        // Stop the group's running playlists (and the sounds they started, in any group)
        for( let p = 0; p < this.playListRunAry.length; ++p )
        {
            if( this.playListRunAry[p].group === group )
                this.playListRunAry[p].stop();
        }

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
    //        resumeLoopingSounds() resumes only those, unless they were stopped or replayed since.
    //        The group's running playlists freeze too (see PlayList.pause) and continue on resume.
    //        Their fades, and the fades of the paused sounds, hold until then
    //
    pauseLoopingSounds( group )
    {
        // Playlists first: the sounds they pause aren't playing, so pauseLooping() leaves them to the playlist
        for( let p = 0; p < this.playListRunAry.length; ++p )
        {
            if( this.playListRunAry[p].group === group )
                this.playListRunAry[p].pause();
        }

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

        for( let p = 0; p < this.playListRunAry.length; ++p )
        {
            if( this.playListRunAry[p].group === group )
                this.playListRunAry[p].resume();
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
    //  DESC: Get the playlist, or the sound when the ID isn't a playlist. play, stop, pause, resume,
    //        isPlaying and isPaused go to a playlist itself: a script runs, and a random/sequential
    //        list's stop/pause/resume/isPlaying/isPaused act on the sound it played last
    //
    getSoundOrPlayList( group, soundID )
    {
        this._playLst = this.getPlayList( group, soundID );
        if( this._playLst )
            return this._playLst;

        return this.getSound( group, soundID );
    }

    //
    //  DESC: Play a sound or playlist
    //
    play( group, soundID, loop = false, offset = 0, resetVolume = false )
    {
        this.getSoundOrPlayList( group, soundID ).play( loop, offset, resetVolume );
    }

    //
    //  DESC: Pause a sound
    //
    pause( group, soundID )
    {
        this.getSoundOrPlayList( group, soundID ).pause();
    }

    //
    //  DESC: Resume a sound
    //
    resume( group, soundID )
    {
        this.getSoundOrPlayList( group, soundID ).resume();
    }

    //
    //  DESC: Stop a sound
    //
    stop( group, soundID )
    {
        this.getSoundOrPlayList( group, soundID ).stop();
    }
    
    //
    //  DESC: Set/Get the volume of a sound (a playlist: the sound it played last)
    //
    setVolume( group, soundID, volume )
    {
        this.getSoundOrPlayList( group, soundID ).setVolume( volume );
    }

    getVolume( group, soundID )
    {
        return this.getSoundOrPlayList( group, soundID ).getVolume();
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
    //  DESC: Fade a sound to the volume over time (ms) (a playlist: the sound it played last). See Sound.fadeTo
    //
    fadeTo( group, soundID, volume, time, endAction )
    {
        this.getSoundOrPlayList( group, soundID ).fadeTo( volume, time, endAction );
    }

    //
    //  DESC: Crossfade from one sound to another over time (ms)
    //        fromSnd fades to 0 then does fromEndAction (ESND_FADE_STOP by default, ESND_FADE_PAUSE to resume it later)
    //        toSnd starts (or resumes if paused) and fades to its default volume.
    //        If toSnd is still playing (ex: fading out), it keeps playing from where it is.
    //        Either can be null (ex: an empty channel): the other just fades out or in
    //
    crossfade( fromSnd, toSnd, time, fromEndAction = defs.ESND_FADE_STOP, loop = true )
    {
        if( fromSnd !== null )
            fromSnd.fadeTo( 0, time, fromEndAction );

        if( toSnd !== null )
        {
            if( !toSnd.isPlaying() )
                toSnd.playOrResume( loop );

            toSnd.fadeTo( toSnd.defaultVolume, time );
        }
    }

    //
    //  DESC: Get the channel by name, adding it the first time
    //
    getChannel( channel )
    {
        this._channel = this.channelMap.get( channel );
        if( this._channel === undefined )
        {
            this._channel = new Channel;
            this.channelMap.set( channel, this._channel );
        }

        return this._channel;
    }

    //
    //  DESC: Make the sound the channel's sound, crossfading from the one it has over time (ms).
    //        That one fades to 0 then does fromEndAction (ESND_FADE_STOP by default, ESND_FADE_PAUSE so it can be
    //        resumed later, ex: by a playlist restoreTo line). reset: start the sound from the beginning.
    //        When the sound's type is turned off, it only becomes the channel's sound (nothing plays or fades)
    //
    playOnChannel( channel, snd, time = 0, fromEndAction = defs.ESND_FADE_STOP, loop = true, reset = false )
    {
        this._channel = this.getChannel( channel );

        // Type turned off: only make it the channel's sound, so it's the one that plays when the type is turned back on.
        // The old sound gets the volume its fade-out would have left (0), so it fades in when it comes back
        if( !snd.isTypeEnabled() )
        {
            if( this._channel.sound !== null && this._channel.sound !== snd )
                this._channel.sound.setVolume( 0 );

            this._channel.sound = snd;
            return;
        }

        if( reset )
            snd.stop();

        if( this._channel.sound !== null && this._channel.sound !== snd )
        {
            this.crossfade( this._channel.sound, snd, time, fromEndAction, loop );
        }
        else
        {
            if( !snd.isPlaying() )
                snd.playOrResume( loop );

            snd.fadeTo( snd.defaultVolume, time );
        }

        this._channel.sound = snd;
    }

    //
    //  DESC: Get/Set the channel's sound (null when none). Set it when the game plays the sound itself
    //
    getChannelSound( channel )
    {
        this._channel = this.channelMap.get( channel );
        if( this._channel === undefined )
            return null;

        return this._channel.sound;
    }

    setChannelSound( channel, snd )
    {
        this.getChannel( channel ).sound = snd;
    }

    //
    //  DESC: Forget the sounds saved in the channel, or in every channel when none is given (ex: on a game restart)
    //
    clearChannelMemory( channel = null )
    {
        for( const [ name, chan ] of this.channelMap )
        {
            if( channel === null || channel === name )
                chan.clearMemory();
        }
    }

    //
    //  DESC: Is a sound or playlist playing?
    //
    isPlaying( group, soundID )
    {
        return this.getSoundOrPlayList( group, soundID ).isPlaying();
    }

    //
    //  DESC: Is a sound or playlist paused?
    //
    isPaused( group, soundID )
    {
        return this.getSoundOrPlayList( group, soundID ).isPaused();
    }
}

export var soundManager = new SoundManager;
