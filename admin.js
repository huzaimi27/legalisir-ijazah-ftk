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
    btnExportCsv: document.getElementById('btnExportCsv'),
    tableBody: document.getElementById('tableBody'),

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
