
//
//  FILE NAME: managerbase.js
//  DESC:      Base class for common manager behaviors
//

"use strict";

import * as genFunc from '../utilities/genfunc';

export class ManagerBase
{
    constructor()
    {
        this.listTableMap = new Map;
    }

    // 
    //  DESC: Load the data list tables from obj
    //
    loadListTableFromObj( obj )
    {
        for( const [ key, value ] of Object.entries(obj) )
        {
            if( this.listTableMap.has( key ) )
                throw new Error( `List table group has already been loaded (${key})!` );

            this.listTableMap.set( key, value );
        }
    }
    
    //
    //  DESC: Load the group array
    //
    loadGroupAry( groupNameStr, groupMapMap, groupAry )
    {
        // Check every group before starting any loads
        for( let grp = 0; grp < groupAry.length; ++grp )
        {
            let group = groupAry[grp];

            // Make sure the group we are looking for has been defined in the list table file
            if( !this.listTableMap.has( group ) )
                throw new Error( `${groupNameStr} group name can't be found (${group})!` );

            if( groupMapMap && groupMapMap.has( group ) )
                throw new Error( `${groupNameStr} group has already been loaded (${group})!` );
        }

        let promiseAry = [];

        for( let grp = 0; grp < groupAry.length; ++grp )
        {
            let group = groupAry[grp];

            // Create a new group map inside of our map
            if( groupMapMap )
                groupMapMap.set( group, new Map );

            promiseAry.push( this.load( group ) );
        }

        return Promise.all( promiseAry );
    }

    //
    //  DESC: Load the group
    //
    load( group, allowError = true )
    {
        let promiseAry = [];

        // Make sure the group we are looking for has been defined in the list table file
        let filePathAry = this.listTableMap.get( group );
        if( filePathAry !== undefined )
        {
            for( let i = 0; i < filePathAry.length; ++i )
            {
                let filePath = filePathAry[i];
                promiseAry.push( 
                    genFunc.downloadFile( 'xml', filePath )
                        .then(( xmlNode ) => this.loadFromNode( group, xmlNode, filePath ))
                        .catch(( error ) => { console.error(error.stack); throw error; }));
            }
        }
        else if( allowError )
        {
            if( this.listTableMap.size === 0 )
                throw new Error( `Need to load the list table (${group})!` );
            else
                throw new Error( `Group description in list table does not exist (${group})!` );
        }

        return Promise.all( promiseAry );
    }
}
