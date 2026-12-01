# Dokumentasi Sistem Telemetri & Feedback — Bashirah

Dokumen ini menjelaskan **alasan & tujuan**, **alur kerja di aplikasi**, **arsitektur keamanan 2 lapis**, **peta kecocokan variabel**, serta **panduan pengaturan langkah demi langkah** untuk sistem telemetri anonim dan penampung masukan pengguna (*Bug*, *Saran Fitur*, dan *Pesan*) pada aplikasi **Bashirah**.

> **Catatan:** Panduan ini ditujukan bagi **pemilik/pengelola hosting** aplikasi. Pengguna akhir aplikasi tidak perlu mengatur apa pun. Seluruh nilai rahasia (*secret* & URL webhook) disimpan di panel server/cloud, **tidak pernah** dimasukkan ke dalam kode aplikasi (`index.html`, `src/`) maupun repositori GitHub.

---

## 1. Alasan & Tujuan Adanya Telemetri

Karena **Bashirah** berjalan secara *100% offline-first* (seluruh data bacaan, tadabbur, dan bookmark disimpan lokal di browser/IndexedDB tanpa akun/login server), pengembang tidak memiliki visibilitas dasar mengenai penggunaan aktif maupun kendala di lapangan. Sistem ini dibuat dengan 3 tujuan utama:

1. **Mengukur Pemakaian Aktif Secara Wajar (`Masa Aktif`)**
   Mengetahui jumlah perangkat yang benar-benar aktif menggunakan aplikasi melalui **metode ping maksimal 1× per hari per perangkat**, lalu diakumulasikan menjadi jumlah hari aktif unik (`active_days`), tanpa melacak aktivitas setiap klik.
2. **Mengetahui Ragam Perangkat Pengguna (`Merk & Tipe`)**
   Mencatat merk, tipe perangkat, sistem operasi, dan mode tampilan (*PWA terpasang* vs *Browser*) agar pengujian kompatibilitas layar dan performa fokus pada perangkat yang paling sering dipakai pengguna.
3. **Saluran Laporan Bug & Saran Fitur Langsung di Aplikasi**
   Memudahkan pengguna mengirim laporan bug, saran fitur, atau pesan langsung dari menu **Tentang > Kirim Pesan** (disertai info tipe perangkat & versi aplikasi otomatis), tanpa harus membuat akun GitHub.

### Prinsip Privasi (*Privacy-by-Design*)
- **Tanpa Data Pribadi & Lokasi:** Telemetri **tidak** mengumpulkan nama pengguna, kota, alamat, koordinat GPS, ayat favorit, catatan tadabbur, maupun API Key AI pengguna.
- **ID Perangkat Acak:** Identitas perangkat memakai UUID acak (`bashirah_device_id`) yang dibuat lokal di browser, bukan nomor seri/IMEI atau identitas akun.
- **100% Opsional & Resilien:** Jika backend belum dikonfigurasi, diblokir ekstensi, atau perangkat sedang offline, seluruh fitur Bashirah tetap berjalan normal.

---

## 2. Alur Kerja Telemetri & Feedback dari Browser ke Google Sheets

### A. Kapan Aplikasi Mengirim Data?
1. **Ping Harian Masa Aktif (`action: "ping"`):**
   - Otomatis dijalankan saat aplikasi pertama dibuka (`DOMContentLoaded`), saat perangkat kembali online (`online`), saat pengguna membuka kembali tab/PWA dari latar belakang (`visibilitychange`), dan setelah berhasil mengirim feedback (jika hari itu belum ter-ping).
   - Browser menyimpan tanggal ping sukses terakhir pada `localStorage` (`bashirah_telemetry_last_ping_date`).
   - Jika tanggal hari ini sudah tercatat di `localStorage`, **aplikasi tidak mengirim ping lagi di hari yang sama** (hemat kuota & baterai). Saat dibuka di tanggal berikutnya, aplikasi mengirim ping baru dan Google Apps Script menambah `active_days` sebesar **`+1`**.
   - Jika pengguna membersihkan cache/data situs atau membuka lewat mode **Incognito/Private**, `bashirah_device_id` baru akan dibuat sehingga tercatat sebagai perangkat baru.
2. **Laporan Bug / Saran Fitur / Pesan (`action: "feedback"`):**
   - Hanya dikirim ketika pengguna menekan tombol **Kirim Saran & Laporan Bug** di tab Pesan pada halaman Tentang.
   - Jika terjadi kegagalan, toast pemberitahuan akan memberi tahu pengguna untuk memudahkan pelacakan.

### B. Arsitektur Keamanan Berlapis

#### Mode A — Arsitektur 2 Lapis (Disarankan: Cloudflare Pages + Cloudflare Worker + GAS)

```text
[Browser Pengguna]
       │  POST /api/register  (hanya mengirim action, device_id, device_type, dll.)
       ▼
[Cloudflare Pages Function: functions/api/register.js]
       │  - Validasi Origin & batas payload (maks. 16 KB)
       │  - Membaca TELEMETRY_WORKER_URL (encrypted server env)
       │  - Menyuntikkan header rahasia X-Worker-Secret (TELEMETRY_WORKER_SECRET)
       ▼
[Cloudflare Worker: workers/telemetry-worker.js]
       │  - Mencocokkan X-Worker-Secret dengan WORKER_SHARED_SECRET
       │  - Menyembunyikan GAS_WEBHOOK_URL & menyisipkan GAS_SHARED_SECRET
       ▼
[Google Apps Script Web App: doPost(e)]
       │  - Mencocokkan secret dengan GAS_SHARED_SECRET (Script Properties)
       │  - LockService + sanitasi formula spreadsheet
       ▼
[Google Sheets]
   ├── Tab "Users"     -> Akumulasi masa aktif perangkat (ping harian)
   └── Tab "Feedback"  -> Laporan Bug, Saran Fitur, serta Pesan pengguna
```

**Mengapa Mode A paling aman?**
- Di browser (`DevTools → Network`), pihak ketiga hanya melihat `/api/register` pada domain Anda sendiri. **URL Worker maupun URL GAS tidak terlihat sama sekali di browser.**
- Dengan mengaktifkan `REQUIRE_WORKER_SECRET = "true"`, Worker menolak siapa pun yang mencoba memanggil URL Worker secara langsung tanpa melewati Cloudflare Pages.
- Dengan mengaktifkan `GAS_SHARED_SECRET`, Google Apps Script menolak siapa pun yang mencoba menembak URL `/exec` secara langsung tanpa melewati Worker.

---

## 3. Peta Variabel & Pasangannya Antar Layanan (Wajib Cocok!)

Kesalahan yang paling sering terjadi saat setup adalah **nama variabel tertukar** atau **nilai pasangan di dua layanan berbeda**. Gunakan tabel ini sebagai acuan utama:

| Tempat Pengaturan | Nama Variabel | Tipe | Isi / Nilai | Pasangannya |
| :--- | :--- | :--- | :--- | :--- |
| **GAS** (*Script Properties*) | `GAS_SHARED_SECRET` | Text | String acak rahasia #1 *(buat sendiri)* | Harus sama persis dengan `GAS_SHARED_SECRET` di **Worker** |
| **Cloudflare Worker** | `GAS_WEBHOOK_URL` | **Secret** | URL `/exec` dari Web App GAS | Alamat Web App GAS Anda |
| **Cloudflare Worker** | `GAS_SHARED_SECRET` | **Secret** | String acak rahasia #1 | Sama persis dengan di **GAS** |
| **Cloudflare Worker** | `WORKER_SHARED_SECRET` | **Secret** | String acak rahasia #2 *(berbeda dari #1)* | Sama persis dengan `TELEMETRY_WORKER_SECRET` di **Pages** |
| **Cloudflare Worker** | `REQUIRE_WORKER_SECRET` | **Text** | `true` *(Mode A)* atau `false` *(Mode B)* | — |
| **Cloudflare Worker** | `ALLOWED_ORIGINS` | **Text** | Domain aplikasi, mis. `https://domain-anda.com` | — |
| **Cloudflare Pages** *(Production)* | `TELEMETRY_WORKER_URL` | **Encrypt** | URL Worker (`https://...workers.dev`) | URL Cloudflare Worker Anda |
| **Cloudflare Pages** *(Production)* | `TELEMETRY_WORKER_SECRET` | **Encrypt** | String acak rahasia #2 | Sama persis dengan `WORKER_SHARED_SECRET` di **Worker** |

> **Cara membuat string acak untuk secret** *(jangan pernah ditaruh di kode aplikasi)*:
> - Terminal Linux/macOS/Git Bash: `openssl rand -hex 24`
> - Windows PowerShell: `-join ((1..24) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) })`
> - Console Browser (`F12 → Console`): `Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('')`

---

## 4. Skema Kolom Google Sheets

### Tab `Users` (`action: "ping"`)
| Kolom | Header | Keterangan |
| :---: | :--- | :--- |
| **A** | `first_seen` | Timestamp ISO pertama kali perangkat tercatat |
| **B** | `last_ping` | Timestamp ISO ping terakhir |
| **C** | `last_ping_date` | Tanggal lokal terakhir (`YYYY-MM-DD`, diformat teks `@`) untuk deduplikasi harian |
| **D** | `device_id` | UUID unik perangkat (`bashirah_device_id`) |
| **E** | `device_type` | Merk, tipe perangkat, OS & mode aplikasi |
| **F** | `active_days` | Akumulasi jumlah hari unik aplikasi dibuka (`+1` hanya saat tanggal berbeda) |
| **G** | `total_pings` | Total seluruh ping harian yang tercatat |
| **H** | `app_version` | Versi aplikasi saat ping dikirim (mis. `1.1.0`) |

### Tab `Feedback` (`action: "feedback"`) — *Otomatis dibuat oleh script*
| Kolom | Header | Keterangan |
| :---: | :--- | :--- |
| **A** | `timestamp` | Timestamp ISO saat laporan dikirim |
| **B** | `device_id` | UUID unik perangkat pengirim |
| **C** | `device_type` | Merk, tipe perangkat, OS & mode aplikasi |
| **D** | `kategori` | `suggestion`, `bug`, atau `other` |
| **E** | `pesan` | Isi laporan / saran / pesan (maks. 1500 karakter) |
| **F** | `kontak` | Kontak balik opsional |
| **G** | `app_version` | Versi aplikasi saat laporan dikirim |
| **H** | `status` | Diisi otomatis `'Baru'` |

---

## 5. Panduan Setting Langkah demi Langkah

### Tahap 1 — Siapkan Google Sheets & Google Apps Script (GAS)
1. Buka [Google Sheets](https://sheets.google.com), buat **Spreadsheet baru** (misal `Bashirah Telemetry & Feedback`), lalu ubah nama tab pertama menjadi **`Users`**.
2. Klik **Extensions (Ekstensi) → Apps Script**, hapus kode bawaan, lalu tempel kode berikut:

```javascript
function ensureHeaders_(sheet, headers) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
    return;
  }
  var firstRow = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
  var hasHeader =
    String(firstRow[0]).trim() === headers[0] &&
    String(firstRow[1]).trim() === headers[1];
  if (!hasHeader) {
    sheet.insertRowBefore(1);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
}

function safeText_(val) {
  var s = String(val == null ? '' : val);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function formatDateCell_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  return String(val || '').trim().slice(0, 10);
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    var data = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    var expectedSecret = String(PropertiesService.getScriptProperties().getProperty('GAS_SHARED_SECRET') || '').trim();
    if (expectedSecret && String(data.secret || '').trim() !== expectedSecret) {
      return jsonOut_({ status: 'error', message: 'unauthorized' });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var nowIso = new Date().toISOString();
    var todayWib = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
    var action = String(data.action || 'ping').toLowerCase();
    var deviceId = String(data.device_id || '').trim();
    var deviceType = String(data.device_type || 'Perangkat Tidak Dikenal').trim();
    var appVersion = String(data.app_version || '').trim();

    if (action === 'feedback') {
      var fbSheet = ss.getSheetByName('Feedback') || ss.insertSheet('Feedback');
      var fbHeaders = [
        'timestamp',
        'device_id',
        'device_type',
        'kategori',
        'pesan',
        'kontak',
        'app_version',
        'status'
      ];
      ensureHeaders_(fbSheet, fbHeaders);

      var category = String(data.category || 'other').trim();
      var message = String(data.message || '').trim();
      var contact = String(data.contact || '').trim();
      if (!message) {
        return jsonOut_({ status: 'error', message: 'empty_message' });
      }

      fbSheet.appendRow([
        nowIso,
        safeText_(deviceId),
        safeText_(deviceType),
        safeText_(category),
        safeText_(message),
        safeText_(contact),
        safeText_(appVersion),
        'Baru'
      ]);
      return jsonOut_({ status: 'success', action: 'feedback' });
    }

    var userSheet = ss.getSheetByName('Users') || ss.getSheetByName('users') || ss.insertSheet('Users');
    var userHeaders = [
      'first_seen',
      'last_ping',
      'last_ping_date',
      'device_id',
      'device_type',
      'active_days',
      'total_pings',
      'app_version'
    ];
    ensureHeaders_(userSheet, userHeaders);

    var pingDate = /^\d{4}-\d{2}-\d{2}$/.test(String(data.local_date || ''))
      ? String(data.local_date)
      : todayWib;

    var values = userSheet.getDataRange().getValues();
    var rowIndex = -1;
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][3] || '').trim() === deviceId && deviceId !== '') {
        rowIndex = i + 1;
        break;
      }
    }

    if (rowIndex > 0) {
      var prevDate = formatDateCell_(values[rowIndex - 1][2]);
      var prevDays = Number(values[rowIndex - 1][5] || 0) || 0;
      var prevPings = Number(values[rowIndex - 1][6] || 0) || 0;
      var nextDays = prevDate !== pingDate ? prevDays + 1 : Math.max(1, prevDays);
      var nextPings = prevPings + 1;

      userSheet.getRange(rowIndex, 2).setValue(nowIso);
      userSheet.getRange(rowIndex, 3).setNumberFormat('@').setValue(pingDate);
      if (deviceType && deviceType !== 'Perangkat Tidak Dikenal') {
        userSheet.getRange(rowIndex, 5).setValue(safeText_(deviceType));
      }
      userSheet.getRange(rowIndex, 6).setValue(nextDays);
      userSheet.getRange(rowIndex, 7).setValue(nextPings);
      if (appVersion) {
        userSheet.getRange(rowIndex, 8).setValue(safeText_(appVersion));
      }

      return jsonOut_({ status: 'success', action: 'ping', active_days: nextDays });
    }

    userSheet.appendRow([
      nowIso,
      nowIso,
      pingDate,
      safeText_(deviceId),
      safeText_(deviceType),
      1,
      1,
      safeText_(appVersion)
    ]);
    userSheet.getRange(userSheet.getLastRow(), 3).setNumberFormat('@');

    return jsonOut_({ status: 'success', action: 'ping', active_days: 1 });
  } catch (err) {
    return jsonOut_({ status: 'error', message: err.toString() });
  } finally {
    lock.releaseLock();
  }
}
```

3. Klik **Save (Simpan)**.
4. Buka **Project Settings (ikon roda gigi)** → **Script Properties** → tambahkan **`GAS_SHARED_SECRET`** berisi string acak rahasia #1.
5. Klik **Deploy → New deployment**:
   - **Type:** `Web app`
   - **Execute as:** `Me (akun Google Anda)`
   - **Who has access:** `Anyone (Siapa saja)`
6. Klik **Deploy → Authorize access**, lalu salin **Web app URL** berakhiran **`/exec`**.

---

### Tahap 2 — Deploy Cloudflare Worker Proxy (`workers/telemetry-worker.js`)
1. Buat Cloudflare Worker baru (misal `bashirah-telemetry-proxy`).
2. Tempel kode dari `workers/telemetry-worker.js`.
3. Tambahkan environment secrets:
   - `GAS_WEBHOOK_URL` -> URL `/exec` GAS
   - `GAS_SHARED_SECRET` -> String acak #1
   - `WORKER_SHARED_SECRET` -> String acak #2
   - `REQUIRE_WORKER_SECRET` -> `true`
   - `ALLOWED_ORIGINS` -> `https://domain-anda.com`

---

### Tahap 3 — Hubungkan ke Cloudflare Pages (untuk Web/PWA)
1. Buka **Cloudflare Pages → Project Anda → Settings → Environment variables** pada **Production**.
2. Tambahkan variabel terenkripsi (*Encrypt*):
   - **`TELEMETRY_WORKER_URL`**: URL Worker Anda (`https://...workers.dev`)
   - **`TELEMETRY_WORKER_SECRET`**: String acak #2 (`WORKER_SHARED_SECRET`)
3. Klik **Retry deployment** pada tab Deployments.

---

### Tahap 4 — Konfigurasi untuk Versi Native (Android APK & Desktop Electron/Tauri)
Karena aplikasi **Native** (APK Android berjalan di `https://localhost`, Electron di `file://`, dan Tauri di `tauri://localhost`) **tidak berjalan di domain Cloudflare Pages**, pemanggilan relatif `/api/register` akan mengarah ke perangkat lokal pengguna (bukan server Anda).

Agar versi Native tetap memakai jalur aman **2 Lapis (Pages Function → Worker → GAS)** tanpa menyimpan secret di APK/Desktop:
1. `functions/api/register.js` sudah dilengkapi header **CORS preflight (`OPTIONS`)** yang secara otomatis mengizinkan origin bawaan native (`https://localhost`, `capacitor://localhost`, `tauri://localhost`, `http://tauri.localhost`, `file://`, `null`).
2. Saat mem-build versi Native melalui **GitHub Actions** (`.github/workflows/build-release.yml`), tambahkan Variable/Secret di repositori GitHub (**Settings → Secrets and variables → Actions**):
   - **`VITE_TELEMETRY_ENDPOINT`** = `https://domain-pages-anda.com/api/register` *(URL lengkap endpoint Pages Function Anda)*
3. Jika mem-build secara lokal dari laptop:
   ```bash
   VITE_TELEMETRY_ENDPOINT="https://domain-pages-anda.com/api/register" npm run build:android
   ```
   *(Dengan cara ini, APK & Desktop mengirim ke `https://domain-pages-anda.com/api/register`, lalu Pages menyuntikkan `X-Worker-Secret` ke Worker, sehingga seluruh secret Worker & GAS tetap 100% tersembunyi.)*

---

## 6. Verifikasi & Pemecahan Masalah

### Uji Diagnostik Server (`?deep=1`)
Buka URL berikut di browser:
```text
https://domain-anda.com/api/register?deep=1
```
Respons yang sehat:
```json
{
  "ok": true,
  "configured": true,
  "via": "worker",
  "hasPagesWorkerSecret": true,
  "workerStatus": 200,
  "workerConfigured": true,
  "workerRequireSecret": true,
  "workerHasSecret": true,
  "workerHasGasSecret": true
}
```

### Daftar Error Umum & Solusinya
| Gejala / Kode Error | Penyebab | Solusi |
| :--- | :--- | :--- |
| `?deep=1` masih menunjukkan `"via": "gas"` | `TELEMETRY_WORKER_URL` belum diset di Pages Production atau belum *Retry deployment* | Periksa variabel di Pages, lalu klik **Retry deployment**. |
| `403 unauthorized_worker_caller` | `WORKER_SHARED_SECRET` (Worker) tidak sama dengan `TELEMETRY_WORKER_SECRET` (Pages) | Samakan persis kedua secret tersebut. |
| `502 unauthorized` | `GAS_SHARED_SECRET` di Worker berbeda dengan *Script Properties* di GAS | Samakan nilai `GAS_SHARED_SECRET`. |
| `telemetry_endpoint_not_configured` pada APK/Desktop | Versi native di-build tanpa mengisi `VITE_TELEMETRY_ENDPOINT` | Isi `VITE_TELEMETRY_ENDPOINT=https://domain-anda.com/api/register` di GitHub Actions Variables/Secrets atau `.env` sebelum build APK/Desktop. |
| `502 gas_auth_required_or_html_response` | URL GAS masih `/dev`, atau deployment GAS belum diset *Who has access: Anyone* | Pastikan URL berakhiran `/exec` dan akses diset *Anyone*, lalu deploy versi baru. |
| `403 origin_not_allowed` | Origin domain frontend belum terdaftar atau fungsi `register.js` belum diperbarui | Pastikan `functions/api/register.js` terbaru sudah ter-deploy di Cloudflare Pages. |

