import type { MaintenanceLog, Vehicle } from '../types/vehicle';

/**
 * Procedurally encoded realistic Turkish service invoice SVG preview for Demo Mode
 * so visitors can test the Receipt Lightbox and A4 "Fiş Mevcut" verification immediately
 * without any external URL dependencies.
 */
function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildDemoReceiptDataUrl(params: {
  workshop: string;
  date: string;
  km: string;
  items: { name: string; price: string }[];
  total: string;
  invoiceNo: string;
}): string {
  const rows = params.items
    .map(
      (item, idx) => `
      <text x="36" y="${215 + idx * 30}" fill="#1E293B" font-size="13" font-family="monospace">${escapeXml(item.name)}</text>
      <text x="444" y="${215 + idx * 30}" fill="#0F172A" font-size="13" font-family="monospace" text-anchor="end">${escapeXml(item.price)}</text>
      <line x1="36" y1="${225 + idx * 30}" x2="444" y2="${225 + idx * 30}" stroke="#E2E8F0" stroke-width="1" />
    `,
    )
    .join('');

  const totalY = 235 + params.items.length * 30;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="480" height="${totalY + 120}" viewBox="0 0 480 ${totalY + 120}">
      <rect width="480" height="${totalY + 120}" fill="#F8FAFC" />
      <rect x="16" y="16" width="448" height="${totalY + 88}" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5" />
      <rect x="16" y="16" width="448" height="72" rx="8" fill="#0F172A" />
      <text x="36" y="48" fill="#F8FAFC" font-size="16" font-weight="700" font-family="sans-serif">${escapeXml(params.workshop)}</text>
      <text x="36" y="70" fill="#94A3B8" font-size="11" font-family="monospace">SERVİS İŞ EMRİ / BAKIM FİŞİ · NO: ${escapeXml(params.invoiceNo)}</text>
      <text x="36" y="122" fill="#475569" font-size="12" font-family="monospace">TARİH: ${escapeXml(params.date)}</text>
      <text x="444" y="122" fill="#0F172A" font-size="12" font-weight="700" font-family="monospace" text-anchor="end">KM: ${escapeXml(params.km)}</text>
      <text x="36" y="144" fill="#059669" font-size="11" font-family="sans-serif">OTOKARNE DİJİTAL FİŞ ARŞİVİ · ÖRNEK KAYIT</text>
      <line x1="36" y1="162" x2="444" y2="162" stroke="#0F172A" stroke-width="1.5" />
      <text x="36" y="184" fill="#64748B" font-size="11" font-weight="700" font-family="sans-serif">YAPILAN İŞLEM / PARÇA</text>
      <text x="444" y="184" fill="#64748B" font-size="11" font-weight="700" font-family="sans-serif" text-anchor="end">TUTAR</text>
      ${rows}
      <text x="36" y="${totalY + 14}" fill="#0F172A" font-size="15" font-weight="700" font-family="sans-serif">GENEL TOPLAM (KDV DAHİL)</text>
      <text x="444" y="${totalY + 14}" fill="#D97706" font-size="16" font-weight="700" font-family="monospace" text-anchor="end">${escapeXml(params.total)}</text>
      <text x="36" y="${totalY + 56}" fill="#64748B" font-size="11" font-family="monospace">OtoKarne Dijital Arşiv Önizlemesi</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const DEMO_USER_ID = 'demo-local-user';

export function createDemoVehicles(userId: string = DEMO_USER_ID): Vehicle[] {
  return [
    {
      id: 'demo-veh-corsa',
      userId,
      brand: 'Opel',
      model: 'Corsa 1.2 Turbo Elegance',
      year: 2021,
      fuelType: 'Benzin',
      transmission: 'Otomatik',
      nickname: 'Günlük Hatchback',
      currentOdometerKm: 118_400,
      oilIntervalKm: 10_000,
      oilIntervalDays: 365,
      tuvturkDueDate: '2027-06-14',
      trafficInsuranceDueDate: '2026-12-18',
      kaskoDueDate: '2027-02-05',
      tireType: 'Yaz',
      createdAt: '2025-01-12T09:00:00Z',
      updatedAt: '2026-11-20T14:30:00Z',
    },
    {
      id: 'demo-veh-golf',
      userId,
      brand: 'Volkswagen',
      model: 'Golf 1.5 TSI Highline',
      year: 2019,
      fuelType: 'Benzin',
      transmission: 'Otomatik',
      nickname: 'Uzun Yol Aracı',
      currentOdometerKm: 94_250,
      oilIntervalKm: 15_000,
      oilIntervalDays: 365,
      tuvturkDueDate: '2027-09-22',
      trafficInsuranceDueDate: '2027-03-11',
      kaskoDueDate: '2027-03-11',
      tireType: 'Kış',
      createdAt: '2025-02-04T11:15:00Z',
      updatedAt: '2026-11-10T16:40:00Z',
    },
  ];
}

export function createDemoLogs(userId: string = DEMO_USER_ID): MaintenanceLog[] {
  const receiptPeriodic = buildDemoReceiptDataUrl({
    workshop: 'BOSTANCI BOSCH CAR SERVICE',
    date: '14.03.2026',
    km: '110.800 km',
    invoiceNo: 'BCS-2026-4812',
    items: [
      { name: 'Castrol Edge 5W-30 LL (4L)', price: '2.450 TL' },
      { name: 'Mann Yağ + Hava + Polen Filtresi', price: '1.950 TL' },
      { name: 'Periyodik Bakım İşçilik & Kontrol', price: '2.400 TL' },
    ],
    total: '6.800 TL',
  });

  const receiptBrakes = buildDemoReceiptDataUrl({
    workshop: 'MASLAK OTO FREN & YÜRÜYEN',
    date: '19.09.2025',
    km: '101.600 km',
    invoiceNo: 'MOF-2025-1194',
    items: [
      { name: 'Bosch Ön Fren Balata Takımı', price: '3.200 TL' },
      { name: 'ATE Ön Fren Diskleri (Çift)', price: '4.400 TL' },
      { name: 'DOT 4 Fren Hidroliği & İşçilik', price: '1.800 TL' },
    ],
    total: '9.400 TL',
  });

  return [
    {
      id: 'demo-log-1',
      userId,
      vehicleId: 'demo-veh-corsa',
      date: '2026-03-14',
      odometerKm: 110_800,
      category: 'Periyodik Bakım',
      partsReplaced: ['Motor Yağı', 'Mann Yağ Filtresi', 'Mann Hava Filtresi', 'Karbonlu Polen Filtresi'],
      fluidSpec: 'Castrol Edge 5W-30 LL',
      workshopName: 'Bostancı Bosch Car Service',
      totalCostTry: 6_800,
      recommendedNextKm: 120_800,
      notes: '10.000 km periyodik bakımı yapıldı. Alt takım ve soğutma sıvısı kontrol edildi, sorunsuz.',
      receiptUrl: receiptPeriodic,
      receiptPath: null,
      receiptFileName: 'bostanci-bosch-110800km-fatura.svg',
      receiptMimeType: 'image/svg+xml',
      createdAt: '2026-03-14T13:20:00Z',
      updatedAt: '2026-03-14T13:20:00Z',
    },
    {
      id: 'demo-log-2',
      userId,
      vehicleId: 'demo-veh-corsa',
      date: '2025-09-19',
      odometerKm: 101_600,
      category: 'Fren & Yürüyen',
      partsReplaced: ['Ön Fren Balataları (Bosch)', 'Ön Fren Diskleri (ATE)', 'Fren Hidroliği'],
      fluidSpec: 'ATE SL.6 DOT 4',
      workshopName: 'Maslak Oto Fren & Yürüyen',
      totalCostTry: 9_400,
      recommendedNextKm: null,
      notes: 'Ön disk ve balatalar set olarak yenilendi. Arka balatalarda %60 ömür mevcut.',
      receiptUrl: receiptBrakes,
      receiptPath: null,
      receiptFileName: 'maslak-fren-101600km-fis.svg',
      receiptMimeType: 'image/svg+xml',
      createdAt: '2025-09-19T16:10:00Z',
      updatedAt: '2025-09-19T16:10:00Z',
    },
    {
      id: 'demo-log-3',
      userId,
      vehicleId: 'demo-veh-corsa',
      date: '2025-04-08',
      odometerKm: 93_400,
      category: 'Lastik',
      partsReplaced: ['4 Adet Yaz Lastiği (205/55 R16)', 'Rot & Balans Ayarı'],
      fluidSpec: null,
      workshopName: 'Ümraniye Lastik Park',
      totalCostTry: 14_200,
      recommendedNextKm: null,
      notes: 'Michelin Primacy 4+ 2025 üretimi takıldı. Siboplar yenilendi, 4 teker balans yapıldı.',
      receiptUrl: null,
      receiptPath: null,
      receiptFileName: null,
      receiptMimeType: null,
      createdAt: '2025-04-08T11:45:00Z',
      updatedAt: '2025-04-08T11:45:00Z',
    },
    {
      id: 'demo-log-4',
      userId,
      vehicleId: 'demo-veh-corsa',
      date: '2024-11-27',
      odometerKm: 86_200,
      category: 'Akü & Elektrik',
      partsReplaced: ['12V 60Ah EFB Start-Stop Akü (Varta)'],
      fluidSpec: null,
      workshopName: 'Kadıköy Akü Merkezi',
      totalCostTry: 4_650,
      recommendedNextKm: null,
      notes: 'Şarj dinamosu 14.2V ölçüldü. Start-stop BMS akü tanıtımı yapıldı.',
      receiptUrl: null,
      receiptPath: null,
      receiptFileName: null,
      receiptMimeType: null,
      createdAt: '2024-11-27T15:00:00Z',
      updatedAt: '2024-11-27T15:00:00Z',
    },
    {
      id: 'demo-log-5',
      userId,
      vehicleId: 'demo-veh-corsa',
      date: '2024-06-11',
      odometerKm: 80_100,
      category: 'Periyodik Bakım',
      partsReplaced: ['Triger Kayış Seti (INA)', 'Devirdaim Pompası', 'Motor Yağı', 'Buji Takımı (NGK)'],
      fluidSpec: 'Liqui Moly Top Tec 4200 5W-30',
      workshopName: 'Bostancı Bosch Car Service',
      totalCostTry: 16_900,
      recommendedNextKm: 90_100,
      notes: '80 bin ağır bakımı: triger seti, devirdaim ve iridyum bujiler değişti.',
      receiptUrl: null,
      receiptPath: null,
      receiptFileName: null,
      receiptMimeType: null,
      createdAt: '2024-06-11T10:30:00Z',
      updatedAt: '2024-06-11T10:30:00Z',
    },
    // Second demo vehicle log
    {
      id: 'demo-log-golf-1',
      userId,
      vehicleId: 'demo-veh-golf',
      date: '2026-04-22',
      odometerKm: 85_000,
      category: 'Periyodik Bakım',
      partsReplaced: ['Motor Yağı', 'Yağ Filtresi', 'Hava Filtresi', 'Polen Filtresi'],
      fluidSpec: 'Liqui Moly 0W-20 Longlife IV',
      workshopName: 'Kartal Doğuş Özel Servis',
      totalCostTry: 8_250,
      recommendedNextKm: 100_000,
      notes: 'DSG kavrama adaptasyon kontrolü normal. 15.000 km bakım periyodu işlendi.',
      receiptUrl: null,
      receiptPath: null,
      receiptFileName: null,
      receiptMimeType: null,
      createdAt: '2026-04-22T09:40:00Z',
      updatedAt: '2026-04-22T09:40:00Z',
    },
  ];
}
