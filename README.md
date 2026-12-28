# qxInfo.net — Trading Community

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/quotexprouk/promo.qxInfo.net)

## One-Click Render Blueprint Deploy

1. Push/sync this updated project to GitHub (`quotexprouk/promo.qxInfo.net`).
2. Click the **Deploy to Render** button above (or go to **Render Dashboard → New → Blueprint** and select `quotexprouk/promo.qxInfo.net`).
3. Render automatically reads `render.yaml`, installs dependencies with Node 22, builds `./dist`, configures SPA routing, and serves the PWA with HTTPS.

## Post-Deploy Firebase Setup

1. **Google Sign-In Authorized Domains:**
   Open [Firebase Authentication Settings](https://console.firebase.google.com/project/gen-lang-client-0348628354/authentication/settings) and add your live Render domain (without `https://`) under **Authorized domains**.
2. **Publish Firestore Security Rules:**
   Open [Firestore Rules](https://console.firebase.google.com/project/gen-lang-client-0348628354/firestore/databases/ai-studio-ce8c0647-ff89-4191-9917-2f596a382722/rules), copy the contents of `firestore.rules`, paste them in the console, and click **Publish**.

## Local Development

```bash
npm install
npm run dev
```
