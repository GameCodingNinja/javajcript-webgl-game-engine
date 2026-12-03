
// 
//  FILE NAME: defs.js
//  DESC:      misc defines
//

"use strict";

export const DEG_TO_RAD = 0.017453292519943295,
             RAD_TO_DEG = 57.29577951308232,
             EPSILON    = 8.854187817e-12,
             RGB_TO_DEC = 0.00390625,
             M_PI       = 3.141592653589793,  // pi
             M_PI_2     = 1.5707963267948966, // pi/2
             M_PI_4     = 0.7853981633974483, // pi/4
             M_1_PI     = 0.3183098861837907, // 1/pi
             M_2_PI     = 0.6366197723675814, // 2/pi
             M_2_SQRTPI = 1.1283791670955126, // 2/sqrt(pi)
             M_SQRT2    = 1.4142135623730951, // sqrt(2)
             M_SQRT1_2  = 0.7071067811865476; // 1/sqrt(2)
     
export const DEFAULT_ID = -1;

export const RESET_VELOCITY = true;

// EGenerationType
export const EGT_NULL         = 0,
             EGT_QUAD         = 1,
             EGT_SPRITE_SHEET = 2,
             EGT_SCALED_FRAME = 3,
             EGT_MESH_FILE    = 4,
             EGT_FONT         = 5;

// ECollisionType
export const ECT_NULL     = 0,
             ECT_POINT    = 1,
             ECT_CIRCLE   = 2,
             ECT_LINE     = 3,
             ECT_RECT     = 4,
             ECT_POLYGON  = 5;

// EProjectionType
export const EPT_NULL         = 0,
             EPT_PERSPECTIVE  = 1,
             EPT_ORTHOGRAPHIC = 2;

// EHorzAlignment
export const EHA_HORZ_LEFT    = 0,
             EHA_HORZ_CENTER  = 1,
             EHA_HORZ_RIGHT   = 2;

// EVertAlignment
export const EVA_VERT_TOP     = 0,
             EVA_VERT_CENTER  = 1,
             EVA_VERT_BOTTOM  = 2;

// Character codes
export const CHAR_CODE_SPACE   = 32,
             CHAR_CODE_NEWLINE = 10;

// EActionPress
export const EAP_IDLE = 0,
             EAP_DOWN = 1,
             EAP_UP   = 2;

// EDeviceId
export const DEVICE_NULL = -1,
             KEYBOARD    = 0,
             MOUSE       = 1,
             GAMEPAD     = 2,
             TOUCH       = 3;

// Sprite transform Bitmask

// Transform parameters
export const TRANSLATE	  = 0x01,
             ROTATE       = 0x02,
             SCALE        = 0x04,
             CENTER_POINT = 0x08,
             CROP_OFFSET  = 0x10;

// Translate parameters
export const TRANSFORM       = 0x20,
             WAS_TRANSFORMED = 0x40;

// Matrix rotation
export const MATRIX_ROTATION = 0x80;

// Visible bit
export const VISIBLE         = 0x100;
     
// ENodeType
export const ENT_NULL         = 0,
             ENT_OBJECT       = 1,
             ENT_SPRITE       = 2,
             ENT_UI_CONTROL   = 3;

// ESelection Message Arguments
export const ESMA_PRESS_TYPE  = 0,
             ESMA_DEVICE_TYPE = 1,
             ESMA_MOUSE_X     = 2,
             ESMA_MOUSE_Y     = 3;

// EMenu State Change Arguments
export const EMSC_STATE   = 0,
             EMSC_CONTROL = 1;

// EDynamicOffset
export const EDO_NULL        = 0,
             EDO_LEFT        = 1,
             EDO_RIGHT       = 2,
             EDO_HORZ_CENTER = 4,
             EDO_TOP         = 8,
             EDO_BOTTOM      = 16,
             EDO_VERT_CENTER = 32;

// ENavNode
export const ENAV_NODE_UP    = 0,
             ENAV_NODE_DOWN  = 1,
             ENAV_NODE_LEFT  = 2,
             ENAV_NODE_RIGHT = 3;

export const TOGGLE_STATE_ON  = true,
             TOGGLE_STATE_OFF = false;

// Value for no active control
export const NO_ACTIVE_CONTROL = -1;

// EControlScriptFunctions
export const ECSF_ON_ACTIVE   = 0,
             ECSF_ON_SELECTED = 1;

// EAccessOrder
export const EAO_SEQUENTIAL = 0,
             EAO_RANDOM     = 1;

// EOrientation
export const EO_HORIZONTAL = 0,
             EO_VERTICAL   = 1;
     
// EMirror
export const EM_NULL                = 0,
             EM_HORIZONTAL          = 1,
             EM_VERTICAL            = 2,
             EM_HORIZONTAL_VERTICAL = 3;

// EAIState
export const EAIS_FAILURE        = -1,
             EAIS_INIT           = 0,
             EAIS_ACTIVE         = 1,
             EAIS_SUCCESS        = 2;

// EAIBehavior
export const EAIB_NULL           = 0,
             EAIB_HEAD           = 1,
             EAIB_COMPOSITE      = 2,
             EAIB_DECORATOR      = 3,
             EAIB_LEAF_TASK      = 4,
             EAIB_CONDITION      = 5,
             EAIB_WAIT           = 6;

// EAIType
export const EAIT_NULL           = 0,
             EAIT_SEQUENCE       = 1,
             EAIT_FALLBACK       = 2,
             EAIT_REPEATER       = 3,
             EAIT_INVERTER       = 4,
             EAIT_ALWAYS_SUCCEED = 5,
             EAIT_ALWAYS_FAIL    = 6,
             EAIT_PARALLEL       = 7,
             EAIT_TIMEOUT        = 8,
             EAIT_COOLDOWN       = 9;

// EAICondition
export const EAIC_NULL           = 0,
             EAIC_UNTIL_SUCCESS  = 1,
             EAIC_UNTIL_FAILURE  = 2,
             EAIC_ALL_SUCCESS    = 3,
             EAIC_ALL_FAILURE    = 4,
             EAIC_UNTIL_COUNT    = 5,
             EAIC_MAIN           = 6,   // Parallel policies: the first child decides, the rest run in the background
             EAIC_ALL            = 7,   // ...every child has to succeed
             EAIC_ANY            = 8;   // ...the first child to finish decides

export const CULL_NULL    = 0,
             CULL_FULL    = 1,
             CULL_X_ONLY  = 2,
             CULL_Y_ONLY  = 3;

export const ESND_NULL    = 0,
             ESND_EFFECT  = 1,
             ESND_MUSIC   = 2,
             ESND_DIALOG  = 3;

// What a sound does when its fade finishes
export const ESND_FADE_NONE  = 0,
             ESND_FADE_PAUSE = 1,
             ESND_FADE_STOP  = 2;
