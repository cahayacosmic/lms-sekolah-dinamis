/* ============================================================================
   KONFIGURASI KONEKSI FRONTEND (CLOUDFLARE PAGES) KE GOOGLE APPS SCRIPT API
   Ganti nilai GAS_API_URL dengan URL Web App (/exec) dari Google Apps Script Anda.
============================================================================ */

window.APP_CONFIG = {
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycbxacZmGxMTHdonN1xsQAGcfjy4WqKJ80BJ9wLMUd3jQ-X1tolHqPCFoOZDYgIe__Fia/exec',
  APP_VERSION: '2.0.0-cloudflare'
};

(function () {
  const STORAGE_URL_KEY = 'lms_dinamis_gas_url_v1';

  function getActiveGasUrl() {
    const cfgUrl = (window.APP_CONFIG && window.APP_CONFIG.GAS_API_URL || '').trim();
    if (cfgUrl && cfgUrl.startsWith('https://script.google.com/')) {
      return cfgUrl;
    }
    const saved = (localStorage.getItem(STORAGE_URL_KEY) || '').trim();
    if (saved && saved.startsWith('https://script.google.com/')) {
      return saved;
    }
    return '';
  }

  window.setCustomGasApiUrl = function (newUrl) {
    const clean = String(newUrl || '').trim();
    if (!clean.startsWith('https://script.google.com/')) {
      throw new Error('URL harus diawali dengan https://script.google.com/macros/s/...');
    }
    localStorage.setItem(STORAGE_URL_KEY, clean);
    window.APP_CONFIG.GAS_API_URL = clean;
    return clean;
  };

  window.getActiveGasUrl = getActiveGasUrl;

  /**
   * Memanggil fungsi backend Google Apps Script secara asinkron.
   * Menggunakan Content-Type text/plain agar browser tidak memicu CORS preflight OPTIONS.
   */
  window.callGasApi = async function (action, ...args) {
    // Fallback jika dijalankan langsung di dalam Google Apps Script HtmlService
    if (typeof google !== 'undefined' && google.script && google.script.run) {
      return new Promise((resolve, reject) => {
        google.script.run
          .withSuccessHandler(resolve)
          .withFailureHandler((err) => reject(new Error(err && err.message ? err.message : String(err))))
          [action](...args);
      });
    }

    const endpoint = getActiveGasUrl();
    if (!endpoint) {
      window.dispatchEvent(new CustomEvent('lms:missing-api-url'));
      throw new Error('URL Backend Google Apps Script belum diatur.');
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({ action, args })
    });

    if (!response.ok) {
      throw new Error('HTTP Error ' + response.status + ' saat menghubungi server.');
    }

    const data = await response.json();
    return data;
  };

  window.getClientFingerprint = function () {
    let cid = localStorage.getItem('lms_client_fp');
    if (!cid) {
      cid = 'cli_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem('lms_client_fp', cid);
    }
    return cid;
  };

  window.escapeHtml = function (str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  window.readFileAsBase64 = function (file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const base64 = res.includes(',') ? res.split(',')[1] : res;
        resolve({
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          base64Data: base64
        });
      };
      reader.onerror = () => reject(new Error('Gagal membaca berkas: ' + file.name));
      reader.readAsDataURL(file);
    });
  };
})();
