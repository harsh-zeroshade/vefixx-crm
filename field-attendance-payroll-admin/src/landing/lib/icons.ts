import {
  CalendarClock,
  ChartGantt,
  ClipboardList,
  Fingerprint,
  IdCard,
  Layers,
  MapPin,
  Radar,
  ShieldAlert,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export const MODULE_ICONS: Record<string, LucideIcon> = {
  attendance: Fingerprint,
  tracking: Radar,
  payroll: Wallet,
  leave: CalendarClock,
  sites: MapPin,
  employees: IdCard,
  alerts: ShieldAlert,
  worklogs: ClipboardList,
  projects: ChartGantt,
  coverage: Radar,
  events: CalendarClock,
};

export const FALLBACK_ICON: LucideIcon = Layers;
