// pdf.js includes a Node-only canvas adapter that calls
// require("@napi-rs/canvas"). The browser build never runs it, but One's dev
// module scanner follows the require call and tries to bundle the native
// addon. one.config.ts aliases "@napi-rs/canvas" to this browser stub.

export function createCanvas(): never {
  throw new Error("@napi-rs/canvas is not available in the browser.");
}
