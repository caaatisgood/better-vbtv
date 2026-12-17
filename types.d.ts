// Add types for window.navigation for use in this file. See https://www.typescriptlang.org/docs/handbook/triple-slash-directives.html#-reference-types- for more info.
/// <reference types="navigation-api-types" />
// Types for crxjs's `?script` imports, used by utils/qualityBridge.ts to get the
// URL of src/qualityMainWorld.ts, which runs in the main world, the site's own
// JS world (a content script can't see the Video.js player). Without this, the
// import won't resolve.
/// <reference types="@crxjs/vite-plugin/client" />

declare const __DEBUG__: boolean;
