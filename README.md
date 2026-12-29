# Weekly money tracker

A budget app that runs in the browser and installs on a phone. No account, no server, no tracking.

- Every record is saved on the device that made it. Nothing personal is in this repository.
- Receipts are read on the device. The photo is never uploaded.
- It works without internet after the first visit.

## Put it online with GitHub Pages

1. On github.com, create a new **public** repository, for example `money`. (Free accounts can only use Pages with a public repository.)
2. Open the repository, choose **uploading an existing file**, and drag in everything from this folder, including the `icons` and `vendor` folders. Press **Commit changes**.
3. Go to **Settings > Pages**. Under **Branch**, choose `main` and `/ (root)`, then **Save**.
4. After a minute or two the app is at `https://YOUR-USERNAME.github.io/money/`.

## Install it on a phone

- iPhone: open the link in Safari, tap **Share**, then **Add to Home Screen**. Open it from the icon before entering anything.
- Android: open the link in Chrome, open the menu, then **Install app**.

## Backups

Never upload a `money-backup-....json` file here. It holds all your records and this repository is public.

## Changing the app

When you change a file, also change `VERSION` in `sw.js` so phones pick up the new version.

## Parts made by others

`vendor/` holds Tesseract.js and its English data (Apache 2.0) and the Geist font (SIL Open Font License).
