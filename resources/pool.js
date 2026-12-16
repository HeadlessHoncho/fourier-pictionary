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

function picturesDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("fourier-pictionary-pictures", 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("added")) {
        request.result.createObjectStore("added", { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function storedPictures() {
  return picturesDatabase().then((db) => new Promise((resolve, reject) => {
    const request = db.transaction("added").objectStore("added").getAll();
    request.onsuccess = () => {
      const rows = request.result || [];
      rows.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
      resolve(rows);
    };
    request.onerror = () => reject(request.error);
  }));
}

function rememberPicture(entry) {
  const record = {
    id: pictureId(entry),
    w: entry.w,
    h: entry.h,
    terms: pictureTerms(entry),
    rgba: entry.rgba,
    addedAt: entry.addedAt || Date.now(),
  };
  return picturesDatabase().then((db) => new Promise((resolve, reject) => {
    const request = db.transaction("added", "readwrite").objectStore("added").put(record);
    request.onsuccess = () => resolve(record);
    request.onerror = () => reject(request.error);
  }));
}

function forgetPicture(id) {
  return picturesDatabase().then((db) => new Promise((resolve, reject) => {
    const request = db.transaction("added", "readwrite").objectStore("added").delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  }));
}
