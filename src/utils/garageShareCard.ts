import { BRAND_SHARE_ICON_URL } from '../domain/constants';
import {
  downloadBlobFile,
  formatDateTr,
  formatKm,
  formatLocalIsoDate,
  formatTry,
  slugifyAscii,
  sortLogsDescending,
} from '../domain/formatters';
import { buildMaintenanceRadar } from '../engine/maintenanceEngine';
import type {
  CriticalPartHealth,
  DeadlineItem,
  MaintenanceLog,
  MaintenanceStatus,
  Vehicle,
} from '../types/vehicle';

export interface GarageShareKpi {
  label: string;
  value: string;
  sublabel: string;
  tone: 'neutral' | 'ok' | 'warning' | 'danger';
}

export interface GarageShareReminderItem {
  id: string;
  title: string;
  detailText: string;
  subtitle: string;
  status: MaintenanceStatus;
  statusLabel: string;
  progressPercent: number;
}

export interface GarageShareLogItem {
  id: string;
  dateLabel: string;
  odometerLabel: string;
  category: string;
  summary: string;
  costLabel: string;
  hasReceipt: boolean;
}

export interface GarageSharePartItem {
  id: string;
  name: string;
  status: MaintenanceStatus;
  statusLabel: string;
  usedPercent: number;
  detailText: string;
}

export interface GarageShareCardModel {
  vehicleTitle: string;
  vehicleSpecsLine: string;
  nickname: string;
  odometerLabel: string;
  generatedDateLabel: string;
  overallStatus: MaintenanceStatus;
  overallStatusLabel: string;
  urgentCount: number;
  kpis: GarageShareKpi[];
  reminders: GarageShareReminderItem[];
  recentLogs: GarageShareLogItem[];
  criticalParts: GarageSharePartItem[];
  totalLogsCount: number;
}

function statusRank(status: MaintenanceStatus): number {
  if (status === 'GECIKTI') return 0;
  if (status === 'YAKLASIYOR') return 1;
  return 2;
}

function statusToLabel(status: MaintenanceStatus): string {
  if (status === 'GECIKTI') return 'ACİL';
  if (status === 'YAKLASIYOR') return 'YAKLAŞIYOR';
  return 'NORMAL';
}

function statusToTone(status: MaintenanceStatus): 'ok' | 'warning' | 'danger' {
  if (status === 'GECIKTI') return 'danger';
  if (status === 'YAKLASIYOR') return 'warning';
  return 'ok';
}

export function buildGarageShareFilename(
  vehicle: Pick<Vehicle, 'year' | 'brand' | 'model'>,
  date: Date = new Date(),
): string {
  const vehicleSlug = slugifyAscii(`${vehicle.year} ${vehicle.brand} ${vehicle.model}`);
  const safeVehiclePart = vehicleSlug || 'arac';
  return `otokarne-${safeVehiclePart}-ozet-${formatLocalIsoDate(date)}.png`;
}

export function buildGarageShareCardModel(
  vehicle: Vehicle,
  logs: readonly MaintenanceLog[],
  now: Date = new Date(),
): GarageShareCardModel {
  const vehicleLogs = sortLogsDescending(logs.filter((l) => l.vehicleId === vehicle.id));
  const radar = buildMaintenanceRadar(vehicle, vehicleLogs, now);

  const totalCostTry = vehicleLogs.reduce((sum, l) => sum + (l.totalCostTry ?? 0), 0);
  const receiptCount = vehicleLogs.filter((l) => Boolean(l.receiptUrl)).length;
  const latestLog = vehicleLogs[0] ?? null;

  const kpis: GarageShareKpi[] = [
    {
      label: 'Bakım Geçmişi',
      value: `${vehicleLogs.length} Kayıt`,
      sublabel: receiptCount > 0 ? `${receiptCount} belgeli servis fişi` : 'Dijital servis defteri',
      tone: 'neutral',
    },
    {
      label: 'Toplam Bakım Tutarı',
      value: totalCostTry > 0 ? formatTry(totalCostTry) : 'Kayıt yok',
      sublabel: latestLog ? `Son işlem: ${formatDateTr(latestLog.date)}` : 'Henüz harcama girilmedi',
      tone: 'neutral',
    },
    {
      label: 'Periyodik Yağ Bakımı',
      value:
        radar.oil.remainingKm !== null
          ? radar.oil.remainingKm <= 0
            ? `${formatKm(Math.abs(radar.oil.remainingKm))} geçti`
            : `${formatKm(radar.oil.remainingKm)} kaldı`
          : radar.oil.detailText,
      sublabel: radar.oil.subtitle,
      tone: statusToTone(radar.oil.status),
    },
    {
      label: 'TÜVTÜRK Muayene',
      value: radar.tuvturk.detailText,
      sublabel: vehicle.tuvturkDueDate
        ? `Son geçerlilik: ${formatDateTr(vehicle.tuvturkDueDate)}`
        : 'Muayene tarihi eklenmedi',
      tone: statusToTone(radar.tuvturk.status),
    },
  ];

  const allDeadlines: DeadlineItem[] = [
    radar.oil,
    radar.tuvturk,
    radar.trafficInsurance,
    radar.seasonalTire,
    radar.kasko,
  ];

  const prioritizedDeadlines = [...allDeadlines].sort((a, b) => {
    const rankDiff = statusRank(a.status) - statusRank(b.status);
    if (rankDiff !== 0) return rankDiff;
    return (a.remainingDays ?? 9999) - (b.remainingDays ?? 9999);
  });

  const urgentCount = allDeadlines.filter(
    (d) => d.status === 'GECIKTI' || d.status === 'YAKLASIYOR',
  ).length;

  const reminders: GarageShareReminderItem[] = prioritizedDeadlines.slice(0, 4).map((item) => ({
    id: item.id,
    title: item.title,
    detailText: item.detailText,
    subtitle: item.subtitle,
    status: item.status,
    statusLabel: statusToLabel(item.status),
    progressPercent: Math.max(4, Math.min(100, item.progressPercent)),
  }));

  const recentLogs: GarageShareLogItem[] = vehicleLogs.slice(0, 3).map((log) => ({
    id: log.id,
    dateLabel: formatDateTr(log.date),
    odometerLabel: formatKm(log.odometerKm),
    category: log.category,
    summary:
      log.partsReplaced.length > 0
        ? log.partsReplaced.slice(0, 3).join(', ')
        : log.notes || 'Detay notu eklenmedi',
    costLabel: log.totalCostTry !== null ? formatTry(log.totalCostTry) : '—',
    hasReceipt: Boolean(log.receiptUrl),
  }));

  const criticalParts: GarageSharePartItem[] = radar.criticalParts.map(
    (part: CriticalPartHealth) => ({
      id: part.id,
      name: part.name,
      status: part.status,
      statusLabel: statusToLabel(part.status),
      usedPercent: Math.max(4, Math.min(100, part.usedPercent)),
      detailText:
        part.lastReplacedKm !== null
          ? part.remainingKm !== null && part.remainingKm > 0
            ? `Kalan: ${formatKm(part.remainingKm)}`
            : 'Kontrol önerilir'
          : `Ömür: ${formatKm(part.intervalKm)}`,
    }),
  );

  const overallStatusLabel =
    radar.overallStatus === 'GECIKTI'
      ? `${urgentCount} Acil / Kritik Hatırlatıcı`
      : radar.overallStatus === 'YAKLASIYOR'
        ? `${urgentCount} Yaklaşan Hatırlatıcı`
        : 'Tüm Sayaçlar Normal';

  const specsParts = [
    vehicle.fuelType,
    vehicle.transmission,
    `${vehicle.tireType} Lastiği`,
    `Bakım Aralığı: ${formatKm(vehicle.oilIntervalKm)}`,
  ];

  return {
    vehicleTitle: `${vehicle.year} ${vehicle.brand} ${vehicle.model}`,
    vehicleSpecsLine: specsParts.join('  ·  '),
    nickname: vehicle.nickname.trim(),
    odometerLabel: formatKm(vehicle.currentOdometerKm),
    generatedDateLabel: formatDateTr(formatLocalIsoDate(now)),
    overallStatus: radar.overallStatus,
    overallStatusLabel,
    urgentCount,
    kpis,
    reminders,
    recentLogs,
    criticalParts,
    totalLogsCount: vehicleLogs.length,
  };
}

// ---------- High-DPI Executive Canvas 2D PNG Renderer ----------

const CARD_WIDTH = 1200;
const CARD_HEIGHT = 760;
const CANVAS_SCALE = 2;

const FONT_SANS = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let truncated = text;
  while (truncated.length > 1 && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated.trimEnd()}…`;
}

function statusColors(status: MaintenanceStatus) {
  if (status === 'GECIKTI') {
    return {
      text: '#FCA5A5',
      barStart: '#DC2626',
      barEnd: '#F87171',
      border: 'rgba(239, 68, 68, 0.34)',
      bg: 'rgba(239, 68, 68, 0.08)',
    };
  }
  if (status === 'YAKLASIYOR') {
    return {
      text: '#F5B038',
      barStart: '#D97706',
      barEnd: '#F5B038',
      border: 'rgba(245, 158, 11, 0.30)',
      bg: 'rgba(245, 158, 11, 0.07)',
    };
  }
  return {
    text: '#34D399',
    barStart: '#059669',
    barEnd: '#34D399',
    border: 'rgba(148, 163, 184, 0.14)',
    bg: 'rgba(15, 23, 42, 0.45)',
  };
}

function toneTextColor(tone: GarageShareKpi['tone']): string {
  if (tone === 'danger') return '#FCA5A5';
  if (tone === 'warning') return '#F5B038';
  if (tone === 'ok') return '#34D399';
  return '#F8FAFC';
}

function loadBrandIcon(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function renderGarageShareCardPngBlob(
  model: GarageShareCardModel,
  brandIconUrl = BRAND_SHARE_ICON_URL,
): Promise<{ blob: Blob; width: number; height: number }> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Fallback to available fonts
    }
  }

  const brandIcon = await loadBrandIcon(brandIconUrl);

  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH * CANVAS_SCALE;
  canvas.height = CARD_HEIGHT * CANVAS_SCALE;

  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Kart görseli oluşturmak için çizim bağlamı başlatılamadı.');
    }

    ctx.scale(CANVAS_SCALE, CANVAS_SCALE);

    // 1. Background Canvas
    const bgGrad = ctx.createLinearGradient(0, 0, 0, CARD_HEIGHT);
    bgGrad.addColorStop(0, '#0B101B');
    bgGrad.addColorStop(0.55, '#080C14');
    bgGrad.addColorStop(1, '#060910');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

    const amberGlow = ctx.createRadialGradient(140, 20, 10, 140, 20, 520);
    amberGlow.addColorStop(0, 'rgba(245, 158, 11, 0.09)');
    amberGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = amberGlow;
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

    const slateGlow = ctx.createRadialGradient(1040, 60, 10, 1040, 60, 440);
    slateGlow.addColorStop(0, 'rgba(56, 189, 248, 0.06)');
    slateGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = slateGlow;
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

    const pad = 40;
    const innerW = CARD_WIDTH - pad * 2;
    drawRoundedRect(ctx, 16, 16, CARD_WIDTH - 32, CARD_HEIGHT - 32, 20);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 2. Top Brand & Status Row
    const topY = 44;
    if (brandIcon) {
      ctx.save();
      drawRoundedRect(ctx, pad, topY, 38, 38, 9);
      ctx.clip();
      ctx.drawImage(brandIcon, pad, topY, 38, 38);
      ctx.restore();
      drawRoundedRect(ctx, pad, topY, 38, 38, 9);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      drawRoundedRect(ctx, pad, topY, 38, 38, 9);
      ctx.fillStyle = '#141B29';
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.fillStyle = '#F5B038';
      ctx.font = `700 18px ${FONT_SANS}`;
      ctx.textBaseline = 'middle';
      ctx.fillText('OK', pad + 6, topY + 20);
    }

    const brandTextX = pad + 50;
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 20px ${FONT_SANS}`;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText('Oto', brandTextX, topY + 19);
    const otoWidth = ctx.measureText('Oto').width;
    ctx.fillStyle = '#F5B038';
    ctx.fillText('Karne', brandTextX + otoWidth, topY + 19);

    ctx.font = `500 12px ${FONT_SANS}`;
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('Dijital Araç Bakım & Hatırlatıcı Özeti', brandTextX, topY + 36);

    const overallVis = statusColors(model.overallStatus);
    ctx.textAlign = 'right';
    ctx.font = `600 13px ${FONT_SANS}`;
    ctx.fillStyle = overallVis.text;
    ctx.fillText(model.overallStatusLabel, CARD_WIDTH - pad, topY + 17);

    ctx.font = `500 12px ${FONT_MONO}`;
    ctx.fillStyle = '#64748B';
    ctx.fillText(`Rapor Tarihi · ${model.generatedDateLabel}`, CARD_WIDTH - pad, topY + 36);
    ctx.textAlign = 'left';

    ctx.beginPath();
    ctx.moveTo(pad, 102);
    ctx.lineTo(CARD_WIDTH - pad, 102);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 3. Vehicle Identity & Odometer Strip
    const heroY = 122;
    const odoBoxW = 248;
    const odoBoxH = 74;
    const odoBoxX = CARD_WIDTH - pad - odoBoxW;
    const titleMaxW = innerW - odoBoxW - 28;

    ctx.font = `700 32px ${FONT_SANS}`;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(fitText(ctx, model.vehicleTitle, titleMaxW), pad, heroY + 32);

    const specsDisplay = model.nickname
      ? `${model.nickname}  ·  ${model.vehicleSpecsLine}`
      : model.vehicleSpecsLine;
    ctx.font = `500 14px ${FONT_SANS}`;
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(fitText(ctx, specsDisplay, titleMaxW), pad, heroY + 60);

    drawRoundedRect(ctx, odoBoxX, heroY, odoBoxW, odoBoxH, 12);
    ctx.fillStyle = '#0A0E17';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.font = `500 11px ${FONT_SANS}`;
    ctx.fillStyle = '#64748B';
    ctx.fillText('Güncel Kilometre', odoBoxX + odoBoxW - 18, heroY + 24);

    ctx.font = `700 26px ${FONT_MONO}`;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(
      fitText(ctx, model.odometerLabel, odoBoxW - 36),
      odoBoxX + odoBoxW - 18,
      heroY + 56,
    );
    ctx.textAlign = 'left';

    // 4. Four-Column KPI Summary Strip
    const kpiY = 218;
    const kpiGap = 16;
    const kpiW = (innerW - kpiGap * 3) / 4;
    const kpiH = 92;

    model.kpis.forEach((kpi, idx) => {
      const x = pad + idx * (kpiW + kpiGap);
      drawRoundedRect(ctx, x, kpiY, kpiW, kpiH, 12);
      const cardGrad = ctx.createLinearGradient(x, kpiY, x, kpiY + kpiH);
      cardGrad.addColorStop(0, '#121826');
      cardGrad.addColorStop(1, '#0E131F');
      ctx.fillStyle = cardGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = `500 12px ${FONT_SANS}`;
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(fitText(ctx, kpi.label, kpiW - 32), x + 16, kpiY + 26);

      ctx.font = `700 20px ${FONT_MONO}`;
      ctx.fillStyle = toneTextColor(kpi.tone);
      ctx.fillText(fitText(ctx, kpi.value, kpiW - 32), x + 16, kpiY + 55);

      ctx.font = `400 11.5px ${FONT_SANS}`;
      ctx.fillStyle = '#64748B';
      ctx.fillText(fitText(ctx, kpi.sublabel, kpiW - 32), x + 16, kpiY + 76);
    });

    // 5. Lower Split Panels
    const splitY = 332;
    const splitH = 356;
    const splitGap = 20;
    const leftW = Math.round(innerW * 0.54);
    const rightW = innerW - leftW - splitGap;
    const rightX = pad + leftW + splitGap;

    drawRoundedRect(ctx, pad, splitY, leftW, splitH, 14);
    ctx.fillStyle = '#0F1522';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `700 15px ${FONT_SANS}`;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText('Kritik Hatırlatıcılar & Sayaçlar', pad + 20, splitY + 32);

    ctx.textAlign = 'right';
    ctx.font = `500 11.5px ${FONT_MONO}`;
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(
      model.urgentCount > 0 ? `${model.urgentCount} öncelikli` : 'Tümü güncel',
      pad + leftW - 20,
      splitY + 32,
    );
    ctx.textAlign = 'left';

    ctx.beginPath();
    ctx.moveTo(pad + 20, splitY + 46);
    ctx.lineTo(pad + leftW - 20, splitY + 46);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.stroke();

    const remStartY = splitY + 58;
    const remRowH = 65;
    const remGap = 8;

    model.reminders.forEach((rem, idx) => {
      const ry = remStartY + idx * (remRowH + remGap);
      const rx = pad + 18;
      const rw = leftW - 36;
      const vis = statusColors(rem.status);

      drawRoundedRect(ctx, rx, ry, rw, remRowH, 10);
      ctx.fillStyle = vis.bg;
      ctx.fill();
      ctx.strokeStyle = vis.border;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = `600 13.5px ${FONT_SANS}`;
      ctx.fillStyle = '#F8FAFC';
      ctx.fillText(fitText(ctx, rem.title, rw - 120), rx + 14, ry + 22);

      ctx.textAlign = 'right';
      ctx.font = `700 11px ${FONT_MONO}`;
      ctx.fillStyle = vis.text;
      ctx.fillText(rem.statusLabel, rx + rw - 14, ry + 21);
      ctx.textAlign = 'left';

      const detailLine = `${rem.detailText}  ·  ${rem.subtitle}`;
      ctx.font = `500 11.5px ${FONT_MONO}`;
      ctx.fillStyle = '#CBD5E1';
      ctx.fillText(fitText(ctx, detailLine, rw - 28), rx + 14, ry + 41);

      const barX = rx + 14;
      const barY = ry + 52;
      const barW = rw - 28;
      const barH = 4;
      drawRoundedRect(ctx, barX, barY, barW, barH, 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fill();

      const fillW = Math.max(8, (barW * rem.progressPercent) / 100);
      drawRoundedRect(ctx, barX, barY, fillW, barH, 2);
      const barGrad = ctx.createLinearGradient(barX, barY, barX + fillW, barY);
      barGrad.addColorStop(0, vis.barStart);
      barGrad.addColorStop(1, vis.barEnd);
      ctx.fillStyle = barGrad;
      ctx.fill();
    });

    // Right Panel
    drawRoundedRect(ctx, rightX, splitY, rightW, splitH, 14);
    ctx.fillStyle = '#0F1522';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = `700 15px ${FONT_SANS}`;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText('Son Bakım Kayıtları', rightX + 20, splitY + 32);

    ctx.textAlign = 'right';
    ctx.font = `500 11.5px ${FONT_MONO}`;
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(`Toplam ${model.totalLogsCount} işlem`, rightX + rightW - 20, splitY + 32);
    ctx.textAlign = 'left';

    ctx.beginPath();
    ctx.moveTo(rightX + 20, splitY + 46);
    ctx.lineTo(rightX + rightW - 20, splitY + 46);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.stroke();

    const logStartY = splitY + 66;
    if (model.recentLogs.length === 0) {
      ctx.font = `500 13px ${FONT_SANS}`;
      ctx.fillStyle = '#94A3B8';
      ctx.fillText('Bu araç için henüz servis kaydı girilmedi.', rightX + 20, logStartY + 26);
      ctx.font = `400 12px ${FONT_SANS}`;
      ctx.fillStyle = '#64748B';
      ctx.fillText(
        'İlk bakım kaydınızı eklediğinizde burada özetlenir.',
        rightX + 20,
        logStartY + 48,
      );
    } else {
      model.recentLogs.forEach((log, idx) => {
        const ly = logStartY + idx * 58;
        if (idx > 0) {
          ctx.beginPath();
          ctx.moveTo(rightX + 20, ly - 16);
          ctx.lineTo(rightX + rightW - 20, ly - 16);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
          ctx.stroke();
        }

        ctx.font = `600 13px ${FONT_SANS}`;
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(fitText(ctx, log.category, rightW - 140), rightX + 20, ly + 2);

        ctx.textAlign = 'right';
        ctx.font = `700 13px ${FONT_MONO}`;
        ctx.fillStyle = '#F5B038';
        ctx.fillText(log.costLabel, rightX + rightW - 20, ly + 2);
        ctx.textAlign = 'left';

        ctx.font = `400 11.5px ${FONT_SANS}`;
        ctx.fillStyle = '#94A3B8';
        ctx.fillText(fitText(ctx, log.summary, rightW - 40), rightX + 20, ly + 20);

        const metaLine = `${log.dateLabel}  ·  ${log.odometerLabel}${log.hasReceipt ? '  ·  Fiş Belgeli' : ''}`;
        ctx.font = `500 11px ${FONT_MONO}`;
        ctx.fillStyle = '#64748B';
        ctx.fillText(fitText(ctx, metaLine, rightW - 40), rightX + 20, ly + 36);
      });
    }

    const partsTopY = splitY + 244;
    ctx.beginPath();
    ctx.moveTo(rightX + 20, partsTopY);
    ctx.lineTo(rightX + rightW - 20, partsTopY);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.stroke();

    ctx.font = `600 12.5px ${FONT_SANS}`;
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText('Kritik Parça Ömürleri', rightX + 20, partsTopY + 24);

    const partGap = 12;
    const partW = (rightW - 40 - partGap * 2) / 3;
    const partY = partsTopY + 38;

    model.criticalParts.slice(0, 3).forEach((part, idx) => {
      const px = rightX + 20 + idx * (partW + partGap);
      const vis = statusColors(part.status);

      ctx.font = `600 11.5px ${FONT_SANS}`;
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(fitText(ctx, part.name, partW), px, partY + 12);

      drawRoundedRect(ctx, px, partY + 21, partW, 4, 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
      ctx.fill();

      const pFillW = Math.max(6, (partW * part.usedPercent) / 100);
      drawRoundedRect(ctx, px, partY + 21, pFillW, 4, 2);
      ctx.fillStyle = vis.barEnd;
      ctx.fill();

      ctx.font = `500 10.5px ${FONT_MONO}`;
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(fitText(ctx, part.detailText, partW), px, partY + 41);

      ctx.font = `600 10px ${FONT_MONO}`;
      ctx.fillStyle = vis.text;
      ctx.fillText(part.statusLabel, px, partY + 56);
    });

    // 6. Quiet Footer Line
    ctx.font = `500 11.5px ${FONT_SANS}`;
    ctx.fillStyle = '#64748B';
    ctx.fillText('OtoKarne  ·  Şeffaf Dijital Araç Bakım & Muayene Karnesi', pad, 722);

    ctx.textAlign = 'right';
    ctx.font = `500 11.5px ${FONT_MONO}`;
    ctx.fillStyle = '#475569';
    ctx.fillText(
      `${fitText(ctx, model.vehicleTitle, 420)}  ·  ${model.odometerLabel}`,
      CARD_WIDTH - pad,
      722,
    );
    ctx.textAlign = 'left';

    const width = canvas.width;
    const height = canvas.height;
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (!result) {
          reject(new Error('PNG görseli dışa aktarılamadı.'));
          return;
        }
        resolve(result);
      }, 'image/png');
    });

    return { blob, width, height };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function downloadGarageShareCardPng(
  vehicle: Vehicle,
  logs: readonly MaintenanceLog[],
  now: Date = new Date(),
): Promise<{ filename: string; width: number; height: number; urgentCount: number }> {
  const model = buildGarageShareCardModel(vehicle, logs, now);
  const filename = buildGarageShareFilename(vehicle, now);
  const { blob, width, height } = await renderGarageShareCardPngBlob(model);
  downloadBlobFile(blob, filename);

  return {
    filename,
    width,
    height,
    urgentCount: model.urgentCount,
  };
}
