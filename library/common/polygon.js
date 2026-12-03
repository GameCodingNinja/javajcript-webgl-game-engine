
// 
//  FILE NAME:  polygon.js
//  DESC:       Polygon class
//

"use strict";
import { Point } from '../common/point';

export class Polygon
{
    constructor( obj = null )
    {
        this.pointAry = [];

        if(obj)
            this.copy( obj );
    }

    // 
    //  DESC: Copy from another polygon. Only allocates when it has more points than this one ever had.
    //
    copy( obj )
    {
        // Add points if needed
        for( let i = this.pointAry.length; i < obj.pointAry.length; ++i )
            this.pointAry.push( new Point() );

        // Drop any extra points
        this.pointAry.length = obj.pointAry.length;

        // Copy over the points
        for( let i = 0; i < obj.pointAry.length; ++i )
            this.pointAry[i].copy( obj.pointAry[i] );
    }

    // 
    //  DESC: Clear the values
    //
    clear()
    {
        for( let i = 0; i < this.pointAry.length; ++i )
            this.pointAry[i].clear();
    }
}
