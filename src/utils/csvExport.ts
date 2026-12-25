import type { FirestoreBookingDoc } from '../firebase/adminService';

function csvCell(val: unknown): string {
  const raw = String(val ?? '');
  // Neutralize spreadsheet formula injection (=, +, -, @)
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportBookingsCsv(bookings: FirestoreBookingDoc[]) {
  const headers = [
    'Booking ID',
    'Status',
    'Customer Name',
    'Customer Email',
    'Route',
    'Package',
    'Departure Date',
    'Passengers',
    'Requested Seats',
    'Assigned Seats',
    'Flight ID',
    'Estimated USD',
    'Email Status',
    'Special Requests',
    'Admin Note',
  ];

  const rows = bookings.map((b) =>
    [
      b.id,
      b.status,
      b.customerName,
      b.customerEmail,
      b.routeName,
      b.packageName,
      b.departureDate,
      b.passengers,
      (b.requestedSeats || []).join(' '),
      (b.assignedSeats || []).join(' '),
      b.flightId || '',
      b.estimatedTotalUsd,
      b.emailStatus,
      b.specialRequests,
      b.adminNote,
    ]
      .map(csvCell)
      .join(',')
  );

  const csv = [headers.map(csvCell).join(','), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `celestial-voyages-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
