export interface ThemedInvoiceLineItem {
  description: string;
  qty: string;
  unitPriceUsd: number;
  totalUsd: number;
}

export interface ThemedInvoicePdfOptions {
  issuerName: string;
  subtitle: string;
  invoiceNumber: string;
  status: string;
  issuedDate: string;
  periodText?: string;
  billedToTitle: string;
  billedToLines: string[];
  lineItems: ThemedInvoiceLineItem[];
  subtotalUsd: number;
  taxUsd: number;
  totalUsd: number;
  footerNote?: string;
}

export async function renderThemedInvoicePdf(
  opts: ThemedInvoicePdfOptions,
): Promise<Buffer> {
  const PDFDocumentModule = await import('pdfkit');
  const PDFDocument = PDFDocumentModule.default;
  const doc = new PDFDocument({ size: 'A4', margin: 44 });
  const chunks: Buffer[] = [];

  return new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - 88;
    const isPaid = opts.status.toUpperCase() === 'PAID';

    // Top brand accent stripe
    doc.rect(0, 0, pageWidth, 8).fill('#E8501C');

    // Warm header surface
    doc.rect(0, 8, pageWidth, 96).fill('#FAF9F7');
    doc.moveTo(0, 104).lineTo(pageWidth, 104).strokeColor('#EAE7E1').lineWidth(1).stroke();

    // Left: Issuer
    doc.fillColor('#111827').font('Helvetica-Bold').fontSize(18).text(opts.issuerName, 44, 28);
    doc
      .fillColor('#6B7280')
      .font('Helvetica')
      .fontSize(9.5)
      .text(opts.subtitle, 44, 52);

    // Right: Invoice Title + Number + Status Pill
    doc
      .fillColor('#E8501C')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('TAX INVOICE', pageWidth - 220, 26, { width: 176, align: 'right' });
    doc
      .fillColor('#111827')
      .font('Helvetica-Bold')
      .fontSize(13)
      .text(opts.invoiceNumber, pageWidth - 220, 42, { width: 176, align: 'right' });

    const pillColor = isPaid ? '#DCFCE7' : '#FEF3EB';
    const pillTextColor = isPaid ? '#15803D' : '#D95B26';
    const pillWidth = 74;
    const pillX = pageWidth - 44 - pillWidth;
    doc.roundedRect(pillX, 64, pillWidth, 20, 10).fill(pillColor);
    doc
      .fillColor(pillTextColor)
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(opts.status.toUpperCase(), pillX, 70, { width: pillWidth, align: 'center' });

    // Billed To & Invoice Details
    let y = 126;
    doc
      .roundedRect(44, y, contentWidth, 86, 8)
      .fillAndStroke('#FFFFFF', '#EAE7E1');

    doc
      .fillColor('#6B7280')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(opts.billedToTitle.toUpperCase(), 60, y + 14);

    let leftY = y + 28;
    opts.billedToLines.forEach((line, idx) => {
      doc
        .fillColor(idx === 0 ? '#111827' : '#4B5563')
        .font(idx === 0 ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(idx === 0 ? 10.5 : 9)
        .text(line, 60, leftY, { width: 250 });
      leftY += idx === 0 ? 16 : 13;
    });

    const rightX = pageWidth - 240;
    doc
      .fillColor('#6B7280')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text('INVOICE DETAILS', rightX, y + 14);
    doc
      .fillColor('#374151')
      .font('Helvetica')
      .fontSize(9)
      .text(`Issued Date: ${opts.issuedDate}`, rightX, y + 28)
      .text('Currency: USD ($)', rightX, y + 42);
    if (opts.periodText) {
      doc.text(`Billing Period: ${opts.periodText}`, rightX, y + 56, { width: 185 });
    }

    // Line items table
    y += 108;
    doc.roundedRect(44, y, contentWidth, 26, 4).fill('#111827');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8.5);
    doc.text('DESCRIPTION', 56, y + 9, { width: 240 });
    doc.text('QTY', 300, y + 9, { width: 55, align: 'right' });
    doc.text('UNIT (USD)', 365, y + 9, { width: 85, align: 'right' });
    doc.text('AMOUNT (USD)', 455, y + 9, { width: 85, align: 'right' });

    y += 28;
    opts.lineItems.forEach((item, idx) => {
      const rowHeight = 28;
      if (idx % 2 === 1) {
        doc.rect(44, y, contentWidth, rowHeight).fill('#FAF9F7');
      }
      doc.fillColor('#111827').font('Helvetica').fontSize(9.5);
      doc.text(item.description, 56, y + 8, { width: 240 });
      doc.text(item.qty, 300, y + 8, { width: 55, align: 'right' });
      doc.text(`$${item.unitPriceUsd.toFixed(2)}`, 365, y + 8, { width: 85, align: 'right' });
      doc.font('Helvetica-Bold').text(`$${item.totalUsd.toFixed(2)}`, 455, y + 8, {
        width: 85,
        align: 'right',
      });
      doc
        .moveTo(44, y + rowHeight)
        .lineTo(44 + contentWidth, y + rowHeight)
        .strokeColor('#F0EDE6')
        .lineWidth(0.75)
        .stroke();
      y += rowHeight;
    });

    // Totals box
    y += 18;
    const totalsX = pageWidth - 244;
    const totalsW = 200;
    doc.roundedRect(totalsX, y, totalsW, 82, 8).fillAndStroke('#FAF9F7', '#EAE7E1');

    doc.fillColor('#4B5563').font('Helvetica').fontSize(9.5);
    doc.text('Subtotal', totalsX + 14, y + 14);
    doc.text(`$${opts.subtotalUsd.toFixed(2)}`, totalsX + 14, y + 14, {
      width: totalsW - 28,
      align: 'right',
    });

    doc.text('Tax', totalsX + 14, y + 32);
    doc.text(`$${opts.taxUsd.toFixed(2)}`, totalsX + 14, y + 32, {
      width: totalsW - 28,
      align: 'right',
    });

    doc
      .moveTo(totalsX + 14, y + 50)
      .lineTo(totalsX + totalsW - 14, y + 50)
      .strokeColor('#EAE7E1')
      .lineWidth(1)
      .stroke();

    doc.fillColor('#E8501C').font('Helvetica-Bold').fontSize(11.5);
    doc.text('Total (USD)', totalsX + 14, y + 58);
    doc.text(`$${opts.totalUsd.toFixed(2)}`, totalsX + 14, y + 58, {
      width: totalsW - 28,
      align: 'right',
    });

    // Footer
    doc
      .fillColor('#9CA3AF')
      .font('Helvetica')
      .fontSize(8)
      .text(
        opts.footerNote || 'Thank you for your business. All amounts are in USD ($).',
        44,
        doc.page.height - 54,
        { width: contentWidth, align: 'center' },
      );

    doc.end();
  });
}

