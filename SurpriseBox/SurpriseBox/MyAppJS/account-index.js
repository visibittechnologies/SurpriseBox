function handleGoogleCredentialResponse(response) {
    if (window.showLoader) window.showLoader();
    $.post((window.SB_PAGE && window.SB_PAGE.googleLoginUrl) || '/Account/GoogleLogin', { credential: response.credential })
        .done(function (res) {
            if (res && res.success) {
                if (window.showLoader) window.showLoader();
                var urlParams = new URLSearchParams(window.location.search);
                var returnUrl = urlParams.get('returnUrl');
                var pending = sessionStorage.getItem('sb_pending_redirect');
                if (returnUrl) {
                    sessionStorage.removeItem('sb_pending_redirect');
                    window.location.href = returnUrl + (window.location.hash || '');
                } else if (pending) {
                    sessionStorage.removeItem('sb_pending_redirect');
                    window.location.href = pending;
                } else {
                    window.location.href = res.redirectUrl;
                }
            } else {
                if (window.hideLoader) window.hideLoader();
                alert(res.message || 'Google login failed.');
            }
        })
        .fail(function () {
            if (window.hideLoader) window.hideLoader();
            alert('Server error during Google login.');
        });
}

window.onload = function () {
    if (typeof google !== 'undefined' && google.accounts && google.accounts.id) {
        var isLoggedOut = window.location.search.indexOf('loggedOut=1') !== -1;
        google.accounts.id.initialize({
            client_id: (window.SB_PAGE && window.SB_PAGE.googleClientId) || '',
            callback: handleGoogleCredentialResponse,
            auto_select: !isLoggedOut,
            use_fedcm_for_prompt: false
        });
        var overlay = document.getElementById('gsiButtonOverlay');
        if (overlay) {
            google.accounts.id.renderButton(overlay, { theme: 'outline', size: 'large', width: 350 });
        }
        if (isLoggedOut) {
            google.accounts.id.disableAutoSelect();
        } else {
            google.accounts.id.prompt();
        }
    }
};

$('#btnGoogleSignIn').on('click', function () {
    if (typeof google !== 'undefined' && google.accounts && google.accounts.id) {
        google.accounts.id.prompt();
    } else {
        alert('Google Sign-In is loading, please try again.');
    }
});
