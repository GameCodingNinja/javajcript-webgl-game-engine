// 
//  FILE NAME: menu.js
//  DESC:      Class for user interface menu
//

"use strict";
import { GameObject } from '../common/gameobject';
import { ScrollParam } from './scrollparam';
import { settings } from '../utilities/settings';
import { Sprite } from '../sprite/sprite';
import { eventManager } from '../managers/eventmanager';
import { UIControlNavNode } from '../gui/uicontrolnavnode';
import { objectDataManager } from '../objectdatamanager/objectdatamanager';
import { GenericEvent } from '../common/genericevent';
import * as UIControlFactory from './uicontrolfactory';
import * as parseHelper from '../utilities/xmlparsehelper';
import * as uiControlDefs from '../gui/uicontroldefs';
import * as menuDefs from '../gui/menudefs';
import * as defs from '../common/defs';

export class Menu extends GameObject
{
    constructor( name, group, filePath )
    {
        super();
        
        // This menu's name
        this.name = name;
        
        // Group name
        this.group = group;
        
        // File path
        this.filePath = filePath;
        
        // Array of menu static sprites
        this.spriteAry = [];

        // Array list of static controls
        this.staticControlAry = [];

        // Array list of mouse only controls
        this.mouseOnlyControlAry = [];

        // Array list of controls
        this.controlAry = [];

        // Array list of navigation nodes
        this.controlNodeAry = [];

        // Map container of controls for easy name access
        this.controlMap = new Map;

        // Current active node
        this.activeNode = null;

        // menu state
        this.state = menuDefs.EMS_INACTIVE;

        // Dynamic offset
        this.dynamicOffset = null;

        // Scrolling parameters
        this.scrollParam = new ScrollParam;
        
        // menu alpha value
        this.alpha = 0;
        
        // The menu needs to default hidden
        this.setVisible(false);

        // The menu type
        this.type = menuDefs.EMT_NON_MODAL;
    }
    
    // 
    //  DESC: Load the menu info from file
    //
    loadFromNode( node )
    {
        // Get the type of object
        let attr = node.getAttribute( 'type' );
        if( attr )
        {
            if( attr === 'modal' )
                this.type = menuDefs.EMT_MODAL;
            else
                console.warn( `Unknown menu type: "${attr}" in menu "${this.name}"` );
        }

        // Init the script Ids
        this.initScriptIds( node );
        
        // Load the scroll data from node. Only the menu's own, not one from its controls.
        this.scrollParam.loadFromNode( node.querySelector( ':scope > scroll' ), this.name );

        // Get the static sprites. Only the menu's own nodes (direct children), not those of its controls.
        let listNode = node.querySelector( ':scope > spriteList' );
        if( listNode )
        {
            let spriteNode = listNode.children;
            
            for( let i = 0; i < spriteNode.length; ++i )
                this.loadStaticSpriteFromNode( spriteNode[i] );
        }

        // Get the static menu controls node
        listNode = node.querySelector( ':scope > staticMenuControls' );
        if( listNode )
        {
            let controlNode = listNode.children;
            
            for( let i = 0; i < controlNode.length; ++i )
                this.loadStaticControlFromNode( controlNode[i] );
        }

        // Get the mouse only menu controls node
        listNode = node.querySelector( ':scope > mouseOnlyControls' );
        if( listNode )
        {
            let controlNode = listNode.children;
            
            for( let i = 0; i < controlNode.length; ++i )
                this.loadMouseOnlyControlFromNode( controlNode[i] );
        }

        // Get the menu controls
        listNode = node.querySelector( ':scope > menuControls' );
        if( listNode )
        {
            let controlNode = listNode.children;
            
            // map to help setup the node pointers
            let navNodeMap = new Map;

            // Load the controls
            for( let i = 0; i < controlNode.length; ++i )
                this.loadControlFromNode( controlNode[i], navNodeMap );

            // Map the controls to their respective nodes
            for( let i = 0; i < controlNode.length; ++i )
                this.findNodes( controlNode[i], i, navNodeMap );
        }
    }
    
    // 
    //  DESC: Init the script Ids and add them to the map
    //        This function loads the attribute info regardless of what it is
    //
    initScriptIds( node )
    {
        // Check for scripting. Only the menu's own, not one from its controls.
        this.scriptComponent.initScriptIds( node );
    }
    
    // 
    //  DESC: Load a static sprite from an XML node
    //
    loadStaticSpriteFromNode( node )
    {
        // Get the type of object
        let objectName = node.getAttribute( 'objectName' );

        // Allocate the static sprite and add it to the array
        let sprite = new Sprite( objectDataManager.getData( this.group, objectName ) );
        this.spriteAry.push( sprite );

        // Load the transform data
        sprite.load( node );
    }

    // 
    //  DESC: Load static controls from an XML node
    //
    loadStaticControlFromNode( node )
    {
        // New up the control with its respective control type
        let control = UIControlFactory.create( node, this.group );
        this.staticControlAry.push( control );

        // Does this control have a name then add it to the map
        if( control.name )
            this.addToControlMap( control );
    }

    // 
    //  DESC: Load mouse only controls from an XML node
    //
    loadMouseOnlyControlFromNode( node )
    {
        // New up the control with its respective control type
        let control = UIControlFactory.create( node, this.group );
        this.mouseOnlyControlAry.push( control );

        // Does this control have a name then add it to the map
        if( control.name )
            this.addToControlMap( control );
    }

    // 
    //  DESC: Load a control from an XML node
    //
    loadControlFromNode( node, navNodeMap )
    {
        // New up the control with its respective control type
        let control = UIControlFactory.create( node, this.group );
        this.controlAry.push( control );

        // The navigation nodes are indexed like the controls, so every control needs one and a name
        if( !control.name )
            throw new Error( `Menu control needs a name! (${this.name})` );

        // Map of menu controls
        this.addToControlMap( control );

        // Add a node to the array with its control
        let navNode = new UIControlNavNode( control );
        this.controlNodeAry.push( navNode );

        // Map of menu control nodes
        navNodeMap.set( control.name, navNode );
    }
    
    // 
    //  DESC: Add a control to the map of controls. The names are unique across the static,
    //        mouse only and menu controls.
    //
    addToControlMap( control )
    {
        if( this.controlMap.has( control.name ) )
            throw new Error( `Duplicate control name! (menu: ${this.name}, control: ${control.name})` );

        this.controlMap.set( control.name, control );
    }

    // 
    //  DESC: Check that the to_menu actions of the controls go to menus of this menu's group.
    //        Disabled controls are skipped (ex: a mobile menu's button to a menu only the desktop config loads).
    //
    checkToMenuActions( menuMap )
    {
        for( const control of this.controlMap.values() )
            this.checkToMenuAction( control, menuMap );
    }

    // 
    //  DESC: Check a control's to_menu action, then those of its sub controls and scroll box rows
    //
    checkToMenuAction( control, menuMap )
    {
        if( (control.actionType === uiControlDefs.ECAT_TO_MENU) &&
            (control.defaultState !== uiControlDefs.ECS_DISABLE) &&
            !menuMap.has( control.executionAction ) )
        {
            throw new Error( `Control goes to a menu that doesn't exist! (menu: ${this.name}, control: ${control.name}, to: ${control.executionAction})` );
        }

        if( control.subControlAry )
            for( let i = 0; i < control.subControlAry.length; ++i )
                this.checkToMenuAction( control.subControlAry[i], menuMap );

        if( control.scrollControlAry )
            for( let i = 0; i < control.scrollControlAry.length; ++i )
                this.checkToMenuAction( control.scrollControlAry[i], menuMap );
    }

    // 
    //  DESC: Load the dynamic offset data from node
    //
    loadDynamicOffsetFromNode( node )
    {
        // Load the dynamic offset
        this.dynamicOffset = parseHelper.loadDynamicOffset( node );

        // Set the dynamic position
        this.setDynamicPos();
    }

    // 
    //  DESC: Set the dynamic position
    //
    setDynamicPos()
    {
        // Position the menu based on the dynamic offset
        if( this.dynamicOffset )
        {
            this.setPos( this.dynamicOffset.getPos( settings.deviceRes_half ) );
        }
    }

    // 
    //  DESC: Find the reference nodes. Only the control's own <navigate>, not one of a control inside it.
    //
    findNodes( node, nodeIndex, navNodeMap )
    {
        let navNode = node.querySelector( ':scope > navigate' );
        if( navNode )
        {
            this.setNodes( navNode, nodeIndex, 'up',    defs.ENAV_NODE_UP,    navNodeMap );
            this.setNodes( navNode, nodeIndex, 'down',  defs.ENAV_NODE_DOWN,  navNodeMap );
            this.setNodes( navNode, nodeIndex, 'left',  defs.ENAV_NODE_LEFT,  navNodeMap );
            this.setNodes( navNode, nodeIndex, 'right', defs.ENAV_NODE_RIGHT, navNodeMap );
        }
    }

    // 
    //  DESC: Set the navigation node of one direction
    //
    setNodes( node, nodeIndex, attrStr, navId, navNodeMap )
    {
        let attr = node.getAttribute( attrStr );
        if( attr )
        {
            let ctrlNode = navNodeMap.get( attr );
            if( ctrlNode !== undefined )
                this.controlNodeAry[nodeIndex].setNode( navId, ctrlNode );
            else
                throw new Error( `Control navigates to a control that doesn't exist! (menu: ${this.name}, control: ${this.controlNodeAry[nodeIndex].uiControl.name}, ${attrStr}: ${attr})` );
        }
    }
    
    // 
    //  DESC: Init the menu controls
    //
    init()
    {
        for( let i = 0; i < this.spriteAry.length; ++i )
        {
            this.spriteAry[i].init();

            // Prepare any script functions that are flagged to prepareOnInit
            this.spriteAry[i].prepareScriptOnInit();
        }

        for( let i = 0; i < this.staticControlAry.length; ++i )
            this.staticControlAry[i].init();

        for( let i = 0; i < this.mouseOnlyControlAry.length; ++i )
            this.mouseOnlyControlAry[i].init();

        for( let i = 0; i < this.controlAry.length; ++i )
            this.controlAry[i].init();
        
        // Prepare any script functions that are flagged to prepareOnInit
        this.scriptComponent.prepareOnInit( this );
    }

    // 
    //  DESC: Clean up the menu controls
    //
    cleanUp()
    {
        for( let i = 0; i < this.spriteAry.length; ++i )
            this.spriteAry[i].cleanUp();

        for( let i = 0; i < this.staticControlAry.length; ++i )
            this.staticControlAry[i].cleanUp();

        for( let i = 0; i < this.mouseOnlyControlAry.length; ++i )
            this.mouseOnlyControlAry[i].cleanUp();

        for( let i = 0; i < this.controlAry.length; ++i )
            this.controlAry[i].cleanUp();
    }
    
    // 
    //  DESC: Activate this menu because it's probably a root menu
    //
    activateMenu()
    {
        this.state = menuDefs.EMS_IDLE;
        this.setVisible(true);
        this.setAlpha(1);
        this.activateFirstInactiveControl();
    }

    // 
    //  DESC: Reset the dynamic position
    //
    resetDynamicPos()
    {
        this.setDynamicPos();

        for( let i = 0; i < this.staticControlAry.length; ++i )
            this.staticControlAry[i].setDynamicPos();
        
        for( let i = 0; i < this.mouseOnlyControlAry.length; ++i )
            this.mouseOnlyControlAry[i].setDynamicPos();

        for( let i = 0; i < this.controlAry.length; ++i )
            this.controlAry[i].setDynamicPos();
    }

    // 
    //  DESC: Update the menu
    //
    update()
    {
        this.scriptComponent.update();

        if( this.isVisible() )
        {
            for( let i = 0; i < this.spriteAry.length; ++i )
                this.spriteAry[i].update();
            
            for( let i = 0; i < this.staticControlAry.length; ++i )
                this.staticControlAry[i].update();
            
            for( let i = 0; i < this.mouseOnlyControlAry.length; ++i )
                this.mouseOnlyControlAry[i].update();
            
            for( let i = 0; i < this.controlAry.length; ++i )
                this.controlAry[i].update();
        }
    }

    // 
    //  DESC: Transform the menu
    //
    transform()
    {
        if( this.isVisible() )
        {
            super.transform();
            
            for( let i = 0; i < this.spriteAry.length; ++i )
                this.spriteAry[i].transform( this );
            
            for( let i = 0; i < this.staticControlAry.length; ++i )
                this.staticControlAry[i].transform( this );
            
            for( let i = 0; i < this.mouseOnlyControlAry.length; ++i )
                this.mouseOnlyControlAry[i].transform( this );
            
            for( let i = 0; i < this.controlAry.length; ++i )
                this.controlAry[i].transform( this );
        }
    }

    // 
    //  DESC: do the render
    //
    render( camera )
    {
        if( this.isVisible() )
        {
            for( let i = 0; i < this.spriteAry.length; ++i )
                this.spriteAry[i].render( camera );
            
            for( let i = 0; i < this.staticControlAry.length; ++i )
                this.staticControlAry[i].render( camera );
            
            for( let i = 0; i < this.mouseOnlyControlAry.length; ++i )
                this.mouseOnlyControlAry[i].render( camera );
            
            for( let i = 0; i < this.controlAry.length; ++i )
                this.controlAry[i].render( camera );
        }
    }

    // 
    //  DESC: Handle events
    //
    handleEvent( event )
    {
        // See if we need to reject any events based on the type of menu this is.
        if( (this.type === menuDefs.EMT_MODAL) && (this.state === menuDefs.EMS_IDLE) )
        {
            if( event.type === menuDefs.EME_MENU_ESCAPE_ACTION || 
                event.type === menuDefs.EME_MENU_TOGGLE_ACTION || 
                event.type === menuDefs.EME_MENU_BACK_ACTION )
            {
                return false;
            }
        }

        // Ignore the transitions of other menus. The menu of another tree can transition at the same time
        // (ex: a modal menu's tree closing while the next one opens).
        if( (event.type === menuDefs.EME_MENU_TRANS_IN || event.type === menuDefs.EME_MENU_TRANS_OUT) &&
            (event instanceof GenericEvent) && (event.arg[1] !== this) )
            return true;

        // Have the controls handle events
        for( let i = 0; i < this.controlAry.length; ++i )
            this.controlAry[i].handleEvent( event );

        for( let i = 0; i < this.mouseOnlyControlAry.length; ++i )
            this.mouseOnlyControlAry[i].handleEvent( event );

        if( event instanceof GenericEvent )
        {
            if( event.type === menuDefs.EME_MENU_TRANS_IN )
            {
                this.onTransIn( event );
            }
            else if( event.type === menuDefs.EME_MENU_TRANS_OUT )
            {
                this.onTransOut( event );
            }
            else if( event.type === menuDefs.EME_MENU_REACTIVATE )
            {
                this.onReactivate( event );
            }
            else if( this.state === menuDefs.EMS_IDLE )
            {
                if( event.type === menuDefs.EME_MENU_SELECT_ACTION )
                {
                    this.onSelectAction( event );
                }
                else if( event.type === menuDefs.EME_MENU_SET_ACTIVE_CONTROL )
                {
                    this.onSetActiveControl( event );
                }
                else if( event.type === menuDefs.EME_MENU_SCROLL_UP )
                {
                    this.onUpAction( event );
                }
                else if( event.type === menuDefs.EME_MENU_SCROLL_DOWN )
                {
                    this.onDownAction( event );
                }
                else if( event.type === menuDefs.EME_MENU_SCROLL_LEFT )
                {
                    this.onLeftAction( event );
                }
                else if( event.type === menuDefs.EME_MENU_SCROLL_RIGHT )
                {
                    this.onRightAction( event );
                }
                else if( (event.type >= menuDefs.EME_MENU_UP_ACTION) &&
                         (event.type <= menuDefs.EME_MENU_RIGHT_ACTION) )
                {
                    if( event.arg[0] === defs.EAP_DOWN )
                    {
                        if( event.type === menuDefs.EME_MENU_UP_ACTION )
                        {
                            this.onUpAction( event );
                        }
                        else if( event.type === menuDefs.EME_MENU_DOWN_ACTION )
                        {
                            this.onDownAction( event );
                        }
                        else if( event.type === menuDefs.EME_MENU_LEFT_ACTION )
                        {
                            this.onLeftAction( event );
                        }
                        else if( event.type === menuDefs.EME_MENU_RIGHT_ACTION )
                        {
                            this.onRightAction( event );
                        }
                    }
                }
            }
        }
        else if( this.state === menuDefs.EMS_IDLE )
        {
            if( event.type === 'mousemove' )
            {
                this.onMouseMove( event );
            }
            else if( event.type === 'wheel' )
            {
                this.onWheel( event );
            }
        }

        return true;
    }

    // 
    //  DESC: Handle the up action
    //
    onUpAction( /*event*/ )
    {
        this.navigateMenu( defs.ENAV_NODE_UP );
    }

    // 
    //  DESC: Handle the down action
    //
    onDownAction( /*event*/ )
    {
        this.navigateMenu( defs.ENAV_NODE_DOWN );
    }

    // 
    //  DESC: Handle the left action
    //
    onLeftAction( /*event*/ )
    {
        this.navigateMenu( defs.ENAV_NODE_LEFT );
    }

    // 
    //  DESC: Handle the right action
    //
    onRightAction( /*event*/ )
    {
        this.navigateMenu( defs.ENAV_NODE_RIGHT );
    }

    // 
    //  DESC: Navigate the menu. Find the next control node that isn't
    //        disabled and make it the active control node
    //
    navigateMenu( navNodeAction )
    {
        if( this.activeNode !== null )
        {
            let navNode = this.activeNode;

            // Visit at most as many nodes as the menu has. When every control in a
            // navigation loop is disabled, the loop would otherwise never end.
            for( let i = 0; i < this.controlNodeAry.length; ++i )
            {
                navNode = navNode.getNode( navNodeAction );
                
                if( navNode === null )
                {
                    break;
                }
                else if( !navNode.uiControl.isDisabled() )
                {
                    this.activeNode = navNode;

                    eventManager.dispatchEvent(
                        menuDefs.EME_MENU_CONTROL_STATE_CHANGE,
                        uiControlDefs.ECS_ACTIVE,
                        navNode.uiControl );

                    break;
                }
            }
        }
    }

    // 
    //  DESC: Handle the mouse move
    //
    onMouseMove( event )
    {
        for( let i = 0; i < this.controlNodeAry.length; ++i )
        {
            if( this.controlNodeAry[i].uiControl.onMouseMove( event ) )
                this.activeNode = this.controlNodeAry[i];
            else
                this.controlNodeAry[i].uiControl.deactivateControl();
        }

        for( let i = 0; i < this.mouseOnlyControlAry.length; ++i )
            if( !this.mouseOnlyControlAry[i].onMouseMove( event ) )
                this.mouseOnlyControlAry[i].deactivateControl();
    }

    // 
    //  DESC: Handle the mouse wheel
    //
    onWheel( event )
    {
        for( let i = 0; i < this.mouseOnlyControlAry.length; ++i )
            this.mouseOnlyControlAry[i].onWheel( event );

        for( let i = 0; i < this.controlAry.length; ++i )
            this.controlAry[i].onWheel( event );
    }

    // 
    //  DESC: Handle the select action
    //
    onSelectAction( event )
    {
        let selectionFound = false;

        if( (this.activeNode !== null) &&
            (this.activeNode.uiControl.handleSelectAction( event )) )
        {
            selectionFound = true;
            this.blockWhileActing( this.activeNode.uiControl.getActiveControl() );
        }
        else if( event.arg[ defs.ESMA_DEVICE_TYPE ] === defs.MOUSE )
        {
            // For mouse only controls
            for( let i = 0; i < this.mouseOnlyControlAry.length; ++i )
            {
                if( this.mouseOnlyControlAry[i].handleSelectAction( event ) )
                {
                    selectionFound = true;
                    this.blockWhileActing( this.mouseOnlyControlAry[i] );
                    break;
                }
            }
        }

        // Try to handle touch presses on a non-active control
        // The mouse just happens to be clicked over a non-active control
        if( !selectionFound && (event.arg[ defs.ESMA_DEVICE_TYPE ] === defs.MOUSE) )
        {
            // Go through all the controls on this menu to try to find the one clicked on.
            // Each control checks its own mouse select type. The select state change deactivates the others.
            for( let i = 0; i < this.controlNodeAry.length; ++i )
            {
                if( (this.controlNodeAry[i] !== this.activeNode) &&
                    this.controlNodeAry[i].uiControl.handleSelectAction( event ) )
                {
                    // The clicked control is now the active one
                    this.activeNode = this.controlNodeAry[i];
                    this.blockWhileActing( this.activeNode.uiControl.getActiveControl() );
                    break;
                }
            }
        }
    }

    // 
    //  DESC: If the selected control has an action, set the state to active,
    //        which blocks all messages until the state is reset to idle
    //
    blockWhileActing( control )
    {
        if( control && (control.actionType > uiControlDefs.ECAT_IDLE) )
            this.state = menuDefs.EMS_ACTIVE;
    }

    // 
    //  DESC: Handle the set active control message
    //
    onSetActiveControl( event )
    {
        // Set the first inactive control to active
        if( event.arg[0] === menuDefs.EAC_FIRST_ACTIVE_CONTROL )
            this.activateFirstInactiveControl();
    }

    // 
    //  DESC: Handle the reactivate message
    //
    onReactivate( /*event*/ )
    {
        this.state = menuDefs.EMS_IDLE;
    }

    // 
    //  DESC: Handle the transition in message
    //
    onTransIn( event )
    {
        if( event.arg[0] === menuDefs.ETC_BEGIN )
        {
            this.scriptComponent.prepare( 'transIn', this );

            this.state = menuDefs.EMS_ACTIVE;
        }
        else if( event.arg[0] === menuDefs.ETC_END )
        {
            this.state = menuDefs.EMS_IDLE;
        }
    }

    // 
    //  DESC: Handle the transition out message
    //
    onTransOut( event )
    {
        if( event.arg[0] === menuDefs.ETC_BEGIN )
        {
            this.scriptComponent.prepare( 'transOut', this );

            this.state = menuDefs.EMS_ACTIVE;
        }
        else if( event.arg[0] === menuDefs.ETC_END )
        {
            this.state = menuDefs.EMS_INACTIVE;
        }
    }

    // 
    //  DESC: Set the first inactive control to be active
    //
    activateFirstInactiveControl()
    {
        let found = false;

        // Activate the first control found and deactivate all the rest
        for( let i = 0; i < this.controlNodeAry.length; ++i )
        {
            if( !found && this.controlNodeAry[i].uiControl.activateFirstInactiveControl() )
            {
                this.activeNode = this.controlNodeAry[i];

                found = true;
            }
            else
            {
                this.controlNodeAry[i].uiControl.deactivateControl();
            }
        }
    }

    // 
    //  DESC: Reset all controls
    //
    reset()
    {
        for( let i = 0; i < this.controlAry.length; ++i )
            this.controlAry[i].reset( true );

        for( let i = 0; i < this.mouseOnlyControlAry.length; ++i )
            this.mouseOnlyControlAry[i].reset( true );
    }

    // 
    //  DESC: Get the control in question
    //
    getControl( name )
    {
        // See if the control can be found
        let control = this.controlMap.get( name );

        // Make sure control is available
        if( control === undefined )
            throw new Error( `Control being asked for is missing! (${name}).` );

        // Pass back the control if found
        return control;
    }

    // 
    //  DESC: Get the pointer to the active control
    //
    getActiveControl()
    {
        for( let i = 0; i < this.controlAry.length; ++i )
        {
            if( this.controlAry[i].state > uiControlDefs.ECS_INACTIVE )
                return this.controlAry[i].getActiveControl();
        }

        return null;
    }

    // 
    //  DESC: Get the scroll params
    //
    getScrollParam( msg )
    {
        if( (this.activeNode !== null) &&
            this.activeNode.uiControl.canScroll(msg) )
        {
            return this.activeNode.uiControl.scrollParam;
        }

        return this.scrollParam;
    }

    // 
    //  DESC: Set the alpha value of this menu
    //
    setAlpha( alpha )
    {
        if( this.isVisible() )
        {
            for( let i = 0; i < this.spriteAry.length; ++i )
                this.spriteAry[i].setAlpha( alpha );

            for( let i = 0; i < this.staticControlAry.length; ++i )
                this.staticControlAry[i].setAlpha( alpha );

            for( let i = 0; i < this.mouseOnlyControlAry.length; ++i )
                this.mouseOnlyControlAry[i].setAlpha( alpha );

            for( let i = 0; i < this.controlAry.length; ++i )
                this.controlAry[i].setAlpha( alpha );
        }

        this.alpha = alpha;
    }
    
    // 
    //  DESC: Get the alpha value of this menu
    //
    getAlpha()
    {
        return this.alpha;
    }

    // 
    //  DESC: Is the menu idle
    //
    isIdle()
    {
        return (this.state === menuDefs.EMS_IDLE);
    }

    // 
    //  DESC: Get the number of controls in this menu
    //
    get length()
    {
        return this.controlAry.length;
    }
}
