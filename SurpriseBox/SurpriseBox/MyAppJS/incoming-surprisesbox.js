// Load live X/9 box status and preserve ?box=...#key=... for AddContribution
$(document).ready(async function () {
    const cfg = window.SB_PAGE || {};
    const params = new URLSearchParams(window.location.search);
    let boxCode = params.get('box') || (window.location.pathname.match(/\/b\/([^/?#]+)/i)?.[1] || '');
    const fromName = params.get('from');
    if (fromName) $('#lblIncomingHeadline').text(fromName + " has sent you a Mystery Box!");
    let hash = window.location.hash || '';
    const sharedKeyPromise = (boxCode && !hash && window.SurpriseBoxClient && SurpriseBoxClient.getSharedBoxKey)
        ? SurpriseBoxClient.getSharedBoxKey(boxCode)
        : Promise.resolve(null);

    // Fallback when opened directly via bottom nav "Sent" tab without ?box=
    if (!boxCode) {
        try {
            const myRes = await fetch('/Home/GetMyBoxes');
            const myData = await myRes.json();
            if (myData && myData.success && myData.boxes && myData.boxes.length > 0) {
                boxCode = myData.boxes[0].boxCode;
                const localBoxes = window.SurpriseBoxClient ? await SurpriseBoxClient.getAllBoxes() : [];
                const match = localBoxes.find(b => b.boxCode === boxCode);
                if (match && match.aesKey) hash = '#key=' + encodeURIComponent(match.aesKey);
            }
        } catch (e) { }
    }

    if (!boxCode) {
        $('#lblIncomingBadge').text('No active Surprise Box yet');
        $('#lblIncomingDesc').text('Create a Surprise Box or open an invite link from a friend.');
        $('#btnClaimOrAdd').attr('href', cfg.createUrl || '/Home/CreateSurpriBox').find('span:last').text('Create Surprise Box');
        return;
    }

    // Preserve ?box=...#key=... on AddContribution link
    $('#btnClaimOrAdd').attr('href', (cfg.addContribUrl || '/Home/AddContribution') + '?box=' + encodeURIComponent(boxCode) + hash);

    try {
        const [res, sharedKey] = await Promise.all([
            fetch('/Home/GetBoxStatus?boxCode=' + encodeURIComponent(boxCode)),
            sharedKeyPromise
        ]);
        if (!hash && sharedKey) {
            hash = '#key=' + encodeURIComponent(sharedKey);
            $('#btnClaimOrAdd').attr('href', (cfg.addContribUrl || '/Home/AddContribution') + '?box=' + encodeURIComponent(boxCode) + hash);
        }
        const data = await res.json();
        // Show SweetAlert and redirect to AddContribution on OK
        if (data && data.success) {
            if (data.expired || data.hasViewed || data.status === 'EXPIRED') {
                if (window.SurpriseBoxClient && SurpriseBoxClient.purgeBoxData) {
                    await SurpriseBoxClient.purgeBoxData(boxCode);
                }
                $('[data-component-id="badge-added"] span:last').text('Expired');
                $('#lblIncomingBadge').text('This SurpriseBox link has expired');
                $('#lblIncomingSlot').text('One-Time View Used');
                $('#lblIncomingSlotStatus').text('Expired');
                $('#lblIncomingDesc').text('You have already viewed this 9-Box reveal (or the 14-day link expired). Create a new box to play again!');
                $('[role="progressbar"] > div').css('width', '100%');
                $('#btnClaimOrAdd').attr('href', cfg.dashboardUrl || '/Home/Userdashboards').find('span:last').text('Back to Dashboard');
                return;
            }
            const aesKey = hash.replace('#key=', '');
            if (window.SurpriseBoxClient && aesKey) {
                await SurpriseBoxClient.saveBoxMeta(boxCode, aesKey, data.count, data.status);
            }
            if (data.status === 'UNLOCKED' || data.count >= 9) {
                window.location.href = (cfg.unlockUrl || '/Home/UnlockAnimation') + '?box=' + encodeURIComponent(boxCode) + hash;
                return;
            }
            const nextSlot = data.count + 1;
            const remaining = 9 - data.count;
            const pct = Math.min(100, Math.round((data.count / 9) * 100));
            $('[role="progressbar"]').attr('aria-valuenow', data.count);
            $('[role="progressbar"] > div').css('width', pct + '%');
            // Show user's personal Inbox count (X / 9) on badge & progress bar
            let inboxCount = data.count;
            try {
                const myRes = await fetch('/Home/GetMyBoxes');
                const myData = await myRes.json();
                if (myData && myData.success && Array.isArray(myData.boxes)) {
                    inboxCount = Math.min(9, SurpriseBoxClient.filterRoom1Boxes(myData.boxes).length);
                }
            } catch (e) { }
            $('[data-component-id="badge-added"] span:last').text(inboxCount + ' / 9 Received');
            $('#lblIncomingSlot').text('Surprise Box (' + inboxCount + '/9)');
            $('.bg-gradient-to-r.from-primary').first().css('width', Math.min(100, Math.round((inboxCount / 9) * 100)) + '%');
            $('#lblIncomingSlot').text('Surprise Box');

            if (data.hasContributed) {
                $('#lblIncomingBadge').text('You already joined this vault!');
                $('#lblIncomingSlotStatus').text('Contributed \u2713');
                $('#lblIncomingDesc').text(data.count + ' of 9 secrets collected. Waiting for ' + remaining + ' more friends to unlock & shuffle.');
                $('#btnClaimOrAdd').attr('href', cfg.dashboardUrl || '/Home/Userdashboards').find('span:last').text('View Live Vault Dashboard');
            } else {
                $('#lblIncomingSlotStatus').text('Available');
                $('#lblIncomingDesc').text('Claim this Mystery Box to add it to your Inbox and send your reply!');
            }
        }
    } catch (e) { /* Offline fallback */ }
    // Claim box on click (1-user-per-link); show Add My Secret after claim
    let isClaimed = false;
    $('#btnClaimOrAdd').on('click', async function (e) {
        if (isClaimed || !boxCode) return;
        if ($(this).attr('href')?.includes('Userdashboards')) return;
        e.preventDefault();
        window.showLoader('Claiming your Surprise Box...');
        let data = null;
        try {
            const res = await fetch('/Home/ClaimBox', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ boxCode })
            });
            data = await res.json();
        } finally {
            window.hideLoader();
        }
        if (data && data.resultCode === 'ALREADY_CLAIMED') {
            $('#lblClaimBtnText').text('Already Claimed');
            $(this).addClass('opacity-50 pointer-events-none');
            $('#lblIncomingFooterNote').removeClass('text-on-surface-muted').addClass('text-red-600 font-semibold').text('This box has already been claimed by another user.');
            return;
        }
        if (data && data.resultCode === 'QUEUE_FULL') {
            $('#lblClaimBtnText').text('Limit Reached');
            $(this).addClass('opacity-50 pointer-events-none');
            $('#lblIncomingFooterNote').removeClass('text-on-surface-muted').addClass('text-red-600 font-semibold').text('You already have 2 pending boxes from this sender (Room 1 & Room 2). Open your Room 1 boxes first to claim more!');
            return;
        }
        // Show SweetAlert and redirect to AddContribution on OK
        if (data && data.success) {
            isClaimed = true;
            const targetUrl = (cfg.addContribUrl || '/Home/AddContribution') + '?box=' + encodeURIComponent(boxCode) + (fromName ? '&from=' + encodeURIComponent(fromName) : '') + hash;
            Swal.fire({
                icon: 'success',
                iconColor: '#A855F7',
                title: 'Claimed!',
                text: 'You have successfully claimed this box',
                confirmButtonText: 'OK',
                buttonsStyling: false,
                customClass: {
                    popup: 'rounded-2xl max-w-[340px] w-[90%] p-5 shadow-xl',
                    title: 'text-xl font-bold text-slate-800',
                    htmlContainer: 'text-sm text-slate-600',
                    confirmButton: 'w-full min-w-[200px] py-3 px-6 rounded-xl font-semibold text-white bg-gradient-to-r from-primary via-orchid-purple to-warm-coral shadow-md active:scale-[0.98] transition-transform'
                }
            }).then(() => {
                window.location.href = targetUrl;
            });
        }
    });
});
