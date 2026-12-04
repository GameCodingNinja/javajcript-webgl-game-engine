
// 
//  FILE NAME: menumanager.js
//  DESC:      menu manager class singleton
//

"use strict";

import { ManagerBase } from '../managers/managerbase';
import { actionManager } from '../managers/actionmanager';
import { eventManager } from '../managers/eventmanager';
import { assetHolder } from '../utilities/assetholder';
import { Menu } from '../gui/menu';
import { MenuTree } from '../gui/menutree';
import { cameraManager } from '../managers/cameramanager';
import { GenericEvent } from '../common/genericevent';
import { GamepadEvent } from '../common/gamepadevent';
import * as genFunc from '../utilities/genfunc';
import * as menuDefs from '../gui/menudefs';
import * as defs from '../common/defs';
import * as parseHelper from '../utilities/xmlparsehelper';

class MenuManager extends ManagerBase
{
    constructor()
    {
        super();
        
        // NOTE: Only simple allocation that don't 
        //       require Settings to be loaded
        
        // Map of the menu trees
        this.menuTreeMapMap = new Map;

        // Map of the menus
        this.menuMapMap = new Map;

        // Array of active menu trees
        this.activeMenuTreeAry = [];

        // Array of active interface trees
        this.activeInterTreeAry = [];

        // menu manager state
        this.active = false;

        // Menu manager initialized
        this.initialized = false;

        // Actions
        this.backAction;
        this.toggleAction;
        this.escapeAction;
        this.selectAction;
        this.upAction;
        this.downAction;
        this.leftAction;
        this.rightAction;
        this.tabLeft;
        this.tabRight;
        this.defaultTree;

        // scroll timer Id
        this.scrollTimerId = 0;

        // Allow message processing
        this.allow = false;
    }
    
    //
    //  DESC: Set the default camera
    //
    setDefaultCamera()
    {
        // Default camera
        this.camera = cameraManager.getDefault();
    }
    
    // 
    //  DESC: Set the camera
    //
    setCamera( cameraId )
    {
        this.camera = cameraManager.get( cameraId );
    }
    
    // 
    //  DESC: Load the menu group
    //
    loadGroupXML( group )
    {
        let promiseAry = [];

        let groupAry = group;
        if( !(group instanceof Array) )
            groupAry = [group];

        for( let grp = 0; grp < groupAry.length; ++grp )
        {
            let group = groupAry[grp];
            
            // Make sure the group we are looking for has been defined in the list table file
            let pathAry = this.listTableMap.get( group );
            if( pathAry !== undefined )
            {
                // Load the group data if it doesn't already exist
                if( this.menuMapMap.get( group ) === undefined )
                {
                    // Create a new group map inside of our maps
                    this.menuMapMap.set( group, new Map );
                    this.menuTreeMapMap.set( group, new Map );

                    for( let i = 0; i < pathAry.length; ++i )
                    {
                        let filePath = pathAry[i];

                        promiseAry.push( 
                            genFunc.downloadFile( 'xml', filePath )
                                .then(( xmlNode ) => this.loadFromNode( group, xmlNode ))
                                .catch(( error ) => { console.error(error.stack); throw error; }));
                    }
                }
                else
                {
                    throw new Error( `Menu group has already been loaded (${group})!` );
                }
            }
            else
            {
                throw new Error( `Menu Manager list group name can't be found (${group})!` );
            }
        }

        return Promise.all( promiseAry );
    }
    
    //
    //  DESC: Load all object information from an xml node
    //
    loadFromNode( group, xmlNode )
    {
        // Load the menus from node
        return this.loadMenuFromNode( group, xmlNode )

            // Load the trees from node
            .then(() => this.loadTreesFromNode( group, xmlNode ))
    }
    
    //
    //  DESC: preload all object information from an xml node
    //
    loadMenuFromNode( group, xmlNode )
    {
        let promiseAry = [];

        // Get the default camera
        let defaultCamera = xmlNode.getAttribute( 'defaultCamera' );
        if( defaultCamera )
            this.camera = cameraManager.get( defaultCamera );

        // Get the menu group map
        let groupMap = this.menuMapMap.get( group );
        
        let menuNode = xmlNode.getElementsByTagName('menu');
        for( let i = 0; i < menuNode.length; ++i )
        {
            // Get the name of the menu
            let name = menuNode[i].getAttribute( 'name' );

            // Get the menu file path
            let filePath = menuNode[i].getAttribute( 'file' );

            if( !name || !filePath )
                throw new Error( `Menu needs a name and a file! (group: ${group}, name: ${name}, file: ${filePath}).` );

            // Check for duplicates
            if( groupMap.get( name ) !== undefined )
                throw new Error( `Duplicate menu name! (${name}).` );

            // Allocate a new menu
            let menu = new Menu( name, group, filePath );

            // Insert the menu into the group map
            groupMap.set( name, menu );

            // Load the transform from node
            menu.loadTransFromNode( menuNode[i] );

            // Load the dynamic offset from node
            menu.loadDynamicOffsetFromNode( menuNode[i] );

            // Load the menu XML file if it hasn't already been loaded
            if( assetHolder.allowLoad( group, filePath ) )
                promiseAry.push( this.loadControlFile( group, filePath ) );
        }

        return Promise.all( promiseAry );
    }

    //
    //  DESC: Download a menu or control XML file, store it and load the control files it uses
    //
    loadControlFile( group, filePath )
    {
        return genFunc.downloadFile( 'xml', filePath )
            .then(( node ) =>
            {
                // Store the preloaded XML file
                assetHolder.set( group, filePath, node );

                // Recurse back until all XML files are loaded
                return this.loadControlFromNode( group, node );
            })
            .catch(( error ) => { console.error(error.stack); throw error; });
    }
    
    //
    //  DESC: Load the trees from node
    //
    loadTreesFromNode( group, node )
    {
        // Get the menu group map
        let menuGroupMap = this.menuMapMap.get( group );
        
        // Get the tree group map
        let treeGroupMap = this.menuTreeMapMap.get( group );
        
        // Get the node to the list of trees
        let treeNode = node.getElementsByTagName('tree');

        for( let i = 0; i < treeNode.length; ++i )
        {
            // Get the name
            let name = treeNode[i].getAttribute( 'name' );

            if( !name )
                throw new Error( `Menu tree needs a name! (${group})` );

            // Get the root menu. A missing attribute is the same as an empty one.
            let rootMenu = treeNode[i].getAttribute( 'root' ) || '';

            // Get the default menu
            let defaultMenu = treeNode[i].getAttribute( 'default' ) || '';

            // Is this menu an interface menu?
            let interfaceMenu = parseHelper.loadBool( treeNode[i], 'interfaceMenu', `Menu tree (${name})` );

            // Tree names are unique across all the groups, so a tree can be found by its name alone
            for( let [treeGroup, groupMap] of this.menuTreeMapMap )
            {
                if( groupMap.has( name ) )
                    throw new Error( `Duplicate tree name! (${name}, groups: ${treeGroup}, ${group}).` );
            }

            // Add the tree data to the map
            treeGroupMap.set( name, new MenuTree( name, menuGroupMap, rootMenu, defaultMenu, interfaceMenu ) );

            // Check that the root and default menus exist
            if( rootMenu && (menuGroupMap.get( rootMenu ) === undefined) )
                throw new Error( `Root menu doesn't exist! (tree: ${name}, menu: ${rootMenu}).` );

            if( defaultMenu && (menuGroupMap.get( defaultMenu ) === undefined) )
                throw new Error( `Default menu doesn't exist! (tree: ${name}, menu: ${defaultMenu}).` );
        }
    }
    
    //
    //  DESC: load the menu controls from menu node
    //        NOTE: Promise using recursive function
    //
    loadControlFromNode( group, xmlNode )
    {
        let promiseAry = [];
        let controlLst = ['staticMenuControls', 'mouseOnlyControls', 'menuControls', 'subControlList', 'scrollBoxControlList'];
        
        // Load the control XML files
        for( let i = 0; i < controlLst.length; ++i )
        {
            let nodeLst = xmlNode.getElementsByTagName( controlLst[i] );
            if( nodeLst.length )
            {
                let controlNode = nodeLst[0].getElementsByTagName( 'control' );

                for( let j = 0; j < controlNode.length; ++j )
                {
                    // The control's own file, not one of a control written inside it
                    let filePathNode = controlNode[j].querySelector( ':scope > filePath' );
                    if( filePathNode )
                    {
                        let filePath = filePathNode.getAttribute('file');
                        // Load the control XML file if it hasn't already been scheduled for loading
                        if( filePath && assetHolder.allowLoad( group, filePath ) )
                            promiseAry.push( this.loadControlFile( group, filePath ) );
                    }
                }
            }
        }

        return Promise.all( promiseAry );
    }
    
    //
    //  DESC: Create menu objects from loaded xml data
    //
    createFromData( groupAry )
    {
        for( let grp = 0; grp < groupAry.length; ++grp )
        {
            let group = groupAry[grp];
            
            // Get the menu group map
            let groupMap = this.menuMapMap.get( group );
            if( groupMap === undefined )
                throw new Error( `Group map can't be found! (${group}).` );

            // Have each menu load its share from its XML node
            for( let menu of groupMap.values() )
                menu.loadFromNode( assetHolder.get( group, menu.filePath ) );

            this.initGroup( group );
        }

        this.initialized = true;

        return 0;
    }

    //
    //  DESC: Free the menu group
    //
    freeGroup( group )
    {
        let groupAry = group;
        if( !(group instanceof Array) )
            groupAry = [group];

        for( let grp = 0; grp < groupAry.length; ++grp )
        {
            let group = groupAry[grp];
            
            // Make sure the group we are looking for exists
            if( this.listTableMap.get( group ) === undefined )
                throw new Error( `Menu Manager list group name can't be found (${group})!` );

            // Get the group map
            let treeGroupMap = this.menuTreeMapMap.get( group );
            if( treeGroupMap !== undefined )
            {
                // Remove its trees from the active tree arrays
                for( let tree of treeGroupMap.values() )
                    this.removeActiveTree( tree );

                // Free the menus' resources
                this.cleanUpGroup( group );

                // Free the menu group
                this.menuTreeMapMap.delete( group );
                this.menuMapMap.delete( group );
            }
        }

        // See if we are still active
        this.setActiveState();
    }
    
    // 
    //  DESC: Init a menu group
    //  NOTE: This allows certain actions to be done after the group load
    //
    initGroup( group )
    {
        let groupMap = this.menuMapMap.get( group );
        if( groupMap !== undefined )
        {
            for( let menu of groupMap.values() )
            {
                menu.init();

                // Find a button to a menu this group doesn't load now, not when it's pressed
                menu.checkToMenuActions( groupMap );
            }
        }
        else
        {
            throw new Error( `Menu group name can't be found to init (${group})!` );
        }
    }

    // 
    //  DESC: Clean up a menu group
    //  NOTE: Called by freeGroup() before the group is removed
    //
    cleanUpGroup( group )
    {
        let groupMap = this.menuMapMap.get( group );
        if( groupMap !== undefined )
        {
            for( let menu of groupMap.values() )
                menu.cleanUp();
        }
        else
        {
            throw new Error( `Menu group name can't be found to clean up (${group})!` );
        }
    }
    
    // 
    //  DESC: Load the menu action list from JSON
    //
    loadMenuActionFromObj( obj )
    {
        this.backAction = obj.backAction;
        this.toggleAction = obj.toggleAction;
        this.escapeAction = obj.escapeAction;
        this.selectAction = obj.selectAction;
        this.upAction = obj.upAction;
        this.downAction = obj.downAction;
        this.leftAction = obj.leftAction;
        this.rightAction = obj.rightAction;
        this.tabLeft = obj.tabLeft;
        this.tabRight = obj.tabRight;
        this.defaultTree = obj.defaultTree;

        // The toggle and escape actions are checked even when no menu is active,
        // so their keys can't be shared with any other action
        actionManager.exclusiveActionSet.add( this.toggleAction );
        actionManager.exclusiveActionSet.add( this.escapeAction );

        // The other menu actions are only checked while a menu is open, so they may share keys with gameplay actions (not with each other)
        for( const action of [this.backAction, this.selectAction, this.upAction, this.downAction,
                              this.leftAction, this.rightAction, this.tabLeft, this.tabRight] )
        {
            if( action )
                actionManager.menuActionSet.add( action );
        }
    }
    
    // 
    //  DESC: Activate a tree to be used by tree name only
    //        NOTE: Assumes unique tree names
    //
    activateTree( treeAry )
    {
        for( let i = 0; i < treeAry.length; ++i )
            this.activateMenuTree( this.getTree( treeAry[i] ) );
    }
    
    // 
    //  DESC: Activate a tree to be used based on group
    //
    activateTreeGroup( group, treeStr )
    {
        this.activateMenuTree( this.getTreeGroup( group, treeStr ) );
    }

    // 
    //  DESC: Add the tree to its active tree array and init it for use
    //
    activateMenuTree( tree )
    {
        let activeTreeAry = this.getActiveTreeAry( tree );
        if( activeTreeAry.indexOf( tree ) !== -1 )
            throw new Error( `Menu tree already active (${tree.name})!` );

        activeTreeAry.push( tree );

        // Init the tree for use
        tree.init();

        // See if we are active
        this.setActiveState();
    }
    
    // 
    //  DESC: Deactivate a tree to be used by tree name only
    //        NOTE: Assumes unique tree names
    //
    deactivateTree( treeStr )
    {
        this.removeActiveTree( this.getTree( treeStr ) );

        // See if we are still active
        this.setActiveState();
    }

    // 
    //  DESC: Deactivate a tree that's in use
    //
    deactivateTreeGroup( group, treeStr )
    {
        this.removeActiveTree( this.getTreeGroup( group, treeStr ) );

        // See if we are still active
        this.setActiveState();
    }

    // 
    //  DESC: Remove the tree from its active tree array if it's there
    //
    removeActiveTree( tree )
    {
        let activeTreeAry = this.getActiveTreeAry( tree );
        let index = activeTreeAry.indexOf( tree );
        if( index > -1 )
            activeTreeAry.splice( index, 1 );
    }

    // 
    //  DESC: Get the active tree array the tree goes in (interface or menu)
    //
    getActiveTreeAry( tree )
    {
        return tree.interfaceMenu ? this.activeInterTreeAry : this.activeMenuTreeAry;
    }
    
    // 
    //  DESC: Clear the active trees
    //
    clearActiveTrees()
    {
        this.active = false;
        
        this.stopScrollTimer();

        this.activeMenuTreeAry.length = 0;
        this.activeInterTreeAry.length = 0;
    }
    
    // 
    //  DESC: Handle input events and dispatch menu events
    //
    handleEvent( event )
    {
        if( this.allow )
        {
            // Convert keyboard, mouse and controller messages in action type messages
            if( event instanceof GenericEvent )
            {
                // Are we doing menu actions? May need to do some scrolling
                if( (event.type >= menuDefs.EME_MENU_UP_ACTION) && (event.type <= menuDefs.EME_MENU_RIGHT_ACTION) )
                {
                    // Free a timer if one happens to be running
                    this.stopScrollTimer();

                    if( event.arg[0] === defs.EAP_DOWN )
                        this.handleEventForScrolling( event );
                }
                // The key release that stops the scrolling won't come when the focus is lost
                else if( event.type === menuDefs.EME_USER_FOCUS_LOST )
                {
                    this.stopScrollTimer();
                }
                
                this.handleEventForTrees( event );

                // Set the active state
                this.setActiveState();
            }
            else
            {
                // Only the default tree can execute an escape or toggle when none are active.
                let escape = actionManager.wasActionPress( event, this.escapeAction, defs.EAP_DOWN );

                if( escape || actionManager.wasActionPress( event, this.toggleAction, defs.EAP_DOWN ) )
                {
                    let tree = this.getActiveTree();

                    eventManager.dispatchEvent(
                        escape ? menuDefs.EME_MENU_ESCAPE_ACTION : menuDefs.EME_MENU_TOGGLE_ACTION,
                        (tree === null) ? this.defaultTree : tree.name );
                }
                else if( this.active )
                {
                    let pressType;

                    // common and can result in many messages which is why it's specifically defined here
                    if( event.type === 'mousemove' || event.type === 'wheel' )
                    {
                        // Allow the mouse move message to get eaten when action handling is disabled.
                        this.handleEventForTrees( event );
                    }
                    // Select action based on input device
                    else if( (pressType = actionManager.wasAction( event, this.selectAction )) > defs.EAP_IDLE )
                    {
                        if( event instanceof KeyboardEvent )
                        {
                            eventManager.dispatchEvent( menuDefs.EME_MENU_SELECT_ACTION, pressType, defs.KEYBOARD );
                        }
                        else if( event instanceof MouseEvent )
                        {
                            eventManager.dispatchEvent(
                                menuDefs.EME_MENU_SELECT_ACTION,
                                pressType,
                                defs.MOUSE,
                                event.gameAdjustedMouseX,
                                event.gameAdjustedMouseY );
                        }
                        else if( event instanceof GamepadEvent )
                        {
                            eventManager.dispatchEvent( menuDefs.EME_MENU_SELECT_ACTION, pressType, defs.GAMEPAD );
                        }
                    }
                    else if( actionManager.wasActionPress( event, this.backAction, defs.EAP_DOWN ) )
                        eventManager.dispatchEvent( menuDefs.EME_MENU_BACK_ACTION );

                    else if( (pressType = actionManager.wasAction( event, this.upAction )) > defs.EAP_IDLE )
                        eventManager.dispatchEvent( menuDefs.EME_MENU_UP_ACTION, pressType );

                    else if( (pressType = actionManager.wasAction( event, this.downAction )) > defs.EAP_IDLE )
                        eventManager.dispatchEvent( menuDefs.EME_MENU_DOWN_ACTION, pressType );

                    else if( (pressType = actionManager.wasAction( event, this.leftAction )) > defs.EAP_IDLE )
                        eventManager.dispatchEvent( menuDefs.EME_MENU_LEFT_ACTION, pressType );

                    else if( (pressType = actionManager.wasAction( event, this.rightAction )) > defs.EAP_IDLE )
                        eventManager.dispatchEvent( menuDefs.EME_MENU_RIGHT_ACTION, pressType );

                    else if( (pressType = actionManager.wasAction( event, this.tabLeft )) > defs.EAP_IDLE )
                        eventManager.dispatchEvent( menuDefs.EME_MENU_TAB_LEFT, pressType );

                    else if( (pressType = actionManager.wasAction( event, this.tabRight )) > defs.EAP_IDLE )
                        eventManager.dispatchEvent( menuDefs.EME_MENU_TAB_RIGHT, pressType );

                    // If none of the predefined actions have been hit, just send the message for processing
                    else
                    {
                        this.handleEventForTrees( event );
                    }
                }
            }
        }
    }
    
    // 
    //  DESC: Handle input events depending on if this is a menu or interface tree
    //
    handleEventForTrees( event )
    {
        let menuActive = false;

        for( let i = 0; i < this.activeMenuTreeAry.length; ++i )
        {
            // See if there's an active tree
            if( this.activeMenuTreeAry[i].isActive() )
                menuActive = true;

            // Even if a menu tree is not active, it needs to receive events to become active
            this.activeMenuTreeAry[i].handleEvent( event );
        }

        // Only allow event handling for interface menus when regular menus are not active
        if( !menuActive )
        {
            for( let i = 0; i < this.activeInterTreeAry.length; ++i )
            {
                if( this.activeInterTreeAry[i].isActive() )
                    this.activeInterTreeAry[i].handleEvent( event );
            }
        }
    }
    
    // 
    //  DESC: Handle input events depending on if this is a menu or interface tree
    //
    handleEventForScrolling( event )
    {
        if( this.active )
        {
            if( !this.handleMenuScrolling( event, this.activeMenuTreeAry ) )
            {
                // Only allow event handling for interface menus when regular menus are not active
                this.handleMenuScrolling( event, this.activeInterTreeAry );
            }
        }
    }
    
    // 
    //  DESC: Handle input events for menu scrolling
    //
    handleMenuScrolling( event, activeTreeAry )
    {
        let menuActive = false;

        for( let i = 0; i < activeTreeAry.length; ++i )
        {
            // See if there's an active menu
            if( activeTreeAry[i].isActive() )
            {
                menuActive = true;

                let scrollParam = activeTreeAry[i].getScrollParam( event.type );

                // If scrolling is allowed, start the timer
                if( scrollParam.canScroll( event.type ) )
                {
                    this.scrollTimerId = setTimeout(
                        () =>
                        {
                            this.scrollTimerId = setInterval(
                                () => eventManager.dispatchEvent( scrollParam.msg ),
                                scrollParam.scrollDelay );
                                
                            eventManager.dispatchEvent( scrollParam.msg );
                        }, 
                        scrollParam.startDelay );
                        
                    break;
                }
            }
        }

        return menuActive;
    }
    
    // 
    //  DESC: Stop the scroll timer if one is running
    //
    stopScrollTimer()
    {
        if( this.scrollTimerId !== 0 )
        {
            // clearTimeout also clears an interval
            clearTimeout( this.scrollTimerId );
            this.scrollTimerId = 0;
        }
    }
    
    // 
    //  DESC: Update the menu
    //
    update()
    {
        this.callActiveTrees( 'update' );
    }
    
    // 
    //  DESC: Transform the menu
    //
    transform()
    {
        this.callActiveTrees( 'transform' );
    }

    // 
    //  DESC: Call a function (update or transform) on the active menu trees, or on the
    //        active interface trees when no regular menu is active
    //
    callActiveTrees( funcName )
    {
        if( this.active && !this.callTrees( this.activeMenuTreeAry, funcName ) )
            this.callTrees( this.activeInterTreeAry, funcName );
    }

    // 
    //  DESC: Call a function on the active trees of the array. Returns true if any is active.
    //
    callTrees( activeTreeAry, funcName )
    {
        let menuActive = false;

        for( let i = 0; i < activeTreeAry.length; ++i )
        {
            // See if there's an active menu
            if( activeTreeAry[i].isActive() )
            {
                menuActive = true;
                activeTreeAry[i][funcName]();
            }
        }

        return menuActive;
    }
    
    // 
    //  DESC: Render menus
    //
    render()
    {
        if( this.active )
        {
            for( let i = 0; i < this.activeMenuTreeAry.length; ++i )
                if( this.activeMenuTreeAry[i].isActive() )
                    this.activeMenuTreeAry[i].render( this.camera );
        }
    }

    // 
    //  DESC: Render interface menus
    //
    renderInterface( matrix )
    {
        if( this.active )
        {
            for( let i = 0; i < this.activeInterTreeAry.length; ++i )
                if( this.activeInterTreeAry[i].isActive() )
                    this.activeInterTreeAry[i].render( matrix );
        }
    }
    
    // 
    //  DESC: Is this standard menu system active?
    //
    isMenuActive()
    {
        if( this.active )
            for( let i = 0; i < this.activeMenuTreeAry.length; ++i )
                if( this.activeMenuTreeAry[i].isActive() )
                    return true;

        return false;
    }

    // 
    //  DESC: Is a menu item active
    //
    isMenuItemActive()
    {
        if( this.active )
            for( let i = 0; i < this.activeMenuTreeAry.length; ++i )
                if( this.activeMenuTreeAry[i].isActive() )
                    return this.activeMenuTreeAry[i].isMenuItemActive();

        return false;
    }

    // 
    //  DESC: Is an interface item active
    //
    isInterfaceItemActive()
    {
        if( this.active )
            for( let i = 0; i < this.activeInterTreeAry.length; ++i )
                if( this.activeInterTreeAry[i].isActive() )
                    return this.activeInterTreeAry[i].isMenuItemActive();

        return false;
    }

    // 
    //  DESC: Set the active state
    //
    setActiveState()
    {
        this.active = false;

        for( let i = 0; i < this.activeMenuTreeAry.length; ++i )
        {
            if( this.activeMenuTreeAry[i].isActive() )
            {
                this.active = true;
                break;
            }
        }

        if( !this.active )
        {
            for( let i = 0; i < this.activeInterTreeAry.length; ++i )
            {
                if( this.activeInterTreeAry[i].isActive() )
                {
                    this.active = true;
                    break;
                }
            }
        }

        // The key release that stops the scrolling isn't handled when the menus aren't active
        if( !this.active )
            this.stopScrollTimer();
    }
    
    // 
    //  DESC: Get the menu in question
    //
    getMenu( name )
    {
        for( let groupMap of this.menuMapMap.values() )
        {
            let menu = groupMap.get( name );
            if( menu !== undefined )
                return menu;
        }

        throw new Error( `Menu being asked for is missing (${name})!` );
    }
    
    // 
    //  DESC: Get the reference to the control in question
    //
    getMenuControl( name, controlName )
    {
        // getControl() throws when the control is missing
        return this.getMenu( name ).getControl( controlName );
    }

    // 
    //  DESC: Get the active control - can return null
    //
    getActiveControl( name )
    {
        return this.getMenu( name ).getActiveControl();
    }

    // 
    //  DESC: Get the first active menu
    //  NOTE: Only call this function if you are certain it will not fail
    //
    getActiveMenu()
    {
        let tree = this.getActiveTree();
        let menu = (tree === null) ? null : tree.getActiveMenu();
        if( menu === null )
            throw new Error( 'There is no active menu!' );

        return menu;
    }
    
    // 
    //  DESC: Get a reference to the tree
    //
    getTree( treeStr )
    {
        for( let groupMap of this.menuTreeMapMap.values() )
        {
            let tree = groupMap.get( treeStr );
            if( tree !== undefined )
                return tree;
        }

        // If you got this far, it's a problem
        throw new Error( `Menu tree doesn't exist (${treeStr})!` );
    }
    
    // 
    //  DESC: Get a reference to the tree based on group
    //
    getTreeGroup( group, treeStr )
    {
        let groupMap = this.menuTreeMapMap.get( group );
        if( groupMap === undefined )
            throw new Error( `Menu tree group doesn't exist (${group} - ${treeStr})!` );

        // Find the tree in the map
        let tree = groupMap.get( treeStr );
        if( tree === undefined )
            throw new Error( `Menu tree doesn't exist (${group} - ${treeStr})!` );

        return tree;
    }

    // 
    //  DESC: Get a reference to the active tree - can return null
    //
    getActiveTree()
    {
        for( let i = 0; i < this.activeMenuTreeAry.length; ++i )
            if( this.activeMenuTreeAry[i].isActive() )
                return this.activeMenuTreeAry[i];

        return null;
    }
    
    // 
    //  DESC: See if the tree is in the active list
    //
    isTreeInActivelist( treeStr )
    {
        // An unknown tree name isn't an error here, it's just not active.
        // Tree names are unique across the groups, so the first match is the tree.
        for( let groupMap of this.menuTreeMapMap.values() )
        {
            let tree = groupMap.get( treeStr );
            if( tree !== undefined )
                return this.getActiveTreeAry( tree ).indexOf( tree ) > -1;
        }
        
        return false;
    }

    // 
    //  DESC: Reset the transform
    //
    resetTransform()
    {
        for( let groupMap of this.menuMapMap.values() )
            for( let menu of groupMap.values() )
                menu.forceTransform();
    }

    // 
    //  DESC: Reset the dynamic positions of menus
    //
    resetDynamicOffset()
    {
        for( let groupMap of this.menuMapMap.values() )
            for( let menu of groupMap.values() )
                menu.resetDynamicPos();
    }
    
    // 
    //  DESC: allow event handling access function
    //
    get allowEventHandling() { return this.allow; }
    set allowEventHandling( value ) { this.allow = value; }

}

export var menuManager = new MenuManager;
