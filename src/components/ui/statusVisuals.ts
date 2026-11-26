import type { MaintenanceStatus } from '../../types/vehicle';

export interface StatusVisualTokens {
  readonly label: string;
  readonly textColor: string;
  readonly barColor: string;
  readonly cardSurface: string;
  readonly badgeClass: string;
  readonly dotColor: string;
  readonly nodeRing: string;
  readonly nodeCore: string;
  readonly countdownText: string;
  readonly cellStyle: string;
}

const STATUS_TOKENS: Readonly<Record<MaintenanceStatus, StatusVisualTokens>> = {
  GECIKTI: {
    label: 'Acil',
    textColor: 'text-[#FCA5A5]',
    barColor: 'bg-gradient-to-r from-[#DC2626] to-[#F87171]',
    cardSurface: 'cockpit-panel-crimson',
    badgeClass: 'text-[#EF4444] bg-[#EF4444]/10 border-[#EF4444]/30',
    dotColor: '#EF4444',
    nodeRing: 'border-[#EF4444] bg-[#0B0E14]',
    nodeCore: 'bg-[#EF4444]',
    countdownText: 'text-[#FCA5A5]',
    cellStyle: 'bg-[#EF4444]/12 border-[#EF4444]/40 text-[#FECACA]',
  },
  YAKLASIYOR: {
    label: 'Yaklaşıyor',
    textColor: 'text-[#F5B038]',
    barColor: 'bg-gradient-to-r from-[#D97706] to-[#F5B038]',
    cardSurface: 'cockpit-panel-amber',
    badgeClass: 'text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/30',
    dotColor: '#F5B038',
    nodeRing: 'border-[#F5B038] bg-[#0B0E14]',
    nodeCore: 'bg-[#F5B038]',
    countdownText: 'text-[#F5B038]',
    cellStyle: 'bg-[#F59E0B]/12 border-[#F59E0B]/40 text-[#FDE68A]',
  },
  OK: {
    label: 'Normal',
    textColor: 'text-[#34D399]',
    barColor: 'bg-gradient-to-r from-[#059669] to-[#34D399]',
    cardSurface: 'cockpit-panel-interactive',
    badgeClass: 'text-[#10B981] bg-[#10B981]/10 border-[#10B981]/30',
    dotColor: '#10B981',
    nodeRing: 'border-[#10B981]/80 bg-[#0B0E14]',
    nodeCore: 'bg-[#10B981]',
    countdownText: 'text-[#CBD5E1]',
    cellStyle: 'bg-[#10B981]/10 border-[#10B981]/35 text-[#A7F3D0]',
  },
};

export function getStatusVisual(status: MaintenanceStatus): StatusVisualTokens {
  return STATUS_TOKENS[status] ?? STATUS_TOKENS.OK;
}
