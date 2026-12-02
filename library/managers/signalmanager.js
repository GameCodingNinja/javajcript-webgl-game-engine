
// 
//  FILE NAME: signalmanager.js
//  DESC:      Class for handling messaging
//

"use strict";

class SignalManager
{
    constructor()
    {
        this.loadCompleteSignal = [];
        this.collisionSignal = [];
    }
    
    // 
    //  DESC: Connect to the load signal
    //
    connect_loadComplete( slot )
    {
        this.loadCompleteSignal.push( slot );
    }
    
    // 
    //  DESC: Connect to the collision signal
    //
    connect_collisionSignal( slot )
    {
        this.collisionSignal.push( slot );
    }

    // 
    //  DESC: Disconnect all to the load signal
    //
    clear_loadComplete()
    {
        this.loadCompleteSignal.length = 0;
    }

    // 
    //  DESC: Disconnect all to collision signal
    //
    clear_collisionSignal()
    {
        this.collisionSignal.length = 0;
    }

    // 
    //  DESC: Broadcast the load signal
    //
    broadcast_loadComplete()
    {
        for( let i = 0; i < this.loadCompleteSignal.length; ++i )
            this.loadCompleteSignal[i]();
    }
    
    // 
    //  DESC: Broadcast the collision signal
    //
    broadcast_collisionSignal( spriteA, spriteB )
    {
        for( let i = 0; i < this.collisionSignal.length; ++i )
            this.collisionSignal[i](spriteA, spriteB);
    }
}

export var signalManager = new SignalManager;
