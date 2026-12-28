# Reading Tracker - Frontend

Aplikasi web pelacak aktivitas membaca pribadi yang membantu pengguna mencatat daftar buku, memantau progres halaman, menetapkan target baca tahunan, melihat statistik membaca, serta menulis ulasan dan rating untuk buku yang telah selesai dibaca.

> [!NOTE]
> **Status Proyek: Versi 1.0 (Terus Disempurnakan)**  
> Fitur inti v1 sudah selesai dan aktif digunakan. Refactor struktur komponen serta penyempurnaan antarmuka dapat terus dilakukan secara bertahap.

- **Live Demo:** [client-reading-tracker.vercel.app](https://client-reading-tracker.vercel.app)
- **Backend API:** [reading-tracker-api-8jpa.onrender.com](https://reading-tracker-api-8jpa.onrender.com)

---

## Fitur Utama

- **Sistem Autentikasi Lengkap:**
  - Registrasi dan login menggunakan username serta password.
  - Masuk dan daftar instan menggunakan **Google OAuth 2.0**.
  - Alur **Forgot Password** & **Reset Password** mandiri melalui tautan verifikasi email.
- **Pencarian & Manajemen Koleksi Buku:**
  - Pencarian buku secara langsung melalui **Open Library API** (judul, penulis, dan sampul otomatis) lengkap dengan *empty state* saat judul tidak ditemukan.
  - Modal konfirmasi sebelum menambahkan buku baru (`startPage` & `endPage`) serta modal konfirmasi sebelum menghapus buku.
  - Pembaruan progres halaman yang ringkas (`Enter` atau klik di luar input) dan tombol cepat **Selesai**, dengan validasi rentang halaman.
  - **Modal Detail Buku (`GET /books/:id`):** menampilkan sampul, progres, tanggal mulai & selesai, aksi hapus, serta form **rating bintang (1–5) dan ulasan pribadi** (maks. 2000 karakter) untuk buku yang sudah tamat—dengan dukungan tombol `Esc` dan *scroll lock*.
- **Filter, Pencarian Koleksi, Urutan, & Pagination Server-Side:**
  - Filter koleksi berdasarkan status (*Semua*, *Belum Dibaca*, *Sedang Dibaca*, dan *Selesai*).
  - Pencarian judul/penulis di koleksi sendiri dengan *debounce* 400 ms.
  - Pengurutan fleksibel berdasarkan terbaru ditambah, judul, penulis, halaman saat ini, rating, tanggal mulai, atau tanggal selesai (`asc`/`desc`).
  - Pilihan jumlah item per halaman (`6`, `12`, `20`, `50`) dengan navigasi halaman yang membaca metadata dari 6 header pagination (`X-Total-Count`, `X-Page`, `X-Limit`, `X-Total-Pages`, `X-Has-Prev-Page`, `X-Has-Next-Page`).
- **Statistik Membaca, Target Tahunan, & Ekspor Data:**
  - Kartu ringkasan *real-time*: total buku, buku tamat, total halaman dibaca, dan rata-rata rating (dengan tooltip jumlah buku yang sudah dinilai).
  - Target baca tahunan (`1–1000` buku) yang dapat diatur, diubah, atau dihapus langsung dari Dashboard.
  - Grafik batang jumlah buku tamat per bulan (UTC) dengan navigasi lintas tahun (`2000–2100`).
  - **Export CSV** untuk mengunduh seluruh koleksi buku dengan nama file otomatis dari header `Content-Disposition` server.
- **Antarmuka Adaptif (Light & Dark Mode) & Umpan Balik UI:**
  - Palet warna adaptif terang/gelap yang tersimpan di `localStorage`, dilengkapi `color-scheme` agar kontrol bawaan browser (dropdown, scrollbar, input angka) ikut menyesuaikan tema.
  - Tata letak responsif untuk desktop hingga layar HP sempit (grid statistik 2×2, kartu & modal ramah sentuhan).
  - *Skeleton loading* saat memuat data awal dan *toast notification* untuk status aksi (sukses, error, info).

---

## Teknologi yang Digunakan

- **Framework & Build Tool:** React, Vite
- **Routing:** React Router DOM
- **HTTP Client:** Axios
- **Autentikasi:** `@react-oauth/google`
- **Ikon:** `lucide-react`
- **Styling:** Vanilla CSS dengan CSS Custom Properties (Variables)
- **Deployment:** Vercel (dilengkapi konfigurasi SPA *rewrite* via `vercel.json`)

---

## Struktur Proyek

```text
├── public/
├── src/
│   ├── components/
│   │   ├── Auth.css             # Gaya terpadu untuk halaman autentikasi
│   │   ├── Dashboard.css        # Gaya dashboard, modal detail, responsif, & dark mode
│   │   ├── Dashboard.jsx        # Dashboard utama (statistik, target tahunan, koleksi, modal detail)
│   │   ├── ForgotPassword.jsx   # Formulir permintaan tautan reset password
│   │   ├── Login.jsx            # Halaman masuk (Manual & Google OAuth)
│   │   ├── Register.jsx         # Halaman pendaftaran (Manual & Google OAuth)
│   │   └── ResetPassword.jsx    # Halaman pembuatan password baru via token
│   ├── App.jsx                  # Konfigurasi rute & GoogleOAuthProvider
│   ├── index.css                # Definisi tema warna global (Light & Dark)
│   └── main.jsx                 # Entry point aplikasi React
├── index.html
├── package.json
└── vercel.json                  # Aturan rewrite SPA untuk Vercel
```

---

## Menjalankan Proyek di Lokal

1. **Clone repositori ini:**
   ```bash
   git clone [https://github.com/fadilahfdn/client-reading-tracker](https://github.com/fadilahfdn/client-reading-tracker)
   cd client-reading-tracker
   ```

2. **Instal dependensi:**
   ```bash
   npm install
   ```

3. **Konfigurasi variabel lingkungan:**
   Buat file `.env` di folder akar proyek dan isi variabel berikut:
   ```env
   VITE_API_URL=http://localhost:5000
   VITE_GOOGLE_CLIENT_ID=your_google_oauth_client_id.apps.googleusercontent.com
   ```
   *(Jika `VITE_API_URL` tidak diisi, aplikasi akan menggunakan URL backend produksi sebagai fallback.)*

4. **Jalankan server pengembangan:**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:5173` pada browser Anda.

5. **Build & pratinjau produksi (opsional):**
   ```bash
   npm run build
   npm run preview
   ```