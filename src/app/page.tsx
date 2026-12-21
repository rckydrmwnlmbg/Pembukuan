'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  Check,
} from 'lucide-react';
import { PeriodEquation } from '@/components/domain/PeriodEquation';

export default function HomePage() {
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const faqs = [
    {
      q: 'Apakah sistem ini mengakses rekening atau internet banking saya?',
      a: 'Tidak. Kasdapur tidak pernah menyentuh akun bank Anda. Sistem tidak pernah meminta PIN, kata sandi internet banking, atau OTP transaksi. Sistem hanya memproses berkas bukti transfer (PDF atau JPG/PNG) yang Anda unggah secara sadar.',
    },
    {
      q: 'Bukti transfer dari bank mana saja yang dapat dibaca?',
      a: 'Sistem dapat membaca bukti transfer umum (PDF, JPG, PNG) dari berbagai bank di Indonesia seperti BNI, BRI, Mandiri, BCA, dan bank daerah. Seluruh hasil ekstraksi selalu berstatus draf dan wajib diperiksa maker sebelum disimpan.',
    },
    {
      q: 'Apa yang terjadi jika bukti transfer buram atau tidak terbaca?',
      a: 'Berkas masuk ke status "Perlu input manual". Sistem menganut prinsip gagal aman (fail-safe) dan dilarang keras menebak angka atau tanggal. Anda dapat mengetik langsung nominal dan referensi berdasarkan dokumen fisik.',
    },
    {
      q: 'Siapa yang dapat melihat pembukuan dan saldo dapur saya?',
      a: 'Hanya pengguna terotorisasi yang terdaftar di dapur tersebut. Isolasi ditegakkan langsung di mesin database PostgreSQL melalui Row Level Security (RLS). Pengguna di Dapur A tidak dapat membaca atau menulis data Dapur B.',
    },
    {
      q: 'Apakah berkas bukti transfer dikirim ke layanan pihak ketiga?',
      a: 'Ya, saat mode AI aktif, berkas bukti transfer dikirim ke penyedia model bahasa besar (LLM) hanya untuk mengekstraksi teks transaksi (tanggal, referensi, nominal, penerima). Hasil ekstraksi selalu diperiksa oleh manusia sebelum diposting ke buku kas.',
    },
    {
      q: 'Apakah saya tetap bisa mengunduh file Excel seperti pembukuan lama?',
      a: 'Ya. Anda dapat mengunduh buku kas kapan saja dalam format .xlsx dengan posisi kolom, lebar sel, dan rumus saldo yang persis sama dengan lembar kerja Excel Dapur Plombokan.',
    },
  ];

  const securitySpecs = [
    {
      title: 'Autentikasi dua langkah (AAL2)',
      detail:
        'Seluruh akun maker dan admin wajib mengaktifkan MFA via aplikasi autentikator (TOTP) untuk mengakses sistem.',
    },
    {
      title: 'Isolasi basis data (RLS)',
      detail:
        'Tabel dilindungi Row Level Security ketat. Pengguna Dapur A diblokir di tingkat database dari membaca data Dapur B.',
    },
    {
      title: 'Enkripsi rekening AES-256-GCM',
      detail:
        'Nomor rekening tersimpan terenkripsi. Antarmuka hanya menampilkan 4 digit terakhir untuk verifikasi.',
    },
    {
      title: 'Jejak audit append-only',
      detail:
        'Setiap aksi simpan, ubah, void, dan kunci periode dicatat permanen di audit_logs dan tidak dapat dihapus.',
    },
    {
      title: 'Kunci periode di database',
      detail:
        'Trigger database menolak seluruh mutasi pada periode yang telah dikunci, bahkan dari sesi administrator.',
    },
    {
      title: 'AI terkendali dan diperiksa manusia',
      detail:
        'Hasil AI selalu draf sampai dikonfirmasi maker. Mode manual tersedia tanpa panggilan jaringan keluar sama sekali.',
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)]">
      <header className="h-16 border-b border-[var(--line)] bg-[var(--surface)] px-4 sm:px-8 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <span className="text-base font-semibold tracking-tight text-[var(--accent)]">
            Kasdapur
          </span>
          <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[11px] bg-[var(--surface-muted)] text-[var(--ink-muted)] border border-[var(--line)]">
            Pembukuan kas dapur
          </span>
        </div>

        <nav className="flex items-center gap-4 sm:gap-6 text-xs text-[var(--ink-muted)]">
          <a href="#cara-kerja" className="hover:text-[var(--ink)] transition-colors hidden md:inline-flex items-center min-h-[44px]">
            Cara kerja
          </a>
          <a href="#keamanan" className="hover:text-[var(--ink)] transition-colors hidden md:inline-flex items-center min-h-[44px]">
            Keamanan
          </a>
          <a href="#tanya-jawab" className="hover:text-[var(--ink)] transition-colors hidden sm:inline-flex items-center min-h-[44px]">
            Tanya jawab
          </a>
          <Link
            href="/login"
            className="inline-flex min-h-[44px] sm:min-h-[36px] items-center justify-center rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--ink-on-accent)] hover:bg-[var(--accent-hover)] transition-colors"
          >
            Masuk
          </Link>
        </nav>
      </header>

      <main>
        <section className="px-4 sm:px-8 py-12 sm:py-20 max-w-6xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6 text-left">
              <h1 className="text-3xl sm:text-[44px] sm:leading-[52px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                Dari bukti transfer ke buku kas Excel, tanpa mengetik ulang.
              </h1>

              <p className="text-sm sm:text-base text-[var(--ink-muted)] leading-relaxed max-w-xl">
                Unggah bukti transfer (PDF atau JPG), periksa hasil bacaannya, lalu
                unduh buku kas dalam format Excel yang sama seperti biasa. Setiap
                dapur punya buku dan saldonya sendiri.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/login"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--ink-on-accent)] hover:bg-[var(--accent-hover)] transition-colors"
                >
                  Masuk
                </Link>
                <a
                  href="#cara-kerja"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-5 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors"
                >
                  Lihat cara kerja
                </a>
              </div>

              <p className="text-xs text-[var(--ink-muted)] pt-1">
                Tanpa kata sandi bank. Sistem hanya menerima file yang Anda unggah.
              </p>
            </div>

            <div className="lg:col-span-5 relative">
              <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4 overflow-hidden max-h-[460px]">
                <div className="flex items-center justify-between border-b border-[var(--line)] pb-2 mb-3">
                  <span className="text-xs font-semibold text-[var(--ink)]">
                    Dapur Cempaka (DPR-CMP)
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] bg-[var(--surface-muted)] text-[var(--ink-muted)] border border-[var(--line)]">
                    Data contoh
                  </span>
                </div>

                <div className="mb-3">
                  <PeriodEquation
                    kitchenId="10000000-0000-4000-8000-000000000001"
                    periodStatus="open"
                    openingBalance={115000000n}
                    totalIncoming={300000000n}
                    totalOutgoing={287450000n}
                    closingBalance={127550000n}
                    incomingCount={2}
                    outgoingCount={120}
                    variant="compact"
                  />
                </div>

                <div className="border border-[var(--line)] rounded-md overflow-hidden text-xs">
                  <div className="bg-[var(--surface-muted)] px-3 py-1.5 font-medium text-[var(--ink-muted)] border-b border-[var(--line)] flex justify-between text-[11px]">
                    <span>Deskripsi</span>
                    <span>Kredit</span>
                  </div>
                  <div className="divide-y divide-[var(--line)] bg-[var(--surface)] text-[12px]">
                    <div className="px-3 py-2 flex justify-between">
                      <span className="truncate pr-2">Perpindahan saldo Februari</span>
                      <span className="tabular-nums"></span>
                    </div>
                    <div className="px-3 py-2 flex justify-between">
                      <span className="truncate pr-2">Bahan sayur UD Pangan Segar</span>
                      <span className="font-semibold tabular-nums">Rp 3.450.000</span>
                    </div>
                    <div className="px-3 py-2 flex justify-between">
                      <span className="truncate pr-2">Biaya admin bank BRI</span>
                      <span className="tabular-nums">Rp 6.500</span>
                    </div>
                    <div className="px-3 py-2 flex justify-between text-[var(--ink-muted)]">
                      <span className="truncate pr-2">Honorarium relawan minggu ke-3</span>
                      <span className="tabular-nums">Rp 7.500.000</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="cara-kerja" className="border-t border-[var(--line)] bg-[var(--surface)] py-16 px-4 sm:px-8">
          <div className="max-w-5xl mx-auto space-y-8">
            <div className="text-left space-y-2">
              <h2 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
                Cara kerja tiga langkah
              </h2>
              <p className="text-xs text-[var(--ink-muted)] max-w-xl">
                Alur berurutan dari bukti transfer hingga berkas Excel buku kas per dapur.
              </p>
            </div>

            <ol className="divide-y divide-[var(--line)] border-y border-[var(--line)] text-left">
              <li className="py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 flex items-baseline gap-3">
                  <span className="text-[15px] leading-[22px] font-semibold tabular-nums text-[var(--accent)] shrink-0">
                    1.
                  </span>
                  <div className="space-y-1">
                    <h3 className="text-[15px] leading-[22px] font-semibold text-[var(--ink)]">
                      Unggah bukti transfer
                    </h3>
                    <p className="text-[13px] leading-[20px] text-[var(--ink-muted)]">
                      Tarik dan lepaskan hingga 20 berkas sekaligus (PDF, JPG, PNG). Sistem membersihkan metadata gambar dan membantu mengenali rekening pengirim.
                    </p>
                  </div>
                </div>
                <div className="lg:col-span-7 rounded-md border border-[var(--line)] bg-[var(--canvas)] divide-y divide-[var(--line)] text-xs">
                  <div className="px-3 py-2 flex items-center justify-between gap-3">
                    <span className="truncate font-medium text-[var(--ink)]">bukti-sayur-03-mar.pdf</span>
                    <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--ok-subtle)] text-[var(--ok)] shrink-0">
                      Siap direview
                    </span>
                  </div>
                  <div className="px-3 py-2 flex items-center justify-between gap-3">
                    <span className="truncate font-medium text-[var(--ink)]">nota-galon-04-mar.jpg</span>
                    <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--warn-subtle)] text-[var(--warn)] shrink-0">
                      Perlu input manual
                    </span>
                  </div>
                </div>
              </li>

              <li className="py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 flex items-baseline gap-3">
                  <span className="text-[15px] leading-[22px] font-semibold tabular-nums text-[var(--accent)] shrink-0">
                    2.
                  </span>
                  <div className="space-y-1">
                    <h3 className="text-[15px] leading-[22px] font-semibold text-[var(--ink)]">
                      Periksa dan simpan
                    </h3>
                    <p className="text-[13px] leading-[20px] text-[var(--ink-muted)]">
                      AI mengekstrak tanggal, referensi, dan nominal ke layar draf. Maker memeriksa setiap angka lalu mengonfirmasi dengan Ctrl+Enter.
                    </p>
                  </div>
                </div>
                <div className="lg:col-span-7 rounded-md border border-[var(--line)] bg-[var(--canvas)] p-3 text-xs space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div>
                      <div className="text-[11px] text-[var(--ink-muted)]">Tanggal</div>
                      <div className="font-medium tabular-nums text-[var(--ink)]">03 Mar 2026</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--ink-muted)]">Nominal</div>
                      <div className="font-semibold tabular-nums text-[var(--ink)]">Rp 3.450.000</div>
                    </div>
                    <div className="col-span-2 sm:col-span-1 border-l-2 border-[var(--warn)] pl-2">
                      <div className="text-[11px] text-[var(--warn)]">Keterangan draf</div>
                      <div className="truncate text-[var(--ink)]">Periksa nama penerima</div>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                    <span>Dapur tujuan: Dapur Cempaka</span>
                    <span className="font-medium text-[var(--ink)]">Simpan: Ctrl+Enter</span>
                  </div>
                </div>
              </li>

              <li className="py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 flex items-baseline gap-3">
                  <span className="text-[15px] leading-[22px] font-semibold tabular-nums text-[var(--accent)] shrink-0">
                    3.
                  </span>
                  <div className="space-y-1">
                    <h3 className="text-[15px] leading-[22px] font-semibold text-[var(--ink)]">
                      Unduh Excel persis
                    </h3>
                    <p className="text-[13px] leading-[20px] text-[var(--ink-muted)]">
                      Buku kas terisi dengan rumus saldo berantai. Unduh berkas .xlsx berformat sama seperti lembar kerja baku yayasan.
                    </p>
                  </div>
                </div>
                <div className="lg:col-span-7 rounded-md border border-[var(--line)] bg-[var(--canvas)] overflow-hidden text-xs">
                  <div className="grid grid-cols-12 bg-[var(--surface-muted)] px-3 py-1.5 border-b border-[var(--line)] text-[11px] font-medium text-[var(--ink-muted)]">
                    <span className="col-span-3">Tanggal</span>
                    <span className="col-span-5">Deskripsi</span>
                    <span className="col-span-4 text-right">Saldo</span>
                  </div>
                  <div className="grid grid-cols-12 px-3 py-2 border-b border-[var(--line)] bg-[var(--surface)]">
                    <span className="col-span-3 tabular-nums text-[var(--ink-muted)]">03 Mar 2026</span>
                    <span className="col-span-5 truncate pr-2">Bahan sayur UD Pangan Segar</span>
                    <span className="col-span-4 text-right tabular-nums">Rp 127.550.000</span>
                  </div>
                  <div className="grid grid-cols-12 px-3 py-2 bg-[var(--surface)] font-semibold">
                    <span className="col-span-8 text-[var(--ink)]">Sisa uang (data contoh)</span>
                    <span className="col-span-4 text-right tabular-nums text-[var(--ink)]">Rp 127.550.000</span>
                  </div>
                </div>
              </li>
            </ol>
          </div>
        </section>

        <section className="border-t border-[var(--line)] py-16 px-4 sm:px-8 max-w-5xl mx-auto">
          <div className="space-y-6 text-left">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
                Saldo tiap dapur dijaga terpisah
              </h2>
              <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                Setiap SPPG memiliki buku kas dan saldo berjalan independen. Tidak ada
                angka yang dicampur atau dijumlahkan lintas dapur. Strip persamaan
                menjadi cermin dari baris SISA UANG di Excel yang dapat Anda percaya.
              </p>
            </div>

            <PeriodEquation
              kitchenId="10000000-0000-4000-8000-000000000001"
              periodStatus="open"
              openingBalance={115000000n}
              totalIncoming={300000000n}
              totalOutgoing={287450000n}
              closingBalance={127550000n}
              incomingCount={2}
              outgoingCount={120}
              variant="full"
            />
          </div>
        </section>

        <section id="keamanan" className="border-t border-[var(--line)] bg-[var(--surface)] py-16 px-4 sm:px-8">
          <div className="max-w-5xl mx-auto space-y-8 text-left">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
                Keamanan yang benar-benar diterapkan
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-1">
                Daftar perlindungan nyata sesuai arsitektur sistem. Tanpa klaim kosong.
              </p>
            </div>

            <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-10 border-b border-[var(--line)] text-xs">
              {securitySpecs.map((item) => (
                <div key={item.title} className="border-t border-[var(--line)] py-5 space-y-1.5">
                  <dt className="text-[13px] leading-[20px] font-semibold text-[var(--ink)] flex items-center gap-2">
                    <Check className="w-4 h-4 text-[var(--ok)] shrink-0" aria-hidden="true" />
                    <span>{item.title}</span>
                  </dt>
                  <dd className="text-xs text-[var(--ink-muted)] leading-relaxed pl-6">
                    {item.detail}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="tanya-jawab" className="border-t border-[var(--line)] py-16 px-4 sm:px-8 max-w-4xl mx-auto">
          <div className="space-y-8 text-left">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
                Pertanyaan yang sering diajukan
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-1">
                Jawaban transparan untuk maker dan pengurus yayasan.
              </p>
            </div>

            <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
              {faqs.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={idx} className="py-1">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={`faq-panel-${idx}`}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full min-h-[44px] py-3 flex items-center justify-between gap-4 text-left text-xs font-semibold text-[var(--ink)] hover:text-[var(--accent)] transition-colors"
                    >
                      <span>{faq.q}</span>
                      <ChevronDown
                        aria-hidden="true"
                        className={`w-4 h-4 shrink-0 text-[var(--ink-muted)] transition-transform duration-150 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p
                        id={`faq-panel-${idx}`}
                        className="pb-4 text-xs text-[var(--ink-muted)] leading-relaxed"
                      >
                        {faq.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--line)] bg-[var(--surface)] py-10 px-4 sm:px-8 text-xs text-[var(--ink-muted)]">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div>
            <div className="font-semibold text-[var(--ink)]">Kasdapur</div>
            <div>Pembukuan otomatis bukti transfer ke buku kas Excel per dapur (SPPG).</div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="inline-flex min-h-[44px] sm:min-h-[36px] items-center justify-center rounded-md bg-[var(--accent)] px-4 font-semibold text-[var(--ink-on-accent)] hover:bg-[var(--accent-hover)] transition-colors"
            >
              Masuk ke aplikasi
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
