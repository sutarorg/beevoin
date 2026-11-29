This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Environment variables

There are two templates, one per deployable app:

- **Web app (Next.js, repo root):** copy [`.env.example`](.env.example) to `.env.local`, or set the values in Vercel.
- **API (NestJS, `backend/`):** copy [`backend/.env.example`](backend/.env.example) to `backend/.env`, then run `node --env-file=.env dist/main.js`.

With `APP_ENV=production` or `staging` the API refuses to start until every integration (Supabase, Meta, Dodo, Resend, token encryption) is configured. Never commit real values.

### Instagram connection: Unified Login vs Instagram Login

Meta apps created since late October 2026 only offer the **Instagram API with Unified Login**, so that is Beevo's default (`META_LOGIN_MODE=unified`). Set `META_LOGIN_CONFIG_ID` to the Facebook Login for Business configuration ID from *Use cases → Manage messaging & content on Instagram → Customize → API setup with Unified login*. Customers log in with Instagram or Facebook. Their Instagram professional account must belong to a Meta business portfolio. Beevo receives a non-expiring business system user token, reads the shared accounts from `/me/assigned_instagram_accounts` and calls `graph.facebook.com`. Permissions: `instagram_basic`, `instagram_manage_comments`, `instagram_manage_messages`.

Older apps that still have *API setup with Instagram login* can keep `META_LOGIN_MODE=instagram`. No configuration ID is needed. Permissions: `instagram_business_basic`, `instagram_business_manage_comments`, `instagram_business_manage_messages`. Tokens are refreshed automatically before their 60-day expiry.

Both modes use the same webhook (`/v1/webhooks/meta`), redirect URI and database. Run `npm run db:migrate:deploy` (in `backend`, with `DIRECT_URL`) for the `20261129000100_unified_login` migration before deploying.
