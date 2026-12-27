// T9: reading a Receipt draft out of recognized text — the OCR adapter's own
// boundary. Whatever engine produced the lines, this is what the confirm step gets.

import { readReceipt, type RecognizedLine } from '../readReceipt';

const TODAY = '2026-07-27';

/** One line per printed row, as an engine reports a receipt photographed squarely. */
function printed(...rows: string[]): RecognizedLine[] {
  return rows.map((text, index) => ({ text, x: 200, y: index * 40, height: 30, angle: 0 }));
}

const amountOf = (...rows: string[]) => readReceipt(printed(...rows), TODAY).amountMinor;

describe('amount', () => {
  it('reads the total, in minor units', () => {
    expect(amountOf('Latte 12.00', 'Muffin 8.50', 'TOTAL RM 20.50', 'CASH 50.00')).toBe(2050);
  });

  it('joins a label to the amount printed across the page from it', () => {
    // An engine reads down each column, so the two arrive nowhere near each other.
    const lines: RecognizedLine[] = [
      { text: 'Latte', x: 40, y: 115, height: 30, angle: 0 },
      { text: 'TOTAL', x: 40, y: 155, height: 30, angle: 0 },
      { text: '12.00', x: 440, y: 113, height: 30, angle: 0 },
      { text: '12.70', x: 440, y: 161, height: 30, angle: 0 },
    ];
    expect(readReceipt(lines, TODAY).amountMinor).toBe(1270);
  });

  it.each([
    // Across 500px, 3 degrees moves a row by 26px: nearly onto its neighbour.
    ['clockwise', 3, 26],
    ['anticlockwise', -3, -26],
  ])('keeps rows together in a photo tilted %s', (_, degrees, drop) => {
    const angle = (degrees * Math.PI) / 180;
    const row = (label: string, amount: string, y: number): RecognizedLine[] => [
      { text: label, x: 0, y, height: 20, angle },
      { text: amount, x: 500, y: y + drop, height: 20, angle },
    ];
    const lines = [
      ...row('Nasi', '8.00', 100),
      ...row('Teh', '2.50', 130),
      ...row('TOTAL', '10.50', 160),
      ...row('CASH', '20.00', 190),
    ];
    expect(readReceipt(lines, TODAY).amountMinor).toBe(1050);
  });

  it('reads a total printed on the line below its label', () => {
    expect(amountOf('Latte 12.00', 'Muffin 8.50', 'TOTAL', 'RM 20.50', 'CASH 50.00')).toBe(2050);
  });

  it.each([
    ['1,234.50', 123450],
    ['12,50', 1250],
    ['RM12.50', 1250],
    ['12 .50', 1250],
  ])('understands an amount written %p', (written, minor) => {
    expect(amountOf(`Total ${written}`)).toBe(minor);
  });

  it.each([
    ['a subtotal', ['Subtotal 10.00', 'Sub Total 10.00', 'SST 6% 0.60', 'Total 10.60'], 1060],
    ['a tax summary', ['Total 10.60', 'Tax Summary', 'Total 10.00 0.60'], 1060],
    ['a tax total', ['Total 10.60', 'Total SST 0.60'], 1060],
    ['savings', ['Total 10.60', 'Total Savings 30.00'], 1060],
    ['cash and change', ['Total 10.60', 'Total Cash 50.00', 'Change 39.40'], 1060],
    ['a quantity', ['Total Qty 12.00', 'Total 10.60'], 1060],
  ])('is not fooled by %s', (_, rows, minor) => {
    expect(amountOf(...rows)).toBe(minor);
  });

  it('keeps a total that says it includes tax', () => {
    expect(amountOf('Latte 12.00', 'Total (incl. SST) 12.72', 'Cash 20.00')).toBe(1272);
  });

  it('takes the total after cash rounding', () => {
    expect(amountOf('Total 12.52', 'Rounding -0.02', 'Total 12.50')).toBe(1250);
    expect(amountOf('Total 12.52', 'Rounding -0.02', 'Nett Total 12.50', 'Total 12.52')).toBe(1250);
  });

  it('knows a total named as rounded', () => {
    expect(amountOf('Total Sales incl. SST 15.32', 'Total after rounding 15.30')).toBe(1530);
  });

  it('takes the net amount after a discount', () => {
    expect(amountOf('Total 30.00', 'Member Discount -5.00', 'Net Amount 25.00')).toBe(2500);
    // Before tax, "net" means something else.
    expect(amountOf('Net Amount 10.00', 'SST 0.60', 'Total 10.60')).toBe(1060);
  });

  it('takes what was paid only when no other total is printed', () => {
    expect(amountOf('Nasi 8.00', 'Teh 2.50', 'Total Paid 10.50', 'Cash 20.00')).toBe(1050);
    expect(amountOf('Total 10.50', 'Total Paid 20.00', 'Change 9.50')).toBe(1050);
  });

  it('reads a total sharing its row with a count', () => {
    expect(amountOf('Eggs 12.00', 'Total Qty: 3   Total 31.40')).toBe(3140);
  });

  it('reads a balance due', () => {
    expect(amountOf('Balance Due 45.00')).toBe(4500);
  });

  it('reads a Malay receipt', () => {
    expect(amountOf('Nasi Lemak 8.00', 'JUMLAH 8.00', 'TUNAI 10.00', 'BAKI 2.00')).toBe(800);
  });

  it('falls back to the largest charge when no total is legible', () => {
    expect(amountOf('Latte 12.00', 'Muffin 8.50', 'T0TA1 20.50', 'Cash 50.00', 'Change 29.50')).toBe(
      2050,
    );
  });

  it.each([
    ['nothing printed', []],
    ['no amounts', ['Thank you', 'Please come again']],
    ['only a date and a rate', ['27.07.2026', 'SST 6.00%']],
    ['a zero total', ['Total 0.00']],
    ['a figure past what Kira can log', ['Total 1,234,567.00']],
  ])('leaves the amount for the user given %s', (_, rows) => {
    expect(amountOf(...rows)).toBeNull();
  });
});

describe('day', () => {
  const dayOf = (...rows: string[]) => readReceipt(printed(...rows), TODAY).day;

  it.each([
    '26/07/2026',
    '26-07-26',
    '26.07.2026',
    '2026-07-26',
    '2026/07/26 14:05:33',
    '26 Jul 2026',
    '26-JUL-26',
    '26 Julai 2026',
    'July 26, 2026',
    'Date: 26/7/2026 2:05 PM',
  ])('reads %p', (written) => {
    expect(dayOf('KEDAI KOPI', written, 'Total 5.00')).toBe('2026-07-26');
  });

  it('reads an ambiguous date day-first, as Malaysia writes it', () => {
    expect(dayOf('05/07/2026')).toBe('2026-07-05');
  });

  it('reads a month-first date when it can be nothing else', () => {
    expect(dayOf('07/26/2026')).toBe('2026-07-26');
  });

  it.each([
    ['nothing dated', 'Total 5.00'],
    ['a date that does not exist', '31/02/2026'],
    ['a day still to come', '28/07/2026'],
    ['a longer number', 'Tel 012-07-265512'],
  ])('leaves the day for the user given %s', (_, row) => {
    expect(dayOf(row)).toBeNull();
  });

  it('skips a date it cannot use for one it can', () => {
    expect(dayOf('Return by 26/08/2026', '26/07/2026')).toBe('2026-07-26');
  });
});

describe('merchant', () => {
  const merchantOf = (...rows: string[]) => readReceipt(printed(...rows), TODAY).merchant;

  it('reads the name at the top', () => {
    expect(merchantOf('Starbucks KLCC', 'Lot 241, Jalan Ampang', 'Total 12.50')).toBe(
      'Starbucks KLCC',
    );
  });

  it('drops the company registration around the name', () => {
    expect(merchantOf('JAYA GROCER SDN. BHD. (123456-X)', 'Total 5.00')).toBe('JAYA GROCER');
    expect(merchantOf('99 SPEED MART S/B (519537-X)', 'Total 5.00')).toBe('99 SPEED MART');
  });

  it.each([
    ['a heading', 'TAX INVOICE'],
    ['a cash heading', 'CASH SALES'],
    ['a greeting', 'Welcome to'],
    ['a stray mark', '* ~ 8'],
    ['a date', '26/07/2026 14:05'],
    ['a phone number', 'Tel: 03-2166 1234'],
    ['a registration number', '(519537-X)'],
  ])('looks past %s', (_, row) => {
    expect(merchantOf(row, 'Kedai Kopi', 'Total 5.00')).toBe('Kedai Kopi');
  });

  it('does not mistake a name for a month', () => {
    expect(merchantOf('7 MART 24', 'Total 5.00')).toBe('7 MART 24');
  });

  it('leaves the merchant for the user when the items start first', () => {
    expect(merchantOf('Receipt', 'Latte 12.00', 'Muffin', 'Total 20.50')).toBe('');
  });
});
