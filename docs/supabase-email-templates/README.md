# Panduan Template Email & Branding Kasdapur

Template di folder ini menggantikan email bawaan Supabase agar undangan, konfirmasi email, dan reset kata sandi tampil sepenuhnya atas nama **Kasdapur** dalam Bahasa Indonesia, serta menggunakan tautan `token_hash` yang langsung ditangani oleh route `/auth/callback`.

## 1. Pasang Template Email di Supabase Dashboard

Buka **Supabase Dashboard -> Authentication -> Email Templates**, lalu perbarui tiga template berikut:

| Template | Subject | File HTML |
|---|---|---|
| **Invite user** | `Undangan Akses Akun Kasdapur` | `invite-user.html` |
| **Confirm signup** | `Konfirmasi Alamat Email Kasdapur` | `confirm-signup.html` |
| **Reset password** | `Atur Ulang Kata Sandi Kasdapur` | `reset-password.html` |

Salin seluruh isi file `.html` ke kolom **Message (HTML)** pada masing-masing template, lalu klik **Save**.

Catatan:
- Template `invite-user.html` menampilkan peran pengguna otomatis (`Admin (Penuh)`, `Maker (Operasional)`, dll.) dari `{{ .Data.role_label }}` yang dikirim backend saat menambahkan anggota dapur.
- Tautan menggunakan `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=...` sehingga sesi langsung diverifikasi di server Kasdapur tanpa bergantung pada hash fragment browser.

## 2. Konfigurasi Site URL, Redirect URLs, dan Vercel

1. Di **Supabase Dashboard -> Authentication -> URL Configuration**:
   - **Site URL**: isi domain produksi Kasdapur, misalnya `https://kasdapur.domain-anda.com` (atau URL produksi Vercel Anda).
   - **Redirect URLs**: tambahkan pola `https://<domain-produksi-anda>/auth/callback*` (dan `http://localhost:3000/auth/callback*` untuk pengujian lokal).
2. Di **Vercel -> Project Settings -> Environment Variables**:
   - Pastikan `NEXT_PUBLIC_APP_URL` diisi sama persis dengan domain produksi (tanpa garis miring di akhir), misalnya `https://kasdapur.domain-anda.com`.
   - Pastikan `SUPABASE_SERVICE_ROLE_KEY` terpasang agar fitur undangan email otomatis dari halaman Pengaturan Dapur dapat berjalan.

## 3. Pasang Custom SMTP agar Pengirim Tertulis "Kasdapur"

Secara bawaan, header pengirim (`From`) masih memakai `Supabase Auth <noreply@mail.app.supabase.io>` dan dibatasi sekitar 2 sampai 4 email per jam. Untuk menampilkan nama dan alamat pengirim milik sendiri:

1. Siapkan layanan SMTP (misalnya Resend, Brevo, atau SMTP domain yayasan Anda) dan verifikasi domain pengirim.
2. Buka **Supabase Dashboard -> Project Settings -> Authentication -> SMTP Settings**, aktifkan **Enable Custom SMTP**.
3. Isi detail berikut:
   - **Sender Name**: `Kasdapur`
   - **Sender Email**: `noreply@domain-anda.com`
   - **Host**, **Port**, **Username**, **Password**: sesuai kredensial dari penyedia SMTP Anda.
4. Simpan pengaturan, lalu uji dengan mengirim satu undangan ke email uji dari menu **Pengaturan Dapur -> Pengelola & Pengawas Dapur**.
