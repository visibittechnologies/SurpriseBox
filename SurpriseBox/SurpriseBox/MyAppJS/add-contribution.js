let currentContributionType = 'text';

function selectTab(type, btn) {
    currentContributionType = type;
    document.querySelectorAll('.tab-panel').forEach(p => { p.classList.add('hidden'); p.classList.remove('flex'); });

    if (type === 'text') {
        $('#panel-text').removeClass('hidden').addClass('flex');
    } else if (type === 'link') {
        $('#panel-link').removeClass('hidden').addClass('flex');
    } else {
        const acceptMap = { image: 'image/*', audio: 'audio/*' };
        $('#fileContribMedia').attr('accept', acceptMap[type] || '*/*').val('');
        $('#lblContribMediaTitle').text('Upload ' + type.toUpperCase() + ' (Max 25 MB)');
        $('#lblContribFileName').text('Tap to choose ' + type + ' file (Max 25 MB)');
        $('#panel-media').removeClass('hidden').addClass('flex');
    }

    document.querySelectorAll('.format-tab').forEach(t => {
        t.classList.remove('bg-primary', 'text-on-primary');
        t.classList.add('bg-surface', 'text-on-surface-muted');
        t.setAttribute('aria-selected', 'false');
    });
    btn.classList.remove('bg-surface', 'text-on-surface-muted');
    btn.classList.add('bg-primary', 'text-on-primary');
    btn.setAttribute('aria-selected', 'true');
}

$(document).ready(async function () {
    const cfg = window.SB_PAGE || {};
    const params = new URLSearchParams(window.location.search);
    const fromName = params.get('from');
    if (fromName) {
        const firstName = fromName.trim().split(/\s+/)[0];
        $('#lblContribHeading').text('Drop Your Reply To ' + firstName);
    }
    const boxCode = params.get('box');
    let aesKey = await SurpriseBoxClient.resolveBoxKey(boxCode, (window.location.hash || '').replace('#key=', ''));

    if (!boxCode || !aesKey) {
        $('#errContribution').text('Open a shared SurpriseBox invite link first to add your secret.').removeClass('hidden');
        $('#lnkBackDashboard').removeClass('hidden');
    } else {
        try {
            const res = await fetch('/Home/GetBoxStatus?boxCode=' + encodeURIComponent(boxCode));
            const data = await res.json();
            if (data && data.success) {
                if (data.status === 'UNLOCKED' || data.count >= 12) {
                    window.location.href = (cfg.unlockUrl || '/Home/UnlockAnimation') + '?box=' + encodeURIComponent(boxCode) + '#key=' + encodeURIComponent(aesKey);
                    return;
                }
                const nextSlot = String(data.count + 1).padStart(2, '0');
                $('#lblContribSlot').text('Slot #' + nextSlot);
            }
        } catch (e) { }
    }

    $('#txtSecretMessage').on('input', function () {
        $('#lblContribCharCount').text($(this).val().length + ' / 280');
    });

    $('#fileContribMedia').on('change', function () {
        const $err = $('#errContribution').addClass('hidden').text('');
        const file = this.files[0];
        if (!file) return;
        if (file.size > SurpriseBoxClient.MAX_MEDIA_BYTES) {
            $err.text('File size exceeds 25 MB limit.').removeClass('hidden');
            this.value = '';
            $('#lblContribFileName').text('Tap to choose file (Max 25 MB)');
            return;
        }
        $('#lblContribFileName').text(file.name + ' (' + Math.round(file.size / 1024) + ' KB)');
    });

    $('#btnAddSecret').on('click', async function () {
        const $err = $('#errContribution').addClass('hidden').text('');
        if (!boxCode || !aesKey) {
            $err.text('Missing box code or encryption key in URL.').removeClass('hidden');
            return;
        }

        let content = '';
        if (currentContributionType === 'text') {
            content = $('#txtSecretMessage').val().trim();
        } else if (currentContributionType === 'link') {
            content = $('#txtSecretLink').val().trim();
        } else {
            const file = $('#fileContribMedia')[0].files[0];
            if (file) content = SurpriseBoxClient.formatFileSummary(file);
        }

        if (!content) {
            $err.text('Please enter or upload your secret before submitting.').removeClass('hidden');
            return;
        }

        const $btn = $(this).prop('disabled', true).addClass('opacity-60');
        $btn.find('span:first').text('SEALING...');

        const mediaFile = $('#fileContribMedia')[0]?.files[0];
        const isMedia = currentContributionType !== 'text' && currentContributionType !== 'link' && mediaFile;
        window.showLoader(isMedia ? 'Uploading media & sending reply...' : 'Sending your reply...');

        try {
            const anonSeed = cfg.anonSeed || 'anon-guest';
            const result = await SurpriseBoxClient.addContribution(boxCode, aesKey, anonSeed, currentContributionType, content, null);
            if (result.queueFull) {
                $err.text('Room 2 is full (max 2 waiting replies for this user until Room 1 opens).').removeClass('hidden');
                $btn.prop('disabled', false).removeClass('opacity-60').find('span:first').text('Send My Reply');
                return;
            }
            if (result.duplicate) {
                $err.text('You have already contributed to this box.').removeClass('hidden');
                $btn.prop('disabled', false).removeClass('opacity-60').find('span:first').text('Send My Reply');
                return;
            }
            // Upload encrypted media file to Google Drive if selected
            if (isMedia) {
                const uploadRes = await SurpriseBoxClient.uploadEncryptedMedia(boxCode, aesKey, mediaFile);
                if (!uploadRes || !uploadRes.success) {
                    $err.text((uploadRes && uploadRes.message) || 'Media upload failed. Please try again.').removeClass('hidden');
                    $btn.prop('disabled', false).removeClass('opacity-60').find('span:first').text('Send My Reply');
                    return;
                }
            }
            if (result.status === 'UNLOCKED' || result.count >= 12) {
                window.location.href = (cfg.unlockUrl || '/Home/UnlockAnimation') + '?box=' + encodeURIComponent(boxCode) + '#key=' + encodeURIComponent(aesKey);
            } else {
                window.location.href = cfg.dashboardUrl || '/Home/Userdashboards';
            }
        } catch (ex) {
            $err.text('Could not seal secret. Please try again.').removeClass('hidden');
            $btn.prop('disabled', false).removeClass('opacity-60').find('span:first').text('Send My Reply');
        } finally {
            window.hideLoader();
        }
    });
});
