import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildResalePdfFilename,
  computeA4PdfLayout,
  computePreviewPagePlacement,
} from './pdfExport.ts';

test('buildResalePdfFilename transliterates Turkish characters into clean ASCII PDF name', () => {
  const filename = buildResalePdfFilename(
    {
      year: 2021,
      brand: 'Škoda / Çift',
      model: 'İ20 Özgün Şehir Üstü',
    },
    new Date(2026, 10, 26),
  );

  assert.equal(filename, 'otokarne-2021-koda-cift-i20-ozgun-sehir-ustu-bakim-karnesi-2026-11-26.pdf');
});

test('buildResalePdfFilename formats standard Turkish vehicle name cleanly', () => {
  const filename = buildResalePdfFilename(
    {
      year: 2021,
      brand: 'Opel',
      model: 'Corsa 1.2 Turbo',
    },
    new Date(2026, 4, 9),
  );

  assert.equal(filename, 'otokarne-2021-opel-corsa-1-2-turbo-bakim-karnesi-2026-05-09.pdf');
});

test('computeA4PdfLayout places normal A4 sheet on a single page at full printable width', () => {
  const layout = computeA4PdfLayout(1588, 1960);

  assert.equal(layout.mode, 'single-page');
  assert.equal(layout.pages.length, 1);
  assert.equal(layout.pages[0].offsetXMm, 10);
  assert.equal(layout.pages[0].offsetYMm, 10);
  assert.equal(layout.pages[0].renderWidthMm, 190);
  assert.ok(layout.pages[0].renderHeightMm < 277);
});

test('computeA4PdfLayout scales slightly tall single-page report proportionally to avoid orphan page', () => {
  // Printable aspect ratio is 277 / 190 = 1.4579.
  // 1.52 ratio is ~4.3% taller -> within 8% single-page tolerance.
  const layout = computeA4PdfLayout(1000, 1520);

  assert.equal(layout.mode, 'single-page');
  assert.equal(layout.pages.length, 1);
  assert.equal(layout.pages[0].renderHeightMm, 277);
  assert.ok(layout.pages[0].renderWidthMm < 190);
  assert.ok(layout.pages[0].offsetXMm > 10);
});

test('computeA4PdfLayout slices long multi-page reports contiguously without gaps or overlap', () => {
  const totalHeight = 3800;
  const layout = computeA4PdfLayout(1000, totalHeight);

  assert.equal(layout.mode, 'multi-page');
  assert.equal(layout.pages.length, 3);

  let covered = 0;
  for (const page of layout.pages) {
    assert.equal(page.sourceY, covered);
    assert.equal(page.renderWidthMm, 190);
    assert.ok(page.renderHeightMm <= 277.01);
    covered += page.sourceHeight;
  }
  assert.equal(covered, totalHeight);
});

test('computeA4PdfLayout rejects invalid canvas dimensions', () => {
  assert.throws(() => computeA4PdfLayout(0, 1000));
  assert.throws(() => computeA4PdfLayout(1000, -50));
});

test('computePreviewPagePlacement maps A4 margins and page dimensions to accurate percentages', () => {
  const singleLayout = computeA4PdfLayout(1588, 1960);
  const singlePlacement = computePreviewPagePlacement(singleLayout);
  assert.equal(singlePlacement.length, 1);
  assert.equal(singlePlacement[0].pageNumber, 1);
  // 10mm / 210mm = 4.7619%, 190mm / 210mm = 90.4762%
  assert.ok(Math.abs(singlePlacement[0].offsetXPercent - 4.7619) < 0.01);
  assert.ok(Math.abs(singlePlacement[0].widthPercent - 90.4762) < 0.01);
  assert.ok(singlePlacement[0].heightPercent > 0 && singlePlacement[0].heightPercent <= 93.3);

  const multiLayout = computeA4PdfLayout(1000, 3800);
  const multiPlacement = computePreviewPagePlacement(multiLayout);
  assert.equal(multiPlacement.length, 3);
  assert.deepEqual(
    multiPlacement.map((p) => p.pageNumber),
    [1, 2, 3],
  );
});

