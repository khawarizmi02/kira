// The OCR adapter (T9): a receipt photo in, a Receipt draft out.
//
// This interface is all the app knows about OCR. Another provider means another
// implementation here; the confirm step and `core` don't change (ADR-0007).

import TextRecognition, { type TextLine } from '@react-native-ml-kit/text-recognition';
import { File } from 'expo-file-system';
import type { LocalDay } from '../core';
import { readReceipt, type ReceiptDraft, type RecognizedLine } from './readReceipt';

export interface ReceiptScanner {
  /**
   * Read a receipt photo. Takes ownership of the photo and deletes it once read.
   *
   * Never rejects: a photo that can't be read is an empty draft, because the user
   * can always fill in the confirm step by hand.
   */
  scan(photoUri: string, today: LocalDay): Promise<ReceiptDraft>;
}

const UNREADABLE: ReceiptDraft = { amountMinor: null, merchant: '', day: null };

/** ML Kit's on-device text recognition — the photo never leaves the phone. */
export const receiptScanner: ReceiptScanner = {
  async scan(photoUri, today) {
    try {
      const { blocks } = await TextRecognition.recognize(photoUri);
      const lines = blocks.flatMap((block) => block.lines).flatMap(toRecognizedLine);
      return readReceipt(lines, today);
    } catch {
      // Includes hosts without the native module, such as Expo Go.
      return UNREADABLE;
    } finally {
      deletePhoto(photoUri);
    }
  },
};

/** ML Kit's line as `readReceipt` wants it; none if ML Kit didn't say where it was. */
function toRecognizedLine({ text, frame, cornerPoints }: TextLine): RecognizedLine[] {
  if (!frame) {
    return [];
  }
  const middle = { x: frame.left + frame.width / 2, y: frame.top + frame.height / 2 };
  if (!cornerPoints) {
    return [{ text, ...middle, height: frame.height, angle: 0 }];
  }
  // The frame is an upright box around the line, so only the corners — clockwise from
  // the text's own top left — say how it is tilted and how tall it really is.
  const [topLeft, topRight, , bottomLeft] = cornerPoints;
  return [
    {
      text,
      ...middle,
      height: Math.hypot(bottomLeft.x - topLeft.x, bottomLeft.y - topLeft.y),
      angle: Math.atan2(topRight.y - topLeft.y, topRight.x - topLeft.x),
    },
  ];
}

/** The camera leaves photos in an unencrypted cache, so none outlives its reading. */
function deletePhoto(uri: string): void {
  try {
    new File(uri).delete();
  } catch {
    // Already gone, or the OS will clear the cache; the scan itself still stands.
  }
}
