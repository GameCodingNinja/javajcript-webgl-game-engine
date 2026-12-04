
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
import { physicsWorldManager } from '../../../library/physics/physicsworldmanager';
import { strategyManager } from '../../../library/strategy/strategymanager';
import { strategyLoader } from '../../../library/strategy/strategyloader';
import { highResTimer } from '../../../library/utilities/highresolutiontimer';
import { scriptSingleton } from '../../../library/script/scriptcomponent';
import { assetHolder } from '../../../library/utilities/assetholder';
import { GenericEvent } from '../../../library/common/genericevent';
import { platform } from '../../../library/system/platform';
import { isMobile } from '../../../library/system/device';
import * as genFunc from '../../../library/utilities/genfunc';
import * as titleScreenState from '../state/titlescreenstate';
import * as utilScripts from '../scripts/utilityscripts';
import * as stateScripts from '../scripts/statescripts';
import * as menuScripts from '../scripts/menuscripts';
import * as levelScripts from '../scripts/levelscripts';
import * as keybindMenuScripts from '../scripts/keybindmenuscripts';
import * as settingsMenuScripts from '../scripts/settingsmenuscripts';
import * as stateDefs from './statedefs';

// Load data from bundle as string
import dataListTable2D from '../../data/objects/2d/objectDataList/dataListTable.json';
import dataListTable3D from '../../data/objects/3d/objectDataList/dataListTable.json';
import strategyListTable from '../../data/objects/strategy/strageyListTable.json';
import soundManagerListTable from '../../data/sound/soundListTable.json';
import physicsManagerListTable from '../../data/objects/2d/physics/physicsListTable.json';
import menuManagerListTable from '../../data/objects/2d/menu/menuListTable.json';
import fontManagerListTable from '../../data/textures/fonts/fontList.json';
import cameraListTable from 'raw-loader!../../data/objects/camera.lst';
import shaderObj from '../../data/shaders/shader.json';
import actionManagerJson from '../../data/settings/controllerMapping.json';
import menuActionJSON from '../../data/objects/2d/menu/menu_action.json';
import startUpStrategyLoader from 'raw-loader!../../data/objects/strategy/state/startup.loader';

const STARTUP_ASSET_COUNT = 77,
      STARTUP_ASSET_COUNT_MOBILE = 68, // The mobile menus don't load the key bindings menu
      MIN_LOAD_TIME = 1500;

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
        super( stateDefs.EGS_STARTUP, stateDefs.EGS_TITLE_SCREEN, gameLoopCallback );

        // Load the list tables
        objectDataManager.loadListTableFromObj( dataListTable2D );
        objectDataManager.loadListTableFromObj( dataListTable3D );
        strategyManager.loadListTableFromObj( strategyListTable );
        soundManager.loadListTableFromObj( soundManagerListTable );
        physicsWorldManager.loadListTableFromObj( physicsManagerListTable );
        menuManager.loadListTableFromObj( menuManagerListTable );
        cameraManager.loadFromNode( genFunc.stringLoadXML( cameraListTable ) );
        actionManager.loadFromObj( actionManagerJson );
        menuManager.loadMenuActionFromObj( menuActionJSON );

        // Load the scripts
        utilScripts.loadScripts();
        stateScripts.loadScripts();
        menuScripts.loadScripts();
        levelScripts.loadScripts();
        keybindMenuScripts.loadScripts();
        settingsMenuScripts.loadScripts();
                
        // Set the default camera
        // NOTE: Can only call this after Camera Manager has been loaded
        menuManager.setDefaultCamera();

        // Register the screen fade with the script singleton so it's recycled instead of allocated each fade.
        // The singleton runs across states; GameState.update() updates it.
        scriptSingleton.setScriptInfo( 'screen_fade', 'ScreenFade' );

        // Fade in the screen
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
            objectDataManager.loadGroup( ['(startup)'] )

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

        // CrazyGames mute setting. It takes priority over the in-game sound settings (they don't resume the audio).
        if( platform.isCrazyGames() )
        {
            soundManager.setPlatformMuted( platform.isAudioMuted() );
            platform.onAudioMutedChange( (muted) => soundManager.setPlatformMuted( muted ) );
        }

        // YouTube Playables hooks (skipped entirely when not in its environment)
        if( platform.isYouTubePlayables() )
        {
            // Suspend/resume all audio (also keeps it suspended when the window regains focus)
            platform.onAudioEnabledChange((isAudioEnabled) =>
            {
                soundManager.setPlatformMuted( !isAudioEnabled );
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

                console.log('StartUp State load complete!: ' + this.progressBar.curValue);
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

        // Mobile uses its own menu config (bigger menus, no key bindings) with the same object data
        let groupAry = [isMobile() ? '(menu_mobile)' : '(menu)'];

        Promise.all([

            // Load the Sound Manager group
            soundManager.loadGroup( ['(menu)'] ),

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
            titleScreenState.load()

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
        strategyManager.deleteStrategy( ['_startup_'] );

        // Free the state assets from the video memory
        objectDataManager.freeGroup( ['(startup)'] );
    }
}
