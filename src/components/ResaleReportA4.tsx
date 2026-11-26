import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  Loader2,
  Printer,
  Route,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  formatDateLongTr,
  formatDateTr,
  formatDecimalTr,
  formatKm,
  formatTry,
  sortLogsDescending,
} from '../domain/formatters';
import {
  buildMaintenanceRadar,
  buildOdometerProgression,
  calculateResaleSummaryStats,
} from '../engine/maintenanceEngine';
import type { MaintenanceLog, Vehicle } from '../types/vehicle';
import {
  buildResalePdfFilename,
  exportElementToA4Pdf,
  renderElementToA4PreviewPages,
  type A4PreviewResult,
} from '../utils/pdfExport';

const PdfPreviewModal = lazy(() =>
  import('./PdfPreviewModal').then((m) => ({ default: m.PdfPreviewModal })),
);

interface ResaleReportA4Props {
  activeVehicle: Vehicle | null;
  logs: MaintenanceLog[];
}

export function ResaleReportA4({ activeVehicle, logs }: ResaleReportA4Props) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<A4PreviewResult | null>(null);

  const generatePreview = useCallback(async () => {
    if (!sheetRef.current) return;
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const rendered = await renderElementToA4PreviewPages(sheetRef.current);
      setPreviewData(rendered);
    } catch {
      setPreviewError(
        'A4 baskı önizlemesi oluşturulurken bir sorun oluştu. Tekrar deneyebilirsiniz.',
      );
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  const vehicleLogs = useMemo(() => {
    if (!activeVehicle) return [];
    return sortLogsDescending(logs.filter((l) => l.vehicleId === activeVehicle.id));
  }, [activeVehicle, logs]);

  const radar = useMemo(() => {
    if (!activeVehicle) return null;
    return buildMaintenanceRadar(activeVehicle, vehicleLogs);
  }, [activeVehicle, vehicleLogs]);

  const progression = useMemo(() => {
    if (!activeVehicle) return [];
    return buildOdometerProgression(activeVehicle, vehicleLogs);
  }, [activeVehicle, vehicleLogs]);

  const resaleStats = useMemo(() => {
    if (!activeVehicle) return null;
    return calculateResaleSummaryStats(activeVehicle, vehicleLogs);
  }, [activeVehicle, vehicleLogs]);

  const generatedDate = useMemo(() => formatDateLongTr(new Date()), []);

  if (!activeVehicle || !radar || !resaleStats) {
    return (
      <div className="cockpit-panel rounded-xl p-8 text-center text-sm text-[#94A3B8]">
        A4 Satış Bakım Karnesi oluşturmak için önce bir araç seçin.
      </div>
    );
  }

  const formattedCostPerKm =
    resaleStats.costPerKmTry !== null
      ? `${formatDecimalTr(resaleStats.costPerKmTry, 2)} TL/km`
      : '—';

  const handleSavePdf = async () => {
    if (!sheetRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const filename = buildResalePdfFilename(activeVehicle);
      const result = await exportElementToA4Pdf(sheetRef.current, filename);
      toast.success(
        result.pageCount > 1
          ? `A4 Satış Bakım Karnesi (${result.pageCount} sayfa) PDF olarak indirildi.`
          : 'A4 Satış Bakım Karnesi doğrudan PDF olarak indirildi.',
      );
    } catch {
      toast.error('PDF dosyası oluşturulamadı. Lütfen tekrar deneyin.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleOpenPreview = () => {
    setPreviewOpen(true);
    void generatePreview();
  };

  const handlePrint = () => {
    toast.success('1 sayfalık A4 Satış Bakım Karnesi yazdırma için hazırlandı.');
    window.print();
  };

  const pdfFilename = buildResalePdfFilename(activeVehicle);
  const allOdometerConsistent = progression.every((p) => p.isConsistent);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Toolbar (hidden on print) */}
      <div className="no-print cockpit-panel flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl p-4 sm:p-5">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#F8FAFC] tracking-tight">
            Araç Satış Bakım Karnesi (A4 PDF Önizleme)
          </h2>
          <p className="text-xs text-[#94A3B8] mt-1">
            Alıcıya teslim edilmek üzere tek sayfa saf beyaz A4 formatında düzenlenmiştir.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="open-pdf-preview"
            onClick={handleOpenPreview}
            disabled={isExportingPdf}
            className="cockpit-btn-secondary inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-lg text-xs sm:text-sm font-medium text-[#E2E8F0] hover:text-[#F5B038] disabled:opacity-50 whitespace-nowrap cursor-pointer flex-1 sm:flex-none"
          >
            <Eye className="w-4 h-4 text-[#F5B038]" />
            PDF Önizleme
          </button>

          <button
            type="button"
            onClick={handlePrint}
            disabled={isExportingPdf}
            className="cockpit-btn-secondary inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-lg text-xs sm:text-sm font-medium text-[#CBD5E1] hover:text-[#F8FAFC] disabled:opacity-50 whitespace-nowrap cursor-pointer flex-1 sm:flex-none"
          >
            <Printer className="w-4 h-4" />
            Yazdır
          </button>

          <button
            type="button"
            onClick={() => void handleSavePdf()}
            disabled={isExportingPdf}
            aria-busy={isExportingPdf}
            className="cockpit-btn-primary inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-lg text-xs sm:text-sm font-semibold disabled:opacity-70 whitespace-nowrap cursor-pointer w-full sm:w-auto"
          >
            {isExportingPdf ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                PDF Hazırlanıyor...
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                PDF Olarak Kaydet
              </>
            )}
          </button>
        </div>
      </div>

      {/* Pure White A4 Document Surface */}
      <div
        ref={sheetRef}
        data-testid="a4-resale-sheet"
        className="print-only-sheet max-w-[210mm] mx-auto bg-[#FFFFFF] text-[#0F172A] rounded-xl border border-[#CBD5E1] shadow-[0_28px_70px_-20px_rgba(0,0,0,0.85)] p-4 sm:p-8 md:p-10 space-y-5 sm:space-y-6"
      >
        <header className="pb-4 sm:pb-5 border-b-2 border-[#0F172A] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] sm:text-xs font-mono font-semibold tracking-wider text-[#B45309]">
              OTOKARNE · DİJİTAL ARAÇ BAKIM KARNESİ
            </div>
            <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
              {activeVehicle.year} {activeVehicle.brand} {activeVehicle.model}
            </h1>
            <div className="text-xs text-[#475569] flex flex-wrap items-center gap-2">
              <span>{activeVehicle.fuelType}</span>
              <span aria-hidden="true">·</span>
              <span>{activeVehicle.transmission}</span>
              <span aria-hidden="true">·</span>
              <span>{activeVehicle.tireType} Lastiği</span>
              {activeVehicle.nickname && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{activeVehicle.nickname}</span>
                </>
              )}
            </div>
          </div>

          <div className="sm:text-right space-y-1">
            <div className="text-[11px] text-[#64748B]">Güncel Kilometre</div>
            <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#0F172A]">
              {formatKm(activeVehicle.currentOdometerKm)}
            </div>
            <div className="text-[11px] font-mono text-[#475569]">
              Rapor Tarihi: {generatedDate}
            </div>
          </div>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-xs">
          <div className="flex items-center gap-2 font-semibold text-[#065F46]">
            <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0" />
            <span>OtoKarne Doğrulanmış Dijital Bakım &amp; Kilometre Karnesi</span>
          </div>
          <span className="font-mono text-[11px] text-[#475569]">
            Satışa Hazır Şeffaf Bakım Özeti
          </span>
        </div>

        {/* Summary Stats */}
        <section
          aria-label="Satış özeti istatistikleri"
          data-testid="a4-summary-stats"
          className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 sm:p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#0F172A]">
              Özet İstatistikler · Hızlı Satış Göstergesi
            </h2>
            <span className="text-[11px] font-mono tabular-nums text-[#475569]">
              {resaleStats.firstServiceDate
                ? `İlk Kayıt: ${formatDateTr(resaleStats.firstServiceDate)}`
                : 'Henüz servis kaydı yok'}
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="rounded-lg bg-[#FFFFFF] border border-[#E2E8F0] p-3 flex flex-col justify-between gap-1.5 min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#475569] whitespace-nowrap">
                <Wallet className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                <span>Toplam Maliyet</span>
              </div>
              <div
                data-testid="summary-total-cost"
                className="font-mono tabular-nums text-[13px] sm:text-[14px] tracking-tight font-bold text-[#0F172A] whitespace-nowrap"
              >
                {formatTry(resaleStats.totalCostTry)}
              </div>
              <div className="text-[10px] text-[#64748B]">
                {resaleStats.serviceCount} kayıtlı servis toplamı
              </div>
            </div>

            <div className="rounded-lg bg-[#FFFFFF] border border-[#E2E8F0] p-3 flex flex-col justify-between gap-1.5 min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#475569] whitespace-nowrap">
                <Route className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                <span>Kat Edilen Mesafe</span>
              </div>
              <div
                data-testid="summary-distance-driven"
                className="font-mono tabular-nums text-[13px] sm:text-[14px] tracking-tight font-bold text-[#0F172A] whitespace-nowrap"
              >
                {resaleStats.totalDistanceSinceFirstServiceKm !== null
                  ? formatKm(resaleStats.totalDistanceSinceFirstServiceKm)
                  : '—'}
              </div>
              <div className="text-[10px] font-mono tabular-nums text-[#64748B] truncate">
                {resaleStats.firstServiceKm !== null
                  ? `${formatKm(resaleStats.firstServiceKm)} → ${formatKm(resaleStats.latestOdometerKm)}`
                  : 'İlk servis bekleniyor'}
              </div>
            </div>

            <div className="rounded-lg bg-[#FFFFFF] border border-[#E2E8F0] p-3 flex flex-col justify-between gap-1.5 min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#475569] whitespace-nowrap">
                <TrendingUp className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                <span>Km Başına Bakım</span>
              </div>
              <div
                data-testid="summary-cost-per-km"
                className="font-mono tabular-nums text-[13px] sm:text-[14px] tracking-tight font-bold text-[#0F172A] whitespace-nowrap"
              >
                {formattedCostPerKm}
              </div>
              <div className="text-[10px] text-[#64748B]">İlk bakımdan beri ortalama</div>
            </div>

            <div className="rounded-lg bg-[#FFFFFF] border border-[#E2E8F0] p-3 flex flex-col justify-between gap-1.5 min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#475569] whitespace-nowrap">
                <FileCheck2 className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                <span>Belgelenen Geçmiş</span>
              </div>
              <div className="font-mono tabular-nums text-[13px] sm:text-[14px] tracking-tight font-bold text-[#0F172A] whitespace-nowrap">
                {resaleStats.serviceCount} İşlem / {resaleStats.receiptCount} Fiş
              </div>
              <div className="text-[10px] text-[#059669] font-medium">
                {allOdometerConsistent ? 'Sayaç artışı tutarlı ✓' : 'Sayaç sapması var'}
              </div>
            </div>
          </div>
        </section>

        {/* Health Snapshot Grid */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
          <div className="p-3 sm:p-3.5 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF]">
            <div className="text-[11px] text-[#64748B]">Sonraki Yağ Bakımı</div>
            <div className="font-mono tabular-nums text-xs sm:text-sm font-bold text-[#0F172A] mt-1">
              {radar.oil.remainingKm !== null
                ? radar.oil.remainingKm > 0
                  ? `${formatKm(radar.oil.remainingKm)} kaldı`
                  : `${formatKm(Math.abs(radar.oil.remainingKm))} aşıldı`
                : 'Kayıt yok'}
            </div>
            <div className="text-[11px] text-[#475569] mt-0.5">
              Periyot: {formatKm(activeVehicle.oilIntervalKm)}
            </div>
          </div>

          <div className="p-3 sm:p-3.5 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF]">
            <div className="text-[11px] text-[#64748B]">TÜVTÜRK Muayene</div>
            <div className="font-mono tabular-nums text-xs sm:text-sm font-bold text-[#0F172A] mt-1">
              {activeVehicle.tuvturkDueDate
                ? formatDateTr(activeVehicle.tuvturkDueDate)
                : 'Belirtilmedi'}
            </div>
            <div className="text-[11px] text-[#475569] mt-0.5">{radar.tuvturk.detailText}</div>
          </div>

          <div className="p-3 sm:p-3.5 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF]">
            <div className="text-[11px] text-[#64748B]">Trafik Sigortası</div>
            <div className="font-mono tabular-nums text-xs sm:text-sm font-bold text-[#0F172A] mt-1">
              {activeVehicle.trafficInsuranceDueDate
                ? formatDateTr(activeVehicle.trafficInsuranceDueDate)
                : 'Belirtilmedi'}
            </div>
            <div className="text-[11px] text-[#475569] mt-0.5">
              {radar.trafficInsurance.detailText}
            </div>
          </div>

          <div className="p-3 sm:p-3.5 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF]">
            <div className="text-[11px] text-[#64748B]">Kasko Poliçesi</div>
            <div className="font-mono tabular-nums text-xs sm:text-sm font-bold text-[#0F172A] mt-1">
              {activeVehicle.kaskoDueDate ? formatDateTr(activeVehicle.kaskoDueDate) : 'Belirtilmedi'}
            </div>
            <div className="text-[11px] text-[#475569] mt-0.5">{radar.kasko.detailText}</div>
          </div>
        </section>

        {/* Chronological Verified Maintenance Table */}
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold tracking-wide text-[#0F172A] uppercase">
            Kronolojik Bakım ve Parça Geçmişi
          </h2>

          {vehicleLogs.length === 0 ? (
            <p className="text-xs text-[#64748B] py-4 border-y border-[#E2E8F0]">
              Bu araç için henüz kaydedilmiş bakım işlemi bulunmuyor.
            </p>
          ) : (
            <div className="overflow-x-auto border border-[#CBD5E1] rounded-lg">
              <table className="w-full text-left border-collapse text-xs min-w-[540px]">
                <thead>
                  <tr className="bg-[#F1F5F9] text-[#334155] border-b border-[#CBD5E1]">
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Tarih</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap text-right">
                      Kilometre
                    </th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Kategori</th>
                    <th className="py-2.5 px-3 font-semibold">Değişen Parçalar &amp; Yağ/Sıvı</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap text-right">
                      Belge
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {vehicleLogs.map((log) => (
                    <tr key={log.id} className="align-top">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[#0F172A] whitespace-nowrap">
                        {formatDateTr(log.date)}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap text-right">
                        {formatKm(log.odometerKm)}
                      </td>
                      <td className="py-2.5 px-3 text-[#334155] whitespace-nowrap">
                        {log.category}
                      </td>
                      <td className="py-2.5 px-3 text-[#1E293B] space-y-0.5">
                        <div className="font-medium">
                          {log.partsReplaced.length > 0
                            ? log.partsReplaced.join(', ')
                            : log.notes || 'Genel bakım kontrolü'}
                        </div>
                        {(log.fluidSpec || log.workshopName) && (
                          <div className="text-[11px] text-[#64748B]">
                            {[log.fluidSpec, log.workshopName].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-right font-mono text-[11px]">
                        {log.receiptUrl ? (
                          <span className="text-[#059669] font-semibold">Fiş Mevcut ✓</span>
                        ) : (
                          <span className="text-[#94A3B8]">Beyan</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Odometer Progression Strip */}
        <section className="space-y-2.5 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold tracking-wide text-[#0F172A] uppercase">
              Kilometre Artış Tutarlılık Şeridi
            </h2>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#059669]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {allOdometerConsistent
                ? 'Tüm tarihlerde tutarlı artış doğrulandı'
                : 'Kilometre sıralamasında sapma tespit edildi'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
            {progression.slice(-6).map((pt, idx) => (
              <div
                key={`${pt.date}-${pt.odometerKm}-${idx}`}
                className="p-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]"
              >
                <div className="text-[10px] font-mono text-[#64748B]">{formatDateTr(pt.date)}</div>
                <div className="font-mono tabular-nums text-xs font-bold text-[#0F172A] mt-0.5">
                  {formatKm(pt.odometerKm)}
                </div>
                <div className="text-[10px] font-mono tabular-nums text-[#059669] mt-0.5">
                  {pt.deltaKm !== null ? `+${formatKm(pt.deltaKm)}` : 'Başlangıç'}
                </div>
              </div>
            ))}
          </div>
        </section>

        <footer className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#64748B]">
          <span>
            Bu bakım karnesi araç sahibi tarafından OtoKarne üzerinde oluşturulan dijital kayıtlardan
            derlenmiştir.
          </span>
          <span className="font-mono">OtoKarne · Dijital Araç Bakım Karnesi</span>
        </footer>
      </div>

      {/* Lazy-loaded 1:1 A4 Print & PDF Preview Modal */}
      {previewOpen && (
        <Suspense fallback={null}>
          <PdfPreviewModal
            isOpen={previewOpen}
            filename={pdfFilename}
            preview={previewData}
            loading={previewLoading}
            error={previewError}
            isExportingPdf={isExportingPdf}
            onClose={() => setPreviewOpen(false)}
            onRetry={() => void generatePreview()}
            onSavePdf={() => void handleSavePdf()}
            onPrint={handlePrint}
          />
        </Suspense>
      )}
    </div>
  );
}
