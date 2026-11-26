import { formatLocalIsoDate, slugifyAscii } from '../domain/formatters';
import type { Vehicle } from '../types/vehicle';

export interface PdfPageSlice {
  sourceY: number;
  sourceHeight: number;
  renderWidthMm: number;
  renderHeightMm: number;
  offsetXMm: number;
  offsetYMm: number;
}

export interface A4PdfLayout {
  pageWidthMm: number;
  pageHeightMm: number;
  marginMm: number;
  mode: 'single-page' | 'multi-page';
  pages: PdfPageSlice[];
}

export interface A4PdfLayoutOptions {
  pageWidthMm?: number;
  pageHeightMm?: number;
  marginMm?: number;
  singlePageFitTolerance?: number;
}

/**
 * Builds a clean, ASCII-safe PDF filename for a vehicle's A4 resale report.
 */
export function buildResalePdfFilename(
  vehicle: Pick<Vehicle, 'year' | 'brand' | 'model'>,
  date: Date = new Date(),
): string {
  const vehicleSlug = slugifyAscii(`${vehicle.year} ${vehicle.brand} ${vehicle.model}`);
  const safeVehiclePart = vehicleSlug || 'arac';
  return `otokarne-${safeVehiclePart}-bakim-karnesi-${formatLocalIsoDate(date)}.pdf`;
}

/**
 * Computes A4 portrait page layout and optional multi-page slice bounds from a captured canvas.
 */
export function computeA4PdfLayout(
  canvasWidthPx: number,
  canvasHeightPx: number,
  options: A4PdfLayoutOptions = {},
): A4PdfLayout {
  if (!Number.isFinite(canvasWidthPx) || canvasWidthPx <= 0) {
    throw new Error('Geçersiz rapor genişliği.');
  }
  if (!Number.isFinite(canvasHeightPx) || canvasHeightPx <= 0) {
    throw new Error('Geçersiz rapor yüksekliği.');
  }

  const pageWidthMm = options.pageWidthMm ?? 210;
  const pageHeightMm = options.pageHeightMm ?? 297;
  const marginMm = options.marginMm ?? 10;
  const singlePageFitTolerance = options.singlePageFitTolerance ?? 1.08;

  const printableWidthMm = pageWidthMm - marginMm * 2;
  const printableHeightMm = pageHeightMm - marginMm * 2;
  const heightAtFullWidthMm = (canvasHeightPx / canvasWidthPx) * printableWidthMm;

  if (heightAtFullWidthMm <= printableHeightMm) {
    return {
      pageWidthMm,
      pageHeightMm,
      marginMm,
      mode: 'single-page',
      pages: [
        {
          sourceY: 0,
          sourceHeight: canvasHeightPx,
          renderWidthMm: printableWidthMm,
          renderHeightMm: heightAtFullWidthMm,
          offsetXMm: marginMm,
          offsetYMm: marginMm,
        },
      ],
    };
  }

  if (heightAtFullWidthMm <= printableHeightMm * singlePageFitTolerance) {
    const scaleFactor = printableHeightMm / heightAtFullWidthMm;
    const renderWidthMm = printableWidthMm * scaleFactor;
    const renderHeightMm = printableHeightMm;
    return {
      pageWidthMm,
      pageHeightMm,
      marginMm,
      mode: 'single-page',
      pages: [
        {
          sourceY: 0,
          sourceHeight: canvasHeightPx,
          renderWidthMm,
          renderHeightMm,
          offsetXMm: (pageWidthMm - renderWidthMm) / 2,
          offsetYMm: marginMm,
        },
      ],
    };
  }

  const pxPerMm = canvasWidthPx / printableWidthMm;
  const maxSliceHeightPx = Math.floor(printableHeightMm * pxPerMm);
  const pages: PdfPageSlice[] = [];
  let cursorY = 0;

  while (cursorY < canvasHeightPx) {
    const remainingPx = canvasHeightPx - cursorY;
    const sliceHeight = Math.min(maxSliceHeightPx, remainingPx);
    const renderHeightMm = sliceHeight / pxPerMm;

    pages.push({
      sourceY: cursorY,
      sourceHeight: sliceHeight,
      renderWidthMm: printableWidthMm,
      renderHeightMm,
      offsetXMm: marginMm,
      offsetYMm: marginMm,
    });

    cursorY += sliceHeight;
  }

  return {
    pageWidthMm,
    pageHeightMm,
    marginMm,
    mode: 'multi-page',
    pages,
  };
}

export interface A4PreviewPagePlacement {
  pageNumber: number;
  offsetXPercent: number;
  offsetYPercent: number;
  widthPercent: number;
  heightPercent: number;
}

export interface A4PreviewPage extends A4PreviewPagePlacement {
  dataUrl: string;
}

export interface A4PreviewResult {
  pageCount: number;
  pageWidthMm: number;
  pageHeightMm: number;
  marginMm: number;
  mode: 'single-page' | 'multi-page';
  pages: A4PreviewPage[];
}

export function computePreviewPagePlacement(layout: A4PdfLayout): A4PreviewPagePlacement[] {
  return layout.pages.map((slice, index) => ({
    pageNumber: index + 1,
    offsetXPercent: Number(((slice.offsetXMm / layout.pageWidthMm) * 100).toFixed(4)),
    offsetYPercent: Number(((slice.offsetYMm / layout.pageHeightMm) * 100).toFixed(4)),
    widthPercent: Number(((slice.renderWidthMm / layout.pageWidthMm) * 100).toFixed(4)),
    heightPercent: Number(((slice.renderHeightMm / layout.pageHeightMm) * 100).toFixed(4)),
  }));
}

function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

async function captureA4SlicedPages(
  element: HTMLElement,
): Promise<{ layout: A4PdfLayout; pageDataUrls: string[] }> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with available system/web fonts
    }
  }

  const { default: html2canvas } = await import('html2canvas-pro');
  const captureWidthPx = Math.max(element.scrollWidth, 794);

  const fullCanvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    allowTaint: false,
    backgroundColor: '#FFFFFF',
    logging: false,
    windowWidth: Math.max(window.innerWidth, 1024),
    onclone: (_clonedDoc, clonedEl) => {
      clonedEl.style.width = `${captureWidthPx}px`;
      clonedEl.style.maxWidth = `${captureWidthPx}px`;
      clonedEl.style.margin = '0';
      clonedEl.style.borderRadius = '0';
      clonedEl.style.border = 'none';
      clonedEl.style.boxShadow = 'none';
      clonedEl.style.backgroundColor = '#FFFFFF';
    },
  });

  try {
    const layout = computeA4PdfLayout(fullCanvas.width, fullCanvas.height);

    if (layout.mode === 'single-page') {
      return {
        layout,
        pageDataUrls: [fullCanvas.toDataURL('image/png')],
      };
    }

    const sliceCanvas = document.createElement('canvas');
    try {
      const sliceCtx = sliceCanvas.getContext('2d');
      if (!sliceCtx) {
        throw new Error('PDF sayfası oluşturmak için çizim bağlamı başlatılamadı.');
      }

      const pageDataUrls = layout.pages.map((page) => {
        sliceCanvas.width = fullCanvas.width;
        sliceCanvas.height = page.sourceHeight;
        sliceCtx.fillStyle = '#FFFFFF';
        sliceCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
        sliceCtx.drawImage(
          fullCanvas,
          0,
          page.sourceY,
          fullCanvas.width,
          page.sourceHeight,
          0,
          0,
          sliceCanvas.width,
          page.sourceHeight,
        );
        return sliceCanvas.toDataURL('image/png');
      });

      return { layout, pageDataUrls };
    } finally {
      releaseCanvas(sliceCanvas);
    }
  } finally {
    releaseCanvas(fullCanvas);
  }
}

export async function renderElementToA4PreviewPages(
  element: HTMLElement,
): Promise<A4PreviewResult> {
  const { layout, pageDataUrls } = await captureA4SlicedPages(element);
  const placements = computePreviewPagePlacement(layout);

  return {
    pageCount: layout.pages.length,
    pageWidthMm: layout.pageWidthMm,
    pageHeightMm: layout.pageHeightMm,
    marginMm: layout.marginMm,
    mode: layout.mode,
    pages: placements.map((placement, idx) => ({
      ...placement,
      dataUrl: pageDataUrls[idx],
    })),
  };
}

export async function exportElementToA4Pdf(
  element: HTMLElement,
  filename: string,
): Promise<{ pageCount: number; filename: string }> {
  const [{ jsPDF }, { layout, pageDataUrls }] = await Promise.all([
    import('jspdf'),
    captureA4SlicedPages(element),
  ]);

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  layout.pages.forEach((page, index) => {
    if (index > 0) {
      pdf.addPage('a4', 'portrait');
    }

    pdf.addImage(
      pageDataUrls[index],
      'PNG',
      page.offsetXMm,
      page.offsetYMm,
      page.renderWidthMm,
      page.renderHeightMm,
      undefined,
      'FAST',
    );
  });

  pdf.save(filename);

  return {
    pageCount: layout.pages.length,
    filename,
  };
}
