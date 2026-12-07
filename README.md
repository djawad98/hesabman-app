# Hesabman

Manual expense entry interrupts bookkeeping, especially on mobile. Hesabman turns spoken requests into editable accounting cards so users can review amounts and transaction details before saving them.

## How it works

Next.js routes transcribe audio and classify intent. Transaction cards collect edits before a write. Actual Budget provides the ledger, balances, and reports, and IndexedDB keeps the pending queue on the device.

Review adds a step to voice entry, but keeps transcription errors out of the ledger until the user confirms. Development requires a separate Actual Budget test ledger.

[Live demo](https://hesabman.pages.dev/) · [Case study](https://djawadg.ir/work/hesabman/)

## Run locally

Use Node.js 22 for the Actual Budget SQLite dependency.

```sh
npm ci
cp .env.example .env.local
npm test
npm run dev
```

Configure the Actual Budget server, test ledger sync ID, and model credentials in `.env.local`. The test checks currency and Persian date formatting without an external service. GitHub Actions runs the test and `npm run build` for pushes and pull requests.
