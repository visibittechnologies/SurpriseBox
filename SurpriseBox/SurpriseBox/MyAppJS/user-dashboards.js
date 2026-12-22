// Render live X/9 vault progress, dynamic 9 slots, and unlock button
var urlParams = new URLSearchParams(window.location.search);
let activeRole = (urlParams.get('tab') || '').toUpperCase() === 'OUTBOX' ? 'OUTBOX' : 'INBOX';

function renderVaultDashboard(count, status, latest, openedCount, tabBoxes) {
    const cfg = window.SB_PAGE || {};
    const logoBaseUrl = cfg.logoBaseUrl || '/Content/Logo/';
    const createUrl = cfg.createUrl || '/Home/CreateSurpriBox';
    const unlockUrl = cfg.unlockUrl || '/Home/UnlockAnimation';

    const opened = openedCount || 0;
    const totalInCycle = Math.min(9, count + opened);
    const pct = Math.min(100, Math.round((totalInCycle / 9) * 100));
    $('#lblBoxesCollected').text(opened > 0 ? (count + ' / 9 Remaining') : (count + ' / 9 Boxes Collected'));
    $('#lblBoxesRemaining').text(opened > 0 ? (opened + ' opened · ' + count + ' surprises left to reveal.') : (count >= 9 ? 'All 9 boxes collected! Ready to unlock.' : 'Collect ' + (9 - count) + ' more boxes to unlock and shuffle.'));
    $('#barBoxesProgress').removeClass('w-1/3 w-0').css('width', pct + '%');
    $('#lblVaultSlotsCount').text(opened > 0 ? (opened + ' Opened \u00b7 ' + count + ' Close') : (count + ' filled \u00b7 ' + (9 - count) + ' left'));

    const colors = ['bg-coral-soft text-warm-coral border-warm-coral/30', 'bg-primary-soft text-primary border-primary/30', 'bg-amber-soft text-amber-gold border-amber-gold/30', 'bg-mint-soft text-mint-teal border-mint-teal/30'];
    let slotsHtml = '';
    for (let i = 0; i < 9; i++) {
        if (i < opened) {
            // Render already-viewed slots with open box icon ("Opened")
            const cls = colors[i % colors.length];
            slotsHtml += '<div class="rounded-lg p-md border flex flex-col items-center justify-center gap-xs text-center min-h-[104px] opacity-75 ' + cls + '"><img src="' + logoBaseUrl + 'Mysterybox-logo.png" alt="Opened Box" class="w-14 h-14 object-contain" /><span class="font-label text-label-sm">Opened</span></div>';
        } else if (i < opened + count) {
            // Render remaining unviewed slots with closed/locked box icon (clickable "Tap to Reply" if claimed INBOX has no reply yet)
            const cls = colors[i % colors.length];
            const slotBox = Array.isArray(tabBoxes) ? tabBoxes[i - opened] : null;
            if (slotBox && slotBox.boxRole === 'INBOX' && !slotBox.hasReplied && slotBox.boxCode) {
                slotsHtml += '<a href="/Home/AddContribution?box=' + encodeURIComponent(slotBox.boxCode) + '" class="rounded-lg p-md border flex flex-col items-center justify-center gap-xs text-center min-h-[104px] anim-wiggle hover:border-primary transition-colors ' + cls + '"><img src="' + logoBaseUrl + 'surprise-2-50kb.png" alt="Mystery Box" class="w-14 h-14 object-contain anim-box-logo" style="animation-delay:' + (i * 180) + 'ms;" /><span class="font-label text-label-sm">Mystery ' + (i + 1) + '</span><span class="text-[10px] font-semibold text-primary">Tap to Reply</span></a>';
            } else {
                slotsHtml += '<div class="rounded-lg p-md border flex flex-col items-center justify-center gap-xs text-center min-h-[104px] anim-wiggle ' + cls + '"><img src="' + logoBaseUrl + 'surprise-2-50kb.png" alt="Mystery Box" class="w-14 h-14 object-contain anim-box-logo" style="animation-delay:' + (i * 180) + 'ms;" /><span class="font-label text-label-sm">Mystery ' + (i + 1) + '</span></div>';
            }
        } else {
            slotsHtml += '<button type="button" onclick="window.location.href=\'' + createUrl + '\'" class="rounded-lg bg-surface p-md border border-dashed border-outline flex flex-col items-center justify-center gap-xs text-center min-h-[104px] hover:border-primary hover:bg-primary-soft/30 transition-colors"><span class="material-symbols-outlined text-[22px] text-on-surface-muted">add</span><span class="font-label text-label-sm text-on-surface-muted">Invite</span></button>';
        }
    }
    $('#vaultSlotsGrid').html(slotsHtml);

    const $unlockBtn = $('[data-component-id="button-primary-disabled"]');
    const isExpired = !!(latest && (latest.hasViewed || status === 'EXPIRED'));
    if (isExpired) {
        $('#lblBoxesRemaining').text('You have already viewed this box. One-time reveal expired.');
        $unlockBtn
            .prop('disabled', true)
            .removeClass('bg-gradient-to-r from-primary via-orchid-purple to-warm-coral text-on-primary cursor-pointer')
            .addClass('cursor-not-allowed bg-surface text-on-surface-muted opacity-70')
            .off('click')
            .find('span:last').text('Viewed & Expired');
    } else if (activeRole !== 'OUTBOX' && (count >= 9 || status === 'UNLOCKED')) {
        $unlockBtn
            .prop('disabled', false)
            .removeClass('cursor-not-allowed bg-surface text-on-surface-muted opacity-70')
            .addClass('bg-gradient-to-r from-primary via-orchid-purple to-warm-coral text-on-primary cursor-pointer')
            .off('click')
            .on('click', function () {
                window.showLoader('Unlocking your Mystery Boxes...');
                window.location.href = unlockUrl + '?mode=inbox';
            })
            .find('span:last').text('Shuffle & Open All');
    } else {
        $unlockBtn
            .prop('disabled', true)
            .removeClass('bg-gradient-to-r from-primary via-orchid-purple to-warm-coral text-on-primary cursor-pointer')
            .addClass('cursor-not-allowed bg-surface text-on-surface-muted')
            .off('click')
            .find('span:last').text('Shuffle & Open All');
    }
}

// Load live boxes from Server (/Home/GetMyBoxes) + IndexedDB (#key=) and subscribe to SignalR
$(document).ready(async function () {
    const cfg = window.SB_PAGE || {};
    const createUrl = cfg.createUrl || '/Home/CreateSurpriBox';
    // Tab handler pehle register: load ke time click turant highlight hoga, data aate hi wahi tab render hoga (ek hi render)
    let mergedBoxes = [];
    let activeBox = null;
    let dataReady = false;
    let serverReady = false;
    $(document).on('click', '.role-tab', function () {
        activeRole = $(this).attr('data-role');
        $('.role-tab').removeClass('bg-gradient-to-r from-primary via-orchid-purple to-warm-coral text-on-primary shadow-[0_4px_12px_rgba(79,70,229,0.28)]').addClass('bg-surface-card text-on-surface-muted border border-outline');
        $(this).removeClass('bg-surface-card text-on-surface-muted border border-outline').addClass('bg-gradient-to-r from-primary via-orchid-purple to-warm-coral text-on-primary shadow-[0_4px_12px_rgba(79,70,229,0.28)]');
        if (dataReady) renderActiveTab();
    });
    // Compute per-user Room 1 (active), Room 2 (queued), and Outbox (created) lists
    function getTabBoxes(role) {
        if (role === 'OUTBOX') return mergedBoxes.filter(b => b.boxRole === 'OUTBOX');
        if (role === 'QUEUED') return mergedBoxes.filter(b => b.inboxState === 'QUEUED');
        return SurpriseBoxClient.filterRoom1Boxes(mergedBoxes);
    }

    // Render Vault Dashboard for the active tab (Room 1, Room 2, or Outbox)
    function renderActiveTab() {
        const list = getTabBoxes(activeRole);
        let count = Math.min(list.length, 9);
        let openedCount = 0;
        let cycleCodes = SurpriseBoxClient.getUnlockCycle();
        if (activeRole === 'INBOX') {
            // Compare saved 9-box unlock cycle with remaining unviewed server boxes (e.g. 9 - 4 = 5 opened, 4 close)
            if (list.length < 9 && cycleCodes.length > 0 && serverReady) {
                const unviewedSet = new Set(list.map(b => b.boxCode));
                const remaining = cycleCodes.filter(c => unviewedSet.has(c));
                if (remaining.length > 0) {
                    count = remaining.length;
                    openedCount = Math.max(0, cycleCodes.length - remaining.length);
                } else {
                    SurpriseBoxClient.setUnlockCycle([]);
                }
            }
        }
        const status = (activeRole === 'INBOX' && (count >= 9 || openedCount > 0)) ? 'UNLOCKED' : 'LOCKED';
        activeBox = list.find(b => b.aesKey) || list[0] || null;
        $('#lblTabGridTitle').text(activeRole === 'OUTBOX' ? 'Outbox Boxes' : (activeRole === 'QUEUED' ? 'Room 2 (Queued Boxes)' : 'Room 1 Boxes'));
        renderVaultDashboard(count, status, activeBox, openedCount, list);
        const queuedCount = mergedBoxes.filter(b => b.inboxState === 'QUEUED').length;
        if (activeRole === 'INBOX' && queuedCount > 0) {
            $('#nextQueueBadge').text('Next Queue: ' + queuedCount + (queuedCount === 1 ? ' box waiting' : ' boxes waiting')).removeClass('hidden');
        } else {
            $('#nextQueueBadge').addClass('hidden');
        }
        $('#boxSelectorRow').addClass('hidden').empty();
    }

    function applyBoxes(list) {
        mergedBoxes = (list || []).filter(b => !b.hasViewed && b.status !== 'EXPIRED');
        $('#lblPendingBoxesCount').text(mergedBoxes.filter(b => b.status !== 'UNLOCKED' && b.count < 9).length);
        dataReady = true;
        renderActiveTab();
    }

    if (activeRole === 'OUTBOX') {
        $('.role-tab').removeClass('bg-primary text-on-primary shadow-[0_6px_16px_rgba(79,70,229,0.24)]').addClass('bg-surface-card text-on-surface-muted border border-outline');
    }

    // 1. Instant UI load from IndexedDB first (zero flicker); background server sync keeps IndexedDB exact
    const serverSync = fetch('/Home/GetMyBoxes', { cache: 'no-store' }).then(res => res.json()).catch(() => null);
    const localBoxes = window.SurpriseBoxClient ? await SurpriseBoxClient.getAllBoxes().catch(() => []) : [];
    const localMap = {};
    localBoxes.forEach(b => { if (b && b.boxCode) localMap[b.boxCode] = b; });
    if (localBoxes.length > 0) applyBoxes(localBoxes.slice().reverse());

    // 2. Background SQL sync; cache full box metadata back to IndexedDB
    try {
        const srv = await serverSync;
        if (srv && srv.success && Array.isArray(srv.boxes)) {
            const mapped = srv.boxes.map(sb => ({
                boxCode: sb.boxCode,
                count: sb.count,
                status: sb.status,
                hasViewed: !!sb.hasViewed,
                hasReplied: !!sb.hasReplied,
                inboxState: sb.inboxState || 'ACTIVE',
                boxRole: sb.boxRole || 'INBOX',
                aesKey: (localMap[sb.boxCode] && localMap[sb.boxCode].aesKey) || ''
            }));
            serverReady = true;
            applyBoxes(mapped);
            joinAllBoxGroups();
            if (window.SurpriseBoxClient && SurpriseBoxClient.saveBoxMeta) {
                mapped.forEach(sb => {
                    SurpriseBoxClient.saveBoxMeta(sb.boxCode, null, sb.count, sb.status, {
                        boxRole: sb.boxRole, inboxState: sb.inboxState, hasViewed: sb.hasViewed, hasReplied: sb.hasReplied
                    }).catch(() => { });
                });
                if (SurpriseBoxClient.purgeBoxData) {
                    const srvCodes = new Set(mapped.map(m => m.boxCode));
                    localBoxes.filter(lb => lb && lb.boxCode && !srvCodes.has(lb.boxCode)).forEach(lb => {
                        SurpriseBoxClient.purgeBoxData(lb.boxCode).catch(() => { });
                    });
                }
                if (SurpriseBoxClient.purgeExpiredBoxes && Array.isArray(srv.expiredBoxCodes) && srv.expiredBoxCodes.length > 0) {
                    SurpriseBoxClient.purgeExpiredBoxes(srv.expiredBoxCodes).catch(() => { });
                }
            }
        } else {
            applyBoxes(localBoxes.length > 0 ? localBoxes.slice().reverse() : []);
        }
    } catch (e) { applyBoxes(localBoxes.length > 0 ? localBoxes.slice().reverse() : []); }

    // 3. Non-blocking background Firestore key sync into IndexedDB only for boxes missing aesKey
    if (mergedBoxes.some(b => !b.aesKey) && window.SurpriseBoxClient) {
        (async function syncMissingKeysInBackground() {
            let updated = false;
            if (SurpriseBoxClient.syncFromFirestore) {
                const synced = await SurpriseBoxClient.syncFromFirestore().catch(() => []);
                const activeCodes = new Set(mergedBoxes.map(b => b.boxCode));
                if (synced.length > 0) {
                    const syncedMap = {};
                    synced.forEach(b => { syncedMap[b.boxCode] = b.aesKey; });
                    mergedBoxes.forEach(b => {
                        if (!b.aesKey && syncedMap[b.boxCode]) {
                            b.aesKey = syncedMap[b.boxCode];
                            updated = true;
                        }
                    });
                    // Remove any old/opened Firestore boxes that are no longer active on server
                    if (SurpriseBoxClient.purgeBoxData) {
                        synced.filter(b => !activeCodes.has(b.boxCode)).forEach(b => SurpriseBoxClient.purgeBoxData(b.boxCode).catch(() => { }));
                    }
                }
            }
            const stillMissing = mergedBoxes.filter(b => !b.aesKey);
            if (stillMissing.length > 0 && SurpriseBoxClient.getSharedBoxKey) {
                await Promise.all(stillMissing.map(async (b) => {
                    const sk = await SurpriseBoxClient.getSharedBoxKey(b.boxCode).catch(() => null);
                    if (sk) {
                        b.aesKey = sk;
                        updated = true;
                        if (SurpriseBoxClient.saveBoxMeta) {
                            SurpriseBoxClient.saveBoxMeta(b.boxCode, sk).catch(() => { });
                        }
                    }
                }));
            }
            if (updated) renderActiveTab();
        })();
    }

    function joinAllBoxGroups() {
        if ($.connection && $.connection.surpriseBoxHub && $.connection.hub.state === $.signalR.connectionState.connected) {
            mergedBoxes.forEach(b => $.connection.surpriseBoxHub.server.joinBoxGroup(b.boxCode));
        }
    }

    function renderBoxSelector() { $('#boxSelectorRow').addClass('hidden').empty(); }

    $(document).on('click', '.box-pill', function () {
        const idx = parseInt($(this).attr('data-box-idx'), 10);
        if (!isNaN(idx) && mergedBoxes[idx]) {
            activeBox = mergedBoxes[idx];
            renderBoxSelector();
            renderVaultDashboard(activeBox.count, activeBox.status, activeBox);
            if ($.connection && $.connection.surpriseBoxHub && $.connection.hub.state === $.signalR.connectionState.connected) {
                $.connection.surpriseBoxHub.server.joinBoxGroup(activeBox.boxCode);
            }
        }
    });

    window.copyLatestInviteLink = async function () {
        if (!activeBox) return;
        const url = SurpriseBoxClient.buildBoxShareUrl(activeBox.boxCode, activeBox.aesKey);
        await SurpriseBoxClient.copyTextToClipboardWithFeedback(
            url,
            '#lblVaultSlotsCount',
            'Invite link copied!',
            activeBox.count + ' filled · ' + (9 - activeBox.count) + ' left',
            2000
        );
    };

    // Wire Reply to Pending modal sheet with live locked boxes
    function renderPendingModal() {
        const pending = mergedBoxes.filter(b => b.status !== 'UNLOCKED' && b.count < 9);
        if (pending.length === 0) {
            $('#pendingBoxesList').html(
                '<div class="rounded-lg bg-surface p-lg text-center flex flex-col gap-sm">' +
                '<p class="font-body text-body-md text-on-surface-muted">No pending locked boxes right now.</p>' +
                '<a href="' + createUrl + '" class="inline-flex items-center justify-center rounded-md bg-primary text-on-primary px-md py-sm font-label text-label-md">Create Surprise Box</a>' +
                '</div>'
            );
            return;
        }
        let html = '';
        pending.forEach((b, i) => {
            const openUrl = SurpriseBoxClient.buildBoxShareUrl(b.boxCode, b.aesKey);
            html += '<div class="rounded-lg bg-surface p-md border border-outline-subtle flex flex-col gap-sm">' +
                '<div class="flex items-center justify-between">' +
                '<span class="font-mono text-mono-sm text-on-surface font-semibold">' + b.boxCode + '</span>' +
                '<span class="font-label text-label-sm px-sm py-xs rounded-full bg-amber-soft text-on-amber-soft">' + b.count + ' / 9 Filled</span>' +
                '</div>' +
                '<div class="grid grid-cols-2 gap-sm">' +
                '<button type="button" data-copy-idx="' + i + '" class="btn-pending-copy rounded-md bg-surface-card border border-outline px-sm py-xs font-label text-label-sm text-on-surface hover:border-primary">Copy Invite Link</button>' +
                '<a href="' + openUrl + '" class="inline-flex items-center justify-center rounded-md bg-primary text-on-primary px-sm py-xs font-label text-label-sm">Open Box</a>' +
                '</div>' +
                '</div>';
        });
        $('#pendingBoxesList').html(html);
    }

    $('#btnOpenPendingModal').on('click', function () {
        renderPendingModal();
        $('#pendingBoxesModal').removeClass('hidden');
    });
    $('#btnClosePendingModal').on('click', function () {
        $('#pendingBoxesModal').addClass('hidden');
    });
    $(document).on('click', '.btn-pending-copy', async function () {
        const pending = mergedBoxes.filter(b => b.status !== 'UNLOCKED' && b.count < 9);
        const idx = parseInt($(this).attr('data-copy-idx'), 10);
        const b = pending[idx];
        if (!b) return;
        const url = SurpriseBoxClient.buildBoxShareUrl(b.boxCode, b.aesKey);
        await SurpriseBoxClient.copyTextToClipboardWithFeedback(url, this, 'Copied!', 'Copy Invite Link', 1800);
    });

    // Real-time SignalR listener for live X/9 updates and 9/9 unlock
    if ($.connection && $.connection.surpriseBoxHub) {
        const hub = $.connection.surpriseBoxHub;
        hub.client.boxProgressUpdated = async function (boxCode, newCount) {
            const newStatus = newCount >= 9 ? 'UNLOCKED' : 'LOCKED';
            const target = mergedBoxes.find(b => b.boxCode === boxCode);
            if (target) {
                target.count = newCount;
                target.hasReplied = true;
                target.status = newStatus;
                if (window.SurpriseBoxClient && SurpriseBoxClient.saveBoxMeta) {
                    SurpriseBoxClient.saveBoxMeta(boxCode, null, newCount, newStatus, { hasReplied: true });
                }
                $('#lblPendingBoxesCount').text(mergedBoxes.filter(b => b.status !== 'UNLOCKED' && b.count < 9).length);
                renderActiveTab();
            } else {
                const srv = await fetch('/Home/GetMyBoxes', { cache: 'no-store' }).then(r => r.json()).catch(() => null);
                if (srv && srv.success && Array.isArray(srv.boxes)) {
                    applyBoxes(srv.boxes.map(sb => ({
                        boxCode: sb.boxCode, count: sb.count, status: sb.status,
                        hasViewed: !!sb.hasViewed, hasReplied: !!sb.hasReplied,
                        inboxState: sb.inboxState || 'ACTIVE', boxRole: sb.boxRole || 'INBOX',
                        aesKey: (localMap[sb.boxCode] && localMap[sb.boxCode].aesKey) || ''
                    })));
                    joinAllBoxGroups();
                }
            }
        };
        hub.client.boxUnlocked = function (boxCode) {
            const target = mergedBoxes.find(b => b.boxCode === boxCode);
            if (target) {
                target.count = 9;
                target.status = 'UNLOCKED';
            }
            if (window.SurpriseBoxClient && SurpriseBoxClient.saveBoxMeta) {
                SurpriseBoxClient.saveBoxMeta(boxCode, null, 9, 'UNLOCKED');
            }
            if (activeBox && boxCode === activeBox.boxCode) {
                activeBox.count = 9;
                activeBox.status = 'UNLOCKED';
                renderVaultDashboard(9, 'UNLOCKED', activeBox);
            }
            $('#lblPendingBoxesCount').text(mergedBoxes.filter(b => b.status !== 'UNLOCKED' && b.count < 9).length);
            renderBoxSelector();
        };
        hub.client.notificationReceived = function (boxCode, title, message) {
            loadNotifications();
            if ('Notification' in window && Notification.permission === 'granted') {
                if ('serviceWorker' in navigator) {
                    navigator.serviceWorker.ready.then(reg => reg.showNotification(title || 'SurpriseBox', { body: message || '', icon: '/Content/favicon_io/android-chrome-192x192.png', tag: 'sb-' + Date.now() }));
                } else {
                    new Notification(title || 'SurpriseBox', { body: message || '' });
                }
            }
        };
        $.connection.hub.start().done(function () {
            joinAllBoxGroups();
        });
    }

    // Shared notification drawer (Views/Shared/NotificationDrawer.cshtml) handles bell click + data.
    function loadNotifications() {
        if (window.loadNotificationsDrawer) window.loadNotificationsDrawer();
    }

    // Register Firebase Web Push Service Worker & save FCM device token for outside-app push
    if ('serviceWorker' in navigator && 'Notification' in window) {
        navigator.serviceWorker.register('/sw.js').then(async (reg) => {
            const perm = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
            if (perm === 'granted' && typeof firebase !== 'undefined' && firebase.messaging && window.SB_VAPID_KEY) {
                const token = await firebase.messaging().getToken({ vapidKey: window.SB_VAPID_KEY, serviceWorkerRegistration: reg }).catch(() => '');
                if (token) {
                    fetch('/Notification/SaveDeviceToken', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ token: token })
                    }).catch(() => { });
                }
            }
        }).catch(() => { });
    }

    if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('surprisebox_sync');
        bc.onmessage = function () { window.location.reload(); };
    }
});
