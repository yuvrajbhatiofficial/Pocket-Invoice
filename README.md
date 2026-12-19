# Pocket Invoice

A simple invoice maker that lives on your phone. Pick a client, add what you did and the price, and share a clean PDF on WhatsApp, email or anywhere else.

- Works offline, once opened
- No sign-up, no server, no monthly fee. Your data never leaves your device
- Installs to the home screen like a normal app (iPhone, Android, desktop)
- PDF invoices with your logo, tax, discount and payment details
- GST ready for India: CGST + SGST split, IGST, HSN/SAC column, amount in words, round off
- UPI QR code on rupee invoices, with the exact amount filled in
- Any currency: INR, USD, EUR, GBP, AED and more, or set your own
- Invoice status: draft, sent, overdue, paid
- WhatsApp payment reminder in one tap
- Client list with what each client owes
- Backup and restore with one file
- Light and dark mode

## What's in the folder

| File | What it is |
|---|---|
| `index.html` | The app page and its styles |
| `app.js` | The screens |
| `core.js` | Invoice maths, PDF maker, QR codes |
| `sw.js` | Lets the app work offline |
| `manifest.webmanifest` | App name and icon for the home screen |
| `icons/` | App icons |

Plain HTML, CSS and JavaScript. No build step and no libraries to install.

## Put it online (free)

Any static web host works: GitHub Pages, Netlify, Cloudflare Pages, Vercel. Upload the files as they are. The site must be served over https for offline mode to work (all of these do that).

To try it on your computer first, run a local server in this folder, for example `python3 -m http.server`, and open http://localhost:8000.

## Install on a phone

- **iPhone:** open the link in Safari, tap the Share button, then **Add to Home Screen**.
- **Android:** open the link in Chrome, tap the menu, then **Install app** or **Add to Home screen**.

## Make it yours

- **App name:** change `Pocket Invoice` in `index.html` (the `<title>` and `brandName`), `manifest.webmanifest` and `APP_NAME` in `app.js`. The home screen name is `apple-mobile-web-app-title` in `index.html` and `short_name` in the manifest.
- **Icon:** replace the PNG files in `icons/` with your own, same sizes.
- **Colours:** the app colours are the CSS variables at the top of `index.html`. The invoice accent colour can be picked inside the app, in Settings.
- **After any change:** edit `VERSION` at the top of `sw.js` (for example `pocket-invoice-1.0.1`) so installed copies pick up the new files.

## Good to know

- Data is saved in the browser on that device. Deleting the app or clearing Safari's website data deletes it too, so export a backup from Settings now and then.
- Each device has its own data. To move to a new phone, export a backup on the old one and restore it on the new one.
- PDF pages are made as high quality images, so every language and currency sign prints exactly as on screen. The text inside the PDF can't be selected or searched.
- One tax rate per invoice. For items with different GST rates, make separate invoices.
- The UPI QR shows only when the currency is INR and a UPI ID is set in Settings > Payment details.

## License

See `LICENSE.txt`.
