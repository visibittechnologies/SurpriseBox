function selectGender(btn) {
    document.querySelectorAll('.gender-pill').forEach((el) => {
        el.setAttribute('aria-checked', 'false');
        el.className = 'gender-pill rounded-md bg-surface text-on-surface-muted py-md px-sm border border-outline hover:border-primary/40 transition-colors';
    });
    btn.setAttribute('aria-checked', 'true');
    btn.className = 'gender-pill rounded-md bg-primary text-on-primary py-md px-sm border border-primary shadow-sm transition-colors';
}

$('#txtFullName').on('input', function () {
    this.value = this.value.replace(/[^a-zA-Z\s]/g, '');
});

$('#txtMobileNumber').on('input', function () {
    this.value = this.value.replace(/[^0-9+]/g, '').slice(0, 15);
});

$('#btnConfirmVault').on('click', function () {
    $('#errFullName, #errGender, #errMobileNumber').addClass('hidden').text('');
    $('#txtFullName, #txtMobileNumber').removeClass('border-warm-coral');

    var fullName = $('#txtFullName').val().trim();
    var mobileNumber = $('#txtMobileNumber').val().trim();
    var gender = $('.gender-pill[aria-checked="true"]').text().trim();
    var isValid = true;

    if (!fullName) {
        $('#errFullName').text('Full Name is required.').removeClass('hidden');
        $('#txtFullName').addClass('border-warm-coral');
        isValid = false;
    }
    if (!gender) {
        $('#errGender').text('Please select your Gender.').removeClass('hidden');
        isValid = false;
    }
    if (mobileNumber) {
        var digits = mobileNumber.replace(/\D/g, '');
        if (digits.length < 10 || digits.length > 15) {
            $('#errMobileNumber').text('Please enter a valid 10-digit Mobile Number (or leave it blank).').removeClass('hidden');
            $('#txtMobileNumber').addClass('border-warm-coral');
            isValid = false;
        }
    }

    if (!isValid) return;

    $.post((window.SB_PAGE && window.SB_PAGE.saveProfileUrl) || '/Account/SaveUserProfile', {
        fullName: fullName,
        gender: gender,
        mobileNumber: mobileNumber
    }).done(function (res) {
        if (res && res.success) {
            window.showLoader('Please wait...');
            window.location.href = res.redirectUrl;
        } else {
            alert(res.message || 'Could not save profile.');
        }
    }).fail(function () {
        alert('Server error while saving profile.');
    });
});
