# On-device OCR (ML Kit) behind an adapter

The PRD left "in-house vs. third-party" OCR open. Kira reads receipts **on the
phone with Google ML Kit**, through `@react-native-ml-kit/text-recognition`, and
parses the recognized text itself.

## Decision

- **On-device only.** ADR-0005 rules out a network in v1, and a receipt photo says
  where someone was and what they bought. That excludes Textract and similar cloud
  services, although they return parsed fields and read poor photos better.
- **One interface.** `ReceiptScanner` (`src/ocr/receiptScanner.ts`) takes a photo and
  returns a draft: amount, merchant, day. The confirm step sees only that, and `core`
  sees only an ordinary Expense with source `ocr`. Changing provider changes neither.
- **Kira parses the text.** ML Kit returns lines, not fields. `readReceipt` is pure and
  works from any engine's lines, provided they carry their **position**: receipts put
  labels and amounts in separate columns, which engines report apart.
- **Photos are never kept.** Each is deleted once read, successfully or not. This meets
  the "receipt images encrypted at rest" requirement by having none at rest.
  The exception is the moment before reading finishes: if the app is killed then, that
  photo stays in the app's private cache until the OS clears it.

## Considered options

- **`expo-text-extractor`** — an Expo module that uses Apple Vision on iOS, but returns
  text without positions, so a total can't be matched to its label.
- **`expo-mlkit-ocr`** — returns positions, but is pre-1.0 and much less used.

## Consequences

- Scan needs a dev build. In Expo Go recognition is unavailable, so the confirm step
  opens empty, to be filled in by hand.
- ML Kit needs iOS 15.5 or later, which Expo SDK 57's own minimum of 16.4 covers. The
  package bundles recognition models for scripts Kira doesn't use, which adds to the
  app's size.
- A receipt can't be looked at again later. Keeping images would need encrypted file
  storage and a decision of its own.
