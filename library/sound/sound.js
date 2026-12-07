
// 
//  FILE NAME: sound.js
//  DESC:      Class to hold the sound resource
//

"use strict";

import { settings } from '../utilities/settings';
import * as defs from '../common/defs';
import * as parseHelper from '../utilities/xmlparsehelper';

// The type attribute's values
const SOUND_TYPE_MAP = new Map( [['effect', defs.ESND_EFFECT], ['music', defs.ESND_MUSIC], ['dialog', defs.ESND_DIALOG]] );

export class Sound
{
    constructor( fadeAry = null )
    {
        // Sound manager's list of fading sounds
        this.fadeAry = fadeAry;

        // Fade data - driven by soundManager.update()
        this.fading = false;
        this.fadeListed = false;
        this.fadeId = 0;    // Counts the fades started, to tell whose fade is running
        this.fadeStartVolume = 0;
        this.fadeEndVolume = 0;
        this.fadeTime = 0;
        this.fadeTimer = 0;
        this.fadeEndAction = defs.ESND_FADE_NONE;

        // Paused by soundManager.pauseLoopingSounds()
        this.loopPaused = false;

        // Paused by a frozen playlist script (see PlayList.pause). While this or loopPaused is set,
        // soundManager.update() holds the fade, so it continues where it was on resume
        this.fadeHold = false;

        // Audio context
        this.context = null;
        
        // Sound buffer
        this.buffer = null;

        // The voices that play the sound: one per play that can overlap (maxVoices, default 1).
        // { source, gainNode, rate, volume, startTime, offset, loop, paused, onEnded }. The source is recreated for each play
        this.voiceAry = [];

        // Random pitch (cents up or down) and volume (fraction quieter) of each play
        this.pitchRange = 0;
        this.volumeRange = 0;
        
        // Default volume of sound
        this.defaultVolume = 1;

        // The init volume
        this.initVolume = 1;

        // Gain node for volume
        this.gainNode = null;

        // Sound type
        this.type = defs.ESND_EFFECT;

        // Play onn load
        this.playOnLoad = false;

        // Looping sound
        this.loop = false;

        // Streamed (stream="true", ex: music): played from an <audio> element the browser decodes as it plays,
        // instead of a fully decoded buffer. Its one voice's source is the element while it plays
        this.stream = false;
        this.element = null;
        this.mediaSource = null;
        this.onPlayRefused = null;
    }
    
    //
    //  DESC: Init the sound
    //
    loadFromNode( node )
    {
        let desc = `Sound (${node.getAttribute( 'id' )}, ${node.getAttribute( 'file' )})`;

        // Set the default volume if defined. The init volume starts the same but might be different
        this.defaultVolume = parseHelper.loadNumber( node, 'defaultVolume', desc, this.defaultVolume );
        this.initVolume = parseHelper.loadNumber( node, 'initVolume', desc, this.defaultVolume );

        if( !(this.defaultVolume >= 0 && this.defaultVolume <= 1) || !(this.initVolume >= 0 && this.initVolume <= 1) )
            throw new Error( `${desc}: defaultVolume and initVolume must be from 0 to 1!` );

        this.type = parseHelper.loadEnum( node, 'type', SOUND_TYPE_MAP, desc, defs.ESND_EFFECT );
        this.playOnLoad = parseHelper.loadBool( node, 'playOnLoad', desc );
        this.loop = parseHelper.loadBool( node, 'loop', desc );

        // How many plays of the sound can overlap
        let maxVoices = parseHelper.loadNumber( node, 'maxVoices', desc, 1 );
        if( !Number.isInteger( maxVoices ) || maxVoices < 1 )
            throw new Error( `${desc}: maxVoices must be a whole number of 1 or more!` );

        // Each play's pitch is random within +/- pitchRange cents (100 cents = 1 semitone)
        this.pitchRange = parseHelper.loadNumber( node, 'pitchRange', desc );
        if( this.pitchRange < 0 )
            throw new Error( `${desc}: pitchRange must be 0 or more!` );

        // Each play is quieter by a random fraction of up to volumeRange (0.15 = 85% to 100% of the volume)
        this.volumeRange = parseHelper.loadNumber( node, 'volumeRange', desc );
        if( this.volumeRange < 0 || this.volumeRange > 1 )
            throw new Error( `${desc}: volumeRange must be from 0 to 1!` );

        // An element plays one copy at the normal pitch
        this.stream = parseHelper.loadBool( node, 'stream', desc );
        if( this.stream && (maxVoices !== 1 || this.pitchRange !== 0 || this.volumeRange !== 0) )
            throw new Error( `${desc}: a streamed sound can't have maxVoices, pitchRange or volumeRange!` );

        for( let i = 0; i < maxVoices; ++i )
        {
            let voice = { source: null, gainNode: null, rate: 1, volume: 1, startTime: 0, offset: 0, loop: false, paused: false, onEnded: null };

            // Free the voice when its play ends. A stopped source ends later, when the voice
            // may already be playing again, so only its current source frees it
            voice.onEnded = ( event ) => { if( voice.source === event.target ) voice.source = null; };

            this.voiceAry.push( voice );
        }
    }
    
    //
    //  DESC: Init the sound
    //        output: the node the sound plays into (soundManager passes its category's gain)
    //
    init( context, buffer, output )
    {
        this.context = context;
        this.buffer = buffer;
        
        this.gainNode = this.context.createGain();
        this.gainNode.gain.value = this.initVolume;
        this.gainNode.connect( output );

        // Each voice plays into its own gain (its play's random volume), then the sound's gain (volume and fades)
        for( let i = 0; i < this.voiceAry.length; ++i )
        {
            this.voiceAry[i].gainNode = this.context.createGain();
            this.voiceAry[i].gainNode.connect( this.gainNode );
        }

        if( this.element )
            this.mediaSource.connect( this.voiceAry[0].gainNode );

        if( this.playOnLoad )
            this.play( this.loop );
    }

    //
    //  DESC: Init a streamed sound: an <audio> element plays the file at url (an object URL of the downloaded file)
    //        into the same gain chain as init()
    //
    initStream( context, url, output )
    {
        this.element = new Audio();
        this.element.src = url;
        this.element.onended = this.voiceAry[0].onEnded;
        this.mediaSource = context.createMediaElementSource( this.element );

        // A pause() before the play started rejects with AbortError, which is expected
        this.onPlayRefused = ( error ) => { if( error.name !== 'AbortError' ) console.warn( `Streamed sound can't play (${url}): ${error.message}` ); };

        this.init( context, null, output );
    }

    //
    //  DESC: Play or pause a streamed sound's element to match the audio context (soundManager calls it when
    //        the context starts or stops running). Suspending the context doesn't stop an element: it would keep
    //        playing silently and run ahead. A voice that's playing keeps its source, so it plays again on running
    //
    syncStream()
    {
        if( this.voiceAry[0].source !== null )
        {
            if( this.context.state === 'running' )
                this.element.play().catch( this.onPlayRefused );
            else
                this.element.pause();
        }
    }

    //
    //  DESC: Stop the voice's source (a buffer source or a streamed sound's element)
    //
    stopSource( voice )
    {
        if( this.element )
            this.element.pause();
        else
            voice.source.stop();

        voice.source = null;
    }
    
    //
    //  DESC: Play the sound on a free voice, or on the oldest one when all are busy
    //        (with one voice, playing again stops the play still going).
    //        A looping play plays alone, and any play ends a paused or looping play.
    //        resetVolume: start at the default volume (a fade-out leaves the volume at 0).
    //        By default the current volume is kept, ex: to fade in from 0 with fadeTo()
    //
    play( loop = false, offset = 0, resetVolume = false )
    {
        // Replaying the sound cancels any fade and pauseLooping()
        this.fading = false;
        this.loopPaused = false;
        this.fadeHold = false;

        let stopAll = loop;
        for( let i = 0; i < this.voiceAry.length; ++i )
        {
            if( this.voiceAry[i].paused || (this.voiceAry[i].source !== null && this.voiceAry[i].loop) )
                stopAll = true;
        }

        if( stopAll )
            this.stop();

        let voice = this.voiceAry[0];
        for( let i = 0; i < this.voiceAry.length; ++i )
        {
            if( this.voiceAry[i].source === null )
            {
                voice = this.voiceAry[i];
                break;
            }

            if( this.voiceAry[i].startTime < voice.startTime )
                voice = this.voiceAry[i];
        }

        if( voice.source !== null )
            this.stopSource( voice );

        if( resetVolume )
            this.setVolume( this.defaultVolume );

        // Pick this play's random pitch and volume (1 and 1 without pitchRange and volumeRange).
        // Picked here, not in startSource(), so a resumed play keeps them
        voice.rate = Math.pow( 2, ((Math.random() * 2 - 1) * this.pitchRange) / 1200 );
        voice.volume = 1 - (Math.random() * this.volumeRange);

        if( this.isTypeEnabled() )
            this.startSource( voice, loop, offset );
    }

    //
    //  DESC: Start a new source on the voice, at the offset (sec into the sound), for play() and resume()
    //
    startSource( voice, loop, offset )
    {
        voice.gainNode.gain.value = voice.volume;

        if( this.element )
        {
            // The element keeps its own position. It only plays while the context runs (see syncStream)
            voice.source = this.element;
            this.element.loop = loop;
            this.element.currentTime = offset;
            this.syncStream();
        }
        else
        {
            voice.source = this.context.createBufferSource();
            voice.source.buffer = this.buffer;
            voice.source.loop = loop;
            voice.source.playbackRate.value = voice.rate;
            voice.source.onended = voice.onEnded;
            voice.source.connect( voice.gainNode );
            voice.source.start( 0, offset % this.buffer.duration );
        }

        // The sound moves rate times faster than real time, so it started offset / rate ago
        voice.startTime = this.context.currentTime - (offset / voice.rate);
        voice.loop = loop;
        voice.paused = false;
    }

    //
    //  DESC: Is the sound's type enabled in the user settings?
    //
    isTypeEnabled()
    {
        return settings.user.soundEnabled && 
            ((this.type === defs.ESND_EFFECT && settings.user.soundEffectEnabled) ||
            (this.type === defs.ESND_MUSIC && settings.user.soundMusicEnabled) ||
            (this.type === defs.ESND_DIALOG && settings.user.soundDialogEnabled));
    }
    
    //
    //  DESC: Stop the sound (every voice)
    //
    stop()
    {
        // Stopping or replaying the sound cancels any fade and pauseLooping()
        this.fading = false;
        this.loopPaused = false;
        this.fadeHold = false;

        for( let i = 0; i < this.voiceAry.length; ++i )
        {
            if( this.voiceAry[i].source !== null )
                this.stopSource( this.voiceAry[i] );

            this.voiceAry[i].paused = false;
        }
    }
    
    //
    //  DESC: Pause the sound (every voice playing). A paused voice keeps its offset
    //
    pause()
    {
        // A pause by the game cancels the resume by resumeLooping() (pauseLooping() sets it after this)
        this.loopPaused = false;

        for( let i = 0; i < this.voiceAry.length; ++i )
        {
            if( this.voiceAry[i].source !== null )
            {
                if( this.element )
                    this.voiceAry[i].offset = this.element.currentTime;
                else
                    this.voiceAry[i].offset = (this.context.currentTime - this.voiceAry[i].startTime) * this.voiceAry[i].rate;

                this.voiceAry[i].paused = true;
                this.stopSource( this.voiceAry[i] );
            }
        }
    }
    
    //
    //  DESC: Resume the sound (every voice paused) from where it was paused
    //
    resume()
    {
        // A held fade continues
        this.fadeHold = false;

        if( this.isTypeEnabled() )
        {
            for( let i = 0; i < this.voiceAry.length; ++i )
            {
                if( this.voiceAry[i].paused )
                    this.startSource( this.voiceAry[i], this.voiceAry[i].loop, this.voiceAry[i].offset );
            }
        }
    }
    
    //
    //  DESC: Pause the sound if it's playing a loop, and remember it for resumeLooping()
    //        One-shot plays are left to finish
    //
    pauseLooping()
    {
        for( let i = 0; i < this.voiceAry.length; ++i )
        {
            if( this.voiceAry[i].source !== null && this.voiceAry[i].loop )
            {
                this.pause();
                this.loopPaused = true;
                return;
            }
        }
    }

    //
    //  DESC: Resume the sound if pauseLooping() paused it and it wasn't stopped or replayed since
    //
    resumeLooping()
    {
        if( this.loopPaused && this.isPaused() )
            this.resume();

        this.loopPaused = false;
    }

    //
    //  DESC: Set/get the volume (0..1)
    //
    setVolume( volume )
    {
        let cappedVolume = volume;
        
        if( this.gainNode )
        {
            if( cappedVolume < 0 )
                cappedVolume = 0;
            
            else if( cappedVolume > 1 )
                cappedVolume = 1;
                
            this.gainNode.gain.value = cappedVolume;
        }
    }
    
    getVolume()
    {
        if( this.gainNode )
            return this.gainNode.gain.value;
        
        return 0;
    }

    //
    //  DESC: Fade from the current volume to the final volume over time (ms)
    //        endAction: ESND_FADE_NONE, ESND_FADE_PAUSE or ESND_FADE_STOP when the fade finishes
    //        Replaces any fade already running on this sound. play() and stop() cancel the fade.
    //        Needs soundManager.update() to be called every frame
    //
    fadeTo( volume, time, endAction = defs.ESND_FADE_NONE )
    {
        this.fadeStartVolume = this.getVolume();
        this.fadeEndVolume = volume;
        this.fadeTime = time;
        this.fadeTimer = 0;
        this.fadeEndAction = endAction;
        this.fading = true;
        ++this.fadeId;

        if( !this.fadeListed )
        {
            this.fadeListed = true;
            this.fadeAry.push( this );
        }
    }

    //
    //  DESC: Update the fade. Returns true when the fade is finished
    //
    updateFade( elapsedTime )
    {
        this.fadeTimer += elapsedTime;

        if( this.fadeTimer < this.fadeTime )
        {
            this.setVolume( this.fadeStartVolume + ((this.fadeEndVolume - this.fadeStartVolume) * (this.fadeTimer / this.fadeTime)) );
            return false;
        }

        this.fading = false;
        this.setVolume( this.fadeEndVolume );

        if( this.fadeEndAction === defs.ESND_FADE_STOP )
            this.stop();

        // pause() only pauses the voices still playing
        else if( this.fadeEndAction === defs.ESND_FADE_PAUSE )
            this.pause();

        return true;
    }

    //
    //  DESC: Is any voice playing?
    //
    isPlaying()
    {
        for( let i = 0; i < this.voiceAry.length; ++i )
        {
            if( this.voiceAry[i].source !== null )
                return true;
        }

        return false;
    }

    //
    //  DESC: Is any voice playing a loop?
    //
    isLooping()
    {
        for( let i = 0; i < this.voiceAry.length; ++i )
        {
            if( (this.voiceAry[i].source !== null) && this.voiceAry[i].loop )
                return true;
        }

        return false;
    }

    //
    //  DESC: Is any voice paused?
    //
    isPaused()
    {
        for( let i = 0; i < this.voiceAry.length; ++i )
        {
            if( this.voiceAry[i].paused )
                return true;
        }

        return false;
    }

    //
    //  DESC: Resume if paused, play if not?
    //
    playOrResume( loop = false, resetVolume = false )
    {
        if( this.isPaused() )
            this.resume();
        else
            this.play( loop, 0, resetVolume );
    }

    //
    //  DESC: Dispose of sound resources
    //
    dispose()
    {
        this.stop();

        for( let i = 0; i < this.voiceAry.length; ++i )
        {
            if( this.voiceAry[i].gainNode )
            {
                this.voiceAry[i].gainNode.disconnect();
                this.voiceAry[i].gainNode = null;
            }
        }

        if( this.gainNode )
        {
            this.gainNode.disconnect();
        }

        // Release the stream
        if( this.element )
        {
            this.element.onended = null;
            URL.revokeObjectURL( this.element.src );
            this.element.removeAttribute( 'src' );
            this.element.load();
            this.mediaSource.disconnect();
            this.element = null;
            this.mediaSource = null;
        }
        
        this.gainNode = null;
        this.buffer = null;
        this.context = null;
    }
}

