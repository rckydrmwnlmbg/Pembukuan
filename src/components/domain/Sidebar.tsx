'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BookOpen,
  UploadCloud,
  LayoutDashboard,
  Settings,
  Plus,
  ChevronDown,
  Trash2,
  Check,
  Menu,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import { AddKitchenModal } from '@/components/domain/AddKitchenModal';
import { LogoutButton } from '@/components/domain/LogoutButton';

export interface SidebarKitchenMeta {
  id: string;
  code: string;
  name: string;
  bankCode?: string;
  accountNoLast4?: string;
  periodLabel?: string;
}

interface SidebarProps {
  kitchens: readonly SidebarKitchenMeta[];
  userEmail?: string;
}

export function Sidebar({ kitchens, userEmail = 'Maker Keuangan' }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const match = pathname.match(/\/k\/([^/]+)/);
  const activeKitchenId = match ? match[1] : kitchens[0]?.id;
  const activeKitchen = kitchens.find((k) => k.id === activeKitchenId) || kitchens[0];

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const mobileToggleRef = useRef<HTMLButtonElement>(null);
  const dropdownTriggerRef = useRef<HTMLButtonElement>(null);
  const dropdownContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isDropdownOpen && !isMobileOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (isDropdownOpen) {
        setIsDropdownOpen(false);
        dropdownTriggerRef.current?.focus();
      } else if (isMobileOpen) {
        setIsMobileOpen(false);
        mobileToggleRef.current?.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isDropdownOpen, isMobileOpen]);

  useEffect(() => {
    if (!isDropdownOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownContainerRef.current &&
        !dropdownContainerRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isDropdownOpen]);

  const hasDemo = kitchens.some(
    (k) => k.code.startsWith('DS-') || k.id.startsWith('10000000-0000-4000-8000-'),
  );

  async function handleClearDemo() {
    if (!confirm('Apakah Anda yakin ingin menghapus data contoh? Ruang pembukuan akan dikosongkan untuk dapur Anda.')) {
      return;
    }
    setIsClearing(true);
    try {
      await fetch('/api/kitchens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear_demo' }),
      });
      setIsClearing(false);
      setIsDropdownOpen(false);
      router.refresh();
      setIsModalOpen(true);
    } catch {
      setIsClearing(false);
    }
  }

  const navItems = [
    {
      label: 'Buku kas',
      href: activeKitchen ? `/k/${activeKitchen.id}/ledger` : '/dashboard',
      icon: BookOpen,
      isActive: pathname.includes('/ledger'),
    },
    {
      label: 'Unggah bukti transfer',
      href: activeKitchen ? `/k/${activeKitchen.id}/review` : '/dashboard',
      icon: UploadCloud,
      isActive: pathname.includes('/review'),
    },
    {
      label: 'Ringkasan dapur',
      href: '/dashboard?view=summary',
      icon: LayoutDashboard,
      isActive: pathname === '/dashboard',
    },
    {
      label: 'Pengaturan dapur',
      href: activeKitchen ? `/k/${activeKitchen.id}/settings` : '/dashboard',
      icon: Settings,
      isActive: pathname.includes('/settings'),
    },
  ];

  const activeKitchenSubtitle = activeKitchen
    ? `${activeKitchen.code}, ${activeKitchen.bankCode || 'Bank'}`
    : 'Belum ada dapur';

  return (
    <>
      <header className="md:hidden sticky top-0 z-40 flex h-14 w-full shrink-0 items-center justify-between border-b border-[var(--line)] bg-[var(--surface)] px-3">
        <div className="flex items-center gap-2">
          <button
            ref={mobileToggleRef}
            type="button"
            onClick={() => setIsMobileOpen((prev) => !prev)}
            aria-label={isMobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={isMobileOpen}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
          >
            {isMobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent)] text-white">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="font-semibold text-sm tracking-tight text-[var(--ink)]">Kasdapur</span>
          </div>
        </div>

        {activeKitchen && (
          <span className="text-xs font-medium text-[var(--accent)] bg-[var(--accent-subtle)] px-2.5 py-1 rounded-[4px]">
            {activeKitchen.code}
          </span>
        )}
      </header>

      {isMobileOpen && (
        <div
          aria-hidden="true"
          onClick={() => setIsMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
        />
      )}

      <aside
        aria-label="Navigasi utama"
        className={`fixed inset-y-0 left-0 z-50 flex w-60 shrink-0 flex-col border-r border-[var(--line)] bg-[var(--surface)] transition-transform duration-200 ease-in-out md:static md:w-16 md:translate-x-0 xl:w-60 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-[var(--line)] px-4 md:justify-center md:px-0 xl:justify-start xl:px-4">
          <Link
            href="/dashboard"
            onClick={() => setIsMobileOpen(false)}
            aria-label="Kasdapur, ke ringkasan"
            title="Kasdapur"
            className="flex items-center gap-2.5 group rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-white group-hover:bg-[var(--accent-hover)] transition-colors">
              <FileSpreadsheet className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div className="flex flex-col text-left md:hidden xl:flex">
              <span className="text-sm font-semibold tracking-tight text-[var(--ink)] leading-tight">
                Kasdapur
              </span>
              <span className="text-[11px] text-[var(--ink-muted)] font-medium">
                Pembukuan buku kas
              </span>
            </div>
          </Link>
        </div>

        <div
          ref={dropdownContainerRef}
          className="p-3 md:p-2 xl:p-3 border-b border-[var(--line)] relative"
        >
          <div className="text-xs font-medium text-[var(--ink-muted)] px-1 mb-1.5 md:hidden xl:block">
            Dapur aktif
          </div>

          <button
            ref={dropdownTriggerRef}
            type="button"
            onClick={() => setIsDropdownOpen((prev) => !prev)}
            aria-expanded={isDropdownOpen}
            aria-haspopup="listbox"
            aria-label={
              activeKitchen
                ? `Pilih dapur aktif, saat ini ${activeKitchen.name}`
                : 'Pilih dapur aktif'
            }
            title={
              activeKitchen
                ? `${activeKitchen.name} (${activeKitchen.code})`
                : 'Pilih dapur'
            }
            className="flex w-full min-h-[44px] md:min-h-0 items-center justify-between md:justify-center xl:justify-between rounded-md border border-[var(--line-strong)] bg-[var(--surface-muted)] p-2 md:p-1.5 xl:p-2 text-left hover:border-[var(--accent-line)] hover:bg-[var(--surface)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
          >
            <div className="flex items-center gap-2 overflow-hidden">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--accent-subtle)] text-[var(--accent)] font-semibold text-xs">
                {activeKitchen ? activeKitchen.code.slice(0, 2) : 'DP'}
              </div>
              <div className="truncate md:hidden xl:block">
                <div className="text-xs font-semibold text-[var(--ink)] truncate">
                  {activeKitchen ? activeKitchen.name : 'Pilih dapur'}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)] truncate">
                  {activeKitchenSubtitle}
                </div>
              </div>
            </div>
            <ChevronDown
              className="h-4 w-4 shrink-0 text-[var(--ink-muted)] md:hidden xl:block"
              aria-hidden="true"
            />
          </button>

          {isDropdownOpen && (
            <div className="absolute left-3 right-3 md:left-2 md:right-auto md:w-60 xl:left-3 xl:right-3 xl:w-auto top-[78px] md:top-[56px] xl:top-[76px] z-50 rounded-lg border border-[var(--line)] bg-[var(--surface)] shadow-[0_8px_24px_rgba(27,36,48,0.10),0_0_0_1px_var(--line)] p-1.5 space-y-1">
              <div
                role="listbox"
                aria-label="Daftar dapur"
                className="max-h-48 overflow-y-auto space-y-0.5"
              >
                {kitchens.map((k) => {
                  const isSelected = activeKitchen?.id === k.id;
                  return (
                    <button
                      key={k.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        setIsDropdownOpen(false);
                        setIsMobileOpen(false);
                        router.push(`/k/${k.id}/ledger`);
                      }}
                      className={`flex w-full min-h-[44px] md:min-h-0 items-center justify-between rounded-md px-2.5 py-1.5 text-xs text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] ${
                        isSelected
                          ? 'bg-[var(--accent-subtle)] text-[var(--accent)] font-semibold'
                          : 'text-[var(--ink)] hover:bg-[var(--surface-muted)]'
                      }`}
                    >
                      <div className="truncate">
                        <div className="truncate font-medium">{k.name}</div>
                        <div className="text-[11px] text-[var(--ink-muted)]">{k.code}</div>
                      </div>
                      {isSelected && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-[var(--line)] pt-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsDropdownOpen(false);
                    setIsModalOpen(true);
                  }}
                  className="flex w-full min-h-[44px] md:min-h-0 items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-subtle)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tambah dapur baru</span>
                </button>

                {hasDemo && (
                  <button
                    type="button"
                    disabled={isClearing}
                    onClick={handleClearDemo}
                    className="flex w-full min-h-[44px] md:min-h-0 items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-subtle)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isClearing ? 'Membersihkan...' : 'Bersihkan dapur contoh'}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <nav className="flex-1 p-3 md:p-2 xl:p-3 space-y-1 overflow-y-auto">
          <div className="text-xs font-medium text-[var(--ink-muted)] px-2 mb-1.5 md:hidden xl:block">
            Navigasi
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setIsMobileOpen(false)}
                title={item.label}
                aria-label={item.label}
                aria-current={item.isActive ? 'page' : undefined}
                className={`relative flex items-center gap-2.5 md:justify-center md:px-0 xl:justify-start xl:px-3 rounded-md px-3 min-h-[44px] md:min-h-0 md:h-9 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] ${
                  item.isActive
                    ? 'bg-[var(--accent-subtle)] text-[var(--accent)] font-semibold before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:rounded-sm before:bg-[var(--accent)]'
                    : 'text-[var(--ink)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 ${
                    item.isActive ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'
                  }`}
                />
                <span className="md:hidden xl:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[var(--line)] p-3 md:p-2 xl:p-3 bg-[var(--surface-muted)]">
          <div className="flex items-center justify-between gap-2 md:flex-col md:items-center xl:flex-row xl:justify-between">
            <div className="flex items-center gap-2 overflow-hidden">
              <div
                title={userEmail}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--line)] text-xs font-semibold text-[var(--ink)]"
              >
                {userEmail.slice(0, 1).toUpperCase()}
              </div>
              <div className="truncate md:hidden xl:block">
                <div className="text-xs font-medium text-[var(--ink)] truncate">
                  {userEmail}
                </div>
                <div className="text-[11px] text-[var(--ok)] font-medium flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--ok)] inline-block" aria-hidden="true" />
                  Sesi terverifikasi
                </div>
              </div>
            </div>

            <LogoutButton />
          </div>
        </div>
      </aside>

      <AddKitchenModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </>
  );
}
