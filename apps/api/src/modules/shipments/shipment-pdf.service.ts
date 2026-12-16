import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';

export interface PdfBrandingOptions {
  displayName?: string | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  logoUrl?: string | null;
}

interface PrintableShipment {
  shipmentRef: string | null;
  trackingNumber: string;
  shipmentType: string;
  selectedService: string;
  paymentType: string;
  senderName: string;
  senderPhone: string;
  pickupAddress: string;
  originCity: string;
  originState: string;
  originPostalCode: string;
  receiverName: string;
  receiverPhone: string;
  destinationAddress: string;
  destinationCity: string;
  destinationState: string;
  destinationPostalCode: string;
  parcelDescription: string;
  weightLbs: { toString(): string };
  packageQuantity: number;
  codAmountUsd: { toString(): string };
  freightFeeUsd: { toString(): string };
  createdAt: Date;
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function resolveBranding(brandingOrName?: PdfBrandingOptions | string) {
  if (typeof brandingOrName === 'string') {
    return {
      displayName: brandingOrName.trim() || 'Axleway',
      primaryColor: '#111827',
      accentColor: '#E8501C',
    };
  }
  const displayName = brandingOrName?.displayName?.trim() || 'Axleway';
  const primaryColor =
    brandingOrName?.primaryColor && HEX_COLOR_RE.test(brandingOrName.primaryColor)
      ? brandingOrName.primaryColor
      : '#111827';
  const accentColor =
    brandingOrName?.accentColor && HEX_COLOR_RE.test(brandingOrName.accentColor)
      ? brandingOrName.accentColor
      : '#E8501C';
  return { displayName, primaryColor, accentColor };
}

@Injectable()
export class ShipmentPdfService {
  async generateLabelPdf(
    shipment: PrintableShipment,
    brandingOrName?: PdfBrandingOptions | string,
  ): Promise<Buffer> {
    const { displayName, primaryColor, accentColor } = resolveBranding(brandingOrName);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: [288, 432], margin: 16 }); // 4x6 inches
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Branded top header banner
      doc.rect(0, 0, 288, 48).fill(accentColor);
      doc
        .fillColor('#FFFFFF')
        .fontSize(12)
        .font('Helvetica-Bold')
        .text(displayName.toUpperCase(), 16, 12, { width: 190, ellipsis: true });
      doc
        .fontSize(7.5)
        .font('Helvetica')
        .text(`${shipment.selectedService} · ${shipment.shipmentType}`, 16, 29, { width: 256 });

      // Tracking number card
      doc.roundedRect(16, 60, 256, 54, 8).fillAndStroke('#FAF9F7', '#EAE7E1');
      doc
        .fillColor('#8A8F98')
        .fontSize(7)
        .font('Helvetica-Bold')
        .text('TRACKING NUMBER', 26, 68);
      doc
        .fillColor(primaryColor)
        .fontSize(15)
        .font('Helvetica-Bold')
        .text(shipment.trackingNumber, 26, 80, { width: 236 });
      if (shipment.shipmentRef) {
        doc
          .fillColor('#4B5563')
          .fontSize(7.5)
          .font('Helvetica')
          .text(`Ref: ${shipment.shipmentRef}`, 26, 99);
      }

      // Ship To card
      doc.roundedRect(16, 124, 256, 108, 8).fillAndStroke('#FFFFFF', '#EAE7E1');
      doc
        .fillColor(accentColor)
        .fontSize(7.5)
        .font('Helvetica-Bold')
        .text('SHIP TO', 26, 134);
      doc
        .fillColor(primaryColor)
        .fontSize(10.5)
        .font('Helvetica-Bold')
        .text(shipment.receiverName, 26, 146, { width: 236 });
      doc
        .fillColor('#4B5563')
        .fontSize(8)
        .font('Helvetica')
        .text(shipment.receiverPhone, 26, 161)
        .text(shipment.destinationAddress, 26, 174, { width: 236 });
      doc
        .fillColor(primaryColor)
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .text(
          `${shipment.destinationCity}, ${shipment.destinationState} ${shipment.destinationPostalCode}`,
          26,
          202,
          { width: 236 },
        );

      // Ship From section
      doc.roundedRect(16, 242, 256, 56, 8).fillAndStroke('#FAF9F7', '#EAE7E1');
      doc
        .fillColor('#8A8F98')
        .fontSize(7)
        .font('Helvetica-Bold')
        .text('FROM', 26, 251);
      doc
        .fillColor(primaryColor)
        .fontSize(8)
        .font('Helvetica-Bold')
        .text(`${shipment.senderName} (${shipment.senderPhone})`, 26, 262, { width: 236 });
      doc
        .fillColor('#4B5563')
        .fontSize(7.5)
        .font('Helvetica')
        .text(
          `${shipment.originCity}, ${shipment.originState} ${shipment.originPostalCode}`,
          26,
          276,
          { width: 236 },
        );

      // Parcel & Payment card
      doc.roundedRect(16, 308, 256, 82, 8).fillAndStroke('#FEF3EB', '#FADAC6');
      doc
        .fillColor(primaryColor)
        .fontSize(8)
        .font('Helvetica')
        .text(`Contents: ${shipment.parcelDescription}`, 26, 318, { width: 236 });
      doc.text(
        `Weight: ${shipment.weightLbs.toString()} lbs   |   Qty: ${shipment.packageQuantity}`,
        26,
        336,
      );
      doc
        .fillColor(accentColor)
        .fontSize(9.5)
        .font('Helvetica-Bold')
        .text(
          `Payment: ${shipment.paymentType}${
            shipment.paymentType === 'COD' ? `  ·  COD $${shipment.codAmountUsd.toString()}` : ''
          }`,
          26,
          356,
          { width: 236 },
        );

      // Footer
      doc
        .fillColor('#8A8F98')
        .fontSize(7)
        .font('Helvetica')
        .text(`Issued by ${displayName}`, 16, 404, { width: 256, align: 'center' });

      doc.end();
    });
  }

  async generateInvoicePdf(
    shipment: PrintableShipment,
    brandingOrName?: PdfBrandingOptions | string,
  ): Promise<Buffer> {
    const { displayName, primaryColor, accentColor } = resolveBranding(brandingOrName);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 40 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Top accent stripe + warm header surface
      doc.rect(0, 0, 595.28, 8).fill(accentColor);
      doc.rect(0, 8, 595.28, 92).fill('#FAF9F7');

      doc
        .fillColor(primaryColor)
        .fontSize(20)
        .font('Helvetica-Bold')
        .text(displayName, 40, 28, { width: 320 });
      doc
        .fillColor(accentColor)
        .fontSize(9.5)
        .font('Helvetica-Bold')
        .text('FREIGHT & SHIPPING INVOICE', 40, 56);

      // Right-aligned metadata
      doc
        .fillColor('#4B5563')
        .fontSize(9)
        .font('Helvetica')
        .text(`Tracking #: ${shipment.trackingNumber}`, 360, 30, { width: 195, align: 'right' })
        .text(`Reference: ${shipment.shipmentRef ?? 'N/A'}`, 360, 45, {
          width: 195,
          align: 'right',
        })
        .text(`Issued: ${shipment.createdAt.toISOString().slice(0, 10)}`, 360, 60, {
          width: 195,
          align: 'right',
        });

      // Shipper & Consignee cards
      doc.roundedRect(40, 122, 248, 102, 10).fillAndStroke('#FAF9F7', '#EAE7E1');
      doc
        .fillColor(accentColor)
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .text('SHIPPER (FROM)', 54, 136);
      doc
        .fillColor(primaryColor)
        .fontSize(10.5)
        .font('Helvetica-Bold')
        .text(shipment.senderName, 54, 152, { width: 220 });
      doc
        .fillColor('#4B5563')
        .fontSize(9)
        .font('Helvetica')
        .text(shipment.senderPhone, 54, 168)
        .text(
          `${shipment.pickupAddress}, ${shipment.originCity}, ${shipment.originState} ${shipment.originPostalCode}`,
          54,
          184,
          { width: 220 },
        );

      doc.roundedRect(307, 122, 248, 102, 10).fillAndStroke('#FAF9F7', '#EAE7E1');
      doc
        .fillColor(accentColor)
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .text('CONSIGNEE (TO)', 321, 136);
      doc
        .fillColor(primaryColor)
        .fontSize(10.5)
        .font('Helvetica-Bold')
        .text(shipment.receiverName, 321, 152, { width: 220 });
      doc
        .fillColor('#4B5563')
        .fontSize(9)
        .font('Helvetica')
        .text(shipment.receiverPhone, 321, 168)
        .text(
          `${shipment.destinationAddress}, ${shipment.destinationCity}, ${shipment.destinationState} ${shipment.destinationPostalCode}`,
          321,
          184,
          { width: 220 },
        );

      // Charges Table Header
      doc.roundedRect(40, 248, 515, 28, 6).fill(primaryColor);
      doc
        .fillColor('#FFFFFF')
        .fontSize(9)
        .font('Helvetica-Bold')
        .text('SHIPMENT CHARGES (USD)', 54, 258);

      // Charges Table Body
      doc.roundedRect(40, 282, 515, 106, 8).fillAndStroke('#FFFFFF', '#EAE7E1');
      doc
        .fillColor('#4B5563')
        .fontSize(9.5)
        .font('Helvetica')
        .text(`Description: ${shipment.parcelDescription}`, 54, 296, { width: 485 })
        .text(`Service Level: ${shipment.selectedService} (${shipment.shipmentType})`, 54, 316)
        .text(
          `Weight / Quantity: ${shipment.weightLbs.toString()} lbs / ${shipment.packageQuantity} pc(s)`,
          54,
          336,
        )
        .text(`Payment Method: ${shipment.paymentType}`, 54, 356);

      // Total Box
      doc.roundedRect(40, 404, 515, 64, 10).fillAndStroke('#FEF3EB', '#FADAC6');
      doc
        .fillColor(primaryColor)
        .fontSize(12)
        .font('Helvetica-Bold')
        .text('Freight Fee', 56, 420)
        .fillColor(accentColor)
        .text(`USD $${shipment.freightFeeUsd.toString()}`, 350, 420, {
          width: 188,
          align: 'right',
        });

      if (shipment.paymentType === 'COD') {
        doc
          .fillColor('#4B5563')
          .fontSize(10)
          .font('Helvetica-Bold')
          .text('COD Collection Amount', 56, 442)
          .text(`USD $${shipment.codAmountUsd.toString()}`, 350, 442, {
            width: 188,
            align: 'right',
          });
      }

      // White-label footer
      doc
        .fillColor('#8A8F98')
        .fontSize(8.5)
        .font('Helvetica')
        .text(
          `${displayName} · White-Label Logistics Document · Generated ${new Date().toISOString().slice(0, 10)}`,
          40,
          770,
          { width: 515, align: 'center' },
        );

      doc.end();
    });
  }
}
