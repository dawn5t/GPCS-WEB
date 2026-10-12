// Router scroll restoration waits for the catalog's current result DOM.
let ready = Promise.resolve();
export function setCatalogReady(promise) { ready = promise; }
export function waitForCatalogReady() { return ready; }
