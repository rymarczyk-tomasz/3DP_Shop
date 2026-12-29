import { createHash } from "node:crypto";

// Sets the theme before the first paint, the way next-themes would. next-themes writes its own
// inline script, but that text changes with every build and cannot carry a nonce, because the root
// layout is also in the pages from the ISR cache. This text is fixed, so the strict policy allows
// it by its hash (src/lib/security/csp.ts). The key and the class are the defaults of next-themes.
export const themeScript = `(function(){var t=null;try{t=localStorage.getItem("theme")}catch(e){}if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";var d=document.documentElement;d.classList.remove("light","dark");d.classList.add(t);d.style.colorScheme=t})()`;

export const themeScriptHash = `'sha256-${createHash("sha256").update(themeScript).digest("base64")}'`;
