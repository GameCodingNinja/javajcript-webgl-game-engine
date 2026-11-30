// 
//  FILE NAME: eslint.config.mjs
//  DESC:      ESLint config for the library, the games and their webpack configs
//             (ESLint finds it from any folder below, so one file covers them all)
//

import js from "@eslint/js";
import globals from "globals";

export default [
    // Retired code, built bundles, archived source art, Amp scratch files
    { ignores: ["obsolete/**", "**/bundle.js", "**/development/**", ".amp/**"] },

    js.configs.recommended,

    // Game and engine code: ES modules in the browser. The ES version is pinned (not "latest"):
    // move it forward when newer syntax is wanted and the target browsers support it
    {
        files: ["**/*.js"],
        languageOptions: {
            ecmaVersion: 2022,
            sourceType: "module",
            globals: { ...globals.browser }
        }
    },

    // Webpack configs run in Node as CommonJS
    {
        files: ["**/webpack.config.js"],
        languageOptions: {
            sourceType: "commonjs",
            globals: { ...globals.node }
        }
    }
];
