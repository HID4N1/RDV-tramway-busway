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

## Frontend handoff

From the repository root:

```bash
cd frontend
npm ci
npm run dev
```

Open http://localhost:3000. Run `npm run lint` and `npm run build` for checks;
`npm start` serves the production build. No backend, API key, or environment
variable is needed for the five public pages.

| Public URL | Source file (relative to `frontend/`) |
| --- | --- |
| `/` | `src/app/page.tsx` |
| `/login` | `src/app/(auth)/login/page.tsx` |
| `/register` | `src/app/(auth)/register/page.tsx` |
| `/forgot-password` | `src/app/(auth)/forgot-password/page.tsx` |
| `/reset-password` | `src/app/(auth)/reset-password/page.tsx` |

Put landing images in `public/images/` (create as needed; reference as
`/images/...`), shared components in `src/components/` (create as needed),
landing styles in `src/app/page.module.css`, shared auth styles in
`src/app/(auth)/auth.module.css`, and global styles in `src/app/globals.css`.
The four auth pages share `src/app/(auth)/layout.tsx` and its home link;
`(auth)` does not appear in URLs.

Navigation is wired: landing → login/register, login → register/forgot-password,
and register/forgot-password/reset-password → login. Open `/reset-password`
directly to work on its UI. Login is shared by clients, admins, and supervisors;
registration is for clients only. Auth pages are French placeholders with no
submission handlers; the landing retains the starter design for UI work.

The UI teammate owns visual design, form layout, field validation, and
loading/error presentation. A placeholder submission must never claim that a
user signed in, an account was created, or an email was sent. Once the backend
contract is ready, put API calls in `src/services/` (create as needed). Leave
endpoint URLs, session handling, and redirects after successful authentication
for that integration.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
