/* ============================================================================
   TAHAP 5A: API GATEWAY UNTUK FRONTEND EKSTERNAL (GITHUB + CLOUDFLARE PAGES)
   File: 06_Api_Gateway.gs
   - Menangani HTTP POST (JSON via text/plain agar bebas CORS preflight)
   - Menyediakan whitelist fungsi publik & admin yang dapat dipanggil frontend
   - Tetap kompatibel jika diakses langsung lewat Web App URL Apps Script
============================================================================ */

const ALLOWED_API_ACTIONS = {
  // Autentikasi & Sesi
  loginGuruAdmin: true,
  loginSiswa: true,
  logoutSession: true,
  verifyAuthSession: true,

  // Portal Siswa & Profil Mandiri
  getPortalBootstrapData: true,
  getMyStudentProfile: true,
  updateMyStudentProfile: true,
  getDynamicMenus: true,
  getVirtualLabsForPortal: true,
  getVirtualLabDetail: true,
  getMateriListForPortal: true,
  getMateriDetail: true,
  getTasksForPortal: true,
  getTaskDetailForStudent: true,
  saveStudentDraft: true,
  loadStudentDraft: true,
  uploadStudentAttachment: true,
  submitStudentAssignment: true,
  getStudentRaporAndPengesahan: true,
  generateLembarPengesahanPdf: true,
  uploadBerkasPengesahanSiswa: true,

  // Dashboard Super Admin & Guru
  getAppSettingsAdmin: true,
  saveAppSettingsAdmin: true,
  getSemestersAdmin: true,
  saveSemesterAdmin: true,
  activateSemesterAdmin: true,
  getGurusAdmin: true,
  saveGuruAdmin: true,
  deleteGuruAdmin: true,
  getMapelsAdmin: true,
  saveMapelAdmin: true,
  togglePengesahanMapelAdmin: true,
  getKelasDanSiswaAdmin: true,
  saveKelasAdmin: true,
  saveSiswaAdmin: true,
  importBulkSiswaAdmin: true,
  resetPinSiswaAdmin: true,
  deleteSiswaAdmin: true,
  getMenusAdmin: true,
  saveMenuAdmin: true,
  deleteMenuAdmin: true,
  getVirtualLabsAdmin: true,
  saveVirtualLabAdmin: true,
  cloneVirtualLabAdmin: true,
  deleteVirtualLabAdmin: true,
  generateVirtualLabWithAI: true,
  getMateriAdmin: true,
  saveMateriAdmin: true,
  deleteMateriAdmin: true,
  uploadAssetGuruAdmin: true,
  getTasksAdmin: true,
  saveTaskAdmin: true,
  deleteTaskAdmin: true,
  getBankSoalAdmin: true,
  saveBankSoalAdmin: true,
  cloneSemesterContentAdmin: true,
  getSubmissionsAdmin: true,
  saveManualGradeAdmin: true,
  regradeSingleSubmissionAI: true,
  recalculateMapelRekapAdmin: true,
  getRekapPengesahanAdmin: true,
  verifyPengesahanAdmin: true,
  exportRekapCsvAdmin: true
};

function jsonResponse_(payloadObj) {
  return ContentService
    .createTextOutput(JSON.stringify(payloadObj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var req = JSON.parse(rawBody);
    var action = String(req.action || '').trim();
    var args = Array.isArray(req.args) ? req.args : [];

    if (!action || !ALLOWED_API_ACTIONS[action]) {
      return jsonResponse_({
        success: false,
        message: 'Aksi API tidak diizinkan atau tidak dikenal: ' + action
      });
    }

    var fn = this[action];
    if (typeof fn !== 'function') {
      return jsonResponse_({
        success: false,
        message: 'Fungsi backend "' + action + '" belum tersedia.'
      });
    }

    var result = fn.apply(this, args);
    return jsonResponse_(result);
  } catch (err) {
    return jsonResponse_({
      success: false,
      message: 'Server API Error: ' + err.message
    });
  }
}

/**
 * Override doGet agar bisa melayani health-check JSON (?ping=1)
 * sekaligus tetap mendukung mode fallback jika dibuka langsung.
 */
function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  if (params.ping === '1' || params.mode === 'api') {
    var settings = getAppSettingsMap();
    return jsonResponse_({
      success: true,
      status: 'ONLINE',
      sekolah: settings.NAMA_SEKOLAH || 'LMS Dinamis',
      activeSemester: settings.ACTIVE_SEMESTER_ID || '-',
      timestamp: new Date().toISOString()
    });
  }

  return jsonResponse_({
    success: true,
    message: 'Google Apps Script API Gateway aktif. Akses antarmuka melalui aplikasi frontend Cloudflare Pages Anda.'
  });
}
