import type { Role } from '@/types/domain';

export interface RoleOption {
  value: Role;
  label: string;
}

export const ROLE_OPTIONS: readonly RoleOption[] = [
  { value: 'admin', label: 'Admin (Penuh)' },
  { value: 'maker', label: 'Maker (Operasional)' },
  { value: 'approver', label: 'Pengawas (Approver)' },
  { value: 'viewer', label: 'Viewer (Baca Saja)' },
] as const;

export function getRoleLabel(role: Role): string {
  return ROLE_OPTIONS.find((opt) => opt.value === role)?.label ?? role;
}
