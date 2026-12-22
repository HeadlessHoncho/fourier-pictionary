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
    const request = indexedDB.open("fourier-pictionary-pictures", 3);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("added")) {
        db.createObjectStore("added", { keyPath: "id" });
      }
      // Sequence frames live here, not on the picture record, so opening the
      // game does not load every PNG. Revisit compression later; see renderSequence.
      if (!db.objectStoreNames.contains("sequences")) {
        db.createObjectStore("sequences", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("circles")) {
        db.createObjectStore("circles", { keyPath: "id" });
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

function pictureRecord(entry) {
  const record = {
    id: pictureId(entry),
    w: entry.w,
    h: entry.h,
    terms: pictureTerms(entry),
    rgba: entry.rgba,
    addedAt: entry.addedAt || Date.now(),
  };
  if (entry.fourier === true || entry.fourier === false) record.fourier = entry.fourier;
  if (entry.circles === true || entry.circles === false) record.circles = entry.circles;
  record.answer = typeof entry.answer === "string" ? entry.answer : "";
  record.groups = pictureGroups(entry);
  return record;
}

function pictureGroups(entry) {
  const seen = new Set();
  const names = [];
  (entry && entry.groups || []).forEach((name) => {
    const clean = String(name || "").trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    names.push(clean);
  });
  return names;
}

function rememberPicture(entry) {
  return saveAdded(entry);
}

function saveAdded(entry, blobs, circleBlobs) {
  const record = pictureRecord(entry);
  return picturesDatabase().then((db) => new Promise((resolve, reject) => {
    const stores = ["added"];
    if (blobs !== undefined) stores.push("sequences");
    if (circleBlobs !== undefined) stores.push("circles");
    const tx = db.transaction(stores, "readwrite");
    tx.objectStore("added").put(record);
    if (blobs) tx.objectStore("sequences").put({ id: record.id, frames: blobs });
    else if (blobs === null) tx.objectStore("sequences").delete(record.id);
    if (circleBlobs) tx.objectStore("circles").put({ id: record.id, frames: circleBlobs });
    else if (circleBlobs === null) tx.objectStore("circles").delete(record.id);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
  }));
}

function loadSequence(id) {
  return picturesDatabase().then((db) => new Promise((resolve, reject) => {
    const request = db.transaction("sequences").objectStore("sequences").get(id);
    request.onsuccess = () => resolve((request.result && request.result.frames) || []);
    request.onerror = () => reject(request.error);
  }));
}

function loadCircleSequence(id) {
  return picturesDatabase().then((db) => new Promise((resolve, reject) => {
    const request = db.transaction("circles").objectStore("circles").get(id);
    request.onsuccess = () => resolve((request.result && request.result.frames) || []);
    request.onerror = () => reject(request.error);
  }));
}

function forgetPicture(id) {
  return picturesDatabase().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(["added", "sequences", "circles"], "readwrite");
    tx.objectStore("added").delete(id);
    tx.objectStore("sequences").delete(id);
    tx.objectStore("circles").delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  }));
}
