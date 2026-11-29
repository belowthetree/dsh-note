/**
 * Host half of the `@belowthetree/dsh-floating-note` bundle.
 *
 * Notes, drafts, and panel state are browser-local; the whole feature renders
 * from the Client module that `package.json` exports as `./client`. Nothing is
 * registered on the Host, so this half only needs to keep the loader row alive.
 */
export function apply() {}
