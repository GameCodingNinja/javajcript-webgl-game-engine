
// 
//  FILE NAME: strategymanager.js
//  DESC:      Sprite strategy manager singleton
//

"use strict";

import { ManagerBase } from '../managers/managerbase';
import * as genFunc from '../utilities/genfunc';

class StrategyManager extends ManagerBase
{
    constructor()
    {
        super();
        
        // Map of unique strategy references
        this.strategyMap = new Map;
        
        // An array of active strategy references
        this.strategyAry = [];

        // Pre-bound sort function to avoid GC from closure creation
        this.sortByZDesc = this.sortByZDesc.bind(this);
    }

    //
    //  DESC: Add strategy which will load it's data from XML node
    //
    addStrategy( strategyId, strategy )
    {
        // Check for duplicate Id's
        if( this.strategyMap.has( strategyId ) )
            throw new Error( `Duplicate strategy id (${strategyId})!` );
        
        // Add the strategy to the map
        this.strategyMap.set( strategyId, strategy );
        
        // Load all the xml's
        // See if there is any files associated with the strategy id in the list table
        // NOTE: Will return an empty strategy if a file is not defined. Will do an 
        // object data search to create a node/sprite. Assumes simple node/sprite only
        return super.load( strategyId, false );
    }
    
    //
    //  DESC: Load strategy data from an xml node
    //
    loadFromNode( strategyId, xmlNode, filePath )
    {
        let strategy = this.strategyMap.get( strategyId );
        
        strategy.loadFromNode( xmlNode, filePath );
        strategy.id = strategyId; // Set the id to the class for debugging purposes
    }
    
    //
    //  DESC: activate strategy
    //
    activateStrategy( strategyId )
    {
        let strategy = this.strategyMap.get( strategyId );
        if( strategy )
        {
            if( genFunc.indexOf( this.strategyAry, strategy ) === -1 )
                this.strategyAry.push( strategy );
            else
                console.warn( `Strategy is already active (${strategyId})!` );
        }
        else
            throw new Error( `Strategy id can't be found (${strategyId})! Need to add the strategy before you can activate it.` );
        
        return strategy;
    }
    
    //
    //  DESC: deactivate strategy, by id or the strategy itself
    //
    deactivateStrategy( strategyId )
    {
        let strategy = strategyId;
        if( typeof strategyId === 'string' )
            strategy = this.strategyMap.get( strategyId );

        if( strategy )
        {
            let index = genFunc.indexOf( this.strategyAry, strategy );
            if( index !== -1 )
                genFunc.removeAt( this.strategyAry, index );
        }
        
        return strategy;
    }
    
    //
    //  DESC: delete strategy
    //
    deleteStrategy( strategyGrp )
    {
        let strategyGrpAry = strategyGrp;
        if( !(strategyGrp instanceof Array) )
            strategyGrpAry = [strategyGrp];

        for( let i = 0; i < strategyGrpAry.length; ++i )
        {
            // First deactivate the strategy
            this.deactivateStrategy( strategyGrpAry[i] );

            // Cleanup and delete the strategy
            let strategy = this.strategyMap.get( strategyGrpAry[i] );
            if( strategy )
            {
                strategy.cleanUp();
                this.strategyMap.delete( strategyGrpAry[i] );
            }
            else
                console.warn( `Strategy id can't be found to clean up (${strategyGrpAry[i]})!` );
        }
    }
    
    //
    //  DESC: Get a reference to the strategy
    //
    get( strategyId )
    {
        // Make sure the strategy we are looking for is available
        let strategy = this.strategyMap.get( strategyId );
        if( !strategy )
            throw new Error( `Strategy id can't be found (${strategyId})!` );
        
        return strategy;
    }
    
    //
    //  DESC: Delete all the strategy
    //
    clear()
    {
        this.cleanUp();
        
        this.strategyMap.clear();
        this.strategyAry.length = 0;
    }

    //
    //  DESC: Do some cleanup
    //
    cleanUp()
    {
        for( let strategy of this.strategyMap.values() )
            strategy.cleanUp();
    }

    //
    //  DESC: Update the strategy
    //
    update()
    {
        for( let i = 0; i < this.strategyAry.length; ++i )
            this.strategyAry[i].update();
    }

    //
    //  DESC: Transform the strategy
    //
    transform()
    {
        for( let i = 0; i < this.strategyAry.length; ++i )
            this.strategyAry[i].transform();
    }

    //
    //  DESC: Render the strategy
    //
    render( overrideCamera = null )
    {
        for( let i = 0; i < this.strategyAry.length; ++i )
            if( this.strategyAry[i].isVisible() )
                this.strategyAry[i].render( overrideCamera );
    }

    //
    //  DESC: Sort the stratagies based on sort function
    //
    sort( sortFunc = null )
    {
        if( sortFunc )
            this.strategyAry.sort( sortFunc );

        // If sort function is not provided, sort on z order
        // For this to render as expected, sort in descending order. 
        else
            this.strategyAry.sort( this.sortByZDesc );
    }

    //
    //  DESC: Sort comparator for z-order descending
    //
    sortByZDesc(a, b)
    {
        if(a.transPos.z > b.transPos.z)
            return -1;

        else if(a.transPos.z < b.transPos.z)
            return 1;

        return 0;
    }
}

export var strategyManager = new StrategyManager;
