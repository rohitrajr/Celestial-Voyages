import { formatUsd, type BookingInquiryRecord } from '../data/spaceplaneTours';

/**
 * Generates and downloads a crisp PNG Fictional Boarding Pass / Inquiry Receipt.
 * Explicitly labels unconfirmed inquiries so visitors never mistake them for confirmed tickets.
 */
export function downloadBoardingPassPng(record: BookingInquiryRecord, preferredSeat?: string) {
  const w = 1080;
  const h = 440;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Deep cosmic slate gradient backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#070b14');
  bg.addColorStop(0.55, '#0e1729');
  bg.addColorStop(1, '#10213d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle decorative gold orbital arc on right stub
  ctx.strokeStyle = 'rgba(212, 168, 95, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(900, 220, 220, 95, -0.35, 0, Math.PI * 2);
  ctx.stroke();

  // Outer fine gold border
  ctx.strokeStyle = 'rgba(212, 168, 95, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // Vertical perforation line separating stub
  ctx.save();
  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.moveTo(776, 30);
  ctx.lineTo(776, h - 30);
  ctx.stroke();
  ctx.restore();

  // Top left emblem (Celestial Voyages logo mark)
  ctx.save();
  ctx.translate(64, 70);
  ctx.strokeStyle = '#d4a85f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(242,244,248,0.88)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 8, -0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#d4a85f';
  ctx.beginPath();
  ctx.arc(17, -8, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Header text
  ctx.fillStyle = '#f5f7fb';
  ctx.font = '600 28px Georgia, "Times New Roman", serif';
  ctx.fillText('Celestial Voyages', 102, 72);
  ctx.fillStyle = '#9aa3b2';
  ctx.font = '500 13px "Inter", system-ui, sans-serif';
  ctx.fillText('CELESTIAL A350-S  ·  LUNAR BASE ALPHA DEPARTURE', 102, 95);

  // Honest status badge (top right of main section)
  const isAccepted = record.deliveryStatus === 'accepted';
  const badgeText = isAccepted
    ? 'INQUIRY RECEIVED — UNCONFIRMED'
    : 'INQUIRY RECEIPT — UNCONFIRMED';
  ctx.fillStyle = isAccepted ? 'rgba(84, 194, 134, 0.16)' : 'rgba(212, 168, 95, 0.18)';
  ctx.fillRect(450, 48, 294, 34);
  ctx.strokeStyle = isAccepted ? 'rgba(84, 194, 134, 0.55)' : 'rgba(212, 168, 95, 0.65)';
  ctx.lineWidth = 1;
  ctx.strokeRect(450, 48, 294, 34);
  ctx.fillStyle = isAccepted ? '#9ae8bc' : '#f2dfb8';
  ctx.font = '600 12px "Inter", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, 597, 70);
  ctx.textAlign = 'left';

  // Helper for labeled fields
  const field = (label: string, value: string, x: number, y: number, valSize = 20, color = '#f5f7fb') => {
    ctx.fillStyle = '#8b96a8';
    ctx.font = '500 11px "Inter", system-ui, sans-serif';
    ctx.fillText(label.toUpperCase(), x, y);
    ctx.fillStyle = color;
    ctx.font = `600 ${valSize}px "Inter", system-ui, sans-serif`;
    ctx.fillText(value, x, y + 26);
  };

  // Horizontal divider
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.moveTo(46, 122);
  ctx.lineTo(744, 122);
  ctx.stroke();

  // Main passenger & voyage fields
  field('Passenger', record.customerName || 'Guest Traveler', 48, 162, 24);
  field('Reference', record.reference, 450, 162, 22, '#e6c68a');

  field('Selected Route', record.routeName, 48, 240, 22);
  field('Departure Date', record.departureDate || 'TBD', 450, 240, 20);

  const seatText = record.seats.length > 0 ? record.seats.join(', ') : preferredSeat || 'Assigned at Boarding';
  field('Seat Preference(s)', seatText.length > 26 ? `${seatText.slice(0, 24)}…` : seatText, 48, 318, 17);
  field('Package Tier', record.packageName, 360, 318, 18);
  field('Guests', `${record.passengers} / 20`, 560, 318, 18);

  // Disclaimer footer
  ctx.fillStyle = '#7b879c';
  ctx.font = '400 11px "Inter", system-ui, sans-serif';
  ctx.fillText(
    'Fictional space tourism showcase receipt · No real flight booked · No payment charged.',
    48,
    396
  );

  // Right stub summary
  ctx.fillStyle = '#e6c68a';
  ctx.font = '600 12px "Inter", system-ui, sans-serif';
  ctx.fillText('BOARDING PREVIEW', 808, 72);

  field('Aircraft', 'A350-S', 808, 126, 22);
  field('Ref Code', record.reference, 808, 198, 19, '#e6c68a');
  field('Seat', record.seats[0] || preferredSeat || 'TBD', 808, 268, 24);
  field('Est. Price*', formatUsd(record.estimatedTotalUsd), 808, 336, 18, '#f5f7fb');

  // Subtle decorative barcode bars on bottom-right stub
  ctx.fillStyle = 'rgba(242,244,248,0.65)';
  const bx = 808;
  const by = 382;
  for (let i = 0; i < 36; i++) {
    const bw = (i * 7 + record.reference.length) % 3 === 0 ? 4 : 2;
    if (i % 4 !== 1) ctx.fillRect(bx + i * 6, by, bw, 22);
  }

  const link = document.createElement('a');
  link.download = `celestial-voyages-receipt-${record.reference}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
