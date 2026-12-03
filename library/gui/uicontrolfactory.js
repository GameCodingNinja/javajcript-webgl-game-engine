// 
//  FILE NAME: uicontrolfactory.js
//  DESC:      factory for control creation
//

"use strict";
import { UILabel } from './uilabel';
import { UIButton } from './uibutton';
import { UISubControl } from './uisubcontrol';
import { UIButtonList } from './uibuttonlist';
import { UICheckBox } from './uicheckbox';
import { UISlider } from './uislider';
import { UIScrollBox } from './uiscrollbox';
import { UIMeter } from './uimeter';
import { UIProgressBar } from './uiprogressbar';

// Control class of each controlType
const gControlClassMap = new Map([
    ['label',        UILabel],
    ['button',       UIButton],
    ['sub_control',  UISubControl],
    ['button_list',  UIButtonList],
    ['check_box',    UICheckBox],
    ['slider',       UISlider],
    ['scroll_box',   UIScrollBox],
    ['meter',        UIMeter],
    ['progress_bar', UIProgressBar]
]);

// 
//  DESC: Create the control info from XML node
//
export function create( node, group )
{
    // Get the control type. This is required
    let ctrlType = node.getAttribute( 'controlType' );

    // New up the control with its respective control type
    let ControlClass = gControlClassMap.get( ctrlType );
    if( ControlClass === undefined )
        throw new Error( `UI Control not defined! (type: ${ctrlType}, name: ${node.getAttribute( 'name' )})` );

    let control = new ControlClass( group );

    // Have the control load its share
    control.loadFromNode( node );

    return control;
}
