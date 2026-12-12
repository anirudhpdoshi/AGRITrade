/* dom-quiet.js — no-op DOM writes stay no-ops (owner, Dec 11 2026: "keep the app light — fix your code logic and loop").
   Measured on the Desk: ~2,000 DOM mutations a second at idle, almost all of them a module writing the same class, title
   or attribute a tile already had (className = …, classList.add of a class already there, setAttribute with the same value).
   Each write still costs the browser a style pass and wakes every MutationObserver, and some observers then re-ran their
   own pass — a loop. These guards drop a write when nothing would change; every real change goes through untouched. */
(function () {
  "use strict";
  var E = Element.prototype, H = root();
  function root() { return typeof HTMLElement !== "undefined" ? HTMLElement.prototype : null; }
  var cn = Object.getOwnPropertyDescriptor(E, "className");
  if (cn && cn.set) Object.defineProperty(E, "className", { configurable: true, enumerable: cn.enumerable, get: cn.get,
    set: function (v) { v = String(v); if (cn.get.call(this) !== v) cn.set.call(this, v); } });
  var sa = E.setAttribute;
  E.setAttribute = function (n, v) { if (this.getAttribute(n) === String(v)) return; return sa.call(this, n, v); };
  var ttl = H && Object.getOwnPropertyDescriptor(H, "title");
  if (ttl && ttl.set) Object.defineProperty(H, "title", { configurable: true, enumerable: ttl.enumerable, get: ttl.get,
    set: function (v) { v = String(v); if (ttl.get.call(this) !== v) ttl.set.call(this, v); } });
  var TL = DOMTokenList.prototype, add = TL.add, rem = TL.remove;
  TL.add = function () { for (var i = 0; i < arguments.length; i++) if (!this.contains(arguments[i])) return add.apply(this, arguments); };
  TL.remove = function () { for (var i = 0; i < arguments.length; i++) if (this.contains(arguments[i])) return rem.apply(this, arguments); };
  var sp = CSSStyleDeclaration.prototype.setProperty;
  CSSStyleDeclaration.prototype.setProperty = function (n, v, p) { if (this.getPropertyValue(n) === String(v) && (this.getPropertyPriority(n) || "") === (p || "")) return; return sp.call(this, n, v, p); };
})();
