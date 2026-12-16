/* Shared picture pool. Included pictures are resources/pack.js.
   Pictures added on this computer are resources/added.js, which is not published. */
function pictureTerms(entry) {
  const value = Math.round(Number(entry && entry.terms));
  if (!Number.isFinite(value)) return 90;
  return Math.max(1, Math.min(512, value));
}

function pictureId(entry) {
  if (entry.id) return entry.id;
  const text = entry.w + "x" + entry.h + ":" + entry.rgba;
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  entry.id = (hash >>> 0).toString(16);
  return entry.id;
}

function gamePool() {
  return (window.PACK || []).concat(window.ADDED || []);
}

function loadAdded() {
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "resources/added.js";
    script.onload = () => resolve();
    script.onerror = () => resolve();
    document.body.appendChild(script);
  });
}
