
//
//  FILE NAME: objectdatamanager.js
//  DESC:      Singleton that holds a map of all 2D/3D object data used for later loading
//

"use strict";

import { ManagerBase } from '../managers/managerbase';
import { textureManager } from '../managers/texturemanager';
import { meshManager } from '../managers/meshmanager';
import { vertexBufferManager } from '../managers/vertexbuffermanager';
import { spriteSheetManager } from '../managers/spritesheetmanager';
import { assetHolder } from '../utilities/assetholder';
import { ObjectData2D } from './objectdata2d';
import { ObjectData3D } from './objectdata3d';
import * as genFunc from '../utilities/genfunc';

// Load type constants
const LOAD_2D = 0;
const LOAD_3D = 1;

class ObjectDataManager extends ManagerBase
{
    constructor()
    {
        super();

        this.objectDataMapMap = new Map;
    }

    //
    //  DESC: Load all XML's associated with this group
    //
    loadGroup( group )
    {
        // Local array: the .then steps run later, so a shared temp array could be changed by another load
        let groupAry = (group instanceof Array) ? group : [group];

        return super.loadGroupAry( 'Object data list', this.objectDataMapMap, groupAry )
            .then(() => this.loadAssets( groupAry ))
            .then(() => this.createFromData( groupAry ))
            // The sprite sheet data is only needed to create the objects
            .then(() => spriteSheetManager.deleteGroup( groupAry ));
    }

    //
    //  DESC: Load all object information from an xml node
    //
    loadFromNode( group, node )
    {
        // Get the group map
        let groupMap = this.objectDataMapMap.get( group );

        // Determine the load type
        let loadType = LOAD_2D;
        if( node.nodeName === 'objectDataList3D' )
            loadType = LOAD_3D;

        let defaultData;
        if( loadType === LOAD_2D )
            defaultData = new ObjectData2D;
        else
            defaultData = new ObjectData3D;

        // Load the default data
        let defaultNode = node.querySelector( ':scope > default' );
        if( defaultNode )
            defaultData.loadObjData( defaultNode, group, '(default)' );

        // Get the node to the list of objects
        let objNodeList = node.querySelectorAll( ':scope > objectList > object' );

        for( let i = 0; i < objNodeList.length; ++i )
        {
            let objNode = objNodeList[i];

            // Get the object's name
            let name = objNode.getAttribute( 'name' );
            if( !name )
                throw new Error( `Object data list (${group}): object ${i + 1} has no name!` );

            // Check that this object doesn't already exist
            if( groupMap.has( name ) )
                throw new Error( `Group object already exists (${group}, ${name})!` );

            let objData;
            if( loadType === LOAD_2D )
                objData = new ObjectData2D;
            else
                objData = new ObjectData3D;

            objData.copy( defaultData );

            // Load in the object data
            objData.loadObjData( objNode, group, name );

            // Save it to the map map
            groupMap.set( name, objData );
        }
    }

    //
    //  DESC: Load all the assets associated with these groups
    //
    loadAssets( groupAry )
    {
        let promiseAry = [];

        for( let grp = 0; grp < groupAry.length; ++grp )
        {
            let group = groupAry[grp];

            // Get the group map
            let groupMap = this.objectDataMapMap.get( group );
            if( groupMap !== undefined )
            {
                for( let objData of groupMap.values() )
                {
                    // Load 2D elements
                    if( objData.is2D() )
                    {
                        this.load2DAssets( promiseAry, group, objData );
                    }
                    // Load 3D elements
                    else
                    {
                        this.load3DAssets( promiseAry, group, objData );
                    }
                }
            }
            else
            {
                throw new Error( `Can't download asset because object group does not exist (${group})!` );
            }
        }

        return Promise.all( promiseAry );
    }

    //
    //  DESC: Load 2D assets (textures, meshes, sprite sheets)
    //
    load2DAssets( promiseAry, group, objData )
    {
        let filePathAry = objData.visualData.getTextureFilePathAry();
        let textureFilter = objData.visualData.textureFilter;
        let textureWrap = objData.visualData.textureWrap;

        // Load textures
        for( let i = 0; i < filePathAry.length; ++i )
        {
            let filePath = filePathAry[i];

            if( filePath && textureManager.allowLoad( group, filePath ) )
            {
                promiseAry.push( 
                    genFunc.downloadFile( 'img', filePath )
                        .then(( image ) => textureManager.load( group, filePath, image, textureFilter, textureWrap ))
                        .catch(( error ) => { console.error(error.stack); throw error; }));
            }
        }

        // Load the XML mesh
        let meshFilePath = objData.visualData.meshFilePath;
        if( meshFilePath && assetHolder.allowLoad( group, meshFilePath ) )
        {
            promiseAry.push( 
                genFunc.downloadFile( 'xml', meshFilePath )
                    .then(( xmlNode ) => assetHolder.set( group, meshFilePath, xmlNode ))
                    .catch(( error ) => { console.error(error.stack); throw error; }));
        }

        // Load the XML sprite sheet
        let spriteSheetFilePath = objData.visualData.spriteSheetFilePath;
        if( spriteSheetFilePath && spriteSheetManager.allowLoad( group, spriteSheetFilePath ) )
        {
            promiseAry.push( 
                genFunc.downloadFile( 'xml', spriteSheetFilePath )
                    .then(( xmlNode ) => spriteSheetManager.load( group, spriteSheetFilePath, xmlNode ))
                    .catch(( error ) => { console.error(error.stack); throw error; }));
        }
    }

    //
    //  DESC: Load 3D assets (meshes and their textures)
    //
    load3DAssets( promiseAry, group, objData )
    {
        let filePath = objData.visualData.meshFilePath;

        if( filePath && meshManager.allowLoad( group, filePath ) )
        {
            promiseAry.push( 
                genFunc.downloadFile( 'binary', filePath )
                    .then(( binaryFile ) => this.loadMesh3D( group, filePath, objData, binaryFile ))
                    .catch(( error ) => { console.error(error.stack); throw error; }));
        }
    }

    //
    //  DESC: Load a 3D mesh and its associated textures
    //
    loadMesh3D( group, binaryFilePath, objData, binaryFile )
    {
        let promiseAry = [];

        objData.visualData.meshGrp =
            meshManager.load( group, binaryFilePath, binaryFile );

        let filePathAry = objData.visualData.meshGrp.uniqueTexturePathAry;

        // Load the mesh textures
        for( let i = 0; i < filePathAry.length; ++i )
        {
            let filePath = filePathAry[i].path;

            if( filePath && textureManager.allowLoad( group, filePath ) )
            {
                let textureFilter = objData.visualData.textureFilter;
                let textureWrap = objData.visualData.textureWrap;

                promiseAry.push( 
                    genFunc.downloadFile( 'img', filePath )
                        .then(( image ) => textureManager.load( group, filePath, image, textureFilter, textureWrap ))
                        .catch(( error ) => { console.error(error.stack); throw error; }));
            }
        }

        return Promise.all( promiseAry );
    }

    //
    //  DESC: Create OpenGL objects from data
    //
    createFromData( groupAry )
    {
        for( let grp = 0; grp < groupAry.length; ++grp )
        {
            let group = groupAry[grp];

            // Get the group map
            let groupMap = this.objectDataMapMap.get( group );
            if( groupMap !== undefined )
            {
                // Create OpenGL objects from data
                for( let objData of groupMap.values() )
                    objData.createFromData( group );
            }
        }
    }

    //
    //  DESC: Free all of the meshes materials and data of a specific group
    //
    freeGroup( group )
    {
        let groupAry = (group instanceof Array) ? group : [group];

        for( let grp = 0; grp < groupAry.length; ++grp )
        {
            let grpName = groupAry[grp];

            // Make sure the group we are looking for exists
            if( !this.listTableMap.has( grpName ) )
                throw new Error( `Object data list group name can't be found (${grpName})!` );

            // Get the group map
            if( this.objectDataMapMap.has( grpName ) )
            {
                // Dispose object data resources before deleting
                let groupMap = this.objectDataMapMap.get( grpName );
                for( let objData of groupMap.values() )
                    objData.dispose();

                textureManager.deleteGroup( grpName );
                vertexBufferManager.deleteGroup( grpName );
                meshManager.deleteGroup( grpName );

                this.objectDataMapMap.delete( grpName );
            }
        }
    }

    //
    //  DESC: Get a specific object data
    //
    getData( group, name )
    {
        // Get the group map
        let groupMap = this.objectDataMapMap.get( group );
        if( groupMap !== undefined )
        {
            let objData = groupMap.get( name );
            if( objData )
                return objData;

            throw new Error( `Object data not found (${group}, ${name})!` );
        }

        throw new Error( `Object group not found (${group}, ${name})!` );
    }

    //
    //  DESC: Find the group an object name belongs to
    //
    findGroup( objectName )
    {
        for( let [groupKey, groupMap] of this.objectDataMapMap )
        {
            if( groupMap.get( objectName ) !== undefined )
                return groupKey;
        }

        return undefined;
    }
}

export var objectDataManager = new ObjectDataManager;
