
//
//  FILE NAME: keybindmenucripts.js
//  DESC:      scripts for keybinding
//

"use strict";

import { scriptManager } from '../../../library/script/scriptmanager';
import { actionManager } from '../../../library/managers/actionmanager';
import { GamepadEvent } from '../../../library/common/gamepadevent';
import { eventManager } from '../../../library/managers/eventmanager';
import { menuManager } from '../../../library/gui/menumanager';
import * as uiControlDefs from '../../../library/gui/uicontroldefs';
import * as gamepadevent from '../../../library/common/gamepadevent';
import * as defs from '../../../library/common/defs';
import * as menuDefs from '../../../library/gui/menudefs';

//
//  Handle init
//
export class KeyBindBtn_init
{
    constructor( control )
    {
        // Continues the init
        this.recycle( control );
    }

    // 
    //  DESC: Recycle the script
    //
    recycle( control )
    {
        this.control = control;
    }
    
    // 
    //  DESC: Execute this script object
    //
    execute()
    {
        let deviceAry = [
            this.control.findSubControlByName('keyboard'),
            this.control.findSubControlByName('mouse'),
            this.control.findSubControlByName('gamepad') ];

        for( let i = 0; i < deviceAry.length; ++i )
        {
            const [actionStr, configurable] = actionManager.getDeviceActionStr( i, this.control.name );

            if( actionStr )
                deviceAry[i].createFontString( actionStr );
            else
                deviceAry[i].createFontString( "NA" );

            if( !configurable )
                deviceAry[i].changeState( uiControlDefs.ECS_DISABLE );
        }

        return true;
    }
}

//
//  Handle execute event
//
export class KeyBindBtn_execute
{
    constructor( /*control*/ )
    {}

    // 
    //  DESC: Recycle the script
    //
    recycle()
    {
        // Nothing to do here
    }

    // 
    //  DESC: Execute this script object
    //
    execute()
    {
        // Disable all action checking so that most buttons
        // can be key mapped without being acted on
        actionManager.allowActionHandling = false;

        return true;
    }
}

//
//  Handle event
//
export class KeyBindBtn_event
{
    constructor( control, event )
    {
        // Continues the init
        this.recycle( control, event );
    }

    // 
    //  DESC: Recycle the script
    //
    recycle( control, event )
    {
        this.control = control;
        this.event = event;
    }

    // 
    //  DESC: Bind the button press
    //
    bindButtonPress( deviceId, keyCode )
    {
        this._labelStr = "keyboard";
        if( deviceId == defs.MOUSE )
            this._labelStr = "mouse";
        else if( deviceId == defs.GAMEPAD )
            this._labelStr = "gamepad";

        // Check for escape/enter to disable key mapping process
        if( !(keyCode === 'Enter' || keyCode === 'Escape') )
        {
            console.debug(`${this._labelStr} mapped: ${keyCode}`);
            let [componetIdStr, configurable, unbindActionStr] = actionManager.resetAction( deviceId, this.control.name, keyCode );

            if( configurable )
            {
                // Reset the string Id
                this._labelCrtl = this.control.findControlByName( this._labelStr );
                if( this._labelCrtl )
                {
                    this._labelCrtl.createFontString( componetIdStr );
                    this._labelCrtl.prepareSpriteScript( 'changed' );

                    // Save the key binding changes to file
                    actionManager.saveKeybinding();
                }

                // The action that had this key is now unbound: show it on its button
                if( unbindActionStr )
                {
                    for( let each of menuManager.getMenu('key_bindings_menu').getControl( "key_binding_scroll_box" ).scrollControlAry )
                    {
                        if( each.name === unbindActionStr )
                        {
                            this._labelCrtl = each.findControlByName( this._labelStr );
                            this._labelCrtl.createFontString( actionManager.getDeviceActionStr( deviceId, unbindActionStr )[0] );
                            this._labelCrtl.prepareSpriteScript( 'changed' );
                        }
                    }
                }
            }
        }

        // Re-enable action checking
        actionManager.allowActionHandling = true;

        // Dispatch a message to clear the selected control and put it back into active state
        eventManager.dispatchEvent( menuDefs.EME_MENU_REACTIVATE );
    }

    // 
    //  DESC: Execute this script object
    //
    execute()
    {
        if( !actionManager.allowAction && this.control.isSelected() )
        {
            if( this.event instanceof KeyboardEvent )
            {
                if( this.event.type === 'keyup' )
                {
                    this.bindButtonPress( defs.KEYBOARD, this.event.code );
                }
            }
            else if( this.event instanceof MouseEvent )
            {
                if( this.event.type === 'mouseup' )
                {
                    this.bindButtonPress( defs.MOUSE, this.event.button );
                }
            }
            else if( this.event instanceof GamepadEvent )
            {
                if( this.event.type === gamepadevent.GAMEPAD_BUTTON_UP )
                {
                    this.bindButtonPress( defs.GAMEPAD, this.event.buttonIndex );
                }
            }
        }

        return true;
    }
}

//
//  DESC: Script for playing the active sound
//
class Control_OnKeybindReset
{
    constructor( /*control*/ )
    {
    }

    // 
    //  DESC: Recycle the script
    //
    recycle()
    {
        // Nothing to do here
    }

    // 
    //  DESC: Handle resettings of key bind buttons
    //
    execute()
    {
        // Reset the key bindings for all controls and save
        actionManager.resetKeybinding();

        // Since the above reset all the keybinding to the default value,
        // Need to do the below to reload the data into the scroll box
        let scrollBoxCtrl = menuManager.getMenu('key_bindings_menu').getControl( "key_binding_scroll_box" );

        // Get each control and call it's init script
        for( let each of scrollBoxCtrl.scrollControlAry )
        {
            if( each.faction == "key_binding_btn" )
                each.scriptComponent.prepare( 'init', each );
        }

        eventManager.dispatchEvent( menuDefs.EME_MENU_BACK_ACTION );

        return true;
    }
}

// 
//  DESC: Load scripts
//
export function loadScripts()
{
    scriptManager.set( 'KeyBindBtn_init',
        ( control ) => { return new KeyBindBtn_init( control ); } );

    scriptManager.set( 'KeyBindBtn_execute',
        ( control ) => { return new KeyBindBtn_execute( control ); } );

    scriptManager.set( 'KeyBindBtn_event',
        ( control, event ) => { return new KeyBindBtn_event( control, event ); } );

    scriptManager.set( 'Control_OnKeybindReset',
        ( control ) => { return new Control_OnKeybindReset( control ); } );
}
