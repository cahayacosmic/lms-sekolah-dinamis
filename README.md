# Platform Pembelajaran Dinamis & Virtual Lab Studio (Frontend Cloudflare + Backend Apps Script)

## Struktur Folder
- `gas-backend/06_Api_Gateway.gs` — Jembatan API JSON (`doPost` & `doGet`) untuk dipasang di Google Apps Script Anda.
- `index.html` & `js/student.js` — Portal Siswa (Dropdown Kelas & Nama Siswa, Menu Dinamis, Tugas/Ujian + Virtual Lab SDK, Rapor & Pengesahan PDF, Edit Profil Mandiri).
- `admin.html` & `js/admin.js` — Dashboard Super Admin & Guru (Multi-Guru, Multi-Semester + Kloning, Split-Screen Studio Lab Virtual + AI Generator, Penilaian Hibrida & AI, Rekap, Master Siswa).
- `js/config.js` — Konfigurasi URL Web App Google Apps Script.

## Langkah 1: Pasang API Gateway di Google Apps Script
1. Buka proyek Google Apps Script Anda (yang sudah berisi `01_Config_Setup.gs` s.d. `05_Grading_Report.gs`).
2. Tambahkan file Script baru bernama `06_Api_Gateway` dan tempel isi dari `gas-backend/06_Api_Gateway.gs`.
3. Klik **Deploy > Manage deployments > Edit > Version: New version > Deploy**, lalu salin **URL Web App** (`https://script.google.com/macros/s/.../exec`).

## Langkah 2: Konfigurasi Frontend Lokal & Push ke Repository GitHub Baru
1. Buka file `js/config.js`, ganti `TEMPEL_URL_WEB_APP_APPS_SCRIPT_DI_SINI` dengan URL Web App Anda.
2. Buat repository baru di GitHub (misal: `lms-sekolah-dinamis`), lalu jalankan di terminal pada folder ini:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: LMS Dinamis & Virtual Lab Studio"
   git branch -M main
   git remote add origin https://github.com/USERNAME_ANDA/lms-sekolah-dinamis.git
   git push -u origin main
   ```

## Langkah 3: Deploy ke Cloudflare Pages
1. Masuk ke **Cloudflare Dashboard > Workers & Pages > Create > Pages > Connect to Git**.
2. Pilih repository `lms-sekolah-dinamis`.
3. Pada bagian **Build settings**:
   - **Framework preset**: `None`
   - **Build command**: *(kosongkan)*
   - **Build output directory**: `/` *(atau biarkan default)*
4. Klik **Save and Deploy**. Portal Siswa aktif di `https://<nama-proyek>.pages.dev/` dan Dashboard Guru/Admin aktif di `https://<nama-proyek>.pages.dev/admin`.
