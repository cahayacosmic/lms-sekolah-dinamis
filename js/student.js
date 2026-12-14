/* ============================================================================
   LOGIKA PORTAL SISWA (js/student.js)
   - Render Menu Dinamis, Dropdown Kelas & Siswa Anti-Ketik Manual
   - Lembar Kerja Tugas + Integrasi window.LMSLab SDK + Auto-Save Draft
   - Rapor, Generator PDF Pengesahan, & Edit Profil Mandiri Siswa
============================================================================ */

(function () {
  const state = {
    bootstrap: null,
    selectedMapelId: '',
    selectedKelas: '',
    selectedSiswaId: '',
    studentToken: sessionStorage.getItem('lms_student_token') || '',
    studentProfile: null,
    menus: [],
    activeTab: 'tab-tugas',
    currentTask: null,
    currentSoal: [],
    uploadedFiles: [],
    capturedLabResult: null
  };

  function toast(msg, type = 'info') {
    const box = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  function initApiSetupModal() {
    const modal = document.getElementById('modalApiConfig');
    const inp = document.getElementById('inpGasEndpoint');
    document.getElementById('btnOpenApiSetup').addEventListener('click', () => {
      inp.value = window.getActiveGasUrl();
      modal.classList.add('open');
    });
    window.addEventListener('lms:missing-api-url', () => {
      inp.value = window.getActiveGasUrl();
      modal.classList.add('open');
    });
    document.getElementById('btnSaveGasEndpoint').addEventListener('click', () => {
      try {
        window.setCustomGasApiUrl(inp.value);
        modal.classList.remove('open');
        toast('Endpoint berhasil disimpan. Memuat ulang...', 'success');
        setTimeout(() => location.reload(), 600);
      } catch (e) {
        toast(e.message, 'error');
      }
    });
  }

  // Dengarkan pengiriman skor otomatis dari simulator Virtual Lab (window.LMSLab.submitResult)
  window.addEventListener('message', (event) => {
    const msg = event.data;
    if (!msg || msg.type !== 'LMS_LAB_RESULT') return;

    state.capturedLabResult = {
      labId: msg.labId,
      judulLab: msg.judulLab,
      score: Number(msg.score) || 0,
      completedMissions: msg.completedMissions || [],
      log: msg.log || '',
      timestamp: msg.timestamp || new Date().toISOString()
    };

    const wsBadge = document.getElementById('wsLabScoreBadge');
    if (wsBadge) {
      wsBadge.className = 'badge badge-success';
      wsBadge.textContent = `Skor Lab Tertangkap: ${state.capturedLabResult.score} (${state.capturedLabResult.completedMissions.length} misi)`;
    }
    const roomBadge = document.getElementById('labRoomLiveScore');
    if (roomBadge) {
      roomBadge.className = 'badge badge-success';
      roomBadge.textContent = `Skor Praktikum: ${state.capturedLabResult.score}`;
    }
    toast(`Hasil simulasi "${msg.judulLab}" diterima (Skor: ${state.capturedLabResult.score})`, 'success');
  });

  async function loadBootstrap() {
    try {
      const res = await window.callGasApi('getPortalBootstrapData');
      if (!res || !res.success) {
        toast(res ? res.message : 'Gagal memuat data portal.', 'error');
        return;
      }
      state.bootstrap = res;

      // Render Identitas Sekolah
      document.getElementById('hdrNamaSekolah').textContent = res.school.namaSekolah;
      document.getElementById('hdrSubSekolah').textContent = `${res.school.jurusan} • ${res.school.alamat}`;
      document.getElementById('hdrSemesterBadge').innerHTML =
        `<i class="fas fa-calendar-alt"></i> ${window.escapeHtml(res.activeSemester.Tahun_Ajaran)} (${window.escapeHtml(res.activeSemester.Semester)})`;

      if (res.school.logoKiriUrl) {
        const img = document.getElementById('hdrLogoKiri');
        img.src = res.school.logoKiriUrl;
        img.classList.remove('hidden');
      }

      // Isi Dropdown Mata Pelajaran
      const selMapel = document.getElementById('selMapel');
      selMapel.innerHTML = res.mapels.map(m =>
        `<option value="${window.escapeHtml(m.idMapel)}">${window.escapeHtml(m.namaMapel)} (${window.escapeHtml(m.namaGuru)})</option>`
      ).join('');

      if (res.mapels.length > 0) {
        state.selectedMapelId = res.mapels[0].idMapel;
        onMapelChanged();
      }
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  function onMapelChanged() {
    const selMapel = document.getElementById('selMapel');
    state.selectedMapelId = selMapel.value;
    const mapel = (state.bootstrap.mapels || []).find(m => m.idMapel === state.selectedMapelId);

    document.getElementById('lblInfoMapel').innerHTML = mapel
      ? `Pengampu: <b>${window.escapeHtml(mapel.namaGuru)}</b> • KKTP: <b>${mapel.kktp}</b>`
      : '';

    // Filter Kelas sesuai Kelas_Diampu pada Mapel
    const allClasses = state.bootstrap.classes || [];
    const allowed = (mapel && mapel.kelasDiampu && mapel.kelasDiampu.length > 0)
      ? allClasses.filter(c => mapel.kelasDiampu.includes(c.nama))
      : allClasses;

    const selKelas = document.getElementById('selKelas');
    selKelas.innerHTML = '<option value="">-- Pilih Kelas --</option>' +
      allowed.map(c => `<option value="${window.escapeHtml(c.nama)}">${window.escapeHtml(c.nama)}</option>`).join('');

    if (state.selectedKelas && allowed.some(c => c.nama === state.selectedKelas)) {
      selKelas.value = state.selectedKelas;
    } else {
      state.selectedKelas = allowed.length > 0 ? allowed[0].nama : '';
      selKelas.value = state.selectedKelas;
    }

    onKelasChanged();
    loadMenusAndContent();
  }

  function onKelasChanged() {
    state.selectedKelas = document.getElementById('selKelas').value;
    const students = (state.bootstrap.studentsByClass || {})[state.selectedKelas] || [];
    const selSiswa = document.getElementById('selSiswa');

    selSiswa.innerHTML = '<option value="">-- Pilih Nama Siswa --</option>' +
      students.map(s => {
        const abs = s.noAbsen ? String(s.noAbsen).padStart(2, '0') + ' - ' : '';
        return `<option value="${window.escapeHtml(s.idSiswa)}">${window.escapeHtml(abs + s.nama)}</option>`;
      }).join('');

    if (state.selectedSiswaId && students.some(s => s.idSiswa === state.selectedSiswaId)) {
      selSiswa.value = state.selectedSiswaId;
    } else {
      state.selectedSiswaId = '';
    }
    onSiswaChanged();
  }

  function onSiswaChanged() {
    state.selectedSiswaId = document.getElementById('selSiswa').value;
    const students = (state.bootstrap.studentsByClass || {})[state.selectedKelas] || [];
    const st = students.find(s => s.idSiswa === state.selectedSiswaId);

    document.getElementById('lblInfoSiswa').innerHTML = st
      ? `Siswa Aktif: <b>${window.escapeHtml(st.nama)}</b> (Absen: ${st.noAbsen || '-'} • NIS: ${window.escapeHtml(st.nis || '-')})`
      : 'Belum ada siswa dipilih.';
  }

  async function verifySiswaLogin() {
    if (!state.selectedSiswaId) {
      toast('Pilih Kelas dan Nama Siswa terlebih dahulu.', 'error');
      return;
    }
    const pin = document.getElementById('inpPinSiswa').value.trim();
    try {
      const res = await window.callGasApi('loginSiswa', state.selectedSiswaId, pin, window.getClientFingerprint());
      if (!res.success) {
        toast(res.message, 'error');
        return;
      }
      state.studentToken = res.token;
      state.studentProfile = res.student;
      sessionStorage.setItem('lms_student_token', res.token);
      document.getElementById('studentSessionBadge').classList.remove('hidden');
      toast(res.message, 'success');

      if (state.activeTab === 'tab-profil') renderStudentProfileForm(res.student);
      if (state.activeTab === 'tab-rapor') loadStudentRapor();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function loadMenusAndContent() {
    try {
      const [menuRes, taskRes, matRes, labRes] = await Promise.all([
        window.callGasApi('getDynamicMenus', 'SISWA', state.selectedMapelId),
        window.callGasApi('getTasksForPortal', state.selectedMapelId, ''),
        window.callGasApi('getMateriListForPortal', state.selectedMapelId, ''),
        window.callGasApi('getVirtualLabsForPortal', state.selectedMapelId)
      ]);

      state.menus = (menuRes && menuRes.menus) || [];
      renderDynamicNav();
      renderTasksList((taskRes && taskRes.tasks) || []);
      renderMateriList((matRes && matRes.materi) || []);
      renderLabsList((labRes && labRes.labs) || []);
    } catch (e) {
      toast('Gagal memuat konten mapel: ' + e.message, 'error');
    }
  }

  function renderDynamicNav() {
    const nav = document.getElementById('dynamicNavBar');
    nav.innerHTML = state.menus.map(m => {
      const isActive = (m.Tipe_Modul === 'SYSTEM' && m.Target_Value === state.activeTab);
      return `<button class="nav-pill ${isActive ? 'active' : ''}" data-menu-id="${window.escapeHtml(m.ID_Menu)}">
        <i class="fas ${window.escapeHtml(m.Ikon || 'fa-cube')}"></i> ${window.escapeHtml(m.Label_Menu)}
      </button>`;
    }).join('');

    nav.querySelectorAll('.nav-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const menu = state.menus.find(x => x.ID_Menu === btn.dataset.menuId);
        if (!menu) return;
        handleMenuNavigation(menu, btn);
      });
    });
  }

  async function handleMenuNavigation(menu, btnEl) {
    document.querySelectorAll('#dynamicNavBar .nav-pill').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');

    const tipe = String(menu.Tipe_Modul || 'SYSTEM').toUpperCase();
    const target = String(menu.Target_Value || '');

    if (tipe === 'LINK') {
      window.open(target, '_blank', 'noopener');
      return;
    }

    document.querySelectorAll('.portal-view').forEach(v => v.classList.add('hidden'));

    if (tipe === 'SYSTEM') {
      state.activeTab = target;
      const sec = document.getElementById('view-' + target);
      if (sec) sec.classList.remove('hidden');
      if (target === 'tab-rapor' && state.selectedSiswaId) loadStudentRapor();
      if (target === 'tab-profil' && state.selectedSiswaId) loadMyProfile();
    } else if (tipe === 'LAB_DIRECT') {
      state.activeTab = 'tab-lab';
      document.getElementById('view-tab-lab').classList.remove('hidden');
      openVirtualLabRoom(target);
    } else {
      state.activeTab = 'custom-module';
      const customSec = document.getElementById('view-custom-module');
      customSec.classList.remove('hidden');
      document.getElementById('customModuleTitle').textContent = menu.Label_Menu;
      const body = document.getElementById('customModuleBody');
      if (tipe === 'IFRAME') {
        body.innerHTML = `<iframe src="${window.escapeHtml(target)}" class="lab-iframe-box" style="height:560px"></iframe>`;
      } else {
        body.innerHTML = `<div style="line-height:1.7">${window.escapeHtml(target).replace(/\n/g, '<br>')}</div>`;
      }
    }
  }

  // ---------------- TUGAS & LEMBAR KERJA ----------------
  function renderTasksList(tasks) {
    const box = document.getElementById('tasksListContainer');
    if (tasks.length === 0) {
      box.innerHTML = '<p class="text-muted">Belum ada tugas atau ulangan aktif pada mata pelajaran ini.</p>';
      return;
    }
    box.innerHTML = tasks.map(t => {
      const badgeCls = t.stateJadwal === 'TERBUKA' ? 'badge-success' : (t.stateJadwal === 'BELUM_MULAI' ? 'badge-warning' : 'badge-neutral');
      return `<div class="soal-item" style="margin:0;background:#fff">
        <div class="flex-between">
          <span class="badge badge-info">${window.escapeHtml(t.Kategori)}</span>
          <span class="badge ${badgeCls}">${window.escapeHtml(t.stateJadwal)}</span>
        </div>
        <h4 style="margin:10px 0 6px">${window.escapeHtml(t.Judul)}</h4>
        <p class="text-muted" style="margin:0 0 10px">${window.escapeHtml(t.Deskripsi || 'Tidak ada catatan tambahan.')}</p>
        <div class="text-muted mb-2"><i class="far fa-clock"></i> Batas: ${window.escapeHtml(t.Waktu_Selesai || 'Fleksibel')}</div>
        <button class="btn btn-primary btn-sm" onclick="window.openStudentTask('${window.escapeHtml(t.ID_Tugas)}')" ${t.stateJadwal !== 'TERBUKA' ? 'disabled' : ''}>
          <i class="fas fa-pen-to-square"></i> Kerjakan Tugas
        </button>
      </div>`;
    }).join('');
  }

  window.openStudentTask = async function (pinOrId) {
    if (!state.selectedSiswaId) {
      toast('Silakan pilih Kelas dan Nama Siswa Anda terlebih dahulu pada panel atas.', 'error');
      return;
    }
    try {
      const res = await window.callGasApi('getTaskDetailForStudent', pinOrId);
      if (!res.success) {
        toast(res.message, 'error');
        return;
      }
      state.currentTask = res.task;
      state.currentSoal = res.soalList || [];
      state.uploadedFiles = [];
      state.capturedLabResult = null;

      const ws = document.getElementById('taskWorkspaceCard');
      ws.classList.remove('hidden');
      document.getElementById('wsTaskBadge').textContent = res.task.Kategori;
      document.getElementById('wsTaskTitle').textContent = res.task.Judul;
      document.getElementById('wsTaskDesc').textContent = res.task.Deskripsi || '';

      // Tautan berkas soal & file starter praktikum
      const links = [];
      if (res.task.Berkas_Soal_URL) {
        links.push(`<a href="${window.escapeHtml(res.task.Berkas_Soal_URL)}" target="_blank" class="btn btn-outline btn-sm"><i class="fas fa-file-pdf"></i> Lihat Naskah Soal</a>`);
      }
      if (res.task.File_Starter_URL) {
        links.push(`<a href="${window.escapeHtml(res.task.File_Starter_URL)}" target="_blank" class="btn btn-accent btn-sm"><i class="fas fa-download"></i> Unduh File Praktikum Awal</a>`);
      }
      document.getElementById('wsResourceLinks').innerHTML = links.join('');

      // Jika terhubung ke Virtual Lab
      const labBox = document.getElementById('wsEmbeddedLabBox');
      if (res.task.Tautan_Lab_ID) {
        const labRes = await window.callGasApi('getVirtualLabDetail', res.task.Tautan_Lab_ID);
        if (labRes.success && labRes.lab) {
          labBox.classList.remove('hidden');
          document.getElementById('wsLabTitle').textContent = labRes.lab.Judul_Lab;
          document.getElementById('wsLabMisi').textContent = labRes.lab.Deskripsi_Misi || '';
          const frame = document.getElementById('wsLabFrame');
          if (labRes.lab.Mode_Lab === 'EXTERNAL_IFRAME') {
            frame.removeAttribute('srcdoc');
            frame.src = labRes.lab.resolvedContent;
          } else {
            frame.removeAttribute('src');
            frame.srcdoc = labRes.lab.resolvedContent;
          }
        }
      } else {
        labBox.classList.add('hidden');
      }

      renderWorkspaceQuestions();

      const hint = res.task.Ekstensi_Diizinkan
        ? `Format berkas yang diizinkan: ${res.task.Ekstensi_Diizinkan} (Maks. 25 MB/file).`
        : 'Unggah bukti praktik, laporan PDF, atau file konfigurasi simulasi (Maks. 25 MB/file).';
      document.getElementById('wsUploadHint').textContent = hint;
      document.getElementById('wsUploadedList').innerHTML = '';

      // Cek apakah siswa memiliki draft tersimpan
      const pin = document.getElementById('inpPinSiswa').value.trim();
      const draftRes = await window.callGasApi('loadStudentDraft', state.studentToken, res.task.ID_Tugas, state.selectedSiswaId, pin);
      if (draftRes.success && draftRes.hasDraft) {
        applyDraftToWorkspace(draftRes.jawaban, draftRes.lampiran);
        document.getElementById('wsDraftStatus').textContent = 'Draft dimuat dari penyimpanan: ' + draftRes.updatedAt;
      } else {
        document.getElementById('wsDraftStatus').textContent = '';
      }

      ws.scrollIntoView({ behavior: 'smooth' });
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  function renderWorkspaceQuestions() {
    const box = document.getElementById('wsSoalContainer');
    if (state.currentSoal.length === 0) {
      box.innerHTML = `<div class="form-group">
        <label class="form-label">Catatan / Ringkasan Pengerjaan Praktikum</label>
        <textarea id="wsPraktikFreeText" class="form-control" rows="4" placeholder="Tuliskan langkah pengerjaan atau kesimpulan praktikum Anda..."></textarea>
      </div>`;
      return;
    }

    box.innerHTML = state.currentSoal.map((s, idx) => {
      const tipe = s.Tipe_Soal;
      let inputHtml = '';
      if (tipe === 'PG') {
        inputHtml = ['A', 'B', 'C', 'D'].map(opt => {
          const teks = s['Opsi_' + opt];
          if (!teks) return '';
          return `<label class="opsi-label">
            <input type="radio" name="soal_${window.escapeHtml(s.ID_Soal)}" value="${opt}">
            <span><b>${opt}.</b> ${window.escapeHtml(teks)}</span>
          </label>`;
        }).join('');
      } else if (tipe === 'BS') {
        inputHtml = ['BENAR', 'SALAH'].map(opt =>
          `<label class="opsi-label">
            <input type="radio" name="soal_${window.escapeHtml(s.ID_Soal)}" value="${opt}">
            <span><b>${opt}</b></span>
          </label>`
        ).join('');
      } else {
        inputHtml = `<textarea class="form-control mt-2" rows="3" data-text-soal="${window.escapeHtml(s.ID_Soal)}" data-tipe="${tipe}" placeholder="Tulis jawaban ${tipe.toLowerCase()} Anda di sini..."></textarea>`;
      }

      return `<div class="soal-item">
        <div class="flex-between mb-2">
          <span class="badge badge-neutral">No. ${s.No_Urut || (idx + 1)} • ${tipe}</span>
          <span class="text-muted">Bobot: ${s.Poin} poin</span>
        </div>
        <div style="font-weight:600;margin-bottom:8px">${window.escapeHtml(s.Pertanyaan)}</div>
        ${inputHtml}
      </div>`;
    }).join('');
  }

  function collectWorkspaceAnswers() {
    const jawaban = { pg: {}, bs: {}, uraian: {}, analisis: {}, praktik: '', labResult: state.capturedLabResult };
    state.currentSoal.forEach(s => {
      if (s.Tipe_Soal === 'PG') {
        const checked = document.querySelector(`input[name="soal_${s.ID_Soal}"]:checked`);
        if (checked) jawaban.pg[s.ID_Soal] = checked.value;
      } else if (s.Tipe_Soal === 'BS') {
        const checked = document.querySelector(`input[name="soal_${s.ID_Soal}"]:checked`);
        if (checked) jawaban.bs[s.ID_Soal] = checked.value;
      } else {
        const ta = document.querySelector(`textarea[data-text-soal="${s.ID_Soal}"]`);
        if (ta) {
          if (s.Tipe_Soal === 'URAIAN') jawaban.uraian[s.ID_Soal] = ta.value;
          else if (s.Tipe_Soal === 'ANALISIS') jawaban.analisis[s.ID_Soal] = ta.value;
          else jawaban.praktik += (ta.value ? '\n' + ta.value : '');
        }
      }
    });
    const freePraktik = document.getElementById('wsPraktikFreeText');
    if (freePraktik) jawaban.praktik = freePraktik.value;
    return jawaban;
  }

  function applyDraftToWorkspace(jawaban, lampiran) {
    if (!jawaban) return;
    Object.entries(jawaban.pg || {}).forEach(([id, val]) => {
      const el = document.querySelector(`input[name="soal_${id}"][value="${val}"]`);
      if (el) el.checked = true;
    });
    Object.entries(jawaban.bs || {}).forEach(([id, val]) => {
      const el = document.querySelector(`input[name="soal_${id}"][value="${val}"]`);
      if (el) el.checked = true;
    });
    ['uraian', 'analisis'].forEach(key => {
      Object.entries(jawaban[key] || {}).forEach(([id, val]) => {
        const ta = document.querySelector(`textarea[data-text-soal="${id}"]`);
        if (ta) ta.value = val;
      });
    });
    const freePraktik = document.getElementById('wsPraktikFreeText');
    if (freePraktik && jawaban.praktik) freePraktik.value = jawaban.praktik;
    if (Array.isArray(lampiran) && lampiran.length > 0) {
      state.uploadedFiles = lampiran;
      renderUploadedFilesList();
    }
  }

  function renderUploadedFilesList() {
    const box = document.getElementById('wsUploadedList');
    box.innerHTML = state.uploadedFiles.map((f, idx) =>
      `<div class="flex-between" style="background:#fff;padding:6px 10px;border:1px solid var(--border);border-radius:6px;margin-top:6px">
        <span><i class="fas fa-file"></i> ${window.escapeHtml(f.fileName)}</span>
        <button class="btn btn-danger btn-sm" onclick="window.removeUploadedFile(${idx})">Hapus</button>
      </div>`
    ).join('');
  }

  window.removeUploadedFile = function (idx) {
    state.uploadedFiles.splice(idx, 1);
    renderUploadedFilesList();
  };

  async function handleWorkspaceFileUpload(ev) {
    const file = ev.target.files[0];
    if (!file || !state.currentTask) return;
    try {
      toast('Mengunggah berkas ke Google Drive...', 'info');
      const b64 = await window.readFileAsBase64(file);
      const pin = document.getElementById('inpPinSiswa').value.trim();
      const res = await window.callGasApi('uploadStudentAttachment', state.studentToken, {
        idSiswa: state.selectedSiswaId,
        pinSiswa: pin,
        idTugas: state.currentTask.ID_Tugas,
        fileName: b64.fileName,
        mimeType: b64.mimeType,
        base64Data: b64.base64Data
      });
      if (!res.success) {
        toast(res.message, 'error');
        return;
      }
      state.uploadedFiles.push(res.file);
      renderUploadedFilesList();
      toast('Berkas berhasil diunggah!', 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      ev.target.value = '';
    }
  }

  async function saveCurrentDraft() {
    if (!state.currentTask || !state.selectedSiswaId) return;
    try {
      const pin = document.getElementById('inpPinSiswa').value.trim();
      const res = await window.callGasApi('saveStudentDraft', state.studentToken, {
        idSiswa: state.selectedSiswaId,
        pinSiswa: pin,
        idTugas: state.currentTask.ID_Tugas,
        jawaban: collectWorkspaceAnswers(),
        lampiran: state.uploadedFiles
      });
      if (res.success) {
        document.getElementById('wsDraftStatus').textContent = 'Tersimpan otomatis pada ' + res.savedAt;
        toast('Draft jawaban disimpan.', 'success');
      } else {
        toast(res.message, 'error');
      }
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function submitFinalAssignment() {
    if (!state.currentTask || !state.selectedSiswaId) return;
    if (!confirm('Kumpulkan jawaban sekarang? Pastikan semua soal dan lampiran sudah lengkap.')) return;

    const btn = document.getElementById('btnSubmitAssignment');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Mengirim & Mengoreksi...';

    try {
      const pin = document.getElementById('inpPinSiswa').value.trim();
      const res = await window.callGasApi('submitStudentAssignment', state.studentToken, {
        idSiswa: state.selectedSiswaId,
        pinSiswa: pin,
        idTugas: state.currentTask.ID_Tugas,
        jawaban: collectWorkspaceAnswers(),
        lampiran: state.uploadedFiles
      });

      if (!res.success) {
        toast(res.message, 'error');
        return;
      }

      document.getElementById('taskWorkspaceCard').classList.add('hidden');
      document.getElementById('submitResultBody').innerHTML = `
        <div class="stat-box mb-2">
          <div class="stat-label">Nilai Total Sementara / Akhir</div>
          <div class="stat-value" style="color:var(--primary)">${res.nilaiTotal}</div>
          <div class="mt-2"><span class="badge badge-info">${window.escapeHtml(res.statusKoreksi)}</span>
          <span class="badge badge-success">${window.escapeHtml(res.rekomendasi)}</span></div>
        </div>
        <p><b>Catatan Evaluasi:</b><br>${window.escapeHtml((res.feedbackAI && res.feedbackAI.ringkasan) || '-')}</p>
      `;
      document.getElementById('modalSubmitResult').classList.add('open');
      toast('Jawaban berhasil dikumpulkan!', 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-paper-plane"></i> Kumpulkan Jawaban Final';
    }
  }

  // ---------------- MATERI AJAR ----------------
  function renderMateriList(list) {
    const box = document.getElementById('materiListContainer');
    if (list.length === 0) {
      box.innerHTML = '<p class="text-muted">Belum ada materi ajar pada mata pelajaran ini.</p>';
      return;
    }
    box.innerHTML = list.map(m => `
      <div class="soal-item" style="margin:0;background:#fff">
        <span class="badge badge-info">${window.escapeHtml(m.BAB)}</span>
        <h4 style="margin:8px 0 6px">${window.escapeHtml(m.Judul)}</h4>
        <p class="text-muted">${window.escapeHtml(m.Deskripsi || '')}</p>
        <button class="btn btn-primary btn-sm mt-2" onclick="window.openMateriReader('${window.escapeHtml(m.ID_Materi)}')">
          <i class="fas fa-book-reader"></i> Baca Materi
        </button>
      </div>
    `).join('');
  }

  window.openMateriReader = async function (idMateri) {
    try {
      const res = await window.callGasApi('getMateriDetail', idMateri);
      if (!res.success) return toast(res.message, 'error');
      document.getElementById('readerTitle').textContent = `${res.materi.BAB} — ${res.materi.Judul}`;
      document.getElementById('readerContent').innerHTML = res.materi.Konten_HTML || '<p>Konten kosong.</p>';
      document.getElementById('materiReaderCard').classList.remove('hidden');
      document.getElementById('materiReaderCard').scrollIntoView({ behavior: 'smooth' });
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  // ---------------- VIRTUAL LAB ----------------
  function renderLabsList(labs) {
    const box = document.getElementById('labListContainer');
    if (labs.length === 0) {
      box.innerHTML = '<p class="text-muted">Belum ada simulasi praktikum virtual tersedia.</p>';
      return;
    }
    box.innerHTML = labs.map(l => `
      <div class="soal-item" style="margin:0;background:#fff">
        <div class="flex-between">
          <span class="badge badge-info">${window.escapeHtml(l.Mode_Lab)}</span>
          <span class="text-muted">Oleh: ${window.escapeHtml(l.Nama_Guru)}</span>
        </div>
        <h4 style="margin:8px 0 6px">${window.escapeHtml(l.Judul_Lab)}</h4>
        <p class="text-muted">${window.escapeHtml(l.Deskripsi_Misi || '')}</p>
        <button class="btn btn-accent btn-sm mt-2" onclick="window.openVirtualLabRoom('${window.escapeHtml(l.ID_Lab)}')">
          <i class="fas fa-play"></i> Jalankan Simulasi
        </button>
      </div>
    `).join('');
  }

  window.openVirtualLabRoom = async function (idLab) {
    try {
      const res = await window.callGasApi('getVirtualLabDetail', idLab);
      if (!res.success) return toast(res.message, 'error');
      const card = document.getElementById('labRoomCard');
      card.classList.remove('hidden');
      document.getElementById('labRoomTitle').textContent = res.lab.Judul_Lab;
      document.getElementById('labRoomMisi').textContent = res.lab.Deskripsi_Misi || '';
      const frame = document.getElementById('labRoomIframe');
      if (res.lab.Mode_Lab === 'EXTERNAL_IFRAME') {
        frame.removeAttribute('srcdoc');
        frame.src = res.lab.resolvedContent;
      } else {
        frame.removeAttribute('src');
        frame.srcdoc = res.lab.resolvedContent;
      }
      card.scrollIntoView({ behavior: 'smooth' });
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  // ---------------- RAPOR & LEMBAR PENGESAHAN ----------------
  async function loadStudentRapor() {
    if (!state.selectedSiswaId || !state.selectedMapelId) {
      toast('Pilih Mata Pelajaran, Kelas, dan Nama Siswa terlebih dahulu.', 'error');
      return;
    }
    const pin = document.getElementById('inpPinSiswa').value.trim();
    const box = document.getElementById('raporSummaryArea');
    box.innerHTML = '<p class="text-muted"><i class="fas fa-spinner fa-spin"></i> Menghitung rekap nilai...</p>';

    try {
      const res = await window.callGasApi('getStudentRaporAndPengesahan', state.studentToken, state.selectedMapelId, state.selectedSiswaId, pin);
      if (!res.success) {
        box.innerHTML = `<p style="color:var(--danger)">${window.escapeHtml(res.message)}</p>`;
        return;
      }
      const r = res.rekap;
      const pengesahanHtml = res.mapel.pengesahanAktif ? `
        <div class="card" style="background:#f0fdfa;border-color:#99f6e4;margin-top:16px">
          <h4><i class="fas fa-file-signature"></i> Pengesahan Nilai Orang Tua / Wali (${window.escapeHtml(r.Status_Verifikasi)})</h4>
          <p class="text-muted">1. Unduh PDF Lembar Pengesahan, cetak dan tandatangani bersama Orang Tua/Wali.<br>2. Unggah hasil scan PDF dan foto bersama orang tua di bawah ini.</p>
          <div class="flex-gap mb-2">
            <button id="btnPrintPengesahanPdf" class="btn btn-primary btn-sm"><i class="fas fa-file-pdf"></i> Cetak / Unduh PDF Pengesahan</button>
            ${r.URL_Scan_PDF ? `<a href="${window.escapeHtml(r.URL_Scan_PDF)}" target="_blank" class="btn btn-outline btn-sm">Lihat PDF Terunggah</a>` : ''}
            ${r.URL_Foto_Ortu ? `<a href="${window.escapeHtml(r.URL_Foto_Ortu)}" target="_blank" class="btn btn-outline btn-sm">Lihat Foto Ortu</a>` : ''}
          </div>
          <div class="grid-2 mt-2">
            <div class="form-group">
              <label class="form-label">Upload Scan PDF Lembar Pengesahan</label>
              <input type="file" id="inpScanPdfPengesahan" accept=".pdf,image/*" class="form-control">
            </div>
            <div class="form-group">
              <label class="form-label">Upload Foto Bersama Orang Tua/Wali</label>
              <input type="file" id="inpFotoOrtuPengesahan" accept="image/*" class="form-control">
            </div>
          </div>
          <button id="btnUploadPengesahan" class="btn btn-accent btn-sm"><i class="fas fa-upload"></i> Kirim Berkas Pengesahan</button>
        </div>
      ` : `<p class="text-muted mt-3"><i class="fas fa-lock"></i> Menu unggah lembar pengesahan untuk mata pelajaran ini belum dibuka oleh guru.</p>`;

      box.innerHTML = `
        <div class="grid-4 mb-2">
          <div class="stat-box"><div class="stat-label">Rata-Rata UH</div><div class="stat-value">${r.Rata_UH}</div></div>
          <div class="stat-box"><div class="stat-label">Nilai UTS</div><div class="stat-value">${r.Nilai_UTS}</div></div>
          <div class="stat-box"><div class="stat-label">UAS (Lap / Prak)</div><div class="stat-value">${r.Nilai_UAS_Laporan} / ${r.Nilai_UAS_Praktik}</div></div>
          <div class="stat-box" style="border-color:var(--primary)"><div class="stat-label">Nilai Akhir (${window.escapeHtml(r.Predikat)})</div><div class="stat-value" style="color:var(--primary)">${r.Nilai_Akhir}</div></div>
        </div>
        ${pengesahanHtml}
        <h4 class="mt-3">Riwayat Penilaian Tugas</h4>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Tugas / Ujian</th><th>Kategori</th><th>Nilai</th><th>Status</th><th>Catatan Evaluasi</th></tr></thead>
            <tbody>
              ${res.riwayatTugas.map(item => `<tr>
                <td><b>${window.escapeHtml(item.Judul)}</b></td>
                <td>${window.escapeHtml(item.Kategori)}</td>
                <td><b>${item.Nilai_Total}</b></td>
                <td><span class="badge badge-info">${window.escapeHtml(item.Status_Koreksi)}</span></td>
                <td>${window.escapeHtml(item.Feedback || '-')}</td>
              </tr>`).join('') || '<tr><td colspan="5" class="text-muted">Belum ada tugas dikumpulkan.</td></tr>'}
            </tbody>
          </table>
        </div>
      `;

      const btnPdf = document.getElementById('btnPrintPengesahanPdf');
      if (btnPdf) {
        btnPdf.addEventListener('click', async () => {
          btnPdf.disabled = true;
          try {
            const pdfRes = await window.callGasApi('generateLembarPengesahanPdf', state.studentToken, {
              idSiswa: state.selectedSiswaId,
              pinSiswa: pin,
              idMapel: state.selectedMapelId
            });
            if (!pdfRes.success) return toast(pdfRes.message, 'error');
            window.open(pdfRes.viewUrl, '_blank', 'noopener');
            toast('PDF Lembar Pengesahan berhasil dibuat!', 'success');
          } catch (e) {
            toast(e.message, 'error');
          } finally {
            btnPdf.disabled = false;
          }
        });
      }

      const btnUp = document.getElementById('btnUploadPengesahan');
      if (btnUp) {
        btnUp.addEventListener('click', async () => {
          const fPdf = document.getElementById('inpScanPdfPengesahan').files[0];
          const fFoto = document.getElementById('inpFotoOrtuPengesahan').files[0];
          if (!fPdf && !fFoto) return toast('Pilih minimal satu file untuk diunggah.', 'error');
          btnUp.disabled = true;
          try {
            const payload = { idSiswa: state.selectedSiswaId, pinSiswa: pin, idMapel: state.selectedMapelId };
            if (fPdf) payload.scanPdf = await window.readFileAsBase64(fPdf);
            if (fFoto) payload.fotoOrtu = await window.readFileAsBase64(fFoto);
            const upRes = await window.callGasApi('uploadBerkasPengesahanSiswa', state.studentToken, payload);
            toast(upRes.message, upRes.success ? 'success' : 'error');
            if (upRes.success) loadStudentRapor();
          } catch (e) {
            toast(e.message, 'error');
          } finally {
            btnUp.disabled = false;
          }
        });
      }
    } catch (e) {
      box.innerHTML = `<p style="color:var(--danger)">${window.escapeHtml(e.message)}</p>`;
    }
  }

  // ---------------- PROFIL MANDIRI SISWA ----------------
  async function loadMyProfile() {
    if (!state.selectedSiswaId) {
      toast('Pilih Kelas dan Nama Anda terlebih dahulu.', 'error');
      return;
    }
    const pin = document.getElementById('inpPinSiswa').value.trim();
    const box = document.getElementById('profilFormContainer');
    try {
      const res = await window.callGasApi('getMyStudentProfile', state.studentToken, state.selectedSiswaId, pin);
      if (!res.success) {
        box.innerHTML = `<p style="color:var(--danger)">${window.escapeHtml(res.message)}</p>`;
        return;
      }
      renderStudentProfileForm(res.profile);
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  function renderStudentProfileForm(p) {
    const box = document.getElementById('profilFormContainer');
    box.innerHTML = `
      <div class="grid-3">
        <div class="form-group">
          <label class="form-label">ID Siswa (Permanen)</label>
          <input class="form-control" value="${window.escapeHtml(p.idSiswa)}" readonly>
        </div>
        <div class="form-group">
          <label class="form-label">Kelas (Terkunci oleh Admin)</label>
          <input class="form-control" value="${window.escapeHtml(p.kelas)}" readonly>
        </div>
        <div class="form-group">
          <label class="form-label">No. Absen (Terkunci oleh Admin)</label>
          <input class="form-control" value="${window.escapeHtml(p.noAbsen)}" readonly>
        </div>
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label">Nama Lengkap ${p.allowEditName ? '(Dapat Diperbaiki Ejaannya)' : '(Terkunci)'}</label>
          <input id="pfNama" class="form-control" value="${window.escapeHtml(p.namaLengkap)}" ${p.allowEditName ? '' : 'readonly'}>
        </div>
        <div class="form-group">
          <label class="form-label">Jenis Kelamin (L / P)</label>
          <select id="pfJk" class="form-control">
            <option value="L" ${p.jenisKelamin === 'L' ? 'selected' : ''}>Laki-laki (L)</option>
            <option value="P" ${p.jenisKelamin === 'P' ? 'selected' : ''}>Perempuan (P)</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">NIS</label>
          <input id="pfNis" class="form-control" value="${window.escapeHtml(p.nis)}">
        </div>
        <div class="form-group">
          <label class="form-label">NISN</label>
          <input id="pfNisn" class="form-control" value="${window.escapeHtml(p.nisn)}">
        </div>
        <div class="form-group">
          <label class="form-label">No. WhatsApp Siswa</label>
          <input id="pfWaSiswa" class="form-control" value="${window.escapeHtml(p.noWaSiswa)}" placeholder="08xxxxxxxxxx">
        </div>
        <div class="form-group">
          <label class="form-label">Nama Orang Tua / Wali (Tercetak di Pengesahan)</label>
          <input id="pfNamaOrtu" class="form-control" value="${window.escapeHtml(p.namaOrtuWali)}">
        </div>
        <div class="form-group">
          <label class="form-label">No. WhatsApp Orang Tua / Wali</label>
          <input id="pfWaOrtu" class="form-control" value="${window.escapeHtml(p.noWaOrtu)}">
        </div>
        <div class="form-group">
          <label class="form-label">Ganti PIN Pribadi (Kosongkan jika tidak diubah)</label>
          <input type="password" id="pfNewPin" class="form-control" placeholder="Minimal 4 karakter/angka">
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Alamat Domisili</label>
        <input id="pfAlamat" class="form-control" value="${window.escapeHtml(p.alamat)}">
      </div>
      <div class="flex-between">
        <span class="text-muted">Pembaruan terakhir: ${window.escapeHtml(p.lastUpdated || '-')}</span>
        <button id="btnSaveMyProfile" class="btn btn-primary"><i class="fas fa-save"></i> Simpan Perubahan Biodata</button>
      </div>
    `;

    document.getElementById('btnSaveMyProfile').addEventListener('click', async () => {
      const currentPin = document.getElementById('inpPinSiswa').value.trim();
      try {
        const res = await window.callGasApi('updateMyStudentProfile', state.studentToken, {
          idSiswa: p.idSiswa,
          currentPin: currentPin,
          namaLengkap: document.getElementById('pfNama').value,
          jenisKelamin: document.getElementById('pfJk').value,
          nis: document.getElementById('pfNis').value,
          nisn: document.getElementById('pfNisn').value,
          noWaSiswa: document.getElementById('pfWaSiswa').value,
          namaOrtuWali: document.getElementById('pfNamaOrtu').value,
          noWaOrtu: document.getElementById('pfWaOrtu').value,
          alamat: document.getElementById('pfAlamat').value,
          newPin: document.getElementById('pfNewPin').value
        });
        toast(res.message, res.success ? 'success' : 'error');
        if (res.success && res.profile) {
          renderStudentProfileForm(res.profile);
        }
      } catch (e) {
        toast(e.message, 'error');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initApiSetupModal();
    document.getElementById('selMapel').addEventListener('change', onMapelChanged);
    document.getElementById('selKelas').addEventListener('change', onKelasChanged);
    document.getElementById('selSiswa').addEventListener('change', onSiswaChanged);
    document.getElementById('btnVerifySiswa').addEventListener('click', verifySiswaLogin);
    document.getElementById('btnStudentLogout').addEventListener('click', () => {
      sessionStorage.removeItem('lms_student_token');
      state.studentToken = '';
      document.getElementById('studentSessionBadge').classList.add('hidden');
      toast('Sesi siswa diakhiri.');
    });

    document.getElementById('btnOpenDirectPin').addEventListener('click', () => {
      const pin = document.getElementById('inpDirectPinTugas').value.trim();
      if (pin) window.openStudentTask(pin);
    });
    document.getElementById('btnCloseWorkspace').addEventListener('click', () => {
      document.getElementById('taskWorkspaceCard').classList.add('hidden');
    });
    document.getElementById('btnSaveDraft').addEventListener('click', saveCurrentDraft);
    document.getElementById('btnSubmitAssignment').addEventListener('click', submitFinalAssignment);
    document.getElementById('wsFileInput').addEventListener('change', handleWorkspaceFileUpload);

    document.getElementById('btnCloseReader').addEventListener('click', () => {
      document.getElementById('materiReaderCard').classList.add('hidden');
    });
    document.getElementById('btnCloseLabRoom').addEventListener('click', () => {
      document.getElementById('labRoomCard').classList.add('hidden');
    });
    document.getElementById('btnRefreshRapor').addEventListener('click', loadStudentRapor);
    document.getElementById('btnLoadMyProfile').addEventListener('click', loadMyProfile);

    loadBootstrap();
  });
})();
