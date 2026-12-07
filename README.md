# Hesabman

A voice-first accounting app with editable transaction cards. Next.js routes transcribe audio and classify intent. Actual Budget provides transactions, balances, and reports.

[Live demo](https://hesabman.pages.dev/) · [Case study](https://djawadg.ir/work/hesabman/)

## Run locally with Node.js 22

```sh
npm ci
cp .env.example .env.local
npm run dev
npm run build
```

Configure a dedicated Actual Budget test file, an OpenAI-compatible speech and text endpoint, and a Jev intent model. Set the server URL, sync ID, and application credentials locally. Use a test ledger for development. The public snapshot omits private environment files and proposal assets.
