import type { ClientProfile } from './case-model';

export type ClientStatus = 'Onboarding' | 'Active (KYC requires update)' | 'Active' | 'Inactive' | 'Archived' | 'Blocked';
export type CheckStatus = 'No match' | 'Pending' | 'Match' | 'Failed';
export interface Activity { code: string; share: number; name: string; primary?: boolean; }

const dateFormatter = new Intl.DateTimeFormat('en-GB', {day:'2-digit', month:'short', year:'numeric', timeZone:'UTC'});

export function profileDate(iso: string | undefined, now: number) {
  if (!iso) return {};
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return {};
  const today = new Date(now);
  const year = today.getFullYear();
  const month = today.getMonth();
  const anniversary = Math.min(date.getUTCDate(), new Date(year, month + 1, 0).getDate());
  const months = (year - date.getUTCFullYear()) * 12 + month - date.getUTCMonth() - Number(today.getDate() < anniversary);
  const parts = [Math.floor(months / 12), months % 12].map((n, i) =>
    n > 0 ? n + ' ' + (i ? 'month' : 'year') + (n === 1 ? '' : 's') : '');
  const age = months > 0 ? parts.filter(Boolean).join(', ') + ' ago' : months === 0 ? 'Less than a month ago' : '';
  return {value: dateFormatter.format(date), age};
}

interface Field {
  label: string;
  value?: string;
  age?: string;
  copy?: boolean;
  activities?: Activity[];
  verified?: boolean;
  website?: boolean;
}

export function profileSections(profile: ClientProfile, now: number): {title: string; fields: Field[]}[] {
  const p = profile.details;
  return [
    {title: 'Main info', fields: [
      {label: 'Legal name', value: p?.legalName},
      {label: 'Trade name', value: p && profile.company},
      {label: 'Company type', value: p && 'Persona Moral'},
      {label: 'Legal form', value: p?.legalForm},
      {label: 'Economic Activities', activities: p?.activities},
      {label: 'Date of incorporation', ...profileDate(p?.incorporated, now)},
      {label: 'Registration city', value: p?.city},
      {label: 'Registration number', value: p?.registration, copy: true},
      {label: 'RFC', value: p?.rfc, copy: true},
      {label: 'Number of employees', value: p?.employees},
    ]},
    {title: 'Plata info', fields: [
      {label: 'Company ID', value: p && profile.companyId, copy: true},
      {label: 'Client status', value: p?.status},
      {label: 'Registered in Plata', ...profileDate(p?.registered, now)},
    ]},
    {title: 'Addresses', fields: [
      {label: 'Primary', value: p?.address, verified: p?.verified},
      {label: 'Legal representative', value: p?.representativeAddress},
    ]},
    {title: 'Contact info', fields: [
      {label: 'Website', value: p?.website, website: true},
      {label: 'Phone', value: p?.phone},
      {label: 'Email', value: p?.email},
    ]},
  ];
}
