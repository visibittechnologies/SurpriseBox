let cards = [
    { title: 'Opening Your Vault...', note: 'Please wait... Unwrapping your Mystery Box surprises! ✨', duration: '0:00', showPhoto: false, showAudio: false }
];
let idx = 0;
const cardEl = document.getElementById('active-card');

let typewriterTimer = null;
function typeCardNote(text, animate) {
    if (typewriterTimer) { clearInterval(typewriterTimer); typewriterTimer = null; }
    const el = document.getElementById('card-note');
    if (!animate || !text) { el.textContent = text || ''; return; }
    el.textContent = '';
    const chars = Array.from(text);
    let pos = 0;
    const cursor = document.createElement('span');
    cursor.className = 'sb-cursor';
    el.appendChild(cursor);
    typewriterTimer = setInterval(() => {
        if (pos < chars.length) {
            cursor.insertAdjacentText('beforebegin', chars[pos++]);
        } else {
            clearInterval(typewriterTimer);
            typewriterTimer = null;
            cursor.remove();
        }
    }, 55);
}

function showStatusCard(title, note) {
    $('#shuffling-overlay').addClass('hidden');
    cards = [{ title, note, duration: '0:00', showPhoto: false, showAudio: false }];
    renderCard(0);
}

function getSafeLinkUrl(text, isLinkCard) {
    const raw = (text || '').trim();
    if (!raw) return '';
    let candidate = '';
    if (isLinkCard) {
        candidate = /^https?:\/\//i.test(raw) ? raw : (/^[^\s]+\.[^\s]{2,}/.test(raw) && !/^[a-z]+:/i.test(raw) ? 'https://' + raw : '');
    } else {
        const match = raw.match(/(https?:\/\/[^\s]+|www\.[^\s]+)/i);
        if (match) candidate = /^https?:\/\//i.test(match[0]) ? match[0] : 'https://' + match[0];
    }
    if (!candidate) return '';
    try {
        const parsed = new URL(candidate);
        return (parsed.protocol === 'http:' || parsed.protocol === 'https:') ? parsed.href : '';
    } catch (e) {
        return '';
    }
}

function renderCard(index) {
    const c = cards[index];
    if (!c) return;
    document.getElementById('card-tag').textContent = `${index + 1} / ${cards.length}`;
    const isTextCard = !c.showPhoto && !c.showAudio;
    document.getElementById('card-msg-badge').classList.toggle('hidden', !isTextCard);
    document.getElementById('card-media-title').classList.toggle('hidden', isTextCard);
    document.getElementById('card-title').textContent = c.title;
    document.getElementById('card-media-title').textContent = c.title;
    let displayNote = c.note || '';
    if (c.showPhoto && displayNote) {
        const sepIdx = displayNote.indexOf(' — ') !== -1 ? displayNote.indexOf(' — ') : displayNote.indexOf(' - ');
        displayNote = sepIdx !== -1 ? displayNote.slice(sepIdx + 3).trim() : '';
    }
    document.getElementById('card-note-wrap').classList.toggle('hidden', c.showPhoto && !displayNote);
    document.getElementById('card-note-wrap').classList.toggle('min-h-[220px]', isTextCard);
    typeCardNote(displayNote, isTextCard && displayNote && displayNote !== 'Decrypting your 12-Box Vault...');
    document.getElementById('card-duration').textContent = c.duration || '0:00';
    // Toggle media/link players and bind decrypted Blob URLs with lazy loader
    const photoWrap = document.getElementById('card-photo-wrap');
    const photoImg = document.getElementById('card-photo-img');
    const photoLoader = document.getElementById('card-photo-loader');
    const photoError = document.getElementById('card-photo-error');
    photoWrap.classList.toggle('hidden', !c.showPhoto);
    const hasPhotoUrl = !!(c.showPhoto && c.mediaUrl);
    photoImg.classList.toggle('hidden', !hasPhotoUrl);
    if (hasPhotoUrl) photoImg.src = c.mediaUrl;
    else photoImg.removeAttribute('src');
    photoError.classList.toggle('hidden', !(c.showPhoto && !c.mediaUrl && c.mediaError));
    const showLoaderState = !!(c.showPhoto && !c.mediaUrl && !c.mediaError);
    if (showLoaderState) document.getElementById('card-media-loader-text').textContent = 'Decrypting image...';
    photoLoader.classList.toggle('hidden', !showLoaderState);
    const audioEl = document.getElementById('card-audio-player');
    document.getElementById('card-audio-wrap').classList.toggle('hidden', !c.showAudio);
    audioEl.classList.toggle('hidden', !c.showAudio);
    const linkBtn = document.getElementById('card-link-btn');
    const safeUrl = getSafeLinkUrl(c.note, !!c.showLink);
    linkBtn.classList.toggle('hidden', !safeUrl);
    if (safeUrl) linkBtn.href = safeUrl;
    else linkBtn.removeAttribute('href');
    audioEl.pause();
    if (c.showAudio && c.mediaUrl) {
        if (audioEl.src !== c.mediaUrl) {
            audioEl.src = c.mediaUrl;
            audioEl.load();
        }
        document.getElementById('card-duration').textContent = 'Ready';
    } else {
        audioEl.removeAttribute('src');
        if (c.showAudio) document.getElementById('card-duration').textContent = c.mediaError ? 'Unavailable' : 'Decrypting...';
    }
    if (mediaBlobsReady) markCardViewed(c);
}

let mediaBlobsReady = false;
let totalUnlockBoxes = 0;

const viewedBoxes = new Set();
function markCardViewed(c) {
    if (c && c._boxCode && !viewedBoxes.has(c._boxCode) && window.SurpriseBoxClient) {
        viewedBoxes.add(c._boxCode);
        // Mark card as viewed on server & clear 9-box cycle once all cards in this batch are viewed
        SurpriseBoxClient.markBoxAsViewedAndPurgeLocalData(c._boxCode).catch(() => { });
        if (totalUnlockBoxes > 0 && viewedBoxes.size >= totalUnlockBoxes) {
            SurpriseBoxClient.setUnlockCycle([]);
        }
    }
}

function swipeCard(dir, step) {
    if (cards.length <= 1) return;
    const delta = typeof step === 'number' ? step : (dir > 0 ? -1 : 1);
    cardEl.style.transition = 'transform 220ms cubic-bezier(0.2, 0, 0, 1), opacity 220ms ease';
    cardEl.style.transform = `translateX(${dir * 110}%) rotate(${dir * 12}deg)`;
    cardEl.style.opacity = '0';
    setTimeout(() => {
        idx = (idx + delta + cards.length) % cards.length;
        renderCard(idx);
        cardEl.style.transition = 'none';
        cardEl.style.transform = 'scale(0.96)';
        cardEl.style.opacity = '0';
        requestAnimationFrame(() => {
            cardEl.style.transition = 'transform 220ms cubic-bezier(0.2, 0, 0, 1), opacity 220ms ease';
            cardEl.style.transform = '';
            cardEl.style.opacity = '1';
        });
    }, 220);
}

$('#btnPrevCard').on('click', function () { swipeCard(1, -1); });
$('#btnNextCard').on('click', function () { swipeCard(-1, 1); });
$(document).on('keydown', function (e) {
    if (e.key === 'ArrowLeft') swipeCard(1, -1);
    if (e.key === 'ArrowRight') swipeCard(-1, 1);
});

// Smooth mobile touch swipe (aligned with GlobalPda-Ireps messenger media swipe)
const SWIPE_THRESHOLD_PX = 50;
let touchStartX = null;
let touchCount = 0;
cardEl.style.touchAction = 'pan-y';
$(cardEl).off('touchstart.sbSwipe touchend.sbSwipe')
    .on('touchstart.sbSwipe', function (e) {
        if ($(e.target).closest('button, a, audio').length) return;
        const orig = e && e.originalEvent ? e.originalEvent : e;
        const touches = orig && orig.touches;
        touchCount = touches ? touches.length : 0;
        touchStartX = (touchCount === 1 && touches[0]) ? touches[0].clientX : null;
    })
    .on('touchend.sbSwipe', function (e) {
        const orig = e && e.originalEvent ? e.originalEvent : e;
        const changed = orig && orig.changedTouches;
        if (touchCount === 1 && touchStartX !== null && changed && changed.length === 1 && cards.length > 1) {
            const diffX = changed[0].clientX - touchStartX;
            if (Math.abs(diffX) > SWIPE_THRESHOLD_PX) {
                if (diffX < 0) swipeCard(-1, 1);
                else swipeCard(1, -1);
            }
        }
        touchStartX = null;
        touchCount = 0;
    });

// Desktop mouse drag fallback (ignores touch)
let startX = null;
cardEl.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.target.closest('button, a, audio') || cards.length <= 1) return;
    startX = e.clientX;
    cardEl.style.transition = 'none';
});
cardEl.addEventListener('pointermove', (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    cardEl.style.transform = `translateX(${dx}px) rotate(${dx * 0.05}deg)`;
});
cardEl.addEventListener('pointerup', (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > SWIPE_THRESHOLD_PX) swipeCard(dx > 0 ? 1 : -1, dx > 0 ? -1 : 1);
    else {
        cardEl.style.transition = 'transform 180ms ease-out';
        cardEl.style.transform = '';
    }
});
cardEl.addEventListener('pointercancel', () => {
    startX = null;
    cardEl.style.transition = '';
    cardEl.style.transform = '';
});

$('#btnShareWhatsApp, #btnShareInstagram').on('click', async function () {
    const isWhatsApp = this.id === 'btnShareWhatsApp';
    const c = cards[idx];
    if (!c) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
    grad.addColorStop(0, '#4F46E5');
    grad.addColorStop(0.5, '#9333EA');
    grad.addColorStop(1, '#F43F5E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1920);

    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.roundRect(80, 380, 920, 1140, 48);
    ctx.fill();

    await new Promise(resolve => {
        const logo = new Image();
        logo.onload = () => {
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(logo, 260, 440, 100, 100);
            resolve();
        };
        logo.onerror = resolve;
        logo.src = '/Content/Logo/Mysterybox-logo.png';
    });

    ctx.fillStyle = '#4F46E5';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(window.location.host || 'mysteryboxes.me', 385, 505);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText(c.title || 'Mystery Secret', 540, 640);

    if (c.showPhoto && c.mediaUrl) {
        let imgBottom = 700;
        await new Promise(resolve => {
            const pic = new Image();
            pic.onload = () => {
                const scale = Math.min(760 / pic.width, 560 / pic.height);
                const w = pic.width * scale, h = pic.height * scale;
                ctx.drawImage(pic, 540 - w / 2, 700, w, h);
                imgBottom = 700 + h;
                resolve();
            };
            pic.onerror = resolve;
            pic.src = c.mediaUrl;
        });
        const sep = (c.note || '').indexOf(' — ');
        const caption = sep !== -1 ? c.note.slice(sep + 3).trim() : '';
        if (caption) {
            ctx.fillStyle = '#374151';
            ctx.font = '38px sans-serif';
            ctx.fillText(caption, 540, Math.min(imgBottom + 65, 1440), 780);
        }
    } else {
        ctx.fillStyle = '#374151';
        ctx.font = '44px sans-serif';
        const words = (c.note || '').split(/\s+/);
        let line = '', y = 740;
        for (const w of words) {
            const test = line ? line + ' ' + w : w;
            if (ctx.measureText(test).width > 780) {
                ctx.fillText(line, 540, y);
                line = w;
                y += 62;
                if (y > 1380) break;
            } else {
                line = test;
            }
        }
        if (line && y <= 1380) ctx.fillText(line, 540, y);
    }

    const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
    const file = new File([blob], 'mystery-box-story.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
            await navigator.share({ files: [file] }); return;
        } catch (e) { }
    }
    const shareText = encodeURIComponent((c.title || 'Mystery Box') + (c.note ? '\n' + c.note : ''));
    window.open(isWhatsApp ? `https://wa.me/?text=${shareText}` : 'https://www.instagram.com/', '_blank');
});

// Fetch shuffled encrypted items from server (or IndexedDB) and decrypt in-browser with #key=
$(document).ready(async function () {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    if (mode === 'inbox' && window.SurpriseBoxClient) {
        // Show existing shuffling overlay & animate progress bar until all boxes are decrypted
        let shufflePct = 15, shuffleTimer = null;
        const setShufflePct = (p) => {
            shufflePct = p;
            $('#shuffle-progress-bar').css('width', p + '%');
            $('#shuffle-progress-pct').text(p + '%');
        };
        $('#shuffling-overlay').removeClass('hidden');
        setShufflePct(15);
        shuffleTimer = setInterval(() => {
            if (shufflePct < 88) setShufflePct(Math.min(88, shufflePct + 7));
        }, 180);
        const finishShuffleOverlay = () => {
            if (shuffleTimer) { clearInterval(shuffleTimer); shuffleTimer = null; }
            setShufflePct(100);
            setTimeout(() => $('#shuffling-overlay').addClass('hidden'), 320);
        };
        try {
            const [srvRes, localBoxes] = await Promise.all([fetch('/Home/GetMyBoxes', { cache: 'no-store' }), SurpriseBoxClient.getAllBoxes()]);
            const srv = await srvRes.json();
            const keyMap = {};
            (localBoxes || []).forEach(b => {
                if (b && b.boxCode && b.aesKey) keyMap[b.boxCode] = b.aesKey;
            });
            const allInbox = SurpriseBoxClient.filterRoom1Boxes(srv && srv.boxes);
            const cycleCodes = SurpriseBoxClient.getUnlockCycle();
            let inboxBoxes = allInbox.slice(0, 9);
            if (allInbox.length >= 9) {
                // Save 9-box unlock cycle in localStorage so partial progress (e.g. 5 opened, 4 close) persists on dashboard
                SurpriseBoxClient.setUnlockCycle(inboxBoxes.map(b => b.boxCode));
            } else if (cycleCodes.length > 0) {
                const cycleRemaining = allInbox.filter(b => cycleCodes.includes(b.boxCode));
                if (cycleRemaining.length > 0) {
                    inboxBoxes = cycleRemaining;
                } else {
                    SurpriseBoxClient.setUnlockCycle([]);
                    showStatusCard('Vault Locked (' + allInbox.length + ' / 9)', 'Collect all 9 boxes in Room 1 before shuffling & opening.');
                    return;
                }
            } else {
                showStatusCard('Vault Locked (' + allInbox.length + ' / 9)', 'Collect all 9 boxes in Room 1 before shuffling & opening.');
                return;
            }

            // Step 1: If aesKey is missing in local IndexedDB, pull from user's Firebase Firestore boxes
            if (inboxBoxes.some(bx => !keyMap[bx.boxCode]) && SurpriseBoxClient.syncFromFirestore) {
                const synced = await SurpriseBoxClient.syncFromFirestore().catch(() => []);
                (synced || []).forEach(b => {
                    if (b && b.boxCode && b.aesKey && !keyMap[b.boxCode]) keyMap[b.boxCode] = b.aesKey;
                });
            }
            // Step 2: If still missing, fallback to Firebase Firestore sharedBoxes collection
            if (inboxBoxes.some(bx => !keyMap[bx.boxCode]) && SurpriseBoxClient.getSharedBoxKey) {
                await Promise.all(inboxBoxes.filter(bx => !keyMap[bx.boxCode]).map(async (bx) => {
                    const sk = await SurpriseBoxClient.getSharedBoxKey(bx.boxCode).catch(() => null);
                    if (sk) {
                        keyMap[bx.boxCode] = sk;
                        if (SurpriseBoxClient.saveBoxMeta) {
                            SurpriseBoxClient.saveBoxMeta(bx.boxCode, sk).catch(() => { });
                        }
                    }
                }));
            }

            let allItems = [];
            totalUnlockBoxes = inboxBoxes.length;
            await Promise.all(inboxBoxes.map(async (bx) => {
                const k = keyMap[bx.boxCode];
                // Step 3: If aesKey is missing in both Local IndexedDB and Firebase, skip this box
                if (!k) {
                    console.warn('[Unlock] Missing aesKey, skipping box:', bx.boxCode);
                    return;
                }
                try {
                    const stRes = await fetch('/Home/GetBoxStatus?boxCode=' + encodeURIComponent(bx.boxCode), { cache: 'no-store' });
                    const st = await stRes.json();
                    if (st && st.success && Array.isArray(st.items) && st.items.length > 0) {
                        const decryptedBoxItems = await SurpriseBoxClient.decryptServerBoxItems(k, st.items);
                        decryptedBoxItems.forEach(obj => {
                            obj._boxCode = bx.boxCode;
                            obj._aesKey = k;
                            allItems.push(obj);
                        });
                    } else if (st && st.success && Array.isArray(st.items) && st.items.length === 0) {
                        console.warn('[Unlock] Cleaning empty/expired box:', bx.boxCode, st);
                        SurpriseBoxClient.markBoxAsViewedAndPurgeLocalData(bx.boxCode).catch(() => { });
                    } else {
                        console.warn('[Unlock] Box not unlocked or empty items:', bx.boxCode, st);
                    }
                } catch (e) { console.warn('[Unlock] Failed to load/decrypt box:', bx.boxCode, e); }
            }));
            // Fisher-Yates shuffle across all 12 Inbox boxes
            for (let i = allItems.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [allItems[i], allItems[j]] = [allItems[j], allItems[i]];
            }
            if (allItems.length > 0) {
                cards = allItems.map((item, i) => ({
                    title: (item.itemType || 'text').toUpperCase() + ' Mystery ' + (i + 1),
                    note: item.content || '',
                    duration: '0:18',
                    showPhoto: item.itemType === 'image',
                    showAudio: item.itemType === 'audio',
                    showLink: item.itemType === 'link',
                    _boxCode: item._boxCode,
                    _aesKey: item._aesKey
                }));
                renderCard(0);
                finishShuffleOverlay();
                // Decrypt Google Drive media (image, audio) in parallel with per-card refresh
                await Promise.all(inboxBoxes.map(async (bx) => {
                    const k = keyMap[bx.boxCode];
                    if (!k) return;
                    try {
                        await SurpriseBoxClient.fetchAndDecryptBoxMediaBlobs(bx.boxCode, k, cards, (updatedCard) => {
                            if (cards[idx] === updatedCard) renderCard(idx);
                        });
                    } catch (e) { }
                }));
                // Never leave any image/audio card stuck on "Decrypting..." if blob was missing
                mediaBlobsReady = true;
                cards.forEach(c => { if ((c.showPhoto || c.showAudio) && !c.mediaUrl) c.mediaError = true; });
                renderCard(idx);
            } else {
                finishShuffleOverlay();
                showStatusCard('No Decryptable Surprises', 'Local #keys were cleared or boxes are still locked.');
            }
        } catch (e) { finishShuffleOverlay(); }
        return;
    }

    const boxCode = params.get('box');
    const aesKey = (window.location.hash || '').replace('#key=', '');
    if (!boxCode || !aesKey || !window.SurpriseBoxClient) {
        showStatusCard('Missing Secret Key', 'Local #key was cleared from browser storage. Open this box using its original invite link.');
        return;
    }
    if (SurpriseBoxClient.saveBoxMeta) {
        await SurpriseBoxClient.saveBoxMeta(boxCode, aesKey, 9, 'UNLOCKED');
    }

    function showExpiredCard(msg) {
        showStatusCard('SurpriseBox Expired', msg);
        $('#card-tag').text('Expired');
        $('#btnPrevCard, #btnNextCard, #lblSwipeHint').addClass('hidden');
        $('#btnBackDashExpired').removeClass('hidden');
    }

    let decrypted = [];
    let serverExpired = false;
    try {
        const res = await fetch('/Home/GetBoxStatus?boxCode=' + encodeURIComponent(boxCode));
        const data = await res.json();
        if (data && data.success) {
            if (data.expired || data.hasViewed || data.status === 'EXPIRED') {
                serverExpired = true;
                if (SurpriseBoxClient.purgeBoxData) await SurpriseBoxClient.purgeBoxData(boxCode);
                showExpiredCard('This SurpriseBox has expired for you. Each unlocked box can only be viewed once per participant.');
                return;
            }
            if (data.items && data.items.length > 0) {
                decrypted = await SurpriseBoxClient.decryptServerBoxItems(aesKey, data.items);
            }
        }
    } catch (e) { /* Fallback to IndexedDB */ }

    if (!serverExpired && decrypted.length === 0) {
        decrypted = await SurpriseBoxClient.getShuffledUnlockedItems(boxCode, aesKey);
    }

    if (decrypted && decrypted.length > 0) {
        cards = decrypted.map((item, i) => ({
            title: (item.itemType || 'text').toUpperCase() + ' Mystery ' + (i + 1),
            note: item.content || '',
            duration: '0:18',
            showPhoto: item.itemType === 'image',
            showAudio: item.itemType === 'audio',
            showLink: item.itemType === 'link'
        }));
        idx = 0;
        renderCard(0);

        // Fetch and decrypt Google Drive media blobs for image/audio cards
        try {
            await SurpriseBoxClient.fetchAndDecryptBoxMediaBlobs(boxCode, aesKey, cards);
        } catch (e) { }
        mediaBlobsReady = true;
        cards.forEach(c => { if ((c.showPhoto || c.showAudio) && !c.mediaUrl) c.mediaError = true; });
        renderCard(idx);

        // Mark as viewed once on server & purge local key/items (current session keeps cards in memory)
        try {
            await SurpriseBoxClient.markBoxAsViewedAndPurgeLocalData(boxCode);
        } catch (e) { }
    } else {
        showStatusCard('Vault Locked', 'Collect all 9 surprises or check your secret #key link.');
    }
});
