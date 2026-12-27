// Reading a Receipt draft out of recognized text (T9).
//
// Pure, and independent of the engine that did the recognizing: it takes lines of
// text and where they sat on the page. Everything here is a best guess for the user
// to confirm, so a field it can't make out is left empty rather than invented.

import { MAX_AMOUNT_MINOR, fromLocalDay, toLocalDay, type LocalDay } from '../core';

/** One run of text an engine recognized, and where it sat in the photo. */
export interface RecognizedLine {
  readonly text: string;
  /** The middle of the line, in pixels from the photo's top left. */
  readonly x: number;
  readonly y: number;
  /** How tall the text itself is, whatever its angle. */
  readonly height: number;
  /** How far the text is turned clockwise from level, in radians. */
  readonly angle: number;
}

/** What could be read off a receipt, for the user to confirm or correct. */
export interface ReceiptDraft {
  /** The total in minor units, or null when it couldn't be read. */
  readonly amountMinor: number | null;
  /** Who was paid; empty when it couldn't be read. */
  readonly merchant: string;
  /** The day printed on the receipt, or null when it couldn't be read. */
  readonly day: LocalDay | null;
}

/** Turn the page level, going by the angle most of its text sits at. */
function level(lines: readonly RecognizedLine[]): RecognizedLine[] {
  const angles = lines.map((line) => line.angle).sort((a, b) => a - b);
  const tilt = angles[Math.floor(angles.length / 2)] ?? 0;
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  return lines.map((line) => ({
    ...line,
    x: line.x * cos + line.y * sin,
    y: line.y * cos - line.x * sin,
  }));
}

/**
 * The receipt's printed rows, top to bottom. Engines report columns separately, so
 * "TOTAL" and its amount only come back together by where they sat on the page.
 */
function printedRows(lines: readonly RecognizedLine[]): string[] {
  const rows: RecognizedLine[][] = [];
  for (const line of level(lines).sort((a, b) => a.y - b.y)) {
    const row = rows[rows.length - 1];
    const previous = row?.[row.length - 1];
    const sameRow =
      previous !== undefined && line.y - previous.y < Math.min(line.height, previous.height) / 2;
    if (row && sameRow) {
      row.push(line);
    } else {
      rows.push([line]);
    }
  }
  return rows.map((row) =>
    row
      .sort((a, b) => a.x - b.x)
      .map((line) => line.text)
      .join(' '),
  );
}

/**
 * An amount with its sen: "12.50", "1,234.50", "12,50". The guards on either side
 * keep out negatives, percentages and pieces of a dotted date.
 */
const MONEY =
  /(?<![\d.,-])(\d{1,3}(?:,\d{3})+|\d+)(?:\s?\.\s?|,)(\d{2})(?!\d|[.,]\s?\d|\s?%)/g;

/** The amounts in a row that Kira could log, in minor units. */
function amountsIn(row: string): number[] {
  // Digits are joined, never parsed as a decimal, so no float exists (ADR-0006).
  return [...row.matchAll(MONEY)]
    .map(([, major = '', minor = '']) => Number(`${major.replace(/,/g, '')}${minor}`))
    .filter((amount) => amount > 0 && amount <= MAX_AMOUNT_MINOR);
}

/** Rows whose amount is what was owed in the end. */
const FINAL_TOTAL =
  /\b(?:(?:grand|nett?|final|rounded)\s+total|total\s+(?:payable|due|rounded|after\s+rounding)|(?:amount|balance)\s+(?:due|payable)|jumlah\s+besar)\b/i;
const TOTAL = /\b(?:total|amount|jumlah|amaun)\b(?!\s+paid)/i;
/** What is owed after a discount — or, when a total follows, only the sum before tax. */
const NET_AMOUNT = /\bnett?\s+amount\b/i;
/** The total, or the cash handed over; so only trusted when no other total is printed. */
const TOTAL_PAID = /\b(?:total|amount)\s+paid\b/i;
/** Rows whose amount is not what was spent: part of it, or the cash handed over. */
const NOT_SPENT =
  /\bsub\W?total\b|\b(?:savings?|discount|diskaun|qty|quantity|kuantiti|cash|tunai|tendered|(?<!(?:total|amount)\s)paid|change|baki|balance(?!\s+(?:due|payable))|points?|(?<!after\s)rounding)\b/i;
/** A count of items, which can share a row with the total. */
const ITEM_COUNT = /\b(?:total\s+)?(?:qty|quantity|kuantiti)\W*\d+(?![\d.,])/gi;
const TAX = /\b(?:tax|sst|gst|cukai)\b/i;
const TAX_INCLUDED = /\bincl/i;

/** Rounding to the nearest 5 sen moves a cash total by at most this much. */
const CASH_ROUNDING_MINOR = 2;

/** The amounts on total rows, one per row, in printed order. */
function totalsOn(rows: readonly string[], label: RegExp): number[] {
  return rows.flatMap((row, index) => {
    if (!label.test(row) || !isSpend(row)) {
      return [];
    }
    const below = rows[index + 1] ?? '';
    // The row below only answers for this label if it carries nothing but an amount.
    const amount =
      amountsIn(row).pop() ?? (/^[\s\d.,RM]+$/i.test(below) ? amountsIn(below).pop() : undefined);
    return amount === undefined ? [] : [amount];
  });
}

function isSpend(row: string): boolean {
  return !NOT_SPENT.test(row) && (!TAX.test(row) || TAX_INCLUDED.test(row));
}

/**
 * What was spent, in minor units: the final total if one is named, else the last
 * total printed, else the largest charge.
 */
function readAmount(printed: readonly string[]): number | null {
  const rows = printed.map((row) => row.replace(ITEM_COUNT, ' '));

  const net = rows.findIndex((row) => NET_AMOUNT.test(row));
  const labels = [FINAL_TOTAL, TOTAL, TOTAL_PAID];
  if (net !== -1 && totalsOn(rows.slice(net + 1), TOTAL).length === 0) {
    labels.splice(1, 0, NET_AMOUNT);
  }

  for (const label of labels) {
    const totals = totalsOn(rows, label);
    // The last total is the rounded one, unless it is really a tax summary's — and
    // those are smaller by far more than rounding explains.
    const floor = Math.max(...totals) - CASH_ROUNDING_MINOR;
    const last = totals.filter((amount) => amount >= floor).pop();
    if (last !== undefined) {
      return last;
    }
  }
  const charges = rows.filter(isSpend).flatMap(amountsIn);
  return charges.length > 0 ? Math.max(...charges) : null;
}

/** Months by the start of their name, in English and Malay. */
const MONTHS: Readonly<Record<string, number>> = {
  jan: 1, feb: 2, mar: 3, mac: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7,
  aug: 8, ogo: 8, sep: 9, sept: 9, oct: 10, okt: 10, nov: 11, dec: 12, dis: 12,
};
/** An abbreviated or full month — the endings are spelled out so "Mart" isn't March. */
const MONTH_NAME =
  `(${Object.keys(MONTHS).join('|')})` +
  '(?:uary|uari|ruary|ruari|ch|il|e|y|i|ai|ust|os|s|ember|ober)?(?![a-z])';

const YEAR_FIRST = /(?<![\d/.-])(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?!\d)/g;
const DAY_FIRST = /(?<![\d/.-])(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/g;
const DAY_THEN_NAME = new RegExp(
  `(?<!\\d)(\\d{1,2})[\\s/.-]*${MONTH_NAME}[\\s/.,-]*(\\d{4}|\\d{2})(?![\\d:])`,
  'gi',
);
const NAME_THEN_DAY = new RegExp(`\\b${MONTH_NAME}[\\s.]*(\\d{1,2})[\\s,]+(\\d{4})(?!\\d)`, 'gi');

/** The day a printed date names, or null when there is no such day. */
function toDay(year: string, month: number, date: number): LocalDay | null {
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = `${year.length === 2 ? `20${year}` : year}-${pad(month)}-${pad(date)}`;
  // Round-tripping catches a date like 31 Feb, which would roll into March.
  return toLocalDay(fromLocalDay(day)) === day ? day : null;
}

/** Every date printed in a row, however it is written. */
function daysIn(row: string): LocalDay[] {
  const monthOf = (name = '') => MONTHS[name.toLowerCase()] ?? 0;
  const days = [
    ...[...row.matchAll(YEAR_FIRST)].map(([, y = '', m, d]) => toDay(y, Number(m), Number(d))),
    // Malaysia writes the day first; the other order only when that names no day.
    ...[...row.matchAll(DAY_FIRST)].map(
      ([, a, b, y = '']) => toDay(y, Number(b), Number(a)) ?? toDay(y, Number(a), Number(b)),
    ),
    ...[...row.matchAll(DAY_THEN_NAME)].map(([, d, m, y = '']) => toDay(y, monthOf(m), Number(d))),
    ...[...row.matchAll(NAME_THEN_DAY)].map(([, m, d, y = '']) => toDay(y, monthOf(m), Number(d))),
  ];
  return days.filter((day): day is LocalDay => day !== null);
}

/** The first date printed that has already come: a receipt records a past purchase. */
function readDay(rows: readonly string[], today: LocalDay): LocalDay | null {
  return rows.flatMap(daysIn).find((day) => day <= today) ?? null;
}

/** Rows that head a receipt without naming who issued it. */
const NOT_A_MERCHANT =
  /^\W*(?:(?:simplified\s+)?(?:tax\s+)?(?:invoice|receipt)|resit|invois|cash\s+(?:bill|sale)s?|official\s+receipt|welcome|selamat\s+datang|thank\s+you|terima\s+kasih|tel|phone|fax|date|tarikh|time|table|order|bill\s+no|reg|co\.?\s+(?:reg|no)|(?:sst|gst|tax)\s+(?:id|no|reg)|www\.|https?:)(?![a-z])/i;

/** How a company is registered, which is not what anyone calls it. */
const REGISTRATION = /\([^)]*\d{4,}[^)]*\)|\b(?:sdn\.?\s*)?bhd\b\.?|\bs\/b\b/gi;

/** Who was paid: the first name printed above the items. */
function readMerchant(rows: readonly string[]): string {
  const firstItem = rows.findIndex((row) => amountsIn(row).length > 0);
  const header = firstItem === -1 ? rows : rows.slice(0, firstItem);
  for (const row of header) {
    const name = row.replace(REGISTRATION, ' ').replace(/\s+/g, ' ').trim();
    const letters = name.match(/\p{L}/gu)?.length ?? 0;
    if (letters >= 2 && !NOT_A_MERCHANT.test(name) && daysIn(name).length === 0) {
      return name;
    }
  }
  return '';
}

/** Read what a receipt says was spent, where, and when. */
export function readReceipt(lines: readonly RecognizedLine[], today: LocalDay): ReceiptDraft {
  const rows = printedRows(lines);
  return {
    amountMinor: readAmount(rows),
    merchant: readMerchant(rows),
    day: readDay(rows, today),
  };
}
