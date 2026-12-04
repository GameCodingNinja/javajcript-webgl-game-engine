
// 
//  FILE NAME: device.js
//  DESC:      Singleton class used for openGL management
//

"use strict";

import { settings } from '../utilities/settings';

const DEFAULT_CONTEXT_ATTRS = Object.freeze({
    premultipliedAlpha: false,
    alpha: false,
    stencil: true,
    preserveDrawingBuffer: false,
    antialias: true,
    powerPreference: 'high-performance'
});

// Cap the device pixel ratio so high-DPI mobile screens (often 3x-4x) don't
// blow up fragment/fill-rate cost and tank the frame rate. 2x is plenty crisp.
const MAX_PIXEL_RATIO = 2;

class Device
{
    constructor()
    {
        this.canvas = null;
        this.glContext = null;
        this.isWebGL2 = false;
        this.pixelRatio = 1; // Backing-store scale applied to the canvas (DPR, capped)

        // Buffers cleared each frame by clear() (settings: target, depth and stencil), set by initGLState()
        this.clearBufferMask = 0;
    }
    
    // 
    //  DESC: Create the OpenGL context
    //
    create(canvasId = 'game-surface', attrs = null)
    {
        if( this.glContext )
            return this.glContext;

        // Merge passed attrs with defaults
        let contextAttrs = attrs ? Object.assign({}, DEFAULT_CONTEXT_ATTRS, attrs) : DEFAULT_CONTEXT_ATTRS;

        this.canvas = document.getElementById(canvasId);
        if( !this.canvas )
            throw new Error(`Canvas not found: #${canvasId}`);

        this._applyCanvasSize();
        this.canvas.style.position = settings.canvasStylePosition;
        this.canvas.style.display = settings.canvasStyleDisplay;
        this.canvas.style.touchAction = 'none';
        document.body.style.backgroundColor = settings.docBodyStyleBackgroundColor;
        document.body.style.margin = settings.docBodyStyleMargin;
        document.body.style.width = settings.docBodyStyleWidth;
        document.body.style.height = settings.docBodyStyleHeight;

        // The whole page goes fullscreen (eventManager), not the canvas, so page overlays such as portal ads
        // stay visible. Stretch the canvas over the screen like the browser does for a fullscreen canvas.
        let fullscreenStyle = document.createElement('style');
        fullscreenStyle.textContent = `:root:fullscreen #${canvasId} { position: fixed !important; inset: 0 !important; ` +
            `width: 100% !important; height: 100% !important; object-fit: contain; }`;
        document.head.appendChild( fullscreenStyle );

        this._centerCanvas();

        this.glContext = this.canvas.getContext('webgl2', contextAttrs);
        this.isWebGL2 = (this.glContext !== null);

        if( !this.isWebGL2 )
            this.glContext = this.canvas.getContext('webgl', contextAttrs);

        if( !this.glContext )
            throw new Error('WebGL is not supported by your browser');

        this._installContextLossHandlers();

        return this.glContext;
    }

    //
    //  DESC: Set the baseline GL state from the settings (stencil, depth, winding, culling, blending)
    //        and the buffers clear() clears. Call after create() and settings.loadFromObj().
    //
    initGLState()
    {
        let gl = this.glContext;

        // Do we add stencil buffer
        if( settings.createStencilBuffer )
            gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);

        // Depth testing is off by default. Enable it?
        if( settings.enableDepthBuffer )
            gl.enable(gl.DEPTH_TEST);

        // Init the clear color
        gl.clearColor(0.0, 0.0, 0.0, 1.0);

        // Init the stencil clear mask based on the bit size of the mask
        // Stencil buffer can only be 1 or 8 bits per pixel
        if( settings.stencilBufferBitSize === 1 )
        {
            gl.stencilFunc(gl.ALWAYS, 1, 0x1);
            gl.stencilMask(0x1);
        }
        else if( settings.stencilBufferBitSize === 8 )
        {
            gl.stencilFunc(gl.ALWAYS, 1, 0xFF);
            gl.stencilMask(0xff);
        }

        // Identify the front face winding orientation
        if( settings.cullFrontFace === 'CCW' )
            gl.frontFace(gl.CCW);
        else if( settings.cullFrontFace === 'CW' )
            gl.frontFace(gl.CW);

        // Specify whether or not front- and/or back-facing polygons can be culled
        if( settings.cullFace === 'BACK' )
            gl.cullFace(gl.BACK);
        else if( settings.cullFace === 'FRONT' )
            gl.cullFace(gl.FRONT);
        else if( settings.cullFace === 'FRONT_AND_BACK' )
            gl.cullFace(gl.FRONT_AND_BACK);

        // Enable culling. Disabled by default
        if( settings.cullEnable )
            gl.enable(gl.CULL_FACE);

        // Enable alpha blending
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        // Make the zero texture the active texture
        gl.activeTexture(gl.TEXTURE0);

        // The buffers to clear each frame
        this.clearBufferMask = 0;

        if( settings.clearTargetBuffer )
            this.clearBufferMask |= gl.COLOR_BUFFER_BIT;

        if( settings.enableDepthBuffer )
            this.clearBufferMask |= gl.DEPTH_BUFFER_BIT;

        if( settings.clearStencilBuffer )
            this.clearBufferMask |= gl.STENCIL_BUFFER_BIT;

        this.clear();
    }

    //
    //  DESC: Clear the buffers set by initGLState() (start of each frame's render)
    //
    clear()
    {
        this.glContext.clear( this.clearBufferMask );
    }

    //
    //  DESC: Install the WebGL context lost/restored handlers. A lost context takes every texture,
    //        shader and buffer with it (GPU reset, a mobile browser dropping a background tab), and the
    //        managers don't keep the data to upload them again, so the page is reloaded when the
    //        context comes back. Saves and settings are already stored; the run in progress is lost.
    //
    _installContextLossHandlers()
    {
        this.canvas.addEventListener('webglcontextlost', (e) =>
        {
            // Without this the browser never restores the context
            e.preventDefault();
            console.warn('WebGL context lost');
        }, { passive: false });

        this.canvas.addEventListener('webglcontextrestored', () =>
        {
            console.warn('WebGL context restored, reloading the page');
            window.location.reload();
        });
    }

    //
    //  DESC: Size the canvas. The CSS (layout) size stays in logical/CSS pixels
    //        (settings.displayRes) while the backing store is scaled by the
    //        device pixel ratio so high-DPI screens render crisp instead of being
    //        upscaled from a smaller buffer. Input math stays in CSS pixels and is
    //        unaffected (it reads canvas.clientWidth/Height, not canvas.width/height).
    //
    _applyCanvasSize()
    {
        this.pixelRatio = Math.min( window.devicePixelRatio || 1, MAX_PIXEL_RATIO );

        // CSS / layout size in logical pixels
        this.canvas.style.width = `${settings.displayRes.w}px`;
        this.canvas.style.height = `${settings.displayRes.h}px`;

        // Backing store (drawing buffer) in physical pixels
        this.canvas.width = Math.round( settings.displayRes.w * this.pixelRatio );
        this.canvas.height = Math.round( settings.displayRes.h * this.pixelRatio );

        if( this.glContext )
            this.glContext.viewport( 0, 0, this.canvas.width, this.canvas.height );
    }

    //
    //  DESC: Center the canvas in the window (settings.centerInWnd). Always the window's size, not
    //        the display size passed to handleResolutionChange() (the size before fullscreen on exit).
    //
    _centerCanvas()
    {
        if( settings.centerInWnd )
        {
            this.canvas.style.left = `${(window.innerWidth - settings.displayRes.w) / 2}px`;
            this.canvas.style.top = `${(window.innerHeight - settings.displayRes.h) / 2}px`;
        }
    }

    //
    //  DESC: Handle the resolution change: resize the canvas to the new display size (dynamicResize
    //        or a fullscreen change) and center it in the window. Returns true when the display size changed, so
    //        the caller (eventManager) updates what depends on it (menus, cameras).
    //
    handleResolutionChange( width, height, fullscreenChange )
    {
        let resized = (settings.dynamicResize || fullscreenChange);

        if( resized )
        {
            settings.handleResolutionChange( width, height );
            this._applyCanvasSize();
        }

        this._centerCanvas();

        return resized;
    }

    // 
    //  DESC: The GL context
    //
    get gl()
    {
        return this.glContext;
    }

}

// 
//  DESC: Returns true if running on a mobile device (phone or tablet)
//
export function isMobile()
{
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
        || (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent));
}

export var device = new Device;
