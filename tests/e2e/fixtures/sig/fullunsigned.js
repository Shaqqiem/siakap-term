// @name        Hello button
// @version     1.0
// @author      IT team
// @description Adds a Hello button above the key button
// @grant       full
siakap.addButton({ label: "Hello", before: "btn-security-key", onClick: () => { window.__hello = (window.__hello || 0) + 1; } });
