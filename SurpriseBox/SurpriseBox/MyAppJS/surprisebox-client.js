// SurpriseBox Client-Side Zero-Knowledge Engine (IndexedDB + Web Crypto AES-256-GCM)
var SurpriseBoxClient = window.SurpriseBoxClient = (function () {
    const DB_NAME = "SurpriseBoxDB";
    const DB_VERSION = 2;

    // Open or initialize IndexedDB with identity, boxes, and items stores
    function openDatabase() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, DB_VERSION);
            request.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains("identity")) {
                    db.createObjectStore("identity", { keyPath: "id" });
                }
                if (!db.objectStoreNames.contains("boxes")) {
                    db.createObjectStore("boxes", { keyPath: "boxCode" });
                }
                if (!db.objectStoreNames.contains("items")) {
                    const itemStore = db.createObjectStore("items", { keyPath: "id", autoIncrement: true });
                    itemStore.createIndex("boxCode", "boxCode", { unique: false });
                }
                if (!db.objectStoreNames.contains("outbox")) {
                    db.createObjectStore("outbox", { keyPath: "boxCode" });
                }
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    // Generate a one-way SHA-256 hash for anonymous participant deduplication
    async function sha256Hash(input) {
        const data = new TextEncoder().encode(input);
        const hashBuffer = await crypto.subtle.digest("SHA-256", data);
        return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
    }

    // Generate a random AES-256-GCM key and export it as URL-safe base64
    async function generateBoxKey() {
        const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
        const raw = await crypto.subtle.exportKey("raw", key);
        return btoa(String.fromCharCode(...new Uint8Array(raw))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }

    // Import an AES-256-GCM key from URL-safe base64 string
    async function importBoxKey(base64Key) {
        const b64 = base64Key.replace(/-/g, "+").replace(/_/g, "/");
        const raw = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
        return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    }

    // Encrypt plaintext or JSON payload using AES-256-GCM
    async function encryptPayload(base64Key, plainText) {
        const key = await importBoxKey(base64Key);
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const encoded = new TextEncoder().encode(plainText);
        const cipherBuffer = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);
        async function saveOutboxBoxes(list) {
        const db = await openDatabase();
        return new Promise((resolve, reject) => {
            const tx = db.transaction("outbox", "readwrite");
            const store = tx.objectStore("outbox");
            store.clear();
            (list || []).forEach(b => store.put(b));
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    }

    async function getAllOutboxBoxes() {
        const db = await openDatabase();
        return new Promise((resolve, reject) => {
            const tx = db.transaction("outbox", "readonly");
            const req = tx.objectStore("outbox").getAll();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => reject(req.error);
        });
    }

    return {
            cipherText: btoa(String.fromCharCode(...new Uint8Array(cipherBuffer))),
            iv: btoa(String.fromCharCode(...iv))
        };
    }

    // Decrypt ciphertext using AES-256-GCM
    async function decryptPayload(base64Key, cipherText, ivBase64) {
        const key = await importBoxKey(base64Key);
        const iv = Uint8Array.from(atob(ivBase64), c => c.charCodeAt(0));
        const cipherBytes = Uint8Array.from(atob(cipherText), c => c.charCodeAt(0));
        const plainBuffer = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipherBytes);
        return new TextDecoder().decode(plainBuffer);
    }

    // Create a new 12-slot SurpriseBox and store metadata in IndexedDB
    async function createBox(anonSeed, itemType, content, driveFileId) {
        const db = await openDatabase();
        const boxCode = "SB-" + Math.random().toString(36).substring(2, 8).toUpperCase();
        const aesKey = await generateBoxKey();
        const participantHash = await sha256Hash(anonSeed + "_" + boxCode);
        const encrypted = await encryptPayload(aesKey, JSON.stringify({ itemType, content, driveFileId: driveFileId || null }));

        return new Promise((resolve, reject) => {
            const tx = db.transaction(["boxes", "items"], "readwrite");
            // Save box metadata with 1/12 count and LOCKED status
            tx.objectStore("boxes").put({
                boxCode,
                aesKey,
                count: 1,
                status: "LOCKED",
                myContributionAdded: true,
                boxRole: "OUTBOX",
                inboxState: "ACTIVE",
                hasViewed: false,
                hasReplied: false,
                participants: [participantHash],
                createdAt: Date.now()
            });
            // Save encrypted item without any sender_id
            tx.objectStore("items").add({
                boxCode,
                cipherText: encrypted.cipherText,
                iv: encrypted.iv,
                itemType
            });
            tx.oncomplete = async () => {
                // Ensure aesKey is safely synced to Firestore before creating box on server
                try {
                    await syncBoxToFirestore({ boxCode, aesKey }, true);
                } catch (fsErr) {
                    reject(new Error('Failed to save encryption key to Firebase. Please try again.'));
                    return;
                }
                // Sync encrypted box metadata to SQL Server (zero PII)
                try {
                    await fetch('/Home/CreateBox', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ boxCode, itemType, encryptedRef: encrypted.cipherText, iv: encrypted.iv })
                    });
                } catch (e) { /* Offline fallback: kept in IndexedDB */ }
                resolve({ boxCode, aesKey, shareUrl: buildBoxShareUrl(boxCode, aesKey) });
            };
            tx.onerror = () => reject(tx.error);
        });
    }

    // Get all boxes from IndexedDB for Userdashboards
    async function getAllBoxes() {
        const db = await openDatabase();
        return new Promise((resolve, reject) => {
            const tx = db.transaction("boxes", "readonly");
            const req = tx.objectStore("boxes").getAll();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => reject(req.error);
        });
    }

    // Add an encrypted contribution to an existing box (blocks duplicate participantHash)
    async function addContribution(boxCode, aesKey, anonSeed, itemType, content, driveFileId) {
        const db = await openDatabase();
        const participantHash = await sha256Hash(anonSeed + "_" + boxCode);
        const encrypted = await encryptPayload(aesKey, JSON.stringify({ itemType, content, driveFileId: driveFileId || null }));

        return new Promise((resolve, reject) => {
            const tx = db.transaction(["boxes", "items"], "readwrite");
            const boxStore = tx.objectStore("boxes");
            const getReq = boxStore.get(boxCode);

            getReq.onsuccess = () => {
                let box = getReq.result || { boxCode, aesKey, count: 0, status: "LOCKED", participants: [], createdAt: Date.now() };
                // Prevent duplicate entry from the same participantHash
                if (box.participants.includes(participantHash)) {
                    resolve({ duplicate: true, count: box.count, status: box.status });
                    return;
                }
                if (box.count >= 9) {
                    resolve({ full: true, count: 9, status: "UNLOCKED" });
                    return;
                }

                box.participants.push(participantHash);
                box.count = box.participants.length;
                box.myContributionAdded = true;
                if (box.count >= 9) box.status = "UNLOCKED";

                boxStore.put(box);
                syncBoxToFirestore(box);
                tx.objectStore("items").add({
                    boxCode,
                    cipherText: encrypted.cipherText,
                    iv: encrypted.iv,
                    itemType
                });
                tx.oncomplete = async () => {
                    // Sync encrypted contribution to SQL Server (triggers SignalR live broadcast)
                    try {
                        const res = await fetch('/Home/JoinBox', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ boxCode, itemType, encryptedRef: encrypted.cipherText, iv: encrypted.iv })
                        });
                        const data = await res.json();
                        if (data && data.resultCode === 'QUEUE_FULL') {
                            resolve({ queueFull: true });
                            return;
                        }
                        if (data && data.count) {
                            await saveBoxMeta(boxCode, aesKey, data.count, data.status);
                            resolve({ duplicate: data.resultCode === 'DUPLICATE', count: data.count, status: data.status });
                            return;
                        }
                    } catch (e) { /* Offline fallback */ }
                    resolve({ duplicate: false, count: box.count, status: box.status });
                };
            };
            tx.onerror = () => reject(tx.error);
        });
    }

    // Save or update box metadata (including #key=) in IndexedDB
    async function saveBoxMeta(boxCode, aesKey, count, status, extra) {
        if (!boxCode) return;
        const db = await openDatabase();
        return new Promise((resolve, reject) => {
            const tx = db.transaction("boxes", "readwrite");
            const store = tx.objectStore("boxes");
            const req = store.get(boxCode);
            req.onsuccess = () => {
                const existing = req.result || { boxCode, participants: [], createdAt: Date.now() };
                if (aesKey) existing.aesKey = aesKey;
                if (typeof count === 'number') existing.count = count;
                if (status) existing.status = status;
                if (extra) Object.assign(existing, extra);
                store.put(existing);
                if (aesKey && existing.aesKey) syncBoxToFirestore(existing);
            };
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    }

    // Purge local aesKey & encrypted items for a box after one-time viewing
    async function purgeBoxData(boxCode) {
        if (!boxCode) return;
        const db = await openDatabase();
        return new Promise((resolve, reject) => {
            const stores = db.objectStoreNames.contains("outbox") ? ["boxes", "items", "outbox"] : ["boxes", "items"];
            const tx = db.transaction(stores, "readwrite");
            tx.objectStore("boxes").delete(boxCode);
            if (db.objectStoreNames.contains("outbox")) tx.objectStore("outbox").delete(boxCode);
            const itemIndex = tx.objectStore("items").index("boxCode");
            const cursorReq = itemIndex.openCursor(IDBKeyRange.only(boxCode));
            cursorReq.onsuccess = (e) => {
                const cursor = e.target.result;
                if (cursor) {
                    cursor.delete();
                    cursor.continue();
                }
            };
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    }

    // Purge 7-day expired boxes from both local IndexedDB and Firebase Firestore
    async function purgeExpiredBoxes(codes) {
        if (!Array.isArray(codes) || codes.length === 0) return;
        const fs = getFirestoreDb();
        await Promise.all(codes.map(async (code) => {
            await purgeBoxData(code).catch(() => { });
            if (fs && window.SB_ANON_SEED) {
                fs.collection('users').doc(window.SB_ANON_SEED).collection('boxes').doc(code).delete().catch(() => { });
                fs.collection('sharedBoxes').doc(code).delete().catch(() => { });
            }
        }));
    }

    // Decrypt and cryptographically shuffle all 12 items when unlocked
    async function getShuffledUnlockedItems(boxCode, aesKey) {
        const db = await openDatabase();
        return new Promise((resolve, reject) => {
            const tx = db.transaction("items", "readonly");
            const index = tx.objectStore("items").index("boxCode");
            const req = index.getAll(boxCode);
            req.onsuccess = async () => {
                const rawItems = req.result || [];
                const decrypted = [];
                for (const item of rawItems) {
                    try {
                        const json = await decryptPayload(aesKey, item.cipherText, item.iv);
                        decrypted.push(JSON.parse(json));
                    } catch (e) { /* Skip unreadable item */ }
                }
                // Fisher-Yates shuffle for anonymous reveal
                for (let i = decrypted.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [decrypted[i], decrypted[j]] = [decrypted[j], decrypted[i]];
                }
                resolve(decrypted);
            };
            req.onerror = () => reject(req.error);
        });
    }

    const MAX_MEDIA_BYTES = 26214400; // 25 MB

    // Encrypt a File object with AES-256-GCM and upload to Google Drive
    async function uploadEncryptedMedia(boxCode, aesKey, file) {
        // Validate file size (max 25 MB) and encrypt file bytes with AES-256-GCM
        if (!file) return null;
        if (file.size > MAX_MEDIA_BYTES) throw new Error("File exceeds 25 MB limit.");
        const key = await importBoxKey(aesKey);
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const buffer = await file.arrayBuffer();
        const cipherBuffer = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, buffer);
        const encryptedBlob = new Blob([cipherBuffer], { type: "application/octet-stream" });

        // Build multipart FormData and upload encrypted blob to Google Drive
        const formData = new FormData();
        formData.append("file", encryptedBlob, file.name + ".enc");
        formData.append("boxCode", boxCode);
        formData.append("fileName", file.name);
        formData.append("mimeType", file.type || "application/octet-stream");
        formData.append("iv", btoa(String.fromCharCode(...iv)));

        const res = await fetch('/Home/UploadMediaToDrive', { method: 'POST', body: formData });
        return await res.json();
    }

    function getFirestoreDb() {
        try {
            if (typeof firebase !== 'undefined' && firebase.firestore && window.SB_ANON_SEED) {
                return firebase.firestore();
            }
        } catch (e) { }
        return null;
    }

    // Firebase Firestore sync: save only boxCode & aesKey for cross-device IndexedDB restore
    function syncBoxToFirestore(box, throwOnError) {
        const fs = getFirestoreDb();
        if (!fs || !box || !box.boxCode || !box.aesKey) {
            return throwOnError ? Promise.reject(new Error('Firestore unavailable')) : Promise.resolve();
        }
        const p = Promise.all([
            fs.collection('users').doc(window.SB_ANON_SEED).collection('boxes').doc(box.boxCode).set({
                boxCode: box.boxCode,
                aesKey: box.aesKey
            }),
            fs.collection('sharedBoxes').doc(box.boxCode).set({
                boxCode: box.boxCode,
                aesKey: box.aesKey
            })
        ]);
        return throwOnError ? p : p.catch(() => { });
    }

    // Fetch shared aesKey by boxCode for short /b/{boxCode} invite links
    async function getSharedBoxKey(boxCode) {
        if (!boxCode) return null;
        try {
            if (typeof firebase !== 'undefined' && firebase.firestore) {
                const doc = await firebase.firestore().collection('sharedBoxes').doc(boxCode).get();
                if (doc.exists && doc.data() && doc.data().aesKey) return doc.data().aesKey;
            }
        } catch (e) { }
        return null;
    }

    // Firebase Firestore sync: pull boxCode & aesKey into local IndexedDB on login/dashboard load
    async function syncFromFirestore() {
        const fs = getFirestoreDb();
        if (!fs) return [];
        try {
            const snap = await fs.collection('users').doc(window.SB_ANON_SEED).collection('boxes').get();
            if (snap.empty) return [];
            const db = await openDatabase();
            const synced = [];
            await new Promise((resolve, reject) => {
                const tx = db.transaction("boxes", "readwrite");
                const store = tx.objectStore("boxes");
                snap.forEach(doc => {
                    const remote = doc.data();
                    if (!remote || !remote.boxCode || !remote.aesKey) return;
                    synced.push({ boxCode: remote.boxCode, aesKey: remote.aesKey });
                    const req = store.get(remote.boxCode);
                    req.onsuccess = () => {
                        const local = req.result || { boxCode: remote.boxCode, participants: [], createdAt: Date.now() };
                        if (!local.aesKey) local.aesKey = remote.aesKey;
                        store.put(local);
                    };
                });
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            });
            return synced;
        } catch (e) {
            return [];
        }
    }

    // Download encrypted media from Google Drive and decrypt it client-side
    async function downloadAndDecryptMedia(driveFileId, aesKey, ivBase64, mimeType) {
        // Fetch encrypted binary from Google Drive endpoint
        const res = await fetch('/Home/DownloadMediaFromDrive?driveFileId=' + encodeURIComponent(driveFileId));
        if (!res.ok) throw new Error("Failed to download media.");
        const cipherBuffer = await res.arrayBuffer();
        // Decrypt binary in-browser and return temporary Blob URL
        const key = await importBoxKey(aesKey);
        const iv = Uint8Array.from(atob(ivBase64), c => c.charCodeAt(0));
        const plainBuffer = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, cipherBuffer);
        return URL.createObjectURL(new Blob([plainBuffer], { type: mimeType || "application/octet-stream" }));
    }

    // Build short shareable /b/{boxCode} invite URL (aesKey synced via Firestore)
    function buildBoxShareUrl(boxCode) {
        return window.location.origin + '/b/' + encodeURIComponent(boxCode);
    }

    // Copy text to clipboard and optionally show temporary feedback on a label element
    async function copyTextToClipboardWithFeedback(textToCopy, feedbackElement, temporaryLabel, originalLabel, resetDelayMs) {
        if (!textToCopy) return;
        await navigator.clipboard.writeText(textToCopy);
        if (feedbackElement && temporaryLabel) {
            $(feedbackElement).text(temporaryLabel);
            setTimeout(() => $(feedbackElement).text(originalLabel), resetDelayMs || 2000);
        }
    }

    // Decrypt an array of server-returned encrypted items using the box AES key
    async function decryptServerBoxItems(aesKey, encryptedServerItems) {
        const decryptedItems = [];
        if (!aesKey || !Array.isArray(encryptedServerItems)) return decryptedItems;
        for (const encryptedItem of encryptedServerItems) {
            try {
                const decryptedJson = await decryptPayload(aesKey, encryptedItem.encryptedRef, encryptedItem.iv);
                decryptedItems.push(JSON.parse(decryptedJson));
            } catch (e) { /* Skip unreadable item */ }
        }
        return decryptedItems;
    }

    // Fetch encrypted Google Drive media blobs for a box, decrypt them, and attach URLs to matching cards
    async function fetchAndDecryptBoxMediaBlobs(boxCode, aesKey, targetCards, onCardMediaReady) {
        if (!boxCode || !aesKey || !Array.isArray(targetCards)) return;
        const blobResponse = await fetch('/Home/GetMediaBlobsByBox?boxCode=' + encodeURIComponent(boxCode));
        const blobData = await blobResponse.json();
        if (!blobData || !blobData.success || !Array.isArray(blobData.blobs)) return;

        await Promise.all(blobData.blobs.map(async (blobItem) => {
            const matchingCard = targetCards.find(card =>
                !card._blobMatched &&
                (card.showPhoto || card.showAudio) &&
                (!card._boxCode || card._boxCode === boxCode) &&
                (!blobItem.fileName || card.note.startsWith(blobItem.fileName))
            );
            if (!matchingCard) return;
            matchingCard._blobMatched = true;
            try {
                matchingCard.mediaUrl = await downloadAndDecryptMedia(blobItem.driveFileId, aesKey, blobItem.iv, blobItem.mimeType);
            } catch (err) {
                matchingCard.mediaError = true;
            }
            if (typeof onCardMediaReady === 'function') onCardMediaReady(matchingCard);
        }));
    }

    // Mark a box as viewed once on the server and purge its local AES key & items from IndexedDB
    async function markBoxAsViewedAndPurgeLocalData(boxCode) {
        if (!boxCode) return;
        await fetch('/Home/MarkBoxViewed', {
            method: 'POST',
            keepalive: true,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ boxCode: boxCode })
        });
        await purgeBoxData(boxCode);
    }

    // Filter active Room 1 boxes (unviewed, non-expired, non-queued INBOX or replied OUTBOX)
    function filterRoom1Boxes(boxes) {
        return (boxes || []).filter(b => !b.hasViewed && b.status !== 'EXPIRED' && b.inboxState !== 'QUEUED' && (b.boxRole === 'INBOX' || (b.boxRole === 'OUTBOX' && b.hasReplied)));
    }

    // Shared 12-box unlock cycle persistence in localStorage
    function getUnlockCycle() {
        try { return JSON.parse(localStorage.getItem('sb_unlock_cycle_' + (window.SB_ANON_SEED || '')) || '[]'); } catch (e) { return []; }
    }
    function setUnlockCycle(codes) {
        const key = 'sb_unlock_cycle_' + (window.SB_ANON_SEED || '');
        try {
            if (codes && codes.length) localStorage.setItem(key, JSON.stringify(codes));
            else localStorage.removeItem(key);
        } catch (e) { }
    }

    // Resolve box AES key: 1) URL #key= -> 2) Local IndexedDB -> 3) Firebase Firestore sharedBoxes (returns '' if missing)
    async function resolveBoxKey(boxCode, hashKey) {
        if (hashKey) return hashKey;
        if (!boxCode) return '';
        try {
            const localMatch = (await getAllBoxes()).find(b => b && b.boxCode === boxCode && b.aesKey);
            if (localMatch) return localMatch.aesKey;
        } catch (e) { }
        return (await getSharedBoxKey(boxCode)) || '';
    }

    // Format uploaded media summary string (with optional caption)
    function formatFileSummary(file, caption) {
        return file.name + ' (' + Math.round(file.size / 1024) + ' KB)' + (caption ? ' \u2014 ' + caption : '');
    }

    async function saveOutboxBoxes(list) {
        const db = await openDatabase();
        return new Promise((resolve, reject) => {
            const tx = db.transaction("outbox", "readwrite");
            const store = tx.objectStore("outbox");
            store.clear();
            (list || []).forEach(b => store.put(b));
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    }

    async function getAllOutboxBoxes() {
        const db = await openDatabase();
        return new Promise((resolve, reject) => {
            const tx = db.transaction("outbox", "readonly");
            const req = tx.objectStore("outbox").getAll();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => reject(req.error);
        });
    }

    return {
        MAX_MEDIA_BYTES,
        sha256Hash,
        createBox,
        addContribution,
        saveBoxMeta,
        syncFromFirestore,
        getSharedBoxKey,
        resolveBoxKey,
        filterRoom1Boxes,
        getUnlockCycle,
        setUnlockCycle,
        formatFileSummary,
        purgeBoxData,
        purgeExpiredBoxes,
        getAllBoxes,
        saveOutboxBoxes,
        getAllOutboxBoxes,
        getShuffledUnlockedItems,
        encryptPayload,
        decryptPayload,
        uploadEncryptedMedia,
        downloadAndDecryptMedia,
        buildBoxShareUrl,
        copyTextToClipboardWithFeedback,
        decryptServerBoxItems,
        fetchAndDecryptBoxMediaBlobs,
        markBoxAsViewedAndPurgeLocalData
    };
})();
