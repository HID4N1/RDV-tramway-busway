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

You can start editing the page by modifying `src/app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Public pages handoff

From `frontend/`, run `npm ci` to install locked dependencies, then `npm run dev`
and open http://localhost:3000. Checks: `npm run lint` and `npm run build`;
`npm start` serves the production build.

| Public URL | Source file (relative to `frontend/`) |
| --- | --- |
| `/` | `src/app/page.tsx` |
| `/login` | `src/app/(auth)/login/page.tsx` |
| `/register` | `src/app/(auth)/register/page.tsx` |
| `/forgot-password` | `src/app/(auth)/forgot-password/page.tsx` |
| `/reset-password` | `src/app/(auth)/reset-password/page.tsx` |

Put landing images in `public/images/` (create as needed; reference as
`/images/...`), landing styles in `src/app/page.module.css`, shared auth styles
in `src/app/(auth)/auth.module.css`, and reusable components in `src/components/`
(create as needed). The auth wrapper is `src/app/(auth)/layout.tsx`; `(auth)`
does not appear in URLs.

Intended links for the feature work: landing → `/login` or `/register`, login →
`/forgot-password`, and register → `/login`. Use one `/login` for client, admin,
and supervisor roles. Public registration must create client accounts only.
These links and account behavior are not implemented yet.

Currently `/` is the Next.js starter screen with external resource links. All
four auth screens are heading-only placeholders; their shared “Retour à
l’accueil” link points to `/`. Client, admin, and supervisor screens are also
placeholders: role navigation links work, the client reservation list links to
the “Nouvelle réservation” page, and reservation detail pages display the URL
ID. `/admin` redirects to `/admin/dashboard`. There are no auth forms, reservation
submissions, account creation, role enforcement, or backend integration yet.
Landing design, auth forms, and backend integration remain assigned feature work.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
