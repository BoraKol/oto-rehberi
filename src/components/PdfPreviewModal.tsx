import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { A4PreviewResult } from '../utils/pdfExport';
import { ModalShell } from './ui/ModalShell';

interface PdfPreviewModalProps {
  isOpen: boolean;
  filename: string;
  preview: A4PreviewResult | null;
  loading: boolean;
  error: string | null;
  isExportingPdf: boolean;
  onClose: () => void;
  onRetry: () => void;
  onSavePdf: () => void;
  onPrint: () => void;
}

const ZOOM_STEPS = [0.75, 1, 1.25, 1.5] as const;

export function PdfPreviewModal({
  isOpen,
  filename,
  preview,
  loading,
  error,
  isExportingPdf,
  onClose,
  onRetry,
  onSavePdf,
  onPrint,
}: PdfPreviewModalProps) {
  const [zoomIndex, setZoomIndex] = useState<number>(1);

  useEffect(() => {
    if (isOpen) {
      setZoomIndex(1);
    }
  }, [isOpen]);

  const zoom = ZOOM_STEPS[zoomIndex];
  const sheetWidthPx = Math.round(620 * zoom);

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      labelledBy="pdf-preview-modal-title"
      maxWidthClass="max-w-5xl"
      zIndexClass="z-[70]"
      panelClassName="h-[92dvh] sm:h-[90dvh]"
      testId="pdf-preview-modal"
    >
      {/* Top Document Viewer Toolbar */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.08] bg-[#0B0F18] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/20 flex items-center justify-center text-[#F5B038] shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3
                id="pdf-preview-modal-title"
                className="text-sm font-bold text-[#F8FAFC] tracking-tight truncate"
              >
                PDF Baskı &amp; Sayfa Önizleme
              </h3>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums text-[#94A3B8]">
                <span>A4 Dikey · 210 × 297 mm</span>
                {preview && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#CBD5E1]">{preview.pageCount} Sayfa</span>
                  </>
                )}
                <span aria-hidden="true" className="hidden lg:inline">
                  ·
                </span>
                <span className="hidden lg:inline text-[#64748B] truncate max-w-[240px]">
                  {filename}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="PDF önizlemeyi kapat"
            className="sm:hidden p-2 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          <div
            role="group"
            aria-label="Önizleme yakınlaştırma"
            className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-[#070A11] border border-white/[0.08]"
          >
            <button
              type="button"
              data-testid="pdf-zoom-out"
              disabled={zoomIndex === 0}
              onClick={() => setZoomIndex((i) => Math.max(0, i - 1))}
              aria-label="Uzaklaştır"
              className="p-1.5 rounded-md text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span
              data-testid="pdf-zoom-value"
              className="px-2 text-[11px] font-mono tabular-nums font-medium text-[#E2E8F0] min-w-[44px] text-center"
            >
              %{Math.round(zoom * 100)}
            </span>
            <button
              type="button"
              data-testid="pdf-zoom-in"
              disabled={zoomIndex === ZOOM_STEPS.length - 1}
              onClick={() => setZoomIndex((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))}
              aria-label="Yakınlaştır"
              className="p-1.5 rounded-md text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onPrint}
            disabled={loading || isExportingPdf}
            className="cockpit-btn-secondary inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Yazdır
          </button>

          <button
            type="button"
            onClick={onSavePdf}
            disabled={loading || isExportingPdf}
            className="cockpit-btn-primary inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg text-xs font-semibold disabled:opacity-65 whitespace-nowrap cursor-pointer"
          >
            {isExportingPdf ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Kaydediliyor...
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">PDF Olarak Kaydet</span>
                <span className="sm:hidden">PDF Kaydet</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="close-pdf-preview-modal"
            onClick={onClose}
            aria-label="PDF önizlemeyi kapat"
            className="hidden sm:inline-flex p-2 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable A4 Paper Preview Stage */}
      <div className="flex-1 overflow-auto bg-[#070A11] px-3 sm:px-8 py-5 sm:py-8">
        {loading ? (
          <div className="h-full min-h-[300px] flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-7 h-7 text-[#F5B038] animate-spin" />
            <div className="space-y-1">
              <div className="text-sm font-semibold text-[#F8FAFC]">
                A4 baskı önizlemesi hazırlanıyor...
              </div>
              <div className="text-xs text-[#94A3B8]">
                Kenar boşlukları ve sayfa yerleşimi gerçek PDF çıktısına göre hesaplanıyor.
              </div>
            </div>
          </div>
        ) : error ? (
          <div className="h-full min-h-[300px] flex flex-col items-center justify-center gap-4 text-center max-w-md mx-auto">
            <div className="w-11 h-11 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/25 flex items-center justify-center text-[#FCA5A5]">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="text-sm font-semibold text-[#F8FAFC]">Önizleme oluşturulamadı</div>
              <p className="text-xs text-[#94A3B8] leading-relaxed">{error}</p>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg cockpit-btn-secondary text-xs font-semibold text-[#F8FAFC] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Tekrar Dene
            </button>
          </div>
        ) : preview ? (
          <div
            className={`flex flex-col items-center gap-8 mx-auto ${
              zoom > 1 ? 'min-w-fit' : 'w-full'
            }`}
          >
            {preview.pages.map((page) => (
              <div
                key={page.pageNumber}
                data-testid={`pdf-preview-page-${page.pageNumber}`}
                className="flex flex-col items-center gap-2.5 w-full"
              >
                <div
                  className="relative bg-[#FFFFFF] rounded-[3px] border border-[#CBD5E1]/80 shadow-[0_24px_65px_-18px_rgba(0,0,0,0.9)] overflow-hidden transition-[width] duration-150"
                  style={{
                    width: zoom <= 1 ? `min(100%, ${sheetWidthPx}px)` : `${sheetWidthPx}px`,
                    aspectRatio: `${preview.pageWidthMm} / ${preview.pageHeightMm}`,
                  }}
                >
                  <img
                    src={page.dataUrl}
                    alt={`A4 Satış Bakım Karnesi — Sayfa ${page.pageNumber}`}
                    className="absolute block select-none pointer-events-none"
                    style={{
                      left: `${page.offsetXPercent}%`,
                      top: `${page.offsetYPercent}%`,
                      width: `${page.widthPercent}%`,
                      height: `${page.heightPercent}%`,
                    }}
                  />
                </div>

                <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#64748B]">
                  <span className="text-[#94A3B8]">
                    Sayfa {page.pageNumber} / {preview.pageCount}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{preview.marginMm} mm kenar boşluğu</span>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* Footer Info Bar */}
      <div className="px-4 sm:px-5 py-2.5 border-t border-white/[0.08] bg-[#0B0F18] flex items-center justify-between gap-3 text-[11px] text-[#64748B] shrink-0">
        <span>
          Önizlenen sayfa yerleşimi, indirilecek PDF dosyası ve A4 baskı çıktısıyla birebir
          aynıdır.
        </span>
        <span className="hidden sm:inline font-mono text-[#475569]">ESC ile kapat</span>
      </div>
    </ModalShell>
  );
}
