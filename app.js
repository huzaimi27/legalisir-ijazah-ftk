(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var API_URL = String(CFG.API_URL || '').trim();
  var TIMEZONE = CFG.TIMEZONE || 'Asia/Makassar';

  var state = {
    tarifPerLembar: Number(CFG.DEFAULT_TARIF) || 2500,
    maxLembar: CFG.MAX_LEMBAR ? Number(CFG.MAX_LEMBAR) : null,
    maxFileMB: Number(CFG.MAX_FILE_MB) || 5,
    bank: '-',
    nomorRekening: '-',
    namaPemilik: '-',
    selectedFile: null,
    submitting: false,
    serverClockOffsetMs: 0,
    previewObjectUrl: null
  };

  var ALLOWED_MIMES = ['image/jpeg', 'image/png', 'application/pdf'];

  // Elemen DOM
  var el = {
    formSection: document.getElementById('formSection'),
    successSection: document.getElementById('successSection'),
    form: document.getElementById('legalisirForm'),
    formAlert: document.getElementById('formAlert'),

    bankName: document.getElementById('bankName'),
    bankNumber: document.getElementById('bankNumber'),
    bankOwner: document.getElementById('bankOwner'),
    tarifText: document.getElementById('tarifText'),
    btnCopyRek: document.getElementById('btnCopyRek'),

    tanggalAuto: document.getElementById('tanggalAuto'),
    jamAuto: document.getElementById('jamAuto'),
    nama: document.getElementById('nama'),
    nim: document.getElementById('nim'),
    jumlahLembar: document.getElementById('jumlahLembar'),
    totalBiaya: document.getElementById('totalBiaya'),
    totalBiayaBadge: document.getElementById('totalBiayaBadge'),
    hintLembar: document.getElementById('hintLembar'),
    hintTotal: document.getElementById('hintTotal'),
    website: document.getElementById('website'),

    uploadBox: document.getElementById('uploadBox'),
    buktiFile: document.getElementById('buktiFile'),
    filePreview: document.getElementById('filePreview'),
    previewImg: document.getElementById('previewImg'),
    previewPdf: document.getElementById('previewPdf'),
    previewName: document.getElementById('previewName'),
    previewSize: document.getElementById('previewSize'),
    btnRemoveFile: document.getElementById('btnRemoveFile'),

    errNama: document.getElementById('errNama'),
    errNim: document.getElementById('errNim'),
    errLembar: document.getElementById('errLembar'),
    errFile: document.getElementById('errFile'),

    btnSubmit: document.getElementById('btnSubmit'),
    btnSubmitSpinner: document.getElementById('btnSubmitSpinner'),
    btnSubmitText: document.getElementById('btnSubmitText'),

    resNoReg: document.getElementById('resNoReg'),
    resWaktu: document.getElementById('resWaktu'),
    resNama: document.getElementById('resNama'),
    resNim: document.getElementById('resNim'),
    resLembar: document.getElementById('resLembar'),
    resTotal: document.getElementById('resTotal'),
    resRekening: document.getElementById('resRekening'),
    resStatus: document.getElementById('resStatus'),
    btnPrint: document.getElementById('btnPrint'),
    btnNewReg: document.getElementById('btnNewReg')
  };

  function formatRupiah(amount) {
    var num = Number(amount) || 0;
    return 'Rp ' + num.toLocaleString('id-ID');
  }

  function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function showAlert(message, type) {
    el.formAlert.textContent = message;
    el.formAlert.className = 'alert ' + (type === 'success' ? 'alert-success' : 'alert-error');
    el.formAlert.classList.remove('hidden');
    el.formAlert.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function hideAlert() {
    el.formAlert.classList.add('hidden');
  }

  function setFieldError(inputEl, errorEl, msg) {
    if (msg) {
      errorEl.textContent = msg;
      errorEl.classList.remove('hidden');
      if (inputEl) inputEl.classList.add('input-invalid');
    } else {
      errorEl.textContent = '';
      errorEl.classList.add('hidden');
      if (inputEl) inputEl.classList.remove('input-invalid');
    }
  }

  function updateClock() {
    var now = new Date(Date.now() + state.serverClockOffsetMs);
    var dateFmt = new Intl.DateTimeFormat('id-ID', {
      timeZone: TIMEZONE,
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    }).format(now);

    var timeFmt = new Intl.DateTimeFormat('id-ID', {
      timeZone: TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).format(now);

    el.tanggalAuto.value = dateFmt;
    el.jamAuto.value = timeFmt.replace(/\./g, ':') + ' WITA';
  }

  function updateTotal() {
    var val = parseInt(el.jumlahLembar.value, 10);
    if (isNaN(val) || val < 1) {
      el.totalBiaya.value = formatRupiah(0);
      el.totalBiayaBadge.textContent = formatRupiah(0);
      el.hintTotal.textContent = state.maxLembar
        ? 'Masukkan jumlah lembar 1–' + state.maxLembar
        : 'Masukkan jumlah lembar minimal 1';
      return;
    }
    var capped = (state.maxLembar && val > state.maxLembar) ? state.maxLembar : val;
    var total = capped * state.tarifPerLembar;
    el.totalBiaya.value = formatRupiah(total);
    el.totalBiayaBadge.textContent = formatRupiah(total);
    el.hintTotal.textContent = capped + ' lembar × ' + formatRupiah(state.tarifPerLembar);
  }

  function loadConfig() {
    if (!API_URL || API_URL.indexOf('GANTI_DENGAN_ID_DEPLOY_ANDA') !== -1) {
      el.bankName.textContent = 'Belum dikonfigurasi';
      el.bankNumber.textContent = '-';
      el.bankOwner.textContent = 'Isi URL Web App di config.js';
      showAlert('URL Web App backend belum diatur pada file config.js.', 'error');
      return;
    }

    fetch(API_URL + '?action=getConfig', { method: 'GET' })
      .then(function (res) { return res.json(); })
      .then(function (json) {
        if (!json || !json.ok || !json.config) {
          throw new Error((json && json.error) || 'Gagal memuat konfigurasi.');
        }
        var c = json.config;
        state.tarifPerLembar = Number(c.tarifPerLembar) || 2500;
        state.maxLembar = (c.maxLembar && Number(c.maxLembar) > 0) ? Number(c.maxLembar) : null;
        state.maxFileMB = Number(c.maxFileMB) || 5;
        state.bank = c.bank || '-';
        state.nomorRekening = c.nomorRekening || '-';
        state.namaPemilik = c.namaPemilik || '-';

        if (c.serverEpochMs) {
          state.serverClockOffsetMs = Number(c.serverEpochMs) - Date.now();
        }

        el.bankName.textContent = state.bank;
        el.bankNumber.textContent = state.nomorRekening;
        el.bankOwner.textContent = state.namaPemilik;
        el.tarifText.textContent = formatRupiah(state.tarifPerLembar) + ' / lembar';
        if (state.maxLembar) {
          el.jumlahLembar.max = String(state.maxLembar);
          el.hintLembar.textContent = 'Minimal 1 lembar, maksimal ' + state.maxLembar + ' lembar.';
        } else {
          el.jumlahLembar.removeAttribute('max');
          el.hintLembar.textContent = 'Minimal 1 lembar (tanpa batas maksimal).';
        }
        updateClock();
        updateTotal();
      })
      .catch(function (err) {
        el.bankName.textContent = 'Gagal memuat';
        el.bankNumber.textContent = '-';
        el.bankOwner.textContent = '-';
        showAlert('Tidak dapat memuat informasi rekening dari server: ' + err.message, 'error');
      });
  }

  function clearPreview() {
    if (state.previewObjectUrl) {
      URL.revokeObjectURL(state.previewObjectUrl);
      state.previewObjectUrl = null;
    }
    state.selectedFile = null;
    el.buktiFile.value = '';
    el.filePreview.classList.add('hidden');
    el.previewImg.classList.add('hidden');
    el.previewPdf.classList.add('hidden');
    el.previewImg.removeAttribute('src');
  }

  function handleFileSelected(file) {
    setFieldError(el.uploadBox, el.errFile, '');
    if (!file) {
      clearPreview();
      return;
    }

    var mime = String(file.type || '').toLowerCase();
    var ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!mime) {
      if (ext === 'jpg' || ext === 'jpeg') mime = 'image/jpeg';
      else if (ext === 'png') mime = 'image/png';
      else if (ext === 'pdf') mime = 'application/pdf';
    }

    if (ALLOWED_MIMES.indexOf(mime) === -1) {
      clearPreview();
      setFieldError(el.uploadBox, el.errFile, 'Format file tidak didukung. Gunakan JPG, PNG, atau PDF.');
      return;
    }

    var maxBytes = state.maxFileMB * 1024 * 1024;
    if (file.size > maxBytes) {
      clearPreview();
      setFieldError(el.uploadBox, el.errFile, 'Ukuran file melebihi batas maksimal ' + state.maxFileMB + ' MB.');
      return;
    }

    if (file.size === 0) {
      clearPreview();
      setFieldError(el.uploadBox, el.errFile, 'File tidak boleh kosong.');
      return;
    }

    var reader = new FileReader();
    reader.onload = function () {
      var dataUrl = String(reader.result || '');
      var commaIndex = dataUrl.indexOf(',');
      var base64Data = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;

      state.selectedFile = {
        name: file.name,
        mimeType: mime,
        size: file.size,
        base64: base64Data
      };

      if (state.previewObjectUrl) {
        URL.revokeObjectURL(state.previewObjectUrl);
      }
      el.previewName.textContent = file.name;
      el.previewSize.textContent = formatFileSize(file.size);

      if (mime === 'application/pdf') {
        el.previewImg.classList.add('hidden');
        el.previewPdf.classList.remove('hidden');
      } else {
        state.previewObjectUrl = URL.createObjectURL(file);
        el.previewPdf.classList.add('hidden');
        el.previewImg.src = state.previewObjectUrl;
        el.previewImg.classList.remove('hidden');
      }
      el.filePreview.classList.remove('hidden');
    };
    reader.onerror = function () {
      clearPreview();
      setFieldError(el.uploadBox, el.errFile, 'Gagal membaca file bukti transfer.');
    };
    reader.readAsDataURL(file);
  }

  function validateForm() {
    var valid = true;
    var nama = el.nama.value.replace(/\s+/g, ' ').trim();
    var nim = el.nim.value.trim();
    var jumlahStr = el.jumlahLembar.value.trim();
    var jumlah = Number(jumlahStr);

    if (nama.length < 2 || nama.length > 120) {
      setFieldError(el.nama, el.errNama, 'Nama lengkap wajib diisi (2–120 karakter).');
      valid = false;
    } else {
      setFieldError(el.nama, el.errNama, '');
    }

    if (!/^\d{5,25}$/.test(nim)) {
      setFieldError(el.nim, el.errNim, 'NIM wajib berupa angka (5–25 digit).');
      valid = false;
    } else {
      setFieldError(el.nim, el.errNim, '');
    }

    if (!jumlahStr || !Number.isInteger(jumlah) || jumlah < 1) {
      setFieldError(el.jumlahLembar, el.errLembar, 'Jumlah lembar harus bilangan bulat minimal 1.');
      valid = false;
    } else if (state.maxLembar && jumlah > state.maxLembar) {
      setFieldError(el.jumlahLembar, el.errLembar, 'Jumlah lembar harus bilangan bulat antara 1 sampai ' + state.maxLembar + '.');
      valid = false;
    } else {
      setFieldError(el.jumlahLembar, el.errLembar, '');
    }

    if (!state.selectedFile) {
      setFieldError(el.uploadBox, el.errFile, 'Bukti transfer wajib diunggah (JPG, PNG, atau PDF).');
      valid = false;
    } else {
      setFieldError(el.uploadBox, el.errFile, '');
    }

    return valid;
  }

  function setSubmitting(isBusy) {
    state.submitting = isBusy;
    el.btnSubmit.disabled = isBusy;
    if (isBusy) {
      el.btnSubmitSpinner.classList.remove('hidden');
      el.btnSubmitText.textContent = 'Mengirim...';
    } else {
      el.btnSubmitSpinner.classList.add('hidden');
      el.btnSubmitText.textContent = 'Kirim Pendaftaran';
    }
  }

  function showSuccessReceipt(data) {
    el.resNoReg.textContent = data.noRegistrasi || '-';
    el.resWaktu.textContent = (data.tanggal || '-') + ' · ' + (data.jam || '-') + ' WITA';
    el.resNama.textContent = data.nama || '-';
    el.resNim.textContent = data.nim || '-';
    el.resLembar.textContent = (data.jumlahLembar || 0) + ' lembar';
    el.resTotal.textContent = formatRupiah(data.totalBiaya || 0);
    el.resRekening.textContent = (data.bank || '-') + ' · ' + (data.nomorRekening || '-') + ' (a.n. ' + (data.namaPemilik || '-') + ')';
    el.resStatus.textContent = data.status || 'Menunggu Verifikasi';

    el.formSection.classList.add('hidden');
    el.successSection.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (state.submitting) return;
    hideAlert();

    if (!API_URL || API_URL.indexOf('GANTI_DENGAN_ID_DEPLOY_ANDA') !== -1) {
      showAlert('URL Web App backend belum diatur pada file config.js.', 'error');
      return;
    }

    if (!validateForm()) {
      showAlert('Mohon periksa kembali isian formulir yang ditandai merah.', 'error');
      return;
    }

    setSubmitting(true);

    var payload = {
      action: 'submitRegistration',
      website: el.website.value, // honeypot
      nama: el.nama.value.replace(/\s+/g, ' ').trim(),
      nim: el.nim.value.trim(),
      jumlahLembar: parseInt(el.jumlahLembar.value, 10),
      file: state.selectedFile
    };

    // Kirim POST sebagai text/plain untuk menghindari preflight CORS di Google Apps Script
    fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    })
      .then(function (res) { return res.json(); })
      .then(function (json) {
        if (!json || !json.ok) {
          throw new Error((json && json.error) || 'Gagal mengirim pendaftaran.');
        }
        showSuccessReceipt(json.data);
      })
      .catch(function (err) {
        showAlert(err.message || 'Terjadi kesalahan koneksi ke server.', 'error');
      })
      .finally(function () {
        setSubmitting(false);
      });
  }

  // Event Listeners
  el.nim.addEventListener('input', function () {
    var cleaned = el.nim.value.replace(/\D/g, '');
    if (el.nim.value !== cleaned) {
      el.nim.value = cleaned;
    }
    if (el.errNim.textContent) setFieldError(el.nim, el.errNim, '');
  });

  el.nama.addEventListener('input', function () {
    if (el.errNama.textContent) setFieldError(el.nama, el.errNama, '');
  });

  el.jumlahLembar.addEventListener('input', function () {
    updateTotal();
    if (el.errLembar.textContent) setFieldError(el.jumlahLembar, el.errLembar, '');
  });

  el.buktiFile.addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    handleFileSelected(file);
  });

  // Drag & drop visual feedback
  ['dragenter', 'dragover'].forEach(function (evtName) {
    el.uploadBox.addEventListener(evtName, function (e) {
      e.preventDefault();
      el.uploadBox.classList.add('drag-over');
    });
  });
  ['dragleave', 'drop'].forEach(function (evtName) {
    el.uploadBox.addEventListener(evtName, function (e) {
      e.preventDefault();
      el.uploadBox.classList.remove('drag-over');
    });
  });
  el.uploadBox.addEventListener('drop', function (e) {
    var files = e.dataTransfer && e.dataTransfer.files;
    if (files && files[0]) {
      handleFileSelected(files[0]);
    }
  });

  el.btnRemoveFile.addEventListener('click', clearPreview);

  el.btnCopyRek.addEventListener('click', function () {
    var text = state.nomorRekening;
    if (!text || text === '-') return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        el.btnCopyRek.textContent = 'Tersalin!';
        setTimeout(function () { el.btnCopyRek.textContent = 'Salin No. Rek'; }, 1800);
      });
    } else {
      var temp = document.createElement('input');
      temp.value = text;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
      el.btnCopyRek.textContent = 'Tersalin!';
      setTimeout(function () { el.btnCopyRek.textContent = 'Salin No. Rek'; }, 1800);
    }
  });

  el.form.addEventListener('submit', handleSubmit);

  el.btnPrint.addEventListener('click', function () {
    window.print();
  });

  el.btnNewReg.addEventListener('click', function () {
    el.form.reset();
    el.jumlahLembar.value = '1';
    clearPreview();
    hideAlert();
    updateTotal();
    updateClock();
    el.successSection.classList.add('hidden');
    el.formSection.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Inisialisasi
  updateClock();
  setInterval(updateClock, 1000);
  updateTotal();
  loadConfig();
})();
