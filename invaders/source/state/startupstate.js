
//
//  FILE NAME: startupstate.js
//  DESC:      startup state class
//

"use strict";

import { GameState } from './gamestate';
import { shaderManager } from '../../../library/managers/shadermanager';
import { eventManager } from '../../../library/managers/eventmanager';
import { fontManager } from '../../../library/managers/fontmanager';
import { actionManager } from '../../../library/managers/actionmanager';
import { menuManager } from '../../../library/gui/menumanager';
import { cameraManager } from '../../../library/managers/cameramanager';
import { signalManager } from '../../../library/managers/signalmanager';
import { soundManager } from '../../../library/sound/soundmanager';
import { objectDataManager } from '../../../library/objectdatamanager/objectdatamanager';
import { strategyManager } from '../../../library/strategy/strategymanager';
import { strategyLoader } from '../../../library/strategy/strategyloader';
import { highResTimer } from '../../../library/utilities/highresolutiontimer';
import { scriptSingleton } from '../../../library/script/scriptcomponent';
import { assetHolder } from '../../../library/utilities/assetholder';
import { GenericEvent } from '../../../library/common/genericevent';
import * as genFunc from '../../../library/utilities/genfunc';
import * as level1State from './level1state';
import * as utilScripts from '../scripts/utilityscripts';
import * as menuScripts from '../scripts/menuscripts';
import * as menuDefs from '../../../library/gui/menudefs';
import * as levelScripts from '../scripts/levelscripts';
import * as playershipscripts from '../scripts/playershipscripts';
import * as wreck00scripts from '../scripts/wreck00scripts';
import * as pest00scripts from '../scripts/pest00scripts';
import * as pest01scripts from '../scripts/pest01scripts';
import * as miniboss00scripts from '../scripts/miniboss00scripts';
import * as miniboss01scripts from '../scripts/miniboss01scripts';
import * as boss00scripts from '../scripts/boss00scripts';
import * as aidata from '../scripts/aidata';
import * as wreck00aiscripts from '../scripts/wreck00aiscripts';
import * as pest00aiscripts from '../scripts/pest00aiscripts';
import * as pest01aiscripts from '../scripts/pest01aiscripts';
import * as miniboss00aiscripts from '../scripts/miniboss00aiscripts';
import * as miniboss01aiscripts from '../scripts/miniboss01aiscripts';
import * as boss00aiscripts from '../scripts/boss00aiscripts';
import * as keybindMenuScripts from '../scripts/keybindmenuscripts';
import * as settingsMenuScripts from '../scripts/settingsmenuscripts';
import { isMobile } from '../../../library/system/device';
import { platform } from '../../../library/system/platform';
import * as stateDefs from './statedefs';
import * as gameDefs from './gamedefs';

// Load data from bundle as string
import dataListTable2D from '../../data/objects/2d/objectDataList/dataListTable.json';
import strategyListTable from '../../data/objects/strategy/strageyListTable.json';
import strategyLoaderListTable from '../../data/objects/strategy/strageyLoaderListTable.json';
import soundManagerListTable from '../../data/sound/soundListTable.json';
import menuManagerListTable from '../../data/objects/2d/menu/menuListTable.json';
import fontManagerListTable from '../../data/textures/fonts/fontList.json';
import cameraListTable from 'raw-loader!../../data/objects/camera.lst';
import shaderObj from '../../data/shaders/shader.json';
import actionManagerJson from '../../data/settings/controllerMapping.json';
import menuActionJSON from '../../data/objects/2d/menu/menu_action.json';
import startUpStrategyLoader from 'raw-loader!../../data/objects/strategy/state/startup.loader';

const MIN_LOAD_TIME = 1500;
const STARTUP_ASSET_COUNT = 142,
      STARTUP_ASSET_COUNT_MOBILE = 133;
      
//
//  DESC: Show a load error on the page instead of a black screen
//
function showLoadError( error )
{
    console.error( error );
    platform.showPageMessage( `The game couldn't load: ${error.message}` );
}

export class StartUpState extends GameState
{
    constructor( gameLoopCallback )
    {
        super( gameLoopCallback );

        // Load the list tables
        cameraManager.loadFromNode( genFunc.stringLoadXML( cameraListTable ) ); // Must be loaded first
        objectDataManager.loadListTableFromObj( dataListTable2D );
        strategyManager.loadListTableFromObj( strategyListTable );
        strategyLoader.loadListTableFromObj( strategyLoaderListTable );
        soundManager.loadListTableFromObj( soundManagerListTable );
        menuManager.loadListTableFromObj( menuManagerListTable );
        // Register game-specific touch key codes for mobile before loading action mappings
        if( isMobile() )
        {
            actionManager.registerTouchKeyCode( 'TOUCH FIRE',  gameDefs.TOUCH_FIRE );
            actionManager.registerTouchKeyCode( 'TOUCH PAUSE', gameDefs.TOUCH_PAUSE );
            actionManager.registerTouchKeyCode( 'TOUCH BOOST', gameDefs.TOUCH_BOOST );
            actionManager.registerTouchKeyCode( 'TOUCH SHIELD', gameDefs.TOUCH_SHIELD );
        }
        actionManager.loadFromObj( actionManagerJson );
        menuManager.loadMenuActionFromObj( menuActionJSON );

        // Load the scripts into the scriptmanager
        utilScripts.loadScripts();
        menuScripts.loadScripts();
        levelScripts.loadScripts();
        playershipscripts.loadScripts();
        wreck00scripts.loadScripts();
        pest00scripts.loadScripts();
        pest01scripts.loadScripts();
        miniboss00scripts.loadScripts();
        miniboss01scripts.loadScripts();
        boss00scripts.loadScripts();
        aidata.loadScripts();
        wreck00aiscripts.loadScripts();
        pest00aiscripts.loadScripts();
        pest01aiscripts.loadScripts();
        miniboss00aiscripts.loadScripts();
        miniboss01aiscripts.loadScripts();
        boss00aiscripts.loadScripts();
        keybindMenuScripts.loadScripts();
        settingsMenuScripts.loadScripts();
                
        // Set the default camera
        // NOTE: Can only call this after Camera Manager has been loaded
        menuManager.setDefaultCamera();

        // Setup the script info for the global scripts so that they are recyclable
        scriptSingleton.setScriptInfo( 'screen_fade', 'ScreenFade' );
        scriptSingleton.setScriptInfo( 'delayed_execution', 'DelayedExecution' );

        // Create the internal script component so that a script can be run across states
        scriptSingleton.prepare( 'screen_fade', 0, 1, 500, stateDefs.ESE_FADE_GAME_STATE_CHANGE );

        // Preload assets for the startup screen
        this.preload();
    }

    //
    //  DESC: Do the preload
    //
    preload()
    {
        let groupAry = ['(startup)'];

        Promise.all([

            // Load the shaders, then start them faded to black ('additive' multiplies the color; the screen fade raises it)
            shaderManager.loadFromObj( shaderObj )
                .then(() => shaderManager.setAllShaderValue4fv( 'additive', [0,0,0,1] )),

            // Load the object data
            objectDataManager.loadGroup( groupAry )

        ])
        // Create and load all the actor strategies.
        .then(() => strategyLoader.loadFromXml( genFunc.stringLoadXML( startUpStrategyLoader ) ))

        // Clean up the temporary files
        .then(() =>
        {
            assetHolder.deleteGroup( groupAry );
        })

        // Last thing to do is call the preload complete function
        .then(() => this.preloadComplete() )

        // Show why instead of a black screen (ex: a load-time data check)
        .catch( (error) => showLoadError( error ) );
    }

    //
    //  DESC: Preload is complete. Start the game loop which will fade in the screen
    //
    preloadComplete()
    {
        // Prepare the strategies to run
        this.progressBar = strategyManager.get( '_startup_' ).get( 'UIProgressBar' ).get();
        this.progressBar.setProgressBarMax( isMobile() ? STARTUP_ASSET_COUNT_MOBILE : STARTUP_ASSET_COUNT );
        
        strategyManager.activateStrategy('_startup_');

        // GameMonetize requires the game to be paused and muted while an ad plays
        if( platform.isGameMonetize() )
        {
            platform.onAdPause( () =>
            {
                soundManager.setPlatformMuted( true );

                // Pause the gameplay like a focus loss: Level1State opens the pause menu only while a game
                // is being played (not during a rewarded ad, where the game is already stopped behind the fade)
                eventManager.dispatchEvent( menuDefs.EME_USER_FOCUS_LOST );
            });

            // Unmute. The player resumes from the pause menu (if the ad paused the gameplay).
            platform.onAdResume( () => soundManager.setPlatformMuted( false ) );
        }

        // CrazyGames mute setting. It takes priority over the in-game sound settings (they don't resume the audio).
        else if( platform.isCrazyGames() )
        {
            soundManager.setPlatformMuted( platform.isAudioMuted() );
            platform.onAudioMutedChange( (muted) => soundManager.setPlatformMuted( muted ) );
        }

        // YouTube Playables hooks (skipped entirely when not in its environment)
        else if( platform.isYouTubePlayables() )
        {
            // Suspend/resume all audio (also keeps it suspended when the window regains focus)
            platform.onAudioEnabledChange((isAudioEnabled) =>
            {
                soundManager.setPlatformMuted( !isAudioEnabled );
            });

            platform.onPause(() =>
            {
                // Pause like a focus loss: Level1State opens the pause menu only while a game is being played
                eventManager.dispatchEvent( menuDefs.EME_USER_FOCUS_LOST );

                //console.log('Suspend game');
            });
        
            platform.onResume(() =>
            {
                if( menuManager.initialized && menuManager.active)
                {
                    eventManager.dispatchEvent( menuDefs.EME_MENU_TOGGLE_ACTION, 'pause_tree' );
                }

                //console.log('Resume game');
            });

            // Send first frame ready now that we've started to draw.
            platform.firstFrameReady();

            // Send game ready since there isn't any other processing.
            platform.gameReady();
        }

        // Start the game loop
        requestAnimationFrame( this.callback );
    }

    //
    //  DESC: handle events
    //
    handleEvent( event )
    {
        if( event instanceof GenericEvent )
        {
            if( event.type === stateDefs.ESE_FADE_IN_COMPLETE )
            {
                if( event.arg[0] === stateDefs.ESE_FADE_GAME_STATE_CHANGE )
                    this.assetLoad();
            }
            else if( event.type === stateDefs.ESE_FADE_OUT_COMPLETE )
            {
                if( event.arg[0] === stateDefs.ESE_FADE_GAME_STATE_CHANGE )
                    this.stateChange = true;
            }
            else if( event.type === stateDefs.ESE_ASSET_LOAD_COMPLETE )
            {
                let loadTime = highResTimer.timerStop();

                // If the load was too fast, do a timeout of the difference before fading out
                if( loadTime > MIN_LOAD_TIME )
                    scriptSingleton.prepare( 'screen_fade', 1, 0, 500, stateDefs.ESE_FADE_GAME_STATE_CHANGE );
                else
                    setTimeout( () => scriptSingleton.prepare( 'screen_fade', 1, 0, 500, stateDefs.ESE_FADE_GAME_STATE_CHANGE ), MIN_LOAD_TIME - loadTime );
                
                // Disconnect to the load signal
                signalManager.clear_loadComplete();

                console.debug('StartUp State load complete!: ' + this.progressBar.totalValue);
            }
        }
    }

    //
    //  DESC: Update objects that require them
    //
    update()
    {
        super.update();

        strategyManager.update();
    }
    
    // 
    //  DESC: Transform the game objects
    //
    transform()
    {
        strategyManager.transform();
    }

    //
    //  DESC: Render of game content
    //
    render()
    {
        strategyManager.render();
    }

    //
    //  DESC: Load the assets
    //
    assetLoad()
    {
        // Set the timer to see how long the load takes
        highResTimer.timerStart();

        // Set the function to be called to update the progress bar during the download
        signalManager.connect_loadComplete( this.progressBar.incCurrentValue.bind(this.progressBar) );

        let menu_obj = '(menu)';

        if( isMobile() )
            menu_obj = '(menu_mobile)';

        let groupAry = [menu_obj];

        Promise.all([

            // Load the Sound Manager group
            soundManager.loadGroup( ['(menu)','(music)'] ),

            // Load the Object Manager group
            objectDataManager.loadGroup( groupAry ),

            // Load the fonts
            fontManager.loadFromObj( fontManagerListTable ),

            // Load the menu XMLs
            menuManager.loadGroupXML( groupAry )
        ])
        .then( () => Promise.all([

            // Create menu objects from loaded xml data
            menuManager.createFromData( groupAry ),

            // Load the state specific assets
            level1State.load()

        ]))

        // Clean up the temporary files
        .then(() =>
        {
            assetHolder.deleteGroup( groupAry );
        })

        // Time out to give it a few cycles to update the last value
        .then(() => {return new Promise(resolve => setTimeout(resolve, 500))})

        // Last thing to do is to dispatch the event that the load is complete
        .then( () => eventManager.dispatchEvent( stateDefs.ESE_ASSET_LOAD_COMPLETE ) )

        // Show why instead of a black screen (ex: a load-time data check)
        .catch( (error) => showLoadError( error ) );
    }

    //
    //  DESC: Clean up after the startup state
    //
    cleanUp()
    {
        // Only delete the strategy(s) used in this state. Don't use clear().
        strategyManager.deleteStrategy( '_startup_' );

        // Free the state assets from the video memory
        objectDataManager.freeGroup( '(startup)' );
    }
}
