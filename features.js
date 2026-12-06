/* features.js — feature flags (owner, Dec 6 2026). A flag that is false hides the feature completely: nothing of it is
   published or run. ibkrLive: IBKR local live prices — the module is sealed inside the passcode vault at build time only
   while this flag is true, and runs only after the passcode is entered. Owner: "disabled for now — I will tell you when". */
window.DESK_FEATURES = Object.freeze({ ibkrLive: false });
