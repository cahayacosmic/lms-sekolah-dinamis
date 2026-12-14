/* ============================================================================
   LOGIKA DASHBOARD SUPER ADMIN & GURU (js/admin.js)
   - Login Multi-Guru, Switcher Semester & Mapel
   - CRUD Tugas + Bank Soal + Kloning Semester
   - Split-Screen Virtual Lab Studio + AI Lab Generator
   - Penilaian Manual/Hibrida + Batch Koreksi AI + Rekap & Verifikasi Pengesahan
   - Master Siswa (+ Import CSV), Mapel (Rumus Bobot), Menu Builder, Guru & Sekolah
============================================================================ */

(function () {
  const state = {
    token: sessionStorage.getItem('lms_admin_token') || '',
    user: null,
    activeSemesterId: '',
    selectedMapelId: 'ALL',
    semesters: [],
    mapels: [],
    menus: [],
    tasks: [],
    materi: [],
    labs: [],
    submissions: [],
    rekap: [],
    students: [],
    classes: [],
    gurus: []
  };

  function toast(msg, type = 'info') {
    const box = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  function openModal(title, htmlContent) {
    document.getElementById('modalUniTitle').textContent = title;
    document.getElementById('modalUniBody').innerHTML = htmlContent;
    document.getElementById('modalUniversal').classList.add('open');
  }

  function closeModal() {
    document.getElementById('modalUniversal').classList.remove('open');
  }

  // Monitor event LMSLab.submitResult() saat guru menguji preview di Studio Lab
  window.addEventListener('message', (ev) => {
    if (!ev.data || ev.data.type !== 'LMS_LAB_RESULT') return;
    const mon = document.getElementById('studioSdkMonitor');
    if (mon) {
      mon.className = 'badge badge-success';
      mon.textContent = `SDK OK • Skor: ${ev.data.score} | Misi: ${(ev.data.completedMissions || []).length}`;
    }
    toast(`Simulasi mengirim skor: ${ev.data.score}`, 'success');
  });

  async function handleAdminLogin() {
    const u = document.getElementById('admLoginUser').value.trim();
    const p = document.getElementById('admLoginPin').value.trim();
    if (!u || !p) return toast('Isi Username dan PIN Akses.', 'error');

    const btn = document.getElementById('btnAdmLoginSubmit');
    btn.disabled = true;
    try {
      const res = await window.callGasApi('loginGuruAdmin', u, p, window.getClientFingerprint());
      if (!res.success) {
        toast(res.message, 'error');
        return;
      }
      state.token = res.token;
      state.user = res.user;
      state.semesters = res.semesters || [];
      state.mapels = res.mapels || [];
      state.activeSemesterId = res.activeSemester ? res.activeSemester.ID_Semester : '';
      sessionStorage.setItem('lms_admin_token', res.token);

      bootAdminWorkspace();
      toast(res.message, 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      btn.disabled = false;
    }
  }

  async function bootAdminWorkspace() {
    document.getElementById('admLoginSection').classList.add('hidden');
    document.getElementById('admWorkspace').classList.remove('hidden');
    document.getElementById('btnAdmLogout').classList.remove('hidden');

    document.getElementById('admUserBadge').innerHTML =
      `<b>${window.escapeHtml(state.user.nama)}</b> <span class="badge badge-info">${window.escapeHtml(state.user.role)}</span>`;

    if (state.user.role === 'SUPERADMIN') {
      document.getElementById('superAdminOnlyZone').classList.remove('hidden');
    }

    renderContextSelectors();
    await loadAdminMenus();
    await refreshAllCurrentContext();
  }

  function renderContextSelectors() {
    const selSem = document.getElementById('admSelSemester');
    selSem.innerHTML = state.semesters.map(s =>
      `<option value="${window.escapeHtml(s.ID_Semester)}" ${s.ID_Semester === state.activeSemesterId ? 'selected' : ''}>
        ${window.escapeHtml(s.Tahun_Ajaran)} — ${window.escapeHtml(s.Semester)} (${window.escapeHtml(s.Status)})
      </option>`
    ).join('');

    const selMapel = document.getElementById('admSelMapel');
    const opts = state.mapels.map(m =>
      `<option value="${window.escapeHtml(m.ID_Mapel)}">${window.escapeHtml(m.Nama_Mapel)} (${window.escapeHtml(m.Kode_Mapel || m.ID_Mapel)})</option>`
    );
    if (state.mapels.length > 1 || state.user.role === 'SUPERADMIN') {
      opts.unshift('<option value="ALL">Semua Mata Pelajaran Saya</option>');
    }
    selMapel.innerHTML = opts.join('');
    state.selectedMapelId = selMapel.value || (state.mapels[0] ? state.mapels[0].ID_Mapel : 'ALL');

    // Isi juga dropdown mapel di Studio Lab
    const labMapel = document.getElementById('labEditMapel');
    if (labMapel) {
      labMapel.innerHTML = '<option value="ALL">Semua Mata Pelajaran</option>' +
        state.mapels.map(m => `<option value="${window.escapeHtml(m.ID_Mapel)}">${window.escapeHtml(m.Nama_Mapel)}</option>`).join('');
    }
  }

  async function loadAdminMenus() {
    const res = await window.callGasApi('getDynamicMenus', 'GURU', state.selectedMapelId);
    state.menus = (res && res.menus) || [];
    const nav = document.getElementById('admNavBar');
    nav.innerHTML = state.menus.map((m, idx) =>
      `<button class="nav-pill ${idx === 0 ? 'active' : ''}" data-target="${window.escapeHtml(m.Target_Value)}">
        <i class="fas ${window.escapeHtml(m.Ikon || 'fa-cube')}"></i> ${window.escapeHtml(m.Label_Menu)}
      </button>`
    ).join('');

    nav.querySelectorAll('.nav-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        nav.querySelectorAll('.nav-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.querySelectorAll('.adm-view').forEach(v => v.classList.add('hidden'));
        const sec = document.getElementById('adm-view-' + btn.dataset.target);
        if (sec) sec.classList.remove('hidden');
      });
    });
  }

  async function refreshAllCurrentContext() {
    await Promise.all([
      loadAdminTasks(),
      loadAdminMateri(),
      loadAdminLabs(),
      loadAdminSubmissions(),
      loadAdminRekap(),
      loadAdminSiswa(),
      loadAdminMasters()
    ]);
  }

  // ---------------- 1. TUGAS, BANK SOAL & KLONING ----------------
  async function loadAdminTasks() {
    const res = await window.callGasApi('getTasksAdmin', state.token, state.activeSemesterId, state.selectedMapelId);
    state.tasks = (res && res.tasks) || [];
    const tbody = document.getElementById('admTasksTbody');
    tbody.innerHTML = state.tasks.map(t => `
      <tr>
        <td><b>${window.escapeHtml(t.PIN_Tugas)}</b></td>
        <td>${window.escapeHtml(t.Judul)}</td>
        <td><span class="badge badge-info">${window.escapeHtml(t.Kategori)}</span></td>
        <td>${window.escapeHtml(t.Waktu_Selesai || '-')}</td>
        <td>${window.escapeHtml(t.Mode_Penilaian_Praktik || 'AI_ONLY')}</td>
        <td><span class="badge ${t.Status === 'AKTIF' ? 'badge-success' : 'badge-neutral'}">${window.escapeHtml(t.Status)}</span></td>
        <td class="flex-gap">
          <button class="btn btn-outline btn-sm" onclick="window.admEditTask('${window.escapeHtml(t.ID_Tugas)}')">Edit</button>
          <button class="btn btn-accent btn-sm" onclick="window.admOpenSoalEditor('${window.escapeHtml(t.ID_Tugas)}')">Bank Soal</button>
          <button class="btn btn-danger btn-sm" onclick="window.admDeleteTask('${window.escapeHtml(t.ID_Tugas)}')">Hapus</button>
        </td>
      </tr>
    `).join('') || '<tr><td colspan="7" class="text-muted">Belum ada tugas pada semester & mapel ini.</td></tr>';
  }

  window.admEditTask = function (idTugas) {
    const t = idTugas ? state.tasks.find(x => x.ID_Tugas === idTugas) : {};
    const mapelOpts = state.mapels.map(m =>
      `<option value="${window.escapeHtml(m.ID_Mapel)}" ${(t.ID_Mapel || state.selectedMapelId) === m.ID_Mapel ? 'selected' : ''}>${window.escapeHtml(m.Nama_Mapel)}</option>`
    ).join('');
    const labOpts = '<option value="">-- Tidak Ada Simulasi Lab --</option>' +
      state.labs.map(l => `<option value="${window.escapeHtml(l.ID_Lab)}" ${t.Tautan_Lab_ID === l.ID_Lab ? 'selected' : ''}>${window.escapeHtml(l.Judul_Lab)}</option>`).join('');

    openModal(idTugas ? 'Edit Tugas / Ujian' : 'Buat Tugas / Ujian Baru', `
      <div class="grid-2">
        <div class="form-group"><label class="form-label">Mata Pelajaran</label><select id="fTgsMapel" class="form-control">${mapelOpts}</select></div>
        <div class="form-group"><label class="form-label">Kategori</label>
          <select id="fTgsKat" class="form-control">
            ${['UH', 'UTS', 'UAS', 'PRAKTIK', 'EKSTRA'].map(k => `<option value="${k}" ${t.Kategori === k ? 'selected' : ''}>${k}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label class="form-label">Judul Tugas / Ujian</label><input id="fTgsJudul" class="form-control" value="${window.escapeHtml(t.Judul || '')}"></div>
        <div class="form-group"><label class="form-label">PIN Akses Tugas</label><input id="fTgsPin" class="form-control" value="${window.escapeHtml(t.PIN_Tugas || '')}" placeholder="Contoh: BAB1-TKJ"></div>
        <div class="form-group"><label class="form-label">Waktu Mulai (YYYY-MM-DD HH:mm)</label><input id="fTgsMulai" class="form-control" value="${window.escapeHtml(t.Waktu_Mulai || '')}"></div>
        <div class="form-group"><label class="form-label">Waktu Selesai (YYYY-MM-DD HH:mm)</label><input id="fTgsSelesai" class="form-control" value="${window.escapeHtml(t.Waktu_Selesai || '')}"></div>
        <div class="form-group"><label class="form-label">Tautkan Virtual Lab</label><select id="fTgsLab" class="form-control">${labOpts}</select></div>
        <div class="form-group"><label class="form-label">Mode Penilaian Praktik</label>
          <select id="fTgsModePrak" class="form-control">
            <option value="AI_ONLY" ${t.Mode_Penilaian_Praktik === 'AI_ONLY' ? 'selected' : ''}>Otomatis + Gemini AI</option>
            <option value="HYBRID_AI_MANUAL" ${t.Mode_Penilaian_Praktik === 'HYBRID_AI_MANUAL' ? 'selected' : ''}>Hibrida (AI Laporan + Manual File Simulasi)</option>
            <option value="MANUAL_ONLY" ${t.Mode_Penilaian_Praktik === 'MANUAL_ONLY' ? 'selected' : ''}>Manual Guru Sepenuhnya</option>
          </select>
        </div>
        <div class="form-group"><label class="form-label">URL File Starter Praktikum (Opsional)</label><input id="fTgsStarter" class="form-control" value="${window.escapeHtml(t.File_Starter_URL || '')}"></div>
        <div class="form-group"><label class="form-label">Filter Ekstensi Upload (Opsional)</label><input id="fTgsExt" class="form-control" value="${window.escapeHtml(t.Ekstensi_Diizinkan || '')}" placeholder=".pkt,.pdf,.jpg"></div>
      </div>
      <div class="form-group"><label class="form-label">Deskripsi / Petunjuk Pengerjaan</label><textarea id="fTgsDesc" class="form-control" rows="2">${window.escapeHtml(t.Deskripsi || '')}</textarea></div>
      <div class="form-group"><label class="form-label">Status</label>
        <select id="fTgsStatus" class="form-control">
          <option value="AKTIF" ${t.Status !== 'DRAFT' ? 'selected' : ''}>AKTIF (Terbuka untuk Siswa)</option>
          <option value="DRAFT" ${t.Status === 'DRAFT' ? 'selected' : ''}>DRAFT (Disembunyikan)</option>
        </select>
      </div>
      <button id="btnSaveTgsModal" class="btn btn-primary" style="width:100%">Simpan Tugas</button>
    `);

    document.getElementById('btnSaveTgsModal').addEventListener('click', async () => {
      const res = await window.callGasApi('saveTaskAdmin', state.token, {
        ID_Tugas: idTugas || '',
        ID_Semester: state.activeSemesterId,
        ID_Mapel: document.getElementById('fTgsMapel').value,
        Kategori: document.getElementById('fTgsKat').value,
        Judul: document.getElementById('fTgsJudul').value,
        PIN_Tugas: document.getElementById('fTgsPin').value,
        Waktu_Mulai: document.getElementById('fTgsMulai').value,
        Waktu_Selesai: document.getElementById('fTgsSelesai').value,
        Tautan_Lab_ID: document.getElementById('fTgsLab').value,
        Mode_Penilaian_Praktik: document.getElementById('fTgsModePrak').value,
        File_Starter_URL: document.getElementById('fTgsStarter').value,
        Ekstensi_Diizinkan: document.getElementById('fTgsExt').value,
        Deskripsi: document.getElementById('fTgsDesc').value,
        Status: document.getElementById('fTgsStatus').value
      });
      toast(res.message, res.success ? 'success' : 'error');
      if (res.success) {
        closeModal();
        loadAdminTasks();
      }
    });
  };

  window.admDeleteTask = async function (idTugas) {
    if (!confirm('Hapus tugas ini beserta seluruh butir soalnya?')) return;
    const res = await window.callGasApi('deleteTaskAdmin', state.token, idTugas);
    toast(res.message, res.success ? 'success' : 'error');
    if (res.success) loadAdminTasks();
  };

  window.admOpenSoalEditor = async function (idTugas) {
    const res = await window.callGasApi('getBankSoalAdmin', state.token, idTugas);
    if (!res.success) return toast(res.message, 'error');
    let soalList = res.soal || [];

    function renderSoalForm() {
      openModal(`Bank Soal: ${res.task.Judul}`, `
        <div class="flex-between mb-2">
          <span class="text-muted">Total: ${soalList.length} butir soal</span>
          <button id="btnAddSoalItem" class="btn btn-accent btn-sm"><i class="fas fa-plus"></i> Tambah Butir Soal</button>
        </div>
        <div id="soalEditorList" style="max-height:55vh;overflow-y:auto">
          ${soalList.map((s, idx) => `
            <div class="soal-item">
              <div class="grid-3">
                <div class="form-group"><label class="form-label">Tipe Soal</label>
                  <select class="form-control s-tipe" data-idx="${idx}">
                    ${['PG', 'BS', 'URAIAN', 'ANALISIS', 'PRAKTIK'].map(tp => `<option value="${tp}" ${s.Tipe_Soal === tp ? 'selected' : ''}>${tp}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group"><label class="form-label">No. Urut</label><input type="number" class="form-control s-urut" data-idx="${idx}" value="${s.No_Urut || (idx + 1)}"></div>
                <div class="form-group"><label class="form-label">Poin</label><input type="number" class="form-control s-poin" data-idx="${idx}" value="${s.Poin || 1}"></div>
              </div>
              <div class="form-group"><label class="form-label">Pertanyaan / Instruksi</label><textarea class="form-control s-tanya" data-idx="${idx}" rows="2">${window.escapeHtml(s.Pertanyaan || '')}</textarea></div>
              <div class="grid-2">
                <input class="form-control s-oa" data-idx="${idx}" placeholder="Opsi A (untuk PG)" value="${window.escapeHtml(s.Opsi_A || '')}">
                <input class="form-control s-ob" data-idx="${idx}" placeholder="Opsi B (untuk PG)" value="${window.escapeHtml(s.Opsi_B || '')}">
                <input class="form-control s-oc" data-idx="${idx}" placeholder="Opsi C (untuk PG)" value="${window.escapeHtml(s.Opsi_C || '')}">
                <input class="form-control s-od" data-idx="${idx}" placeholder="Opsi D (untuk PG)" value="${window.escapeHtml(s.Opsi_D || '')}">
              </div>
              <div class="flex-between mt-2">
                <input class="form-control s-kunci" data-idx="${idx}" style="width:72%" placeholder="Kunci Jawaban (A/B/C/D, BENAR/SALAH, atau Rubrik Esai)" value="${window.escapeHtml(s.Kunci_Jawaban || '')}">
                <button class="btn btn-danger btn-sm" onclick="window.removeSoalRow(${idx})">Hapus</button>
              </div>
            </div>
          `).join('')}
        </div>
        <button id="btnSaveAllSoal" class="btn btn-primary mt-2" style="width:100%">Simpan Seluruh Bank Soal</button>
      `);

      document.getElementById('btnAddSoalItem').addEventListener('click', () => {
        syncSoalFromDom();
        soalList.push({ Tipe_Soal: 'PG', No_Urut: soalList.length + 1, Pertanyaan: '', Opsi_A: '', Opsi_B: '', Opsi_C: '', Opsi_D: '', Kunci_Jawaban: '', Poin: 1 });
        renderSoalForm();
      });

      document.getElementById('btnSaveAllSoal').addEventListener('click', async () => {
        syncSoalFromDom();
        const saveRes = await window.callGasApi('saveBankSoalAdmin', state.token, idTugas, soalList);
        toast(saveRes.message, saveRes.success ? 'success' : 'error');
        if (saveRes.success) closeModal();
      });
    }

    function syncSoalFromDom() {
      soalList = soalList.map((s, idx) => ({
        ID_Soal: s.ID_Soal || '',
        Tipe_Soal: document.querySelector(`.s-tipe[data-idx="${idx}"]`).value,
        No_Urut: Number(document.querySelector(`.s-urut[data-idx="${idx}"]`).value) || (idx + 1),
        Poin: Number(document.querySelector(`.s-poin[data-idx="${idx}"]`).value) || 1,
        Pertanyaan: document.querySelector(`.s-tanya[data-idx="${idx}"]`).value,
        Opsi_A: document.querySelector(`.s-oa[data-idx="${idx}"]`).value,
        Opsi_B: document.querySelector(`.s-ob[data-idx="${idx}"]`).value,
        Opsi_C: document.querySelector(`.s-oc[data-idx="${idx}"]`).value,
        Opsi_D: document.querySelector(`.s-od[data-idx="${idx}"]`).value,
        Kunci_Jawaban: document.querySelector(`.s-kunci[data-idx="${idx}"]`).value
      }));
    }

    window.removeSoalRow = function (idx) {
      syncSoalFromDom();
      soalList.splice(idx, 1);
      renderSoalForm();
    };

    renderSoalForm();
  };

  function openCloneSemesterModal() {
    const semOpts = state.semesters.map(s => `<option value="${window.escapeHtml(s.ID_Semester)}">${window.escapeHtml(s.ID_Semester)}</option>`).join('');
    const mapelOpts = state.mapels.map(m => `<option value="${window.escapeHtml(m.ID_Mapel)}">${window.escapeHtml(m.Nama_Mapel)}</option>`).join('');

    openModal('Kloning Materi & Tugas Antar-Semester', `
      <div class="form-group"><label class="form-label">Mata Pelajaran</label><select id="clnMapel" class="form-control">${mapelOpts}</select></div>
      <div class="grid-2">
        <div class="form-group"><label class="form-label">Dari Semester Sumber</label><select id="clnSrc" class="form-control">${semOpts}</select></div>
        <div class="form-group"><label class="form-label">Ke Semester Tujuan</label><select id="clnDst" class="form-control">${semOpts}</select></div>
      </div>
      <button id="btnExecClone" class="btn btn-primary" style="width:100%">Mulai Kloning Sekarang</button>
    `);
    document.getElementById('clnDst').value = state.activeSemesterId;
    document.getElementById('btnExecClone').addEventListener('click', async () => {
      const res = await window.callGasApi('cloneSemesterContentAdmin', state.token, {
        idMapel: document.getElementById('clnMapel').value,
        sourceSemesterId: document.getElementById('clnSrc').value,
        targetSemesterId: document.getElementById('clnDst').value,
        cloneMateri: true,
        cloneTugas: true
      });
      toast(res.message, res.success ? 'success' : 'error');
      if (res.success) {
        closeModal();
        refreshAllCurrentContext();
      }
    });
  }

  // ---------------- 2. MATERI AJAR ----------------
  async function loadAdminMateri() {
    const res = await window.callGasApi('getMateriAdmin', state.token, state.activeSemesterId, state.selectedMapelId);
    state.materi = (res && res.materi) || [];
    document.getElementById('admMateriTbody').innerHTML = state.materi.map(m => `
      <tr>
        <td>${m.Urutan}</td>
        <td><b>${window.escapeHtml(m.BAB)}</b></td>
        <td>${window.escapeHtml(m.Judul)}</td>
        <td><span class="badge badge-success">${window.escapeHtml(m.Status)}</span></td>
        <td class="flex-gap">
          <button class="btn btn-outline btn-sm" onclick="window.admEditMateri('${window.escapeHtml(m.ID_Materi)}')">Edit</button>
          <button class="btn btn-danger btn-sm" onclick="window.admDeleteMateri('${window.escapeHtml(m.ID_Materi)}')">Hapus</button>
        </td>
      </tr>
    `).join('') || '<tr><td colspan="5" class="text-muted">Belum ada materi ajar.</td></tr>';
  }

  window.admEditMateri = function (idMateri) {
    const m = idMateri ? state.materi.find(x => x.ID_Materi === idMateri) : {};
    const mapelOpts = state.mapels.map(mp =>
      `<option value="${window.escapeHtml(mp.ID_Mapel)}" ${(m.ID_Mapel || state.selectedMapelId) === mp.ID_Mapel ? 'selected' : ''}>${window.escapeHtml(mp.Nama_Mapel)}</option>`
    ).join('');

    openModal(idMateri ? 'Edit Materi Ajar' : 'Tambah Materi Baru', `
      <div class="grid-3">
        <div class="form-group"><label class="form-label">Mata Pelajaran</label><select id="fMatMapel" class="form-control">${mapelOpts}</select></div>
        <div class="form-group"><label class="form-label">BAB / Pertemuan</label><input id="fMatBab" class="form-control" value="${window.escapeHtml(m.BAB || 'BAB 1')}"></div>
        <div class="form-group"><label class="form-label">Urutan</label><input type="number" id="fMatUrut" class="form-control" value="${m.Urutan || 1}"></div>
      </div>
      <div class="form-group"><label class="form-label">Judul Materi</label><input id="fMatJudul" class="form-control" value="${window.escapeHtml(m.Judul || '')}"></div>
      <div class="form-group"><label class="form-label">Ringkasan Singkat</label><input id="fMatDesc" class="form-control" value="${window.escapeHtml(m.Deskripsi || '')}"></div>
      <div class="form-group"><label class="form-label">Konten Materi (Mendukung HTML / Embed Video)</label><textarea id="fMatHtml" class="form-control" rows="6">${window.escapeHtml(m.Konten_HTML || '')}</textarea></div>
      <button id="btnSaveMatModal" class="btn btn-primary" style="width:100%">Simpan Materi</button>
    `);

    document.getElementById('btnSaveMatModal').addEventListener('click', async () => {
      const res = await window.callGasApi('saveMateriAdmin', state.token, {
        ID_Materi: idMateri || '',
        ID_Semester: state.activeSemesterId,
        ID_Mapel: document.getElementById('fMatMapel').value,
        BAB: document.getElementById('fMatBab').value,
        Urutan: Number(document.getElementById('fMatUrut').value) || 1,
        Judul: document.getElementById('fMatJudul').value,
        Deskripsi: document.getElementById('fMatDesc').value,
        Konten_HTML: document.getElementById('fMatHtml').value,
        Status: 'AKTIF'
      });
      toast(res.message, res.success ? 'success' : 'error');
      if (res.success) {
        closeModal();
        loadAdminMateri();
      }
    });
  };

  window.admDeleteMateri = async function (idMateri) {
    if (!confirm('Hapus materi ini?')) return;
    const res = await window.callGasApi('deleteMateriAdmin', state.token, idMateri);
    toast(res.message, res.success ? 'success' : 'error');
    if (res.success) loadAdminMateri();
  };

  // ---------------- 3. STUDIO LAB VIRTUAL ----------------
  async function loadAdminLabs() {
    const res = await window.callGasApi('getVirtualLabsAdmin', state.token);
    state.labs = (res && res.labs) || [];
    document.getElementById('admLabsTbody').innerHTML = state.labs.map(l => `
      <tr>
        <td><b>${window.escapeHtml(l.Judul_Lab)}</b></td>
        <td>${window.escapeHtml(l.Nama_Guru)}</td>
        <td>${window.escapeHtml(l.Nama_Mapel)}</td>
        <td><span class="badge badge-info">${window.escapeHtml(l.Mode_Lab)}</span></td>
        <td>${window.escapeHtml(l.Visibilitas)}</td>
        <td class="flex-gap">
          ${l.isOwner ? `<button class="btn btn-outline btn-sm" onclick="window.admLoadLabToEditor('${window.escapeHtml(l.ID_Lab)}')">Edit di Studio</button>` : ''}
          <button class="btn btn-accent btn-sm" onclick="window.admCloneLab('${window.escapeHtml(l.ID_Lab)}')">Kloning</button>
          ${l.isOwner ? `<button class="btn btn-danger btn-sm" onclick="window.admDeleteLab('${window.escapeHtml(l.ID_Lab)}')">Hapus</button>` : ''}
        </td>
      </tr>
    `).join('') || '<tr><td colspan="6" class="text-muted">Belum ada simulasi virtual lab.</td></tr>';
  }

  window.admLoadLabToEditor = function (idLab) {
    const l = state.labs.find(x => x.ID_Lab === idLab);
    if (!l) return;
    document.getElementById('labEditId').value = l.ID_Lab;
    document.getElementById('labEditJudul').value = l.Judul_Lab;
    document.getElementById('labEditMapel').value = l.ID_Mapel;
    document.getElementById('labEditMode').value = l.Mode_Lab;
    document.getElementById('labEditVisibilitas').value = l.Visibilitas;
    document.getElementById('labEditSkorMax').value = l.Skor_Maksimal;
    document.getElementById('labEditMisi').value = l.Deskripsi_Misi || '';
    document.getElementById('labEditSource').value = l.Sumber_Konten || '';
    previewLabInStudio();
  };

  function previewLabInStudio() {
    const mode = document.getElementById('labEditMode').value;
    const src = document.getElementById('labEditSource').value;
    const frame = document.getElementById('studioPreviewFrame');
    if (mode === 'EXTERNAL_IFRAME') {
      frame.removeAttribute('srcdoc');
      frame.src = src;
    } else {
      const sdkShim = `<script>window.LMSLab={submitResult:function(d){window.parent.postMessage(Object.assign({type:'LMS_LAB_RESULT'},d),'*');}};<\/script>`;
      frame.removeAttribute('src');
      frame.srcdoc = sdkShim + src;
    }
  }

  async function saveLabFromStudio() {
    const res = await window.callGasApi('saveVirtualLabAdmin', state.token, {
      ID_Lab: document.getElementById('labEditId').value,
      Judul_Lab: document.getElementById('labEditJudul').value,
      ID_Mapel: document.getElementById('labEditMapel').value,
      Mode_Lab: document.getElementById('labEditMode').value,
      Visibilitas: document.getElementById('labEditVisibilitas').value,
      Skor_Maksimal: Number(document.getElementById('labEditSkorMax').value) || 100,
      Deskripsi_Misi: document.getElementById('labEditMisi').value,
      Sumber_Konten: document.getElementById('labEditSource').value,
      Status: 'AKTIF',
      addToStudentMenu: document.getElementById('labAddToMenu').checked
    });
    toast(res.message, res.success ? 'success' : 'error');
    if (res.success) {
      document.getElementById('labEditId').value = res.idLab;
      loadAdminLabs();
    }
  }

  window.admCloneLab = async function (idLab) {
    const res = await window.callGasApi('cloneVirtualLabAdmin', state.token, idLab, state.selectedMapelId);
    toast(res.message, res.success ? 'success' : 'error');
    if (res.success) loadAdminLabs();
  };

  window.admDeleteLab = async function (idLab) {
    if (!confirm('Hapus simulasi virtual lab ini?')) return;
    const res = await window.callGasApi('deleteVirtualLabAdmin', state.token, idLab);
    toast(res.message, res.success ? 'success' : 'error');
    if (res.success) loadAdminLabs();
  };

  function openAiLabGeneratorModal() {
    openModal('AI Lab Generator — Buat Simulasi Otomatis', `
      <p class="text-muted">Jelaskan konsep praktikum yang ingin disimulasikan. Gemini AI akan menyusun kode HTML/CSS/JS lengkap beserta integrasi skor <code>LMSLab.submitResult()</code>.</p>
      <div class="form-group">
        <label class="form-label">Deskripsi Simulasi Praktikum</label>
        <textarea id="aiLabPrompt" class="form-control" rows="4" placeholder="Contoh: Buatkan simulator terminal Linux interaktif dengan 3 misi: membuat direktori /srv/web, memeriksa IP address, dan menguji koneksi ping 8.8.8.8"></textarea>
      </div>
      <button id="btnExecAiLab" class="btn btn-accent" style="width:100%"><i class="fas fa-wand-magic-sparkles"></i> Generate Kode Simulasi</button>
    `);

    document.getElementById('btnExecAiLab').addEventListener('click', async () => {
      const btn = document.getElementById('btnExecAiLab');
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> AI sedang merancang simulasi...';
      try {
        const res = await window.callGasApi('generateVirtualLabWithAI', state.token, document.getElementById('aiLabPrompt').value);
        if (!res.success) return toast(res.message, 'error');
        document.getElementById('labEditId').value = '';
        document.getElementById('labEditJudul').value = res.judul;
        document.getElementById('labEditMisi').value = res.deskripsiMisi;
        document.getElementById('labEditMode').value = 'CUSTOM_HTML';
        document.getElementById('labEditSource').value = res.htmlCode;
        closeModal();
        previewLabInStudio();
        toast('Simulasi berhasil dibuat oleh AI! Silakan uji lalu klik Simpan.', 'success');
      } catch (e) {
        toast(e.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  // ---------------- 4. PENILAIAN & BATCH AI ----------------
  async function loadAdminSubmissions() {
    const statusKoreksi = document.getElementById('filterNilaiStatus').value;
    const res = await window.callGasApi('getSubmissionsAdmin', state.token, {
      idSemester: state.activeSemesterId,
      idMapel: state.selectedMapelId,
      statusKoreksi: statusKoreksi
    });
    state.submissions = (res && res.submissions) || [];
    document.getElementById('admSubmissionsTbody').innerHTML = state.submissions.map(s => {
      const links = (s.Lampiran || []).map(f => `<a href="${window.escapeHtml(f.viewUrl)}" target="_blank" class="badge badge-info">${window.escapeHtml(f.fileName)}</a>`).join(' ');
      return `<tr>
        <td><b>${window.escapeHtml(s.Nama_Siswa)}</b></td>
        <td>${window.escapeHtml(s.Kelas)}</td>
        <td>${window.escapeHtml(s.Judul_Tugas)}</td>
        <td>${links || '-'}</td>
        <td><span class="badge ${s.Status_Koreksi === 'SUDAH_DIKOREKSI' ? 'badge-success' : 'badge-warning'}">${window.escapeHtml(s.Status_Koreksi)}</span></td>
        <td><b>${s.Nilai_Total}</b></td>
        <td class="flex-gap">
          <button class="btn btn-primary btn-sm" onclick="window.admOpenGradeModal('${window.escapeHtml(s.ID_Submit)}')">Beri Nilai</button>
          <button class="btn btn-outline btn-sm" onclick="window.admRegradeOne('${window.escapeHtml(s.ID_Submit)}')">AI Ulang</button>
        </td>
      </tr>`;
    }).join('') || '<tr><td colspan="7" class="text-muted">Belum ada data pengumpulan.</td></tr>';
  }

  window.admOpenGradeModal = function (idSubmit) {
    const s = state.submissions.find(x => x.ID_Submit === idSubmit);
    if (!s) return;
    const isHybrid = s.Mode_Penilaian_Praktik === 'HYBRID_AI_MANUAL' || s.Status_Koreksi === 'MENUNGGU_NILAI_PRAKTIK';

    openModal(`Penilaian: ${s.Nama_Siswa} (${s.Kelas})`, `
      <p class="text-muted">Tugas: <b>${window.escapeHtml(s.Judul_Tugas)}</b> • Feedback AI: ${window.escapeHtml((s.Feedback_AI && s.Feedback_AI.ringkasan) || '-')}</p>
      ${isHybrid ? `
        <div class="grid-2">
          <div class="form-group"><label class="form-label">Nilai Laporan / Teori (0-100)</label><input type="number" id="gNilLap" class="form-control" value="${s.Rincian_Skor.PRAKTIK_LAPORAN || s.Nilai_Total}"></div>
          <div class="form-group"><label class="form-label">Nilai File Praktik Simulasi (0-100)</label><input type="number" id="gNilPrak" class="form-control" value="${s.Rincian_Skor.PRAKTIK_SIMULASI_MANUAL || 0}"></div>
        </div>
      ` : `
        <div class="form-group"><label class="form-label">Nilai Total (0-100)</label><input type="number" id="gNilTot" class="form-control" value="${s.Nilai_Total}"></div>
      `}
      <div class="form-group"><label class="form-label">Catatan Guru</label><textarea id="gCatGuru" class="form-control" rows="2">${window.escapeHtml((s.Feedback_AI && s.Feedback_AI.catatanGuru) || '')}</textarea></div>
      <button id="btnExecSaveGrade" class="btn btn-primary" style="width:100%">Simpan Nilai & Sinkronkan Rapor</button>
    `);

    document.getElementById('btnExecSaveGrade').addEventListener('click', async () => {
      const payload = { idSubmit: s.ID_Submit, isHybridSplit: isHybrid, catatanGuru: document.getElementById('gCatGuru').value };
      if (isHybrid) {
        payload.nilaiLaporan = Number(document.getElementById('gNilLap').value) || 0;
        payload.nilaiPraktik = Number(document.getElementById('gNilPrak').value) || 0;
      } else {
        payload.nilaiTotal = Number(document.getElementById('gNilTot').value) || 0;
      }
      const res = await window.callGasApi('saveManualGradeAdmin', state.token, payload);
      toast(res.message, res.success ? 'success' : 'error');
      if (res.success) {
        closeModal();
        loadAdminSubmissions();
        loadAdminRekap();
      }
    });
  };

  window.admRegradeOne = async function (idSubmit) {
    toast('Menjalankan koreksi Gemini AI...', 'info');
    const res = await window.callGasApi('regradeSingleSubmissionAI', state.token, idSubmit);
    toast(res.message, res.success ? 'success' : 'error');
    loadAdminSubmissions();
  };

  async function runBatchRegradeAI() {
    const queue = state.submissions.filter(s => s.Status_Koreksi === 'MENUNGGU_KOREKSI_AI');
    if (queue.length === 0) return toast('Tidak ada antrean menunggu koreksi AI.', 'info');

    const box = document.getElementById('batchAiProgressBox');
    box.classList.remove('hidden');
    let okCount = 0;

    for (let i = 0; i < queue.length; i++) {
      box.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Memproses ${i + 1} / ${queue.length}: <b>${window.escapeHtml(queue[i].Nama_Siswa)}</b>...`;
      const res = await window.callGasApi('regradeSingleSubmissionAI', state.token, queue[i].ID_Submit);
      if (res.success) okCount++;
    }
    box.innerHTML = `✅ Selesai memproses ${okCount} dari ${queue.length} antrean AI.`;
    loadAdminSubmissions();
    loadAdminRekap();
  }

  // ---------------- 5. REKAP & VERIFIKASI PENGESAHAN ----------------
  async function loadAdminRekap() {
    const targetMapel = state.selectedMapelId === 'ALL'
      ? (state.mapels[0] ? state.mapels[0].ID_Mapel : '')
      : state.selectedMapelId;
    if (!targetMapel) return;

    const res = await window.callGasApi('getRekapPengesahanAdmin', state.token, state.activeSemesterId, targetMapel, 'ALL');
    state.rekap = (res && res.rekap) || [];
    document.getElementById('admRekapTbody').innerHTML = state.rekap.map(r => `
      <tr>
        <td>${r.No_Absen || '-'}</td>
        <td><b>${window.escapeHtml(r.Nama_Siswa)}</b></td>
        <td>${window.escapeHtml(r.Kelas)}</td>
        <td>${r.Rata_UH}</td>
        <td>${r.Nilai_UTS}</td>
        <td>${r.Nilai_UAS_Laporan}</td>
        <td>${r.Nilai_UAS_Praktik}</td>
        <td><b>${r.Nilai_Akhir}</b></td>
        <td>${window.escapeHtml(r.Predikat)}</td>
        <td><span class="badge ${r.Status_Verifikasi === 'TERVERIFIKASI' ? 'badge-success' : 'badge-warning'}">${window.escapeHtml(r.Status_Verifikasi)}</span></td>
        <td><button class="btn btn-outline btn-sm" onclick="window.admVerifyRekap('${window.escapeHtml(r.ID_Rekap)}')">Verifikasi</button></td>
      </tr>
    `).join('') || '<tr><td colspan="11" class="text-muted">Belum ada data rekap pada mapel ini.</td></tr>';
  }

  window.admVerifyRekap = function (idRekap) {
    const r = state.rekap.find(x => x.ID_Rekap === idRekap);
    if (!r) return;
    openModal(`Verifikasi Pengesahan: ${r.Nama_Siswa}`, `
      <div class="flex-gap mb-2">
        ${r.URL_Scan_PDF ? `<a href="${window.escapeHtml(r.URL_Scan_PDF)}" target="_blank" class="btn btn-outline btn-sm">Buka Scan PDF</a>` : '<span class="text-muted">Belum unggah PDF</span>'}
        ${r.URL_Foto_Ortu ? `<a href="${window.escapeHtml(r.URL_Foto_Ortu)}" target="_blank" class="btn btn-outline btn-sm">Buka Foto Ortu</a>` : '<span class="text-muted">Belum unggah Foto</span>'}
      </div>
      <div class="form-group"><label class="form-label">Status Verifikasi</label>
        <select id="vStatus" class="form-control">
          <option value="TERVERIFIKASI" ${r.Status_Verifikasi === 'TERVERIFIKASI' ? 'selected' : ''}>TERVERIFIKASI (Sah)</option>
          <option value="PERLU_PERBAIKAN" ${r.Status_Verifikasi === 'PERLU_PERBAIKAN' ? 'selected' : ''}>PERLU_PERBAIKAN</option>
        </select>
      </div>
      <div class="form-group"><label class="form-label">Catatan Guru</label><input id="vCatatan" class="form-control" value="${window.escapeHtml(r.Catatan_Guru || '')}"></div>
      <button id="btnExecVerify" class="btn btn-primary" style="width:100%">Simpan Status Verifikasi</button>
    `);
    document.getElementById('btnExecVerify').addEventListener('click', async () => {
      const res = await window.callGasApi('verifyPengesahanAdmin', state.token, {
        idRekap: r.ID_Rekap,
        statusVerifikasi: document.getElementById('vStatus').value,
        catatanGuru: document.getElementById('vCatatan').value
      });
      toast(res.message, res.success ? 'success' : 'error');
      if (res.success) {
        closeModal();
        loadAdminRekap();
      }
    });
  };

  // ---------------- 6. MASTER SISWA ----------------
  async function loadAdminSiswa() {
    const res = await window.callGasApi('getKelasDanSiswaAdmin', state.token, 'ALL');
    state.classes = (res && res.classes) || [];
    state.students = (res && res.students) || [];
    document.getElementById('admSiswaTbody').innerHTML = state.students.map(s => `
      <tr>
        <td>${s.No_Absen || '-'}</td>
        <td><b>${window.escapeHtml(s.Kelas)}</b></td>
        <td>${window.escapeHtml(s.Nama_Lengkap)}</td>
        <td>${window.escapeHtml(s.NIS || '-')} / ${window.escapeHtml(s.NISN || '-')}</td>
        <td>${window.escapeHtml(s.Nama_Ortu_Wali || '-')}</td>
        <td><span class="badge badge-success">${window.escapeHtml(s.Status)}</span></td>
        <td class="flex-gap">
          <button class="btn btn-outline btn-sm" onclick="window.admEditSiswa('${window.escapeHtml(s.ID_Siswa)}')">Edit</button>
          <button class="btn btn-outline btn-sm" onclick="window.admResetPinSiswa('${window.escapeHtml(s.ID_Siswa)}')">Reset PIN</button>
        </td>
      </tr>
    `).join('') || '<tr><td colspan="7" class="text-muted">Belum ada data siswa.</td></tr>';
  }

  window.admEditSiswa = function (idSiswa) {
    const s = idSiswa ? state.students.find(x => x.ID_Siswa === idSiswa) : {};
    openModal(idSiswa ? 'Edit Data Siswa' : 'Tambah Siswa Baru', `
      <div class="grid-3">
        <div class="form-group"><label class="form-label">Kelas</label><input id="fSisKelas" class="form-control" value="${window.escapeHtml(s.Kelas || '')}" placeholder="XI TKJ 1"></div>
        <div class="form-group"><label class="form-label">No. Absen</label><input type="number" id="fSisAbsen" class="form-control" value="${s.No_Absen || ''}"></div>
        <div class="form-group"><label class="form-label">Jenis Kelamin</label><select id="fSisJk" class="form-control"><option value="L" ${s.Jenis_Kelamin === 'L' ? 'selected' : ''}>L</option><option value="P" ${s.Jenis_Kelamin === 'P' ? 'selected' : ''}>P</option></select></div>
      </div>
      <div class="form-group"><label class="form-label">Nama Lengkap</label><input id="fSisNama" class="form-control" value="${window.escapeHtml(s.Nama_Lengkap || '')}"></div>
      <div class="grid-2">
        <div class="form-group"><label class="form-label">NIS</label><input id="fSisNis" class="form-control" value="${window.escapeHtml(s.NIS || '')}"></div>
        <div class="form-group"><label class="form-label">NISN</label><input id="fSisNisn" class="form-control" value="${window.escapeHtml(s.NISN || '')}"></div>
        <div class="form-group"><label class="form-label">Nama Orang Tua / Wali</label><input id="fSisOrtu" class="form-control" value="${window.escapeHtml(s.Nama_Ortu_Wali || '')}"></div>
        <div class="form-group"><label class="form-label">PIN Awal Siswa</label><input id="fSisPin" class="form-control" value="${window.escapeHtml(s.Pin_Siswa || '')}"></div>
      </div>
      <button id="btnSaveSisModal" class="btn btn-primary" style="width:100%">Simpan Data Siswa</button>
    `);
    document.getElementById('btnSaveSisModal').addEventListener('click', async () => {
      const res = await window.callGasApi('saveSiswaAdmin', state.token, {
        ID_Siswa: idSiswa || '',
        Kelas: document.getElementById('fSisKelas').value,
        No_Absen: document.getElementById('fSisAbsen').value,
        Jenis_Kelamin: document.getElementById('fSisJk').value,
        Nama_Lengkap: document.getElementById('fSisNama').value,
        NIS: document.getElementById('fSisNis').value,
        NISN: document.getElementById('fSisNisn').value,
        Nama_Ortu_Wali: document.getElementById('fSisOrtu').value,
        Pin_Siswa: document.getElementById('fSisPin').value,
        Status: 'AKTIF'
      });
      toast(res.message, res.success ? 'success' : 'error');
      if (res.success) {
        closeModal();
        loadAdminSiswa();
      }
    });
  };

  window.admResetPinSiswa = async function (idSiswa) {
    const res = await window.callGasApi('resetPinSiswaAdmin', state.token, idSiswa);
    toast(res.message, res.success ? 'success' : 'error');
  };

  function openImportSiswaModal() {
    openModal('Import Massal Siswa (Format CSV / Salin dari Excel)', `
      <p class="text-muted">Tempel baris data dengan format kolom: <code>No_Absen, Nama_Lengkap, Kelas, NIS, NISN, L/P, Nama_Ortu</code> (satu siswa per baris).</p>
      <textarea id="bulkSiswaCsv" class="form-control" rows="8" placeholder="1, Ahmad Fauzi, XI TKJ 1, 24001, 008100001, L, Budi Santoso&#10;2, Siti Aminah, XI TKJ 1, 24002, 008100002, P, Hendra"></textarea>
      <button id="btnExecImportSiswa" class="btn btn-primary mt-2" style="width:100%">Import Sekarang</button>
    `);
    document.getElementById('btnExecImportSiswa').addEventListener('click', async () => {
      const lines = document.getElementById('bulkSiswaCsv').value.split('\n').filter(Boolean);
      const rows = lines.map(line => {
        const parts = line.split(/[,\t;]/).map(x => x.trim());
        return { noAbsen: parts[0], nama: parts[1], kelas: parts[2], nis: parts[3], nisn: parts[4], jk: parts[5], namaOrtu: parts[6] };
      });
      const res = await window.callGasApi('importBulkSiswaAdmin', state.token, rows);
      toast(res.message, res.success ? 'success' : 'error');
      if (res.success) {
        closeModal();
        loadAdminSiswa();
      }
    });
  }

  // ---------------- 7. MASTER MAPEL, MENU, SEMESTER, GURU & SEKOLAH ----------------
  async function loadAdminMasters() {
    const [mapelRes, menuRes] = await Promise.all([
      window.callGasApi('getMapelsAdmin', state.token),
      window.callGasApi('getMenusAdmin', state.token)
    ]);
    state.mapels = (mapelRes && mapelRes.mapels) || [];
    renderContextSelectors();

    document.getElementById('admMapelTbody').innerHTML = state.mapels.map(m => `
      <tr>
        <td><b>${window.escapeHtml(m.Kode_Mapel)}</b></td>
        <td>${window.escapeHtml(m.Nama_Mapel)}</td>
        <td>${window.escapeHtml(m.Nama_Guru)}</td>
        <td>${window.escapeHtml(m.Kelas_Diampu)}</td>
        <td>${m.KKTP}</td>
        <td><code>${window.escapeHtml(m.Rumus_Nilai_JSON)}</code></td>
        <td><button class="btn btn-outline btn-sm" onclick="window.admEditMapel('${window.escapeHtml(m.ID_Mapel)}')">Atur Bobot</button></td>
      </tr>
    `).join('');

    const allMenus = (menuRes && menuRes.menus) || [];
    document.getElementById('admMenusTbody').innerHTML = allMenus.map(mn => `
      <tr>
        <td><span class="badge badge-info">${window.escapeHtml(mn.Target_Portal)}</span></td>
        <td>${window.escapeHtml(mn.Nama_Mapel_Scope)}</td>
        <td><b>${window.escapeHtml(mn.Label_Menu)}</b></td>
        <td>${window.escapeHtml(mn.Tipe_Modul)}</td>
        <td><code>${window.escapeHtml(mn.Target_Value)}</code></td>
        <td>${mn.Urutan}</td>
        <td><button class="btn btn-danger btn-sm" onclick="window.admDeleteMenu('${window.escapeHtml(mn.ID_Menu)}')">Hapus</button></td>
      </tr>
    `).join('');

    if (state.user.role === 'SUPERADMIN') {
      const [semRes, guruRes, appRes] = await Promise.all([
        window.callGasApi('getSemestersAdmin', state.token),
        window.callGasApi('getGurusAdmin', state.token),
        window.callGasApi('getAppSettingsAdmin', state.token)
      ]);
      state.semesters = (semRes && semRes.semesters) || [];
      state.gurus = (guruRes && guruRes.gurus) || [];

      document.getElementById('admSemesterTbody').innerHTML = state.semesters.map(s => `
        <tr>
          <td><b>${window.escapeHtml(s.ID_Semester)}</b></td>
          <td>${window.escapeHtml(s.Tahun_Ajaran)}</td>
          <td>${window.escapeHtml(s.Semester)}</td>
          <td><span class="badge ${s.Status === 'AKTIF' ? 'badge-success' : 'badge-neutral'}">${window.escapeHtml(s.Status)}</span></td>
          <td>${s.Status !== 'AKTIF' ? `<button class="btn btn-primary btn-sm" onclick="window.admActivateSem('${window.escapeHtml(s.ID_Semester)}')">Aktifkan</button>` : 'Sedang Berjalan'}</td>
        </tr>
      `).join('');

      document.getElementById('admGuruTbody').innerHTML = state.gurus.map(g => `
        <tr>
          <td>${window.escapeHtml(g.ID_Guru)}</td>
          <td><b>${window.escapeHtml(g.Username)}</b></td>
          <td>${window.escapeHtml(g.Nama_Lengkap)}</td>
          <td>${window.escapeHtml(g.NIP)}</td>
          <td><span class="badge badge-info">${window.escapeHtml(g.Role)}</span></td>
          <td>${window.escapeHtml(g.Status)}</td>
          <td><button class="btn btn-outline btn-sm" onclick="window.admEditGuru('${window.escapeHtml(g.ID_Guru)}')">Edit</button></td>
        </tr>
      `).join('');

      const rows = (appRes && appRes.rows) || [];
      document.getElementById('admSchoolSettingsGrid').innerHTML = rows.map(r => `
        <div class="form-group">
          <label class="form-label">${window.escapeHtml(r.Key)} <span class="text-muted">(${window.escapeHtml(r.Keterangan || '')})</span></label>
          <input class="form-control sch-setting-inp" data-key="${window.escapeHtml(r.Key)}" value="${window.escapeHtml(r.Value)}">
        </div>
      `).join('');
    }
  }

  window.admEditMapel = function (idMapel) {
    const m = idMapel ? state.mapels.find(x => x.ID_Mapel === idMapel) : {};
    let r = { UH: 40, UTS: 0, UAS_PRAKTIK: 42, UAS_LAPORAN: 18, PEMBAGI_UH: 'AUTO' };
    try { if (m.Rumus_Nilai_JSON) r = Object.assign(r, JSON.parse(m.Rumus_Nilai_JSON)); } catch (e) {}

    openModal(idMapel ? 'Atur Mata Pelajaran & Rumus Bobot' : 'Tambah Mata Pelajaran Baru', `
      <div class="grid-2">
        <div class="form-group"><label class="form-label">Kode Mapel</label><input id="fMpKode" class="form-control" value="${window.escapeHtml(m.Kode_Mapel || '')}"></div>
        <div class="form-group"><label class="form-label">Nama Mata Pelajaran</label><input id="fMpNama" class="form-control" value="${window.escapeHtml(m.Nama_Mapel || '')}"></div>
        <div class="form-group"><label class="form-label">Kelas Diampu (pisahkan koma)</label><input id="fMpKelas" class="form-control" value="${window.escapeHtml(m.Kelas_Diampu || '')}" placeholder="XI TKJ 1, XI TKJ 2"></div>
        <div class="form-group"><label class="form-label">KKTP</label><input type="number" id="fMpKktp" class="form-control" value="${m.KKTP || 75}"></div>
      </div>
      <p class="text-muted"><b>Persentase Bobot Nilai Akhir (Total wajib tepat 100%):</b></p>
      <div class="grid-4">
        <div class="form-group"><label class="form-label">Bobot UH (%)</label><input type="number" id="fMpUh" class="form-control" value="${r.UH}"></div>
        <div class="form-group"><label class="form-label">Bobot UTS (%)</label><input type="number" id="fMpUts" class="form-control" value="${r.UTS}"></div>
        <div class="form-group"><label class="form-label">UAS Praktik (%)</label><input type="number" id="fMpPrak" class="form-control" value="${r.UAS_PRAKTIK}"></div>
        <div class="form-group"><label class="form-label">UAS Laporan (%)</label><input type="number" id="fMpLap" class="form-control" value="${r.UAS_LAPORAN}"></div>
      </div>
      <button id="btnSaveMpModal" class="btn btn-primary" style="width:100%">Simpan Mata Pelajaran</button>
    `);

    document.getElementById('btnSaveMpModal').addEventListener('click', async () => {
      const res = await window.callGasApi('saveMapelAdmin', state.token, {
        ID_Mapel: idMapel || '',
        Kode_Mapel: document.getElementById('fMpKode').value,
        Nama_Mapel: document.getElementById('fMpNama').value,
        Kelas_Diampu: document.getElementById('fMpKelas').value,
        KKTP: Number(document.getElementById('fMpKktp').value) || 75,
        Rumus_Nilai: {
          UH: Number(document.getElementById('fMpUh').value) || 0,
          UTS: Number(document.getElementById('fMpUts').value) || 0,
          UAS_PRAKTIK: Number(document.getElementById('fMpPrak').value) || 0,
          UAS_LAPORAN: Number(document.getElementById('fMpLap').value) || 0,
          PEMBAGI_UH: 'AUTO'
        },
        Status: 'AKTIF'
      });
      toast(res.message, res.success ? 'success' : 'error');
      if (res.success) {
        closeModal();
        loadAdminMasters();
      }
    });
  };

  function openNewMenuModal() {
    const scopeOpts = (state.user.role === 'SUPERADMIN' ? '<option value="ALL">Semua Mapel (Global)</option>' : '') +
      state.mapels.map(m => `<option value="${window.escapeHtml(m.ID_Mapel)}">${window.escapeHtml(m.Nama_Mapel)}</option>`).join('');

    openModal('Tambah Menu Dinamis Baru', `
      <div class="grid-2">
        <div class="form-group"><label class="form-label">Target Portal</label><select id="fMnPortal" class="form-control"><option value="SISWA">Portal Siswa</option><option value="GURU">Dashboard Guru</option></select></div>
        <div class="form-group"><label class="form-label">Cakupan Mapel</label><select id="fMnScope" class="form-control">${scopeOpts}</select></div>
        <div class="form-group"><label class="form-label">Label Menu</label><input id="fMnLabel" class="form-control" placeholder="Contoh: Simulasi Cisco"></div>
        <div class="form-group"><label class="form-label">Ikon FontAwesome</label><input id="fMnIkon" class="form-control" value="fa-flask"></div>
        <div class="form-group"><label class="form-label">Tipe Modul</label>
          <select id="fMnTipe" class="form-control">
            <option value="LAB_DIRECT">Buka Virtual Lab (ID_Lab)</option>
            <option value="IFRAME">Embed URL Eksternal (Iframe)</option>
            <option value="LINK">Tautan Eksternal (Tab Baru)</option>
            <option value="INFO">Halaman Pengumuman / Info</option>
          </select>
        </div>
        <div class="form-group"><label class="form-label">Urutan Tampil</label><input type="number" id="fMnUrut" class="form-control" value="15"></div>
      </div>
      <div class="form-group"><label class="form-label">Target Value (ID_Lab / URL / Teks Info)</label><input id="fMnTarget" class="form-control" placeholder="Contoh: LAB-001 atau https://..."></div>
      <button id="btnSaveMnModal" class="btn btn-primary" style="width:100%">Simpan Menu</button>
    `);
    document.getElementById('btnSaveMnModal').addEventListener('click', async () => {
      const res = await window.callGasApi('saveMenuAdmin', state.token, {
        Target_Portal: document.getElementById('fMnPortal').value,
        Scope_Mapel: document.getElementById('fMnScope').value,
        Label_Menu: document.getElementById('fMnLabel').value,
        Ikon: document.getElementById('fMnIkon').value,
        Tipe_Modul: document.getElementById('fMnTipe').value,
        Urutan: Number(document.getElementById('fMnUrut').value) || 15,
        Target_Value: document.getElementById('fMnTarget').value,
        Status: 'AKTIF'
      });
      toast(res.message, res.success ? 'success' : 'error');
      if (res.success) {
        closeModal();
        loadAdminMasters();
      }
    });
  }

  window.admDeleteMenu = async function (idMenu) {
    if (!confirm('Hapus menu ini?')) return;
    const res = await window.callGasApi('deleteMenuAdmin', state.token, idMenu);
    toast(res.message, res.success ? 'success' : 'error');
    if (res.success) loadAdminMasters();
  };

  window.admActivateSem = async function (idSem) {
    const res = await window.callGasApi('activateSemesterAdmin', state.token, idSem);
    toast(res.message, res.success ? 'success' : 'error');
    if (res.success) {
      state.activeSemesterId = idSem;
      loadAdminMasters();
    }
  };

  window.admEditGuru = function (idGuru) {
    const g = idGuru ? state.gurus.find(x => x.ID_Guru === idGuru) : {};
    openModal(idGuru ? 'Edit Akun Guru' : 'Tambah Akun Guru Baru', `
      <div class="grid-2">
        <div class="form-group"><label class="form-label">Username Login</label><input id="fGrUser" class="form-control" value="${window.escapeHtml(g.Username || '')}"></div>
        <div class="form-group"><label class="form-label">PIN Akses</label><input id="fGrPin" class="form-control" value="${window.escapeHtml(g.Pin_Akses || '')}"></div>
        <div class="form-group"><label class="form-label">Nama Lengkap & Gelar</label><input id="fGrNama" class="form-control" value="${window.escapeHtml(g.Nama_Lengkap || '')}"></div>
        <div class="form-group"><label class="form-label">NIP</label><input id="fGrNip" class="form-control" value="${window.escapeHtml(g.NIP || '-')}"></div>
        <div class="form-group"><label class="form-label">Role</label><select id="fGrRole" class="form-control"><option value="GURU" ${g.Role === 'GURU' ? 'selected' : ''}>GURU</option><option value="SUPERADMIN" ${g.Role === 'SUPERADMIN' ? 'selected' : ''}>SUPERADMIN</option></select></div>
        <div class="form-group"><label class="form-label">Status</label><select id="fGrStatus" class="form-control"><option value="AKTIF" ${g.Status !== 'NONAKTIF' ? 'selected' : ''}>AKTIF</option><option value="NONAKTIF" ${g.Status === 'NONAKTIF' ? 'selected' : ''}>NONAKTIF</option></select></div>
      </div>
      <button id="btnSaveGrModal" class="btn btn-primary" style="width:100%">Simpan Akun Guru</button>
    `);
    document.getElementById('btnSaveGrModal').addEventListener('click', async () => {
      const res = await window.callGasApi('saveGuruAdmin', state.token, {
        ID_Guru: idGuru || '',
        Username: document.getElementById('fGrUser').value,
        Pin_Akses: document.getElementById('fGrPin').value,
        Nama_Lengkap: document.getElementById('fGrNama').value,
        NIP: document.getElementById('fGrNip').value,
        Role: document.getElementById('fGrRole').value,
        Status: document.getElementById('fGrStatus').value
      });
      toast(res.message, res.success ? 'success' : 'error');
      if (res.success) {
        closeModal();
        loadAdminMasters();
      }
    });
  };

  document.addEventListener('DOMContentLoaded', () => {
    const modalApi = document.getElementById('modalAdmApi');
    const inpApi = document.getElementById('inpAdmGasUrl');
    document.getElementById('btnAdmApiSetup').addEventListener('click', () => {
      inpApi.value = window.getActiveGasUrl();
      modalApi.classList.add('open');
    });
    window.addEventListener('lms:missing-api-url', () => {
      inpApi.value = window.getActiveGasUrl();
      modalApi.classList.add('open');
    });
    document.getElementById('btnSaveAdmGasUrl').addEventListener('click', () => {
      try {
        window.setCustomGasApiUrl(inpApi.value);
        modalApi.classList.remove('open');
        toast('Endpoint tersimpan.', 'success');
      } catch (e) {
        toast(e.message, 'error');
      }
    });

    document.getElementById('btnAdmLoginSubmit').addEventListener('click', handleAdminLogin);
    document.getElementById('btnAdmLogout').addEventListener('click', () => {
      sessionStorage.removeItem('lms_admin_token');
      location.reload();
    });

    document.getElementById('admSelSemester').addEventListener('change', (e) => {
      state.activeSemesterId = e.target.value;
      refreshAllCurrentContext();
    });
    document.getElementById('admSelMapel').addEventListener('change', (e) => {
      state.selectedMapelId = e.target.value;
      refreshAllCurrentContext();
    });

    // Event tombol di tiap tab
    document.getElementById('btnNewTaskModal').addEventListener('click', () => window.admEditTask(''));
    document.getElementById('btnOpenCloneModal').addEventListener('click', openCloneSemesterModal);
    document.getElementById('btnNewMateriModal').addEventListener('click', () => window.admEditMateri(''));

    // Studio Lab Virtual
    document.getElementById('btnPreviewLabStudio').addEventListener('click', previewLabInStudio);
    document.getElementById('btnSaveLabStudio').addEventListener('click', saveLabFromStudio);
    document.getElementById('btnOpenAiLabModal').addEventListener('click', openAiLabGeneratorModal);
    document.getElementById('btnResetLabEditor').addEventListener('click', () => {
      document.getElementById('labEditId').value = '';
      document.getElementById('labEditJudul').value = '';
      document.getElementById('labEditMisi').value = '';
      document.getElementById('labEditSource').value = '';
    });
    document.getElementById('btnInsertLabTemplate').addEventListener('click', () => {
      document.getElementById('labEditSource').value = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{font-family:sans-serif;background:#0f172a;color:#fff;padding:20px}button{background:#0d9488;color:#fff;border:none;padding:10px 16px;border-radius:8px;cursor:pointer}</style></head><body><h3>Simulasi Praktikum Interaktif</h3><p>Klik tombol di bawah setelah menyelesaikan langkah praktik:</p><button onclick="selesai()">Kirim Skor Praktikum (100)</button><script>function selesai(){if(window.LMSLab){window.LMSLab.submitResult({score:100,completedMissions:['Langkah 1 Selesai'],log:'Praktikum berhasil dijalankan'});}}<\/script></body></html>`;
      previewLabInStudio();
    });

    // Penilaian & Rekap
    document.getElementById('btnLoadSubmissions').addEventListener('click', loadAdminSubmissions);
    document.getElementById('filterNilaiStatus').addEventListener('change', loadAdminSubmissions);
    document.getElementById('btnBatchRegradeAI').addEventListener('click', runBatchRegradeAI);

    document.getElementById('btnRecalcMapel').addEventListener('click', async () => {
      const mId = state.selectedMapelId === 'ALL' ? (state.mapels[0] && state.mapels[0].ID_Mapel) : state.selectedMapelId;
      const res = await window.callGasApi('recalculateMapelRekapAdmin', state.token, state.activeSemesterId, mId);
      toast(res.message, res.success ? 'success' : 'error');
      if (res.success) loadAdminRekap();
    });

    document.getElementById('btnTogglePengesahan').addEventListener('click', async () => {
      const mId = state.selectedMapelId === 'ALL' ? (state.mapels[0] && state.mapels[0].ID_Mapel) : state.selectedMapelId;
      const m = state.mapels.find(x => x.ID_Mapel === mId);
      const nextState = !(m && String(m.Pengesahan_Aktif).toUpperCase() === 'TRUE');
      const res = await window.callGasApi('togglePengesahanMapelAdmin', state.token, mId, nextState);
      toast(res.message, res.success ? 'success' : 'error');
      if (res.success) loadAdminMasters();
    });

    document.getElementById('btnExportCsv').addEventListener('click', async () => {
      const mId = state.selectedMapelId === 'ALL' ? (state.mapels[0] && state.mapels[0].ID_Mapel) : state.selectedMapelId;
      const res = await window.callGasApi('exportRekapCsvAdmin', state.token, state.activeSemesterId, mId, 'ALL');
      if (!res.success) return toast(res.message, 'error');
      const blob = new Blob([res.csvContent], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = res.fileName;
      a.click();
    });

    // Siswa & Master
    document.getElementById('btnNewSiswaModal').addEventListener('click', () => window.admEditSiswa(''));
    document.getElementById('btnOpenImportSiswa').addEventListener('click', openImportSiswaModal);
    document.getElementById('btnNewMapelModal').addEventListener('click', () => window.admEditMapel(''));
    document.getElementById('btnNewMenuModal').addEventListener('click', openNewMenuModal);

    document.getElementById('btnNewSemesterModal').addEventListener('click', () => {
      openModal('Buat Tahun Ajaran / Semester Baru', `
        <div class="grid-2">
          <div class="form-group"><label class="form-label">Tahun Ajaran</label><input id="fSmTahun" class="form-control" placeholder="2027/2028"></div>
          <div class="form-group"><label class="form-label">Semester</label><select id="fSmJenis" class="form-control"><option value="GANJIL">GANJIL</option><option value="GENAP">GENAP</option></select></div>
        </div>
        <div class="form-group"><label class="form-label">Status</label><select id="fSmStatus" class="form-control"><option value="AKTIF">AKTIF (Langsung Berjalan)</option><option value="ARSIP">ARSIP</option></select></div>
        <button id="btnSaveSmModal" class="btn btn-primary" style="width:100%">Simpan Semester</button>
      `);
      document.getElementById('btnSaveSmModal').addEventListener('click', async () => {
        const res = await window.callGasApi('saveSemesterAdmin', state.token, {
          Tahun_Ajaran: document.getElementById('fSmTahun').value,
          Semester: document.getElementById('fSmJenis').value,
          Status: document.getElementById('fSmStatus').value
        });
        toast(res.message, res.success ? 'success' : 'error');
        if (res.success) {
          closeModal();
          loadAdminMasters();
        }
      });
    });

    document.getElementById('btnNewGuruModal').addEventListener('click', () => window.admEditGuru(''));

    document.getElementById('btnSaveSchoolSettings').addEventListener('click', async () => {
      const payload = {};
      document.querySelectorAll('.sch-setting-inp').forEach(inp => {
        payload[inp.dataset.key] = inp.value;
      });
      const res = await window.callGasApi('saveAppSettingsAdmin', state.token, payload);
      toast(res.message, res.success ? 'success' : 'error');
    });
  });
})();
