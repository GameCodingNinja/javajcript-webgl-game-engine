
// 
//  FILE NAME: playlist.js
//  DESC:      Play list class
//             random/sequential: each play picks one sound from the list
//             together/inOrder: each play runs the list's steps as a script (see loadStep)
//

"use strict";

import * as genFunc from '../utilities/genfunc';
import * as defs from '../common/defs';

// EPlayListType
export const EST_NULL       = 0,
             EST_RANDOM     = 1,
             EST_SEQUENTIAL = 2,
             EST_TOGETHER   = 3,
             EST_IN_ORDER   = 4;

// Script step types
const ESTEP_SOUND = 0,
      ESTEP_FADE  = 1,
      ESTEP_STOP  = 2;

// The forms of a <sound> step: a plain sound, or on a channel: a sound coming in (id), the saved sound
// coming back in (restoreTo), or the channel's sound going out (neither)
const ESOUND_PLAIN   = 0,
      ESOUND_IN      = 1,
      ESOUND_RESTORE = 2,
      ESOUND_OUT     = 3;

// A volume of "default": the sound's defaultVolume. KEEP_VOLUME: leave the volume as it is (a restoreTo line without volume)
const DEFAULT_VOLUME = -1,
      KEEP_VOLUME    = -2;

// The attributes each element can have
const PICK_SOUND_ATTR = ['id', 'group'],
      SOUND_ATTR      = ['id', 'group', 'channel', 'restoreTo', 'rememberAs', 'loop', 'reset', 'volume', 'delay', 'hold'],
      FADE_POINT_ATTR = ['delay', 'to', 'duration', 'end'],
      FADE_ATTR       = ['id', 'group', 'to', 'duration', 'end', 'delay', 'hold'],
      STOP_ATTR       = ['id', 'group', 'delay', 'hold'];

// <sound> attributes each form doesn't take
const PLAIN_NO_ATTR   = ['restoreTo', 'rememberAs'],
      IN_NO_ATTR      = ['rememberAs'],
      RESTORE_NO_ATTR = ['group', 'rememberAs'],
      OUT_NO_ATTR     = ['group', 'loop', 'reset', 'volume'];

export class PlayList
{
    constructor()
    {
        // Counter
        this.counter = 0;

        // current index
        this.current = 0;

        // playlist type - random, sequential, together or inOrder
        this.type = EST_NULL;

        // array of sounds (random/sequential)
        this.soundAry = [];

        // Script steps (together/inOrder)
        this.stepAry = [];

        // The sound manager, the playlist's id and group, and the other groups its sounds come from
        this.mgr = null;
        this.id = '';
        this.group = '';
        this.groupRefSet = new Set;

        // Script run state. While listed, soundManager.update() runs it
        this.running = false;
        this.frozen = false;
        this.listed = false;
        this.time = 0;           // ms since the play started
        this.startedCount = 0;   // together: steps started
        this.stepIndex = 0;      // inOrder: the next step to start
        this.nextTime = 0;       // inOrder: when the next step can start (before its delay), -1 = when the last sound ends
    }
    
    // 
    //  DESC: load the playlist from node
    //
    loadFromNode( node, mgr, group, filePath )
    {
        this.mgr = mgr;
        this.group = group;
        this.id = node.getAttribute( 'id' );

        let where = `${this.id}, ${group}, ${filePath}`;
        checkAttributes( node, ['id', 'playtype'], where );

        // Get the play type
        let playtype = node.getAttribute( 'playtype' );
        if( playtype !== null )
        {
            if( playtype === 'random' )
                this.type = EST_RANDOM;
            
            else if( playtype === 'sequential' )
                this.type = EST_SEQUENTIAL;

            else if( playtype === 'together' )
                this.type = EST_TOGETHER;

            else if( playtype === 'inOrder' )
                this.type = EST_IN_ORDER;

            else
                throw new Error( `Unknown playlist playtype (${playtype}, ${where})!` );
        }

        let childAry = node.children;
        if( childAry.length === 0 )
            throw new Error( `Playlist has no sounds (${where})!` );

        for( let i = 0; i < childAry.length; ++i )
        {
            if( this.isScript() )
            {
                this.stepAry.push( this.loadStep( childAry[i], where ) );
            }
            else
            {
                if( childAry[i].tagName !== 'sound' )
                    throw new Error( `A ${node.getAttribute( 'playtype' )} playlist only lists <sound> elements (<${childAry[i].tagName}>, ${where})!` );

                checkAttributes( childAry[i], PICK_SOUND_ATTR, where );
                this.soundAry.push( this.findSound( childAry[i], where ) );
            }
        }
    }

    // 
    //  DESC: Load a script step. Times are in ms. Each <sound> acts on one sound
    //        <sound id group loop reset volume delay hold> plays a sound, starting at the volume ("default" by default).
    //            reset: stop it first, so it starts from the beginning
    //        On a channel (holds one sound at a time, ex: "music"):
    //        <sound channel id group loop reset volume delay hold> plays the sound like above and makes it the channel's sound
    //        <sound channel restoreTo loop reset volume delay hold> the same with the sound saved under the restoreTo name
    //            (a paused one resumes where it was), at the volume it was left at unless volume is given. The name is cleared
    //        <sound channel rememberAs delay hold> takes the channel's sound off the channel (until another comes in),
    //            saving it under the rememberAs name first. Its <fade> points act on that sound
    //        A <sound> can hold <fade delay to duration end/> points: delay ms after the line starts, fade to the volume
    //            (0..1 or "default") over duration ms, then end (none, pause or stop; none by default)
    //        <fade id group to duration end delay hold> fades a sound that's playing
    //        <stop id group delay hold> stops a sound
    //        Nothing loops unless the step says loop="true". Steps that start at the same moment run in the order listed
    //        delay: wait before the step starts (together: from the play; inOrder: after the step before it)
    //        hold (inOrder): start the next step this long after this one, instead of when its sound ends
    //
    loadStep( node, where )
    {
        let step = {
            type: ESTEP_SOUND, form: ESOUND_PLAIN, sound: null, target: null, delay: 0, hold: -1, loop: false, reset: false,
            volume: DEFAULT_VOLUME, to: 0, duration: 0, end: defs.ESND_FADE_NONE, channel: null, rememberAs: null, restoreTo: null,
            fadeAry: [], fadeIndex: 0, fadeId: 0, startTime: 0, started: false, frozenPaused: false };

        let tag = node.tagName;
        if( tag === 'sound' )
        {
            checkAttributes( node, SOUND_ATTR, where );

            let channel = node.getAttribute( 'channel' );
            step.restoreTo = node.getAttribute( 'restoreTo' );
            step.rememberAs = node.getAttribute( 'rememberAs' );
            let hasId = (node.getAttribute( 'id' ) !== null);

            if( channel === null )
            {
                step.form = ESOUND_PLAIN;
                checkNotAttributes( node, PLAIN_NO_ATTR, 'a <sound> without a channel', where );
            }
            else if( hasId && step.restoreTo !== null )
            {
                throw new Error( `A playlist channel <sound> takes an id or a restoreTo name, not both (${where})!` );
            }
            else if( hasId )
            {
                step.form = ESOUND_IN;
                checkNotAttributes( node, IN_NO_ATTR, 'a channel <sound> with an id', where );
            }
            else if( step.restoreTo !== null )
            {
                step.form = ESOUND_RESTORE;
                checkNotAttributes( node, RESTORE_NO_ATTR, 'a channel <sound restoreTo>', where );
            }
            else
            {
                step.form = ESOUND_OUT;
                checkNotAttributes( node, OUT_NO_ATTR, 'a channel <sound> taking the channel\'s sound off (no id or restoreTo)', where );
            }

            if( step.form === ESOUND_PLAIN || step.form === ESOUND_IN )
                step.sound = this.findSound( node, where );

            // Get the channel and register its names now, so saving during the game adds nothing to the maps
            if( channel !== null )
                step.channel = this.mgr.getChannel( channel );

            if( step.rememberAs !== null )
                step.channel.registerName( step.rememberAs );

            if( step.restoreTo !== null )
                step.channel.registerName( step.restoreTo );

            step.loop = getBool( node, 'loop', false, where );
            step.reset = getBool( node, 'reset', false, where );
            step.volume = getVolume( node, 'volume', (step.form === ESOUND_RESTORE) ? KEEP_VOLUME : DEFAULT_VOLUME, where );

            for( let i = 0; i < node.children.length; ++i )
            {
                let fadeNode = node.children[i];
                if( fadeNode.tagName !== 'fade' )
                    throw new Error( `A playlist <sound> can only hold <fade> points (<${fadeNode.tagName}>, ${where})!` );

                checkAttributes( fadeNode, FADE_POINT_ATTR, where );
                step.fadeAry.push( {
                    delay: getNumber( fadeNode, 'delay', 0, 0, Infinity, where ),
                    to: getVolume( fadeNode, 'to', null, where ),
                    duration: getNumber( fadeNode, 'duration', 0, 0, Infinity, where ),
                    end: getEndAction( fadeNode, 'end', defs.ESND_FADE_NONE, where ) } );
            }

            step.fadeAry.sort( ( a, b ) => a.delay - b.delay );
        }
        else
        {
            if( node.children.length )
                throw new Error( `A playlist <${tag}> step can't hold elements (${where})!` );

            if( tag === 'fade' )
            {
                checkAttributes( node, FADE_ATTR, where );
                step.type = ESTEP_FADE;
                step.sound = this.findSound( node, where );
                step.to = getVolume( node, 'to', null, where );
                step.duration = getNumber( node, 'duration', 0, 0, Infinity, where );
                step.end = getEndAction( node, 'end', defs.ESND_FADE_NONE, where );
            }
            else if( tag === 'stop' )
            {
                checkAttributes( node, STOP_ATTR, where );
                step.type = ESTEP_STOP;
                step.sound = this.findSound( node, where );
            }
            else
            {
                throw new Error( `Unknown playlist step <${tag}> (${where})!` );
            }
        }

        step.delay = getNumber( node, 'delay', 0, 0, Infinity, where );

        if( node.getAttribute( 'hold' ) !== null && this.type !== EST_IN_ORDER )
            throw new Error( `hold only works in an inOrder playlist (${where})!` );

        step.hold = getNumber( node, 'hold', -1, 0, Infinity, where );

        return step;
    }

    // 
    //  DESC: Find the sound a playlist element names, in its group or the playlist's group.
    //        The group has to be loaded already
    //
    findSound( node, where )
    {
        let id = node.getAttribute( 'id' );
        if( !id )
            throw new Error( `Playlist <${node.tagName}> needs a sound id (${where})!` );

        let group = node.getAttribute( 'group' );
        if( group === null )
            group = this.group;

        let soundMap = this.mgr.soundMapMap.get( group );
        if( soundMap === undefined )
            throw new Error( `Playlist sound group isn't loaded. Load it before this one (${id}, ${group}, ${where})!` );

        let snd = soundMap.get( id );
        if( snd === undefined )
            throw new Error( `Playlist sound Id does not exist (${id}, ${group}, ${where})!` );

        if( group !== this.group )
            this.groupRefSet.add( group );

        return snd;
    }

    // 
    //  DESC: Does the playlist run a script (together/inOrder)?
    //
    isScript()
    {
        return (this.type === EST_TOGETHER) || (this.type === EST_IN_ORDER);
    }
    
    // 
    //  DESC: Get the sound for the playlist (random/sequential)
    //
    getSound()
    {
        if( this.isScript() )
            throw new Error( `Playlist runs a script, so it has no single sound. Use play/stop (${this.id}, ${this.group})!` );

        // Is it time to shuffle?
        if( (this.type === EST_RANDOM) && (this.counter === 0) )
            genFunc.shuffle( this.soundAry, true );

        this.current = this.counter;
        this.counter = (this.counter + 1) % this.soundAry.length;

        return this.soundAry[this.current];
    }

    // 
    //  DESC: Play the play list. A script starts over if it's running (sounds it started keep playing).
    //        The arguments are for random/sequential lists
    //
    play( loop = false, offset = 0, resetVolume = false )
    {
        if( this.isScript() )
        {
            // Let go of the sounds a frozen run paused
            if( this.frozen )
                this.resume();

            for( let i = 0; i < this.stepAry.length; ++i )
            {
                this.stepAry[i].started = false;
                this.stepAry[i].target = null;
                this.stepAry[i].fadeIndex = 0;
            }

            this.running = true;
            this.time = 0;
            this.startedCount = 0;
            this.stepIndex = 0;
            this.nextTime = 0;

            // Steps with no delay start now
            this.advance();

            if( !this.listed )
            {
                this.listed = true;
                this.mgr.playListRunAry.push( this );
            }

            return;
        }

        if( (this.type === EST_RANDOM) && (this.counter === 0) )
            genFunc.shuffle( this.soundAry, true );

        this.current = this.counter;
        this.soundAry[this.current].play( loop, offset, resetVolume );
        this.counter = (this.counter + 1) % this.soundAry.length;
    }

    // 
    //  DESC: Run the script for the time passed (ms). Returns true when it's done
    //
    update( elapsedTime )
    {
        if( !this.running )
            return true;

        if( this.frozen )
            return false;

        this.time += elapsedTime;

        return this.advance();
    }

    // 
    //  DESC: Start the steps and fade points that are due. Returns true when the script is done:
    //        every step started and no sound held (see isHeld)
    //
    advance()
    {
        let pending;

        if( this.type === EST_TOGETHER )
        {
            for( let i = 0; i < this.stepAry.length; ++i )
            {
                if( !this.stepAry[i].started && (this.time >= this.stepAry[i].delay) )
                    this.startStep( this.stepAry[i] );
            }

            pending = (this.startedCount < this.stepAry.length);
        }
        else
        {
            while( this.stepIndex < this.stepAry.length )
            {
                // Waiting for the last sound to end
                if( this.nextTime < 0 )
                {
                    // (A loop never ends: ex: a restoreTo line without loop="true" that resumed a paused loop)
                    this._target = this.stepAry[this.stepIndex - 1].target;
                    if( this._target !== null && this._target.isPlaying() && !this._target.isLooping() )
                        break;

                    this.nextTime = this.time;
                }

                this._step = this.stepAry[this.stepIndex];
                if( this.time < this.nextTime + this._step.delay )
                    break;

                this.startStep( this._step );
                ++this.stepIndex;

                // A one-shot sound played without a hold: the next step waits for it to end
                if( this._step.hold >= 0 )
                    this.nextTime = this.time + this._step.hold;

                else if( this._step.type === ESTEP_SOUND && this._step.form !== ESOUND_OUT && !this._step.loop )
                    this.nextTime = -1;

                else
                    this.nextTime = this.time;
            }

            pending = (this.stepIndex < this.stepAry.length);
        }

        // Fade points, timed from when their line started
        for( let i = 0; i < this.stepAry.length; ++i )
        {
            this._step = this.stepAry[i];
            if( this.isHeld( this._step ) )
            {
                pending = true;

                while( (this._step.fadeIndex < this._step.fadeAry.length) &&
                       (this.time - this._step.startTime >= this._step.fadeAry[this._step.fadeIndex].delay) )
                {
                    this._fade = this._step.fadeAry[this._step.fadeIndex++];
                    this._step.target.fadeTo(
                        (this._fade.to === DEFAULT_VOLUME) ? this._step.target.defaultVolume : this._fade.to,
                        this._fade.duration, this._fade.end );
                    this._step.fadeId = this._step.target.fadeId;
                }
            }
            // The playlist let go of the sound (it ended, was stopped or left the channel): its fade points don't apply anymore
            else if( this._step.started && this._step.type === ESTEP_SOUND )
            {
                this._step.fadeIndex = this._step.fadeAry.length;
            }
        }

        if( !pending )
            this.running = false;

        return !pending;
    }

    // 
    //  DESC: Is the playlist holding the step's sound? Its fade points run, and it freezes, resumes and stops
    //        with the playlist, while: a plain sound plays or is paused; a sound that came in on a channel
    //        is still the channel's sound; a sound taken off a channel has fade points left or its last fade
    //        is still running (not replaced by another fade, ex: another playlist fading it back in)
    //
    isHeld( step )
    {
        if( !step.started || step.type !== ESTEP_SOUND || step.target === null )
            return false;

        if( !step.target.isPlaying() && !step.target.isPaused() )
            return false;

        if( step.form === ESOUND_OUT )
            return (step.fadeIndex < step.fadeAry.length) || (step.target.fading && step.target.fadeId === step.fadeId);

        if( step.form !== ESOUND_PLAIN )
            return (step.channel.sound === step.target);

        return true;
    }

    // 
    //  DESC: Start a script step
    //
    startStep( step )
    {
        step.started = true;
        step.startTime = this.time;
        step.fadeIndex = 0;
        ++this.startedCount;

        if( step.type === ESTEP_SOUND )
        {
            // The sound the line acts on
            if( step.form === ESOUND_RESTORE )
            {
                step.target = step.channel.take( step.restoreTo );
            }
            else if( step.form === ESOUND_OUT )
            {
                // Take the channel's sound off the channel (its fade points act on it)
                step.target = step.channel.sound;

                if( step.rememberAs !== null )
                    step.channel.remember( step.rememberAs );

                step.channel.sound = null;

                // A sound that isn't playing (its type is turned off, or it was stopped) skips its fade points, so give it
                // the volume they would have left it at (they're sorted by delay), ex: 0, so a later restoreTo line fades it in
                if( step.target !== null && step.fadeAry.length > 0 && !step.target.isPlaying() && !step.target.isPaused() )
                {
                    this._fade = step.fadeAry[step.fadeAry.length - 1];
                    step.target.setVolume( (this._fade.to === DEFAULT_VOLUME) ? step.target.defaultVolume : this._fade.to );
                }

                return;
            }
            else
            {
                step.target = step.sound;
            }

            // Nothing saved under the restoreTo name
            if( step.target === null )
                return;

            if( step.form !== ESOUND_PLAIN )
                step.channel.sound = step.target;

            // Set even when the type is turned off, so it starts from this volume when the type is turned back on
            if( step.volume !== KEEP_VOLUME )
                step.target.setVolume( (step.volume === DEFAULT_VOLUME) ? step.target.defaultVolume : step.volume );

            // Skip a sound whose type the player turned off (fades and stops still run: a sound that
            // started before its type was turned off still needs them)
            if( !step.target.isTypeEnabled() )
                return;

            if( step.reset )
                step.target.stop();

            // A restored sound that was paused resumes where it was. One still playing (ex: still fading out
            // after the line that took it off) carries on from where it is, without the fade it had
            if( step.form === ESOUND_RESTORE && step.target.isPaused() )
                step.target.resume();
            else if( step.form === ESOUND_RESTORE && step.target.isPlaying() )
                step.target.fading = false;
            else
                step.target.play( step.loop );
        }
        else if( step.type === ESTEP_FADE )
        {
            step.sound.fadeTo( (step.to === DEFAULT_VOLUME) ? step.sound.defaultVolume : step.to, step.duration, step.end );
        }
        else
        {
            step.sound.stop();
        }
    }

    // 
    //  DESC: Stop the sound. A script stops running and stops the sounds it's holding (see isHeld)
    //
    stop()
    {
        if( this.isScript() )
        {
            this.running = false;
            this.frozen = false;

            for( let i = 0; i < this.stepAry.length; ++i )
            {
                this.stepAry[i].frozenPaused = false;
                if( this.isHeld( this.stepAry[i] ) )
                    this.stepAry[i].target.stop();
            }

            return;
        }

        this.soundAry[this.current].stop();
    }

    // 
    //  DESC: Pause the sound. A script freezes: its clock stops, and the sounds it's holding (see isHeld)
    //        that are playing pause and hold their fades (except those fading out to a pause or stop)
    //
    pause()
    {
        if( this.isScript() )
        {
            if( this.running && !this.frozen )
            {
                this.frozen = true;

                for( let i = 0; i < this.stepAry.length; ++i )
                {
                    this._step = this.stepAry[i];

                    // Not a sound already fading out to a pause or stop (ex: the game crossfading the music
                    // channel to the menu music): pausing it now would cut it instead of fading it
                    if( this.isHeld( this._step ) && this._step.target.isPlaying() &&
                        !(this._step.target.fading && (this._step.target.fadeEndAction !== defs.ESND_FADE_NONE)) )
                    {
                        this._step.target.pause();
                        this._step.target.fadeHold = true;
                        this._step.frozenPaused = true;
                    }
                }
            }

            return;
        }

        this.soundAry[this.current].pause();
    }

    // 
    //  DESC: Resume the sound. A frozen script continues, and resumes the sounds it paused
    //        (unless they were stopped or replayed since)
    //
    resume()
    {
        if( this.isScript() )
        {
            if( this.frozen )
            {
                this.frozen = false;

                for( let i = 0; i < this.stepAry.length; ++i )
                {
                    this._step = this.stepAry[i];
                    if( this._step.frozenPaused )
                    {
                        this._step.frozenPaused = false;
                        this._step.target.fadeHold = false;

                        // A sound whose type the player turned off during the pause is stopped, so the
                        // playlist lets go of it instead of holding a sound that can't resume
                        if( this._step.target.isPaused() )
                        {
                            if( this._step.target.isTypeEnabled() )
                                this._step.target.resume();
                            else
                                this._step.target.stop();
                        }
                    }
                }
            }

            return;
        }

        this.soundAry[this.current].resume();
    }

    // 
    //  DESC: Set/Get the volume of the sound last picked (random/sequential)
    //
    setVolume( volume )
    {
        this.getCurrentSound().setVolume( volume );
    }

    getVolume()
    {
        return this.getCurrentSound().getVolume();
    }

    // 
    //  DESC: Fade the sound last picked (random/sequential). See Sound.fadeTo
    //
    fadeTo( volume, time, endAction )
    {
        this.getCurrentSound().fadeTo( volume, time, endAction );
    }

    // 
    //  DESC: Is it playing? A script plays until it's done (see advance)
    //
    isPlaying()
    {
        if( this.isScript() )
            return this.running && !this.frozen;

        return this.soundAry[this.current].isPlaying();
    }

    // 
    //  DESC: Is it paused? A script is paused while frozen
    //
    isPaused()
    {
        if( this.isScript() )
            return this.frozen;

        return this.soundAry[this.current].isPaused();
    }

    // 
    //  DESC: The sound last picked (random/sequential)
    //
    getCurrentSound()
    {
        if( this.isScript() )
            throw new Error( `Playlist runs a script, so it has no single sound (${this.id}, ${this.group})!` );

        return this.soundAry[this.current];
    }
}

// 
//  DESC: Throw for an attribute the element doesn't take (ex: a misspelled one)
//
function checkAttributes( node, allowedAry, where )
{
    for( let i = 0; i < node.attributes.length; ++i )
    {
        if( !allowedAry.includes( node.attributes[i].name ) )
            throw new Error( `Playlist <${node.tagName}> doesn't take a ${node.attributes[i].name} attribute (${where})!` );
    }
}

// 
//  DESC: Throw for an attribute this form of the element doesn't take
//
function checkNotAttributes( node, notAry, what, where )
{
    for( let i = 0; i < notAry.length; ++i )
    {
        if( node.getAttribute( notAry[i] ) !== null )
            throw new Error( `Playlist ${what} doesn't take ${notAry[i]} (${where})!` );
    }
}

// 
//  DESC: Get a number attribute from min to max. def: the value when it's missing (null = required)
//
function getNumber( node, name, def, min, max, where )
{
    let attr = node.getAttribute( name );
    if( attr === null )
    {
        if( def === null )
            throw new Error( `Playlist <${node.tagName}> needs a ${name} attribute (${where})!` );

        return def;
    }

    let value = Number( attr );
    if( attr.trim() === '' || !(value >= min && value <= max) )
        throw new Error( `Playlist <${node.tagName}> ${name} must be a number ${(max === Infinity) ? `of ${min} or more` : `from ${min} to ${max}`} (${attr}, ${where})!` );

    return value;
}

// 
//  DESC: Get a volume attribute: 0 to 1, or "default" for the sound's defaultVolume
//
function getVolume( node, name, def, where )
{
    if( node.getAttribute( name ) === 'default' )
        return DEFAULT_VOLUME;

    return getNumber( node, name, def, 0, 1, where );
}

// 
//  DESC: Get a true/false attribute
//
function getBool( node, name, def, where )
{
    let attr = node.getAttribute( name );
    if( attr === null )
        return def;

    if( attr !== 'true' && attr !== 'false' )
        throw new Error( `Playlist <${node.tagName}> ${name} must be true or false (${attr}, ${where})!` );

    return (attr === 'true');
}

// 
//  DESC: Get a fade end action: none, pause or stop
//
function getEndAction( node, name, def, where )
{
    let attr = node.getAttribute( name );
    if( attr === null )
        return def;

    if( attr === 'none' )
        return defs.ESND_FADE_NONE;

    if( attr === 'pause' )
        return defs.ESND_FADE_PAUSE;

    if( attr === 'stop' )
        return defs.ESND_FADE_STOP;

    throw new Error( `Playlist <${node.tagName}> ${name} must be none, pause or stop (${attr}, ${where})!` );
}
