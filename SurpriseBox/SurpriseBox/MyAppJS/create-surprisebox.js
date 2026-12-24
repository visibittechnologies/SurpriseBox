(function () {
    const cfg = window.SB_PAGE || {};
    let activeType = 'text';
    let currentShareUrl = '';
    const anonSeed = cfg.anonSeed || 'anon-guest';

    // Update character counter for Secret Message
    $('#txtSecretMessage').on('input', function () {
        $('#lblCharCount').text(this.value.length + ' / 280');
    });

    // Switch between Text, Image, Audio, and Link tabs
    $('[role="tab"]').on('click', function () {
        activeType = this.id.replace('tab-', '');
        $('[role="tab"]').attr('aria-selected', 'false').removeClass('bg-primary text-on-primary').addClass('bg-surface text-on-surface-muted');
        $(this).attr('aria-selected', 'true').removeClass('bg-surface text-on-surface-muted').addClass('bg-primary text-on-primary');

        $('#panel-text, #panel-media, #panel-link').addClass('hidden').removeClass('flex');
        if (activeType === 'text') {
            $('#panel-text').removeClass('hidden').addClass('flex');
        } else if (activeType === 'link') {
            $('#panel-link').removeClass('hidden').addClass('flex');
        } else {
            const acceptMap = { image: 'image/*', audio: 'audio/*' };
            $('#fileMediaInput').attr('accept', acceptMap[activeType] || '*/*').val('');
            $('#lblMediaTitle').text('Upload ' + activeType.toUpperCase() + ' (Max 25 MB)');
            $('#lblMediaError').addClass('hidden').text('');
            $('#panel-media').removeClass('hidden').addClass('flex');
        }
    });

    // Validate 25 MB max file size on media selection
    $('#fileMediaInput').on('change', function () {
        $('#lblMediaError').addClass('hidden').text('');
        const file = this.files[0];
        if (file && file.size > SurpriseBoxClient.MAX_MEDIA_BYTES) {
            $('#lblMediaError').text('File size exceeds 25 MB limit.').removeClass('hidden');
            this.value = '';
        }
    });

    // Seal Box: encrypt content client-side and save to IndexedDB
    $('#btnSealBox').on('click', async function () {
        $('#lblSealError').addClass('hidden').text('');
        let content = '';
        if (activeType === 'text') {
            content = $('#txtSecretMessage').val().trim();
            if (!content) {
                $('#lblSealError').text('Please write a secret message before sealing the box.').removeClass('hidden');
                $('#txtSecretMessage').focus();
                return;
            }
        } else if (activeType === 'link') {
            content = $('#txtSurpriseLink').val().trim();
            if (!content) {
                $('#lblSealError').text('Please enter a valid URL before sealing the box.').removeClass('hidden');
                $('#txtSurpriseLink').focus();
                return;
            }
        } else {
            const file = $('#fileMediaInput')[0].files[0];
            if (!file) {
                $('#lblSealError').text('Please upload a file before sealing the box.').removeClass('hidden');
                return;
            }
            const caption = ($('#txtMediaCaption').val() || '').trim();
            if (caption.length > 80) {
                $('#lblSealError').text('Caption cannot exceed 80 characters.').removeClass('hidden');
                return;
            }
            content = SurpriseBoxClient.formatFileSummary(file, caption);
        }

        const mediaFile = $('#fileMediaInput')[0]?.files[0];
        const isMedia = activeType !== 'text' && activeType !== 'link' && mediaFile;
        window.showLoader(isMedia ? 'Uploading media & sealing box...' : 'Creating your Surprise Box...');
        try {
            const box = await SurpriseBoxClient.createBox(anonSeed, activeType, content, null);
            // Upload encrypted media file to Google Drive if selected
            if (isMedia) {
                const uploadRes = await SurpriseBoxClient.uploadEncryptedMedia(box.boxCode, box.aesKey, mediaFile);
                if (!uploadRes || !uploadRes.success) {
                    $('#lblSealError').text((uploadRes && uploadRes.message) || 'Media upload failed. Please try again.').removeClass('hidden');
                    return;
                }
            }
            if (typeof BroadcastChannel !== 'undefined') {
                new BroadcastChannel('surprisebox_sync').postMessage({ type: 'box_created', boxCode: box.boxCode });
            }
            const senderName = cfg.senderName || '';
            currentShareUrl = senderName ? (box.shareUrl + (box.shareUrl.includes('?') ? '&' : '?') + 'from=' + encodeURIComponent(senderName)) : box.shareUrl;
            $('#lblShareLink').text(currentShareUrl);
            // Prevent duplicate box creation on repeated clicks
            $('#btnSealBox').prop('disabled', true).addClass('opacity-60 cursor-not-allowed').find('span:last').text('Box Sealed \u2713');
            $('#share-sheet').removeClass('hidden');
            document.getElementById('share-sheet')?.scrollIntoView({ behavior: 'smooth' });
        } finally {
            window.hideLoader();
        }
    });

    // Copy encrypted share link to clipboard
    $('#btnCopyShareLink').on('click', async function () {
        await SurpriseBoxClient.copyTextToClipboardWithFeedback(currentShareUrl, '#lblCopyBtn', 'Copied!', 'Copy Link', 2000);
    });

    // Share encrypted link on WhatsApp
    $('#btnShareWhatsApp').on('click', function () {
        if (!currentShareUrl) return;
        const msg = encodeURIComponent('Open my Mystery Box (unlocks at 9/9): ' + currentShareUrl);
        window.open('https://wa.me/?text=' + msg, '_blank');
    });
    // Share encrypted link on Instagram (copy link + open Instagram)
    $('#btnShareInstagram').on('click', async function () {
        if (!currentShareUrl) return;
        await navigator.clipboard.writeText(currentShareUrl);
        window.open('https://www.instagram.com/', '_blank');
    });
    // Share encrypted link via native Web Share API (More)
    $('#btnShareMore').on('click', async function () {
        if (!currentShareUrl) return;
        if (navigator.share) {
            await navigator.share({ title: 'Mystery Box', text: 'Open my Mystery Box (unlocks at 12/12):', url: currentShareUrl });
        } else {
            await navigator.clipboard.writeText(currentShareUrl);
        }
    });
})();
