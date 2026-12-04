
// 
//  FILE NAME: game.js
//  DESC:      Game class: init and the game loop
//

"use strict";

import { settings } from '../../../library/utilities/settings';
import { textureManager } from '../../../library/managers/texturemanager';
import { vertexBufferManager } from '../../../library/managers/vertexbuffermanager';
import { shaderManager } from '../../../library/managers/shadermanager';
import { StartUpState } from '../state/startupstate';
import { Level1State } from '../state/level1state';
import { device } from '../../../library/system/device';
import { eventManager } from '../../../library/managers/eventmanager';
import { highResTimer } from '../../../library/utilities/highresolutiontimer';
import { statCounter } from '../../../library/utilities/statcounter';
import { localStorage } from '../../../library/utilities/localstorage';
import { platform } from '../../../library/system/platform';

// Load data from bundle
import settingsObj from '../../data/settings/settings.json';
import userSettingsObj from '../../data/settings/usersettings.json';

export class Game
{
    constructor()
    {
        this.gameLoopFunc = this.gameLoop.bind(this);

        // Restart the frame timing on the next frame: the first frame and the first one after a state
        // change come after an asset load, which would count as one long frame
        this.restartTimer = true;
    }
    
    // 
    //  DESC: Init the game
    //
    init()
    {
        // Wait for the game portal SDK (CrazyGames) to init before anything else
        platform.init()
        .then(() =>
        {
            // Indicate to the game portal the start of the loading
            platform.loadingStart();

            // Load the settings
            settings.loadFromObj( settingsObj );

            // Init local storage
            localStorage.init();

            // Load the user settings. Needs to be after localStorage.init()
            settings.loadUserSettingsFromObj( userSettingsObj );

            // Enable the touch listeners
            eventManager.initTouchEventListeners();

            // Create the OpenGL context (disable antialias for pixel-art style) and set its state from the settings
            device.create('game-surface', { antialias: false });
            device.initGLState();
            
            // Create the startup state
            this.gameState = new StartUpState( this.gameLoopFunc );
        })
        .catch( (error) =>
        {
            console.error( error );

            // Show why the game didn't start instead of a blank page (the sitelock shows its own message)
            if( !platform.sitelocked )
                platform.showPageMessage( `The game couldn't start: ${error.message}` );
        });
    }
    
    // 
    //  DESC: Handle the state change
    //
    doStateChange()
    {
        if( this.gameState.doStateChange() )
        {
            this.gameState.cleanUp();
            this.restartTimer = true;
            
            // The startup state is the only one that changes state
            this.gameState = new Level1State( this.gameLoopFunc );
            
            return true;
        }
        
        return false;
    }
    
    //
    //  DESC: Poll for game events
    //
    pollEvents()
    {
        let event;

        // Handle any gamepad inputs
        eventManager.handleGamepad();

        // Handle any touch d-pad inputs
        eventManager.handleTouch();
        
        // Handle events on the queue
        while( (event = eventManager.pollEvent()) )
            this.handleEvent( event );
    }
    
    // 
    //  DESC: Handle events
    //
    handleEvent( event )
    {
        this.gameState.handleEvent( event );
    }
    
    // 
    //  DESC: Main game loop
    //
    gameLoop()
    {
        // Break out of the game loop if the 
        // state needs to do some loading
        if( this.doStateChange() )
            return;
        
        // Poll the events
        this.pollEvents();
        
        // Get our elapsed time (after a load, one frame's worth)
        if( this.restartTimer )
        {
            highResTimer.restart();
            this.restartTimer = false;
        }

        highResTimer.calcElapsedTime();
        
        // Handle the physics
        this.gameState.physics();
        
        // Update animations, Move sprites, Check for collision
        this.gameState.update();

        // Transform game objects
        this.gameState.transform();

        // Clear the back buffer
        device.clear();
        
        // Do the rendering
        this.gameState.render();
        
        // End the frame with nothing bound and the managers' bind caches cleared,
        // so the next frame starts from a known GL state
        shaderManager.unbind();
        textureManager.unbind();
        vertexBufferManager.unbind();

        // Inc the cycle
        statCounter.incCycle();

        // Continues the loop
        requestAnimationFrame( this.gameLoopFunc );
    }
}
