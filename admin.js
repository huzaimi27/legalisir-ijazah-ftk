(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var API_URL = String(CFG.API_URL || '').trim();
  var SESSION_KEY = 'legalisir_ftk_admin_session';

  var state = {
    token: '',
    username: '',
    expiresAt: 0,
    rows: [],
    activeProofUrl: null,
    activeEditRow: null,
    reportObjectUrls: [],
    reportGenerating: false,
    bankConfig: null,
    loading: false
  };

  var MONTH_NAMES = {
    '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr',
    '05': 'Mei', '06': 'Jun', '07': 'Jul', '08': 'Agu',
    '09': 'Sep', '10': 'Okt', '11': 'Nov', '12': 'Des'
  };

  var STATUS_LIST = [
    'Menunggu Verifikasi',
    'Terverifikasi',
    'Diproses',
    'Selesai',
    'Ditolak'
  ];

  // DOM
  var el = {
    loginCard: document.getElementById('loginCard'),
    dashboardCard: document.getElementById('dashboardCard'),
    loginForm: document.getElementById('loginForm'),
    loginUsername: document.getElementById('loginUsername'),
    loginPassword: document.getElementById('loginPassword'),
    btnTogglePass: document.getElementById('btnTogglePass'),
    btnLogin: document.getElementById('btnLogin'),
    btnLoginSpinner: document.getElementById('btnLoginSpinner'),
    btnLoginText: document.getElementById('btnLoginText'),
    loginAlert: document.getElementById('loginAlert'),

    adminUsernameBadge: document.getElementById('adminUsernameBadge'),
    btnLogout: document.getElementById('btnLogout'),
    dashAlert: document.getElementById('dashAlert'),

    filterStartDate: document.getElementById('filterStartDate'),
    filterEndDate: document.getElementById('filterEndDate'),
    btnApplyDate: document.getElementById('btnApplyDate'),
    btnResetDate: document.getElementById('btnResetDate'),
    btnRefresh: document.getElementById('btnRefresh'),

    kpiPendaftar: document.getElementById('kpiPendaftar'),
    kpiUnik: document.getElementById('kpiUnik'),
    kpiLembar: document.getElementById('kpiLembar'),
    kpiUangVerified: document.getElementById('kpiUangVerified'),
    kpiUangPending: document.getElementById('kpiUangPending'),
    statusSummaryRow: document.getElementById('statusSummaryRow'),
    monthlyChart: document.getElementById('monthlyChart'),

    searchInput: document.getElementById('searchInput'),
    statusFilter: document.getElementById('statusFilter'),
    btnOpenReport: document.getElementById('btnOpenReport'),
    btnExportCsv: document.getElementById('btnExportCsv'),
    tableBody: document.getElementById('tableBody'),

    reportOptionsModal: document.getElementById('reportOptionsModal'),
    reportOptionsAlert: document.getElementById('reportOptionsAlert'),
    reportSubtitle: document.getElementById('reportSubtitle'),
    reportIncludeLampiran: document.getElementById('reportIncludeLampiran'),
    reportVerifiedOnly: document.getElementById('reportVerifiedOnly'),
    reportProgressWrap: document.getElementById('reportProgressWrap'),
    reportProgressText: document.getElementById('reportProgressText'),
    reportProgressPct: document.getElementById('reportProgressPct'),
    reportProgressBar: document.getElementById('reportProgressBar'),
    btnCloseReportOptions: document.getElementById('btnCloseReportOptions'),
    btnCancelReportOptions: document.getElementById('btnCancelReportOptions'),
    btnGenerateReport: document.getElementById('btnGenerateReport'),
    btnGenerateReportSpinner: document.getElementById('btnGenerateReportSpinner'),
    btnGenerateReportText: document.getElementById('btnGenerateReportText'),

    reportOverlay: document.getElementById('reportOverlay'),
    reportToolbarMeta: document.getElementById('reportToolbarMeta'),
    btnCloseReportOverlay: document.getElementById('btnCloseReportOverlay'),
    btnPrintReport: document.getElementById('btnPrintReport'),
    reportSheet: document.getElementById('reportSheet'),

    proofModal: document.getElementById('proofModal'),
    proofModalTitle: document.getElementById('proofModalTitle'),
    proofModalBody: document.getElementById('proofModalBody'),
    btnDownloadProof: document.getElementById('btnDownloadProof'),
    btnCloseProofModal: document.getElementById('btnCloseProofModal'),
    btnCloseProofFooter: document.getElementById('btnCloseProofFooter'),

    statusModal: document.getElementById('statusModal'),
    statusForm: document.getElementById('statusForm'),
    statusModalAlert: document.getElementById('statusModalAlert'),
    modalNoReg: document.getElementById('modalNoReg'),
    modalNama: document.getElementById('modalNama'),
    modalNim: document.getElementById('modalNim'),
    modalStatusSelect: document.getElementById('modalStatusSelect'),
    modalCatatan: document.getElementById('modalCatatan'),
    catatanRequiredMark: document.getElementById('catatanRequiredMark'),
    btnSaveStatus: document.getElementById('btnSaveStatus'),
    btnSaveStatusSpinner: document.getElementById('btnSaveStatusSpinner'),
    btnSaveStatusText: document.getElementById('btnSaveStatusText'),
    btnCloseStatusModal: document.getElementById('btnCloseStatusModal'),
    btnCancelStatus: document.getElementById('btnCancelStatus')
  };

  /* ========================================================================
     UTILITAS KEAMANAN & FORMAT
     ======================================================================== */
  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRupiah(amount) {
    return 'Rp ' + (Number(amount) || 0).toLocaleString('id-ID');
  }

  function statusClass(status) {
    switch (status) {
      case 'Terverifikasi': return 'status-terverifikasi';
      case 'Diproses': return 'status-diproses';
      case 'Selesai': return 'status-selesai';
      case 'Ditolak': return 'status-ditolak';
      default: return 'status-menunggu';
    }
  }

  function formatMonthLabel(ym) {
    if (!ym || ym.length < 7 || ym.indexOf('-') === -1) return ym || '-';
    var parts = ym.split('-');
    return (MONTH_NAMES[parts[1]] || parts[1]) + ' ' + parts[0];
  }

  function showAlert(box, message, type) {
    box.textContent = message;
    box.className = 'alert ' + (type === 'success' ? 'alert-success' : 'alert-error');
    box.classList.remove('hidden');
  }

  function hideAlert(box) {
    box.classList.add('hidden');
  }

  function apiPost(payload) {
    if (!API_URL || API_URL.indexOf('GANTI_DENGAN_ID_DEPLOY_ANDA') !== -1) {
      return Promise.reject(new Error('URL Web App backend belum diatur pada file config.js.'));
    }
    return fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json();
    });
  }

  /* ========================================================================
     MANAJEMEN SESI
     ======================================================================== */
  function saveSession(token, username, expiresAt) {
    state.token = token;
    state.username = username;
    state.expiresAt = expiresAt;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({
      token: token,
      username: username,
      expiresAt: expiresAt
    }));
  }

  function clearSession() {
    state.token = '';
    state.username = '';
    state.expiresAt = 0;
    sessionStorage.removeItem(SESSION_KEY);
  }

  function loadStoredSession() {
    try {
      var raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.token || !parsed.expiresAt) return null;
      if (Number(parsed.expiresAt) < Date.now()) {
        clearSession();
        return null;
      }
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function showLoginView(message) {
    el.dashboardCard.classList.add('hidden');
    el.loginCard.classList.remove('hidden');
    if (message) {
      showAlert(el.loginAlert, message, 'error');
    } else {
      hideAlert(el.loginAlert);
    }
  }

  function showDashboardView() {
    el.loginCard.classList.add('hidden');
    el.dashboardCard.classList.remove('hidden');
    el.adminUsernameBadge.textContent = 'Admin: ' + state.username;
    hideAlert(el.dashAlert);
    refreshAll();
  }

  function handleUnauthorized(msg) {
    clearSession();
    showLoginView(msg || 'Sesi Anda telah berakhir. Silakan login kembali.');
  }

  /* ========================================================================
     LOGIN & LOGOUT
     ======================================================================== */
  el.btnTogglePass.addEventListener('click', function () {
    var isHidden = el.loginPassword.type === 'password';
    el.loginPassword.type = isHidden ? 'text' : 'password';
    el.btnTogglePass.textContent = isHidden ? 'Sembunyi' : 'Lihat';
  });

  el.loginForm.addEventListener('submit', function (e) {
    e.preventDefault();
    hideAlert(el.loginAlert);

    var username = el.loginUsername.value.trim();
    var password = el.loginPassword.value;
    if (!username || !password) {
      showAlert(el.loginAlert, 'Username dan password wajib diisi.', 'error');
      return;
    }

    el.btnLogin.disabled = true;
    el.btnLoginSpinner.classList.remove('hidden');
    el.btnLoginText.textContent = 'Memeriksa...';

    apiPost({
      action: 'adminLogin',
      username: username,
      password: password
    })
      .then(function (json) {
        if (!json || !json.ok) {
          throw new Error((json && json.error) || 'Login gagal.');
        }
        el.loginPassword.value = '';
        saveSession(json.token, json.username, json.expiresAt);
        showDashboardView();
      })
      .catch(function (err) {
        showAlert(el.loginAlert, err.message || 'Gagal terhubung ke server.', 'error');
      })
      .finally(function () {
        el.btnLogin.disabled = false;
        el.btnLoginSpinner.classList.add('hidden');
        el.btnLoginText.textContent = 'Masuk ke Dashboard';
      });
  });

  el.btnLogout.addEventListener('click', function () {
    var token = state.token;
    clearSession();
    if (token) {
      apiPost({ action: 'adminLogout', token: token }).catch(function () {});
    }
    showLoginView();
  });

  /* ========================================================================
     DASHBOARD, GRAFIK, & TABEL
     ======================================================================== */
  function refreshAll() {
    if (!state.token) return;
    hideAlert(el.dashAlert);
    loadDashboard();
    loadTableData();
  }

  function loadDashboard() {
    apiPost({
      action: 'adminGetDashboard',
      token: state.token,
      startDate: el.filterStartDate.value,
      endDate: el.filterEndDate.value
    })
      .then(function (json) {
        if (json && json.code === 'UNAUTHORIZED') {
          handleUnauthorized(json.error);
          return;
        }
        if (!json || !json.ok) {
          throw new Error((json && json.error) || 'Gagal memuat ringkasan dashboard.');
        }
        renderSummary(json.summary);
      })
      .catch(function (err) {
        showAlert(el.dashAlert, err.message, 'error');
      });
  }

  function renderSummary(s) {
    el.kpiPendaftar.textContent = (s.totalPendaftar || 0).toLocaleString('id-ID');
    el.kpiUnik.textContent = (s.mahasiswaUnik || 0).toLocaleString('id-ID');
    el.kpiLembar.textContent = (s.totalLembar || 0).toLocaleString('id-ID');
    el.kpiUangVerified.textContent = formatRupiah(s.uangTerverifikasi || 0);
    el.kpiUangPending.textContent = formatRupiah(s.uangMenunggu || 0);

    // Chip ringkasan status
    var statusCounts = s.statusCounts || {};
    el.statusSummaryRow.innerHTML = STATUS_LIST.map(function (st) {
      var count = statusCounts[st] || 0;
      return '<span class="status-badge ' + statusClass(st) + '">' +
        escapeHtml(st) + ': ' + count +
        '</span>';
    }).join('');

    // Grafik batang per bulan
    var series = s.monthlySeries || [];
    if (series.length === 0) {
      el.monthlyChart.innerHTML = '<div class="chart-empty">Belum ada data pada rentang tanggal ini.</div>';
      return;
    }

    var maxJumlah = series.reduce(function (m, item) {
      return item.jumlah > m ? item.jumlah : m;
    }, 1);

    el.monthlyChart.innerHTML = series.map(function (item) {
      var pct = Math.max(6, Math.round((item.jumlah / maxJumlah) * 120));
      var tooltip = formatMonthLabel(item.bulan) + ': ' + item.jumlah + ' pengajuan, ' + item.lembar + ' lembar, Terverifikasi ' + formatRupiah(item.terverifikasi);
      return (
        '<div class="chart-col" title="' + escapeHtml(tooltip) + '">' +
          '<div class="chart-bar-value">' + escapeHtml(item.jumlah) + '</div>' +
          '<div class="chart-bar" style="height:' + pct + 'px;"></div>' +
          '<div class="chart-month">' + escapeHtml(formatMonthLabel(item.bulan)) + '</div>' +
        '</div>'
      );
    }).join('');
  }

  function loadTableData() {
    el.tableBody.innerHTML = '<tr><td colspan="6" class="empty-state">Memuat data pendaftaran...</td></tr>';

    apiPost({
      action: 'adminListData',
      token: state.token,
      startDate: el.filterStartDate.value,
      endDate: el.filterEndDate.value,
      status: el.statusFilter.value,
      search: el.searchInput.value.trim()
    })
      .then(function (json) {
        if (json && json.code === 'UNAUTHORIZED') {
          handleUnauthorized(json.error);
          return;
        }
        if (!json || !json.ok) {
          throw new Error((json && json.error) || 'Gagal memuat tabel data.');
        }
        state.rows = json.rows || [];
        renderTable(state.rows);
      })
      .catch(function (err) {
        el.tableBody.innerHTML = '<tr><td colspan="6" class="empty-state">' + escapeHtml(err.message) + '</td></tr>';
      });
  }

  function renderTable(rows) {
    if (!rows || rows.length === 0) {
      el.tableBody.innerHTML = '<tr><td colspan="6" class="empty-state">Tidak ada data yang cocok dengan filter.</td></tr>';
      return;
    }

    el.tableBody.innerHTML = rows.map(function (r, idx) {
      var verifInfo = '';
      if (r.diverifikasiOleh || r.waktuVerifikasi) {
        verifInfo = '<span class="cell-sub">Oleh: ' + escapeHtml(r.diverifikasiOleh || '-') +
          (r.waktuVerifikasi ? ' · ' + escapeHtml(r.waktuVerifikasi) : '') + '</span>';
      }
      var catatanHtml = r.catatan ? '<div>' + escapeHtml(r.catatan) + '</div>' : '<span class="cell-sub">-</span>';

      return (
        '<tr>' +
          '<td class="td-nowrap">' +
            '<strong>' + escapeHtml(r.noRegistrasi) + '</strong>' +
            '<span class="cell-sub">' + escapeHtml(r.tanggal) + ' · ' + escapeHtml(r.jam) + ' WITA</span>' +
          '</td>' +
          '<td>' +
            '<strong>' + escapeHtml(r.nama) + '</strong>' +
            '<span class="cell-sub">NIM: ' + escapeHtml(r.nim) + '</span>' +
          '</td>' +
          '<td class="td-nowrap">' +
            '<strong>' + escapeHtml(r.jumlahLembar) + ' lembar</strong>' +
            '<span class="cell-sub">' + escapeHtml(formatRupiah(r.totalBiaya)) + '</span>' +
          '</td>' +
          '<td class="td-nowrap">' +
            '<span class="status-badge ' + statusClass(r.status) + '">' + escapeHtml(r.status) + '</span>' +
          '</td>' +
          '<td>' + catatanHtml + verifInfo + '</td>' +
          '<td class="td-nowrap">' +
            '<div class="td-actions">' +
              '<button type="button" class="btn btn-secondary btn-xs" data-action="view" data-index="' + idx + '">Lihat Bukti</button>' +
              '<button type="button" class="btn btn-primary btn-xs" data-action="edit" data-index="' + idx + '">Ubah Status</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');
  }

  el.tableBody.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-action]');
    if (!btn) return;
    var idx = Number(btn.getAttribute('data-index'));
    var row = state.rows[idx];
    if (!row) return;

    if (btn.getAttribute('data-action') === 'view') {
      openProofModal(row);
    } else if (btn.getAttribute('data-action') === 'edit') {
      openStatusModal(row);
    }
  });

  /* ========================================================================
     MODAL LIHAT BUKTI TRANSFER (FILE PRIVAT LEWAT ENDPOINT BERTOKEN)
     ======================================================================== */
  function base64ToBlob(base64, mimeType) {
    var binary = atob(base64);
    var len = binary.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }

  function closeProofModal() {
    el.proofModal.classList.add('hidden');
    el.proofModalBody.innerHTML = '';
    el.btnDownloadProof.classList.add('hidden');
    if (state.activeProofUrl) {
      URL.revokeObjectURL(state.activeProofUrl);
      state.activeProofUrl = null;
    }
  }

  function openProofModal(row) {
    el.proofModalTitle.textContent = 'Bukti Transfer — ' + row.noRegistrasi;
    el.proofModalBody.innerHTML = '<p class="field-hint">Memuat file bukti transfer dari server...</p>';
    el.btnDownloadProof.classList.add('hidden');
    el.proofModal.classList.remove('hidden');

    apiPost({
      action: 'adminGetFile',
      token: state.token,
      fileId: row.fileId
    })
      .then(function (json) {
        if (json && json.code === 'UNAUTHORIZED') {
          closeProofModal();
          handleUnauthorized(json.error);
          return;
        }
        if (!json || !json.ok) {
          throw new Error((json && json.error) || 'Gagal mengambil file bukti.');
        }

        var blob = base64ToBlob(json.base64, json.mimeType || 'application/octet-stream');
        state.activeProofUrl = URL.createObjectURL(blob);

        el.btnDownloadProof.href = state.activeProofUrl;
        el.btnDownloadProof.download = json.fileName || (row.noRegistrasi + '.bin');
        el.btnDownloadProof.classList.remove('hidden');

        el.proofModalBody.innerHTML = '';
        if (String(json.mimeType).toLowerCase() === 'application/pdf') {
          var iframe = document.createElement('iframe');
          iframe.className = 'proof-pdf';
          iframe.src = state.activeProofUrl;
          iframe.title = 'Bukti Transfer PDF';
          el.proofModalBody.appendChild(iframe);
        } else {
          var img = document.createElement('img');
          img.className = 'proof-image';
          img.src = state.activeProofUrl;
          img.alt = 'Bukti transfer ' + row.noRegistrasi;
          el.proofModalBody.appendChild(img);
        }
      })
      .catch(function (err) {
        el.proofModalBody.innerHTML = '<div class="alert alert-error mb-0">' + escapeHtml(err.message) + '</div>';
      });
  }

  el.btnCloseProofModal.addEventListener('click', closeProofModal);
  el.btnCloseProofFooter.addEventListener('click', closeProofModal);
  el.proofModal.addEventListener('click', function (e) {
    if (e.target === el.proofModal) closeProofModal();
  });

  /* ========================================================================
     MODAL UBAH STATUS & CATATAN
     ======================================================================== */
  function toggleCatatanRequired() {
    var isRejected = el.modalStatusSelect.value === 'Ditolak';
    el.catatanRequiredMark.classList.toggle('hidden', !isRejected);
  }

  function openStatusModal(row) {
    state.activeEditRow = row;
    hideAlert(el.statusModalAlert);
    el.modalNoReg.textContent = row.noRegistrasi;
    el.modalNama.textContent = row.nama;
    el.modalNim.textContent = row.nim;
    el.modalStatusSelect.value = row.status || 'Menunggu Verifikasi';
    el.modalCatatan.value = row.catatan || '';
    toggleCatatanRequired();
    el.statusModal.classList.remove('hidden');
  }

  function closeStatusModal() {
    state.activeEditRow = null;
    el.statusModal.classList.add('hidden');
  }

  el.modalStatusSelect.addEventListener('change', toggleCatatanRequired);
  el.btnCloseStatusModal.addEventListener('click', closeStatusModal);
  el.btnCancelStatus.addEventListener('click', closeStatusModal);
  el.statusModal.addEventListener('click', function (e) {
    if (e.target === el.statusModal) closeStatusModal();
  });

  el.statusForm.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!state.activeEditRow) return;
    hideAlert(el.statusModalAlert);

    var newStatus = el.modalStatusSelect.value;
    var catatan = el.modalCatatan.value.trim();

    if (newStatus === 'Ditolak' && catatan.length < 3) {
      showAlert(el.statusModalAlert, 'Catatan alasan penolakan wajib diisi minimal 3 karakter.', 'error');
      return;
    }

    el.btnSaveStatus.disabled = true;
    el.btnSaveStatusSpinner.classList.remove('hidden');
    el.btnSaveStatusText.textContent = 'Menyimpan...';

    apiPost({
      action: 'adminUpdateStatus',
      token: state.token,
      noRegistrasi: state.activeEditRow.noRegistrasi,
      status: newStatus,
      catatan: catatan
    })
      .then(function (json) {
        if (json && json.code === 'UNAUTHORIZED') {
          closeStatusModal();
          handleUnauthorized(json.error);
          return;
        }
        if (!json || !json.ok) {
          throw new Error((json && json.error) || 'Gagal memperbarui status.');
        }
        closeStatusModal();
        showAlert(el.dashAlert, 'Status ' + json.data.noRegistrasi + ' berhasil diubah menjadi "' + json.data.status + '".', 'success');
        refreshAll();
      })
      .catch(function (err) {
        showAlert(el.statusModalAlert, err.message, 'error');
      })
      .finally(function () {
        el.btnSaveStatus.disabled = false;
        el.btnSaveStatusSpinner.classList.add('hidden');
        el.btnSaveStatusText.textContent = 'Simpan Perubahan';
      });
  });

  /* ========================================================================
     FILTER & EKSPOR CSV
     ======================================================================== */
  el.btnApplyDate.addEventListener('click', refreshAll);
  el.btnResetDate.addEventListener('click', function () {
    el.filterStartDate.value = '';
    el.filterEndDate.value = '';
    el.searchInput.value = '';
    el.statusFilter.value = 'SEMUA';
    refreshAll();
  });
  el.btnRefresh.addEventListener('click', refreshAll);

  var searchTimer = null;
  el.searchInput.addEventListener('input', function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadTableData, 320);
  });

  el.statusFilter.addEventListener('change', loadTableData);

  el.btnExportCsv.addEventListener('click', function () {
    el.btnExportCsv.disabled = true;
    el.btnExportCsv.textContent = 'Menyiapkan CSV...';

    apiPost({
      action: 'adminExportCsv',
      token: state.token,
      startDate: el.filterStartDate.value,
      endDate: el.filterEndDate.value,
      status: el.statusFilter.value,
      search: el.searchInput.value.trim()
    })
      .then(function (json) {
        if (json && json.code === 'UNAUTHORIZED') {
          handleUnauthorized(json.error);
          return;
        }
        if (!json || !json.ok) {
          throw new Error((json && json.error) || 'Gagal mengekspor CSV.');
        }

        var blob = new Blob([json.csv], { type: 'text/csv;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = json.filename || 'legalisir-ftk.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      })
      .catch(function (err) {
        showAlert(el.dashAlert, err.message, 'error');
      })
      .finally(function () {
        el.btnExportCsv.disabled = false;
        el.btnExportCsv.textContent = 'Ekspor CSV';
      });
  });

  /* ========================================================================
     GENERATE LAPORAN REKAPAN (SIAP CETAK / PDF + LAMPIRAN BUKTI TRANSFER)
     ======================================================================== */
  var VERIFIED_STATUSES = ['Terverifikasi', 'Diproses', 'Selesai'];
  var FULL_MONTH_NAMES = {
    '01': 'Januari', '02': 'Februari', '03': 'Maret', '04': 'April',
    '05': 'Mei', '06': 'Juni', '07': 'Juli', '08': 'Agustus',
    '09': 'September', '10': 'Oktober', '11': 'November', '12': 'Desember'
  };

  function formatTanggalIndo(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '-';
    var p = isoDate.split('-');
    var day = parseInt(p[2], 10);
    return day + ' ' + (FULL_MONTH_NAMES[p[1]] || p[1]) + ' ' + p[0];
  }

  function formatRupiahCompact(amount) {
    return 'Rp' + (Number(amount) || 0).toLocaleString('id-ID');
  }

  function revokeReportUrls() {
    if (state.reportObjectUrls && state.reportObjectUrls.length > 0) {
      state.reportObjectUrls.forEach(function (u) {
        try { URL.revokeObjectURL(u); } catch (e) {}
      });
      state.reportObjectUrls = [];
    }
  }

  function setReportProgress(text, pct) {
    var clamped = Math.max(0, Math.min(100, Math.round(pct)));
    el.reportProgressWrap.classList.remove('hidden');
    el.reportProgressText.textContent = text;
    el.reportProgressPct.textContent = clamped + '%';
    el.reportProgressBar.style.width = clamped + '%';
  }

  function openReportOptionsModal() {
    hideAlert(el.reportOptionsAlert);
    el.reportProgressWrap.classList.add('hidden');
    el.reportOptionsModal.classList.remove('hidden');
  }

  function closeReportOptionsModal() {
    if (state.reportGenerating) return;
    el.reportOptionsModal.classList.add('hidden');
  }

  function closeReportOverlay() {
    el.reportOverlay.classList.add('hidden');
    document.body.classList.remove('report-mode');
    el.reportSheet.innerHTML = '';
    revokeReportUrls();
  }

  function fetchBankConfig() {
    if (state.bankConfig) {
      return Promise.resolve(state.bankConfig);
    }
    return fetch(API_URL + '?action=getConfig', { method: 'GET' })
      .then(function (r) { return r.json(); })
      .then(function (json) {
        if (json && json.ok && json.config) {
          state.bankConfig = json.config;
          return json.config;
        }
        return {};
      })
      .catch(function () { return {}; });
  }

  function fetchProofImageBatch(rows, concurrency) {
    var results = new Array(rows.length);
    var nextIndex = 0;
    var doneCount = 0;

    function worker() {
      if (nextIndex >= rows.length) return Promise.resolve();
      var idx = nextIndex++;
      var row = rows[idx];

      if (!row.fileId) {
        results[idx] = { status: 'missing', reason: 'Tidak ada file' };
        doneCount++;
        setReportProgress('Memuat lampiran bukti ' + doneCount + ' / ' + rows.length + '...', 25 + (doneCount / rows.length) * 70);
        return worker();
      }

      return apiPost({
        action: 'adminGetFile',
        token: state.token,
        fileId: row.fileId
      })
        .then(function (json) {
          if (json && json.code === 'UNAUTHORIZED') {
            throw json;
          }
          if (!json || !json.ok || !json.base64) {
            results[idx] = { status: 'error', reason: (json && json.error) || 'Gagal memuat file' };
          } else {
            var mime = String(json.mimeType || '').toLowerCase();
            if (mime.indexOf('image/') === 0) {
              var blob = base64ToBlob(json.base64, mime);
              var url = URL.createObjectURL(blob);
              state.reportObjectUrls.push(url);
              results[idx] = { status: 'image', url: url, fileName: json.fileName || '' };
            } else if (mime === 'application/pdf') {
              results[idx] = { status: 'pdf', fileName: json.fileName || (row.noRegistrasi + '.pdf') };
            } else {
              results[idx] = { status: 'other', fileName: json.fileName || 'file' };
            }
          }
        })
        .catch(function (err) {
          if (err && err.code === 'UNAUTHORIZED') throw err;
          results[idx] = { status: 'error', reason: 'Gagal mengambil file' };
        })
        .then(function () {
          doneCount++;
          setReportProgress('Memuat lampiran bukti ' + doneCount + ' / ' + rows.length + '...', 25 + (doneCount / rows.length) * 70);
          return worker();
        });
    }

    var pool = [];
    var limit = Math.min(concurrency || 3, rows.length || 1);
    for (var w = 0; w < limit; w++) {
      pool.push(worker());
    }
    return Promise.all(pool).then(function () { return results; });
  }

  function buildReportHtml(rows, bankCfg, subtitle, proofResults, includeLampiran, verifiedOnly) {
    var rekeningText = '-';
    if (bankCfg && (bankCfg.bank || bankCfg.nomorRekening)) {
      rekeningText = (bankCfg.bank || '-') + ' ' + (bankCfg.nomorRekening || '') +
        (bankCfg.namaPemilik ? ' a.n. ' + bankCfg.namaPemilik : '');
    }

    var periodeText = 'Semua periode';
    if (el.filterStartDate.value || el.filterEndDate.value) {
      var sLabel = el.filterStartDate.value ? formatTanggalIndo(el.filterStartDate.value) : 'Awal';
      var eLabel = el.filterEndDate.value ? formatTanggalIndo(el.filterEndDate.value) : 'Sekarang';
      periodeText = sLabel + ' – ' + eLabel;
    } else if (rows.length > 0) {
      var dates = rows.map(function (r) { return r.tanggal; }).filter(Boolean).sort();
      if (dates.length > 0) {
        periodeText = dates[0] === dates[dates.length - 1]
          ? formatTanggalIndo(dates[0])
          : formatTanggalIndo(dates[0]) + ' – ' + formatTanggalIndo(dates[dates.length - 1]);
      }
    }

    var totalLembar = 0;
    var totalNominal = 0;
    var hasUnverified = false;

    var rowsHtml = rows.map(function (r, idx) {
      var isCounted = VERIFIED_STATUSES.indexOf(r.status) !== -1;
      if (isCounted) {
        totalLembar += Number(r.jumlahLembar) || 0;
        totalNominal += Number(r.totalBiaya) || 0;
      } else {
        hasUnverified = true;
      }
      var nominalText = formatRupiahCompact(r.totalBiaya) + (isCounted ? '' : ' *');

      return (
        '<tr>' +
          '<td class="rpt-c rpt-nw">' + (idx + 1) + '</td>' +
          '<td class="rpt-nw">' + escapeHtml(formatTanggalIndo(r.tanggal)) + '</td>' +
          '<td class="rpt-nw">' + escapeHtml(r.noRegistrasi) + '</td>' +
          '<td>' + escapeHtml(r.nama || '(tidak tertera)') +
            (r.nim ? '<div class="rpt-sub">NIM: ' + escapeHtml(r.nim) + '</div>' : '') +
          '</td>' +
          '<td class="rpt-c rpt-nw">' + escapeHtml(r.jumlahLembar) + '</td>' +
          '<td class="rpt-r rpt-nw">' + escapeHtml(nominalText) + '</td>' +
          '<td class="rpt-c rpt-nw">' + escapeHtml(r.status) + '</td>' +
        '</tr>'
      );
    }).join('');

    var footnoteHtml =
      '<p class="rpt-footnote">' +
        '<em>Keterangan:</em> Data bersumber dari sistem Pendaftaran Legalisir Ijazah FTK UIN Alauddin Makassar.' +
        (verifiedOnly
          ? ' Laporan ini hanya memuat transaksi berstatus <strong>Terverifikasi</strong>, <strong>Diproses</strong>, dan <strong>Selesai</strong>.'
          : (hasUnverified
            ? ' <strong>*</strong> Tidak dihitung dalam total nominal karena status masih <em>Menunggu Verifikasi</em> atau <em>Ditolak</em>.'
            : '')) +
      '</p>';

    var lampiranHtml = '';
    if (includeLampiran && rows.length > 0) {
      var cardsHtml = rows.map(function (r, idx) {
        var proof = proofResults[idx] || { status: 'missing' };
        var mediaHtml = '';
        if (proof.status === 'image') {
          mediaHtml = '<img class="rpt-lampiran-img" src="' + escapeHtml(proof.url) + '" alt="Lampiran ' + (idx + 1) + '" />';
        } else if (proof.status === 'pdf') {
          mediaHtml = '<div class="rpt-lampiran-placeholder"><strong>Dokumen PDF</strong><span>' + escapeHtml(proof.fileName) + '</span></div>';
        } else {
          mediaHtml = '<div class="rpt-lampiran-placeholder"><span>' + escapeHtml(proof.reason || 'Foto tidak tersedia') + '</span></div>';
        }

        return (
          '<div class="rpt-lampiran-card">' +
            '<div class="rpt-lampiran-frame">' + mediaHtml + '</div>' +
            '<div class="rpt-lampiran-cap">' +
              '<strong>Lampiran ' + (idx + 1) + '</strong>' +
              '<div>Tanggal: ' + escapeHtml(formatTanggalIndo(r.tanggal)) + '</div>' +
              '<div>' + escapeHtml(r.nama || '-') + ' — ' + escapeHtml(formatRupiahCompact(r.totalBiaya)) + '</div>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      lampiranHtml =
        '<section class="rpt-lampiran-section">' +
          '<h2 class="rpt-lampiran-title">LAMPIRAN FOTO BUKTI TRANSFER</h2>' +
          '<div class="rpt-lampiran-grid">' + cardsHtml + '</div>' +
        '</section>';
    }

    var filterInfo = [];
    if (el.statusFilter.value && el.statusFilter.value !== 'SEMUA') {
      filterInfo.push('Status: ' + el.statusFilter.value);
    }
    if (verifiedOnly) {
      filterInfo.push('Khusus Terverifikasi');
    }
    if (el.searchInput.value.trim()) {
      filterInfo.push('Pencarian: "' + el.searchInput.value.trim() + '"');
    }

    return (
      '<div class="rpt-header">' +
        '<h1 class="rpt-title">REKAPITULASI BUKTI TRANSFER</h1>' +
        '<p class="rpt-subtitle">' + escapeHtml(subtitle) + '</p>' +
      '</div>' +
      '<table class="rpt-meta">' +
        '<tr><td class="rpt-meta-k">Rekening Tujuan</td><td class="rpt-meta-sep">:</td><td>' + escapeHtml(rekeningText) + '</td></tr>' +
        '<tr><td class="rpt-meta-k">Periode</td><td class="rpt-meta-sep">:</td><td>' + escapeHtml(periodeText) + '</td></tr>' +
        '<tr><td class="rpt-meta-k">Jumlah Transaksi</td><td class="rpt-meta-sep">:</td><td>' + rows.length + ' transaksi' +
          (filterInfo.length ? ' (' + escapeHtml(filterInfo.join(' · ')) + ')' : '') + '</td></tr>' +
      '</table>' +
      '<table class="rpt-table">' +
        '<thead>' +
          '<tr>' +
            '<th class="rpt-col-no">No</th>' +
            '<th class="rpt-col-tgl">Tanggal</th>' +
            '<th class="rpt-col-reg">No. Registrasi</th>' +
            '<th>Nama Mahasiswa / NIM</th>' +
            '<th class="rpt-col-lbr">Lbr</th>' +
            '<th class="rpt-col-nom">Nominal</th>' +
            '<th class="rpt-col-st">Status</th>' +
          '</tr>' +
        '</thead>' +
        '<tbody>' +
          (rowsHtml || '<tr><td colspan="7" class="rpt-c" style="padding:20px;">Tidak ada data pada filter ini.</td></tr>') +
        '</tbody>' +
        '<tfoot>' +
          '<tr class="rpt-total-row">' +
            '<td colspan="4" class="rpt-c">TOTAL TERVERIFIKASI</td>' +
            '<td class="rpt-c rpt-nw">' + totalLembar.toLocaleString('id-ID') + '</td>' +
            '<td class="rpt-r rpt-nw">' + escapeHtml(formatRupiahCompact(totalNominal)) + '</td>' +
            '<td></td>' +
          '</tr>' +
        '</tfoot>' +
      '</table>' +
      footnoteHtml +
      lampiranHtml
    );
  }

  function handleGenerateReport() {
    if (state.reportGenerating) return;
    hideAlert(el.reportOptionsAlert);

    var includeLampiran = el.reportIncludeLampiran.checked;
    var verifiedOnly = el.reportVerifiedOnly.checked;
    var subtitle = el.reportSubtitle.value.trim() || 'Pembayaran Legalisir Ijazah — FTK UIN Alauddin Makassar';

    state.reportGenerating = true;
    el.btnGenerateReport.disabled = true;
    el.btnCancelReportOptions.disabled = true;
    el.btnGenerateReportSpinner.classList.remove('hidden');
    el.btnGenerateReportText.textContent = 'Memproses...';
    setReportProgress('Mengambil data transaksi & rekening...', 12);

    Promise.all([
      fetchBankConfig(),
      apiPost({
        action: 'adminListData',
        token: state.token,
        startDate: el.filterStartDate.value,
        endDate: el.filterEndDate.value,
        status: el.statusFilter.value,
        search: el.searchInput.value.trim()
      })
    ])
      .then(function (results) {
        var bankCfg = results[0] || {};
        var listJson = results[1];
        if (listJson && listJson.code === 'UNAUTHORIZED') {
          throw listJson;
        }
        if (!listJson || !listJson.ok) {
          throw new Error((listJson && listJson.error) || 'Gagal memuat data untuk laporan.');
        }

        var rows = (listJson.rows || []).slice();
        if (verifiedOnly) {
          rows = rows.filter(function (r) {
            return VERIFIED_STATUSES.indexOf(r.status) !== -1;
          });
        }

        // Urutkan kronologis (terlama ke terbaru), sesuai format laporan PDF
        rows.sort(function (a, b) {
          var keyA = (a.tanggal || '') + ' ' + (a.jam || '') + ' ' + (a.noRegistrasi || '');
          var keyB = (b.tanggal || '') + ' ' + (b.jam || '') + ' ' + (b.noRegistrasi || '');
          return keyA.localeCompare(keyB);
        });

        revokeReportUrls();

        if (includeLampiran && rows.length > 0) {
          setReportProgress('Memuat lampiran bukti 0 / ' + rows.length + '...', 25);
          return fetchProofImageBatch(rows, 3).then(function (proofResults) {
            return { rows: rows, bankCfg: bankCfg, proofResults: proofResults };
          });
        }
        return { rows: rows, bankCfg: bankCfg, proofResults: [] };
      })
      .then(function (bundle) {
        setReportProgress('Menyusun halaman laporan...', 98);
        el.reportSheet.innerHTML = buildReportHtml(
          bundle.rows,
          bundle.bankCfg,
          subtitle,
          bundle.proofResults,
          includeLampiran,
          verifiedOnly
        );
        el.reportToolbarMeta.textContent = bundle.rows.length + ' transaksi siap dicetak / disimpan sebagai PDF';

        state.reportGenerating = false;
        el.reportOptionsModal.classList.add('hidden');
        document.body.classList.add('report-mode');
        el.reportOverlay.classList.remove('hidden');
        el.reportOverlay.scrollTop = 0;
      })
      .catch(function (err) {
        if (err && err.code === 'UNAUTHORIZED') {
          state.reportGenerating = false;
          el.reportOptionsModal.classList.add('hidden');
          handleUnauthorized(err.error);
          return;
        }
        showAlert(el.reportOptionsAlert, (err && err.message) || 'Gagal membuat laporan rekapan.', 'error');
      })
      .finally(function () {
        state.reportGenerating = false;
        el.btnGenerateReport.disabled = false;
        el.btnCancelReportOptions.disabled = false;
        el.btnGenerateReportSpinner.classList.add('hidden');
        el.btnGenerateReportText.textContent = 'Buat Laporan';
      });
  }

  el.btnOpenReport.addEventListener('click', openReportOptionsModal);
  el.btnCloseReportOptions.addEventListener('click', closeReportOptionsModal);
  el.btnCancelReportOptions.addEventListener('click', closeReportOptionsModal);
  el.reportOptionsModal.addEventListener('click', function (e) {
    if (e.target === el.reportOptionsModal) closeReportOptionsModal();
  });
  el.btnGenerateReport.addEventListener('click', handleGenerateReport);
  el.btnCloseReportOverlay.addEventListener('click', closeReportOverlay);
  el.btnPrintReport.addEventListener('click', function () {
    window.print();
  });

  /* ========================================================================
     INISIALISASI HALAMAN
     ======================================================================== */
  (function init() {
    var stored = loadStoredSession();
    if (!stored) {
      showLoginView();
      return;
    }

    state.token = stored.token;
    state.username = stored.username;
    state.expiresAt = stored.expiresAt;

    apiPost({ action: 'adminVerifySession', token: state.token })
      .then(function (json) {
        if (!json || !json.ok) {
          handleUnauthorized('Sesi sudah berakhir. Silakan login kembali.');
          return;
        }
        state.username = json.username || state.username;
        state.expiresAt = json.expiresAt || state.expiresAt;
        showDashboardView();
      })
      .catch(function () {
        showLoginView('Tidak dapat memverifikasi sesi ke server.');
      });
  })();
})();
