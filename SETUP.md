# Live Quantity Snapshot: setup

One app with two portals:

| Portal | Address | Who | What they can do |
|---|---|---|---|
| **User portal** | `https://your-site.com` | Customers | Browse products, filter, cart, download catalogue. No login. |
| **Admin portal** | `https://your-site.com/admin` | The owner | Log in with a password and choose which Google Sheet the user portal shows |

Nothing is deployed on Google. There's no Google Cloud project, no API key and no Apps Script.
The app's own small server reads the sheet through its share link.

---

## Run it on your computer

1. Install Node.js 18 or newer.
2. Create a `.env` file in the project folder:
   ```
   ADMIN_PASSWORD=choose-a-strong-password
   ```
3. Run:
   ```
   npm install
   npm run dev
   ```
4. Open:
   - User portal: <http://localhost:5173>
   - Admin portal: <http://localhost:5173/admin>

## Connect the Google Sheet (admin)

1. In Google Sheets, click **Share**. Under **General access**, choose **Anyone with the link**, role **Viewer**.
2. Open the **tab** that has the products and copy the link from the browser's address bar.
3. Go to `/admin`, log in, paste the link, click **Check sheet**, review the preview, then click **Publish to user portal**.

Customers now see that sheet. Edits in the sheet appear on the user portal within about a minute.
To switch to another sheet or tab later, repeat these steps.

> The sheet link is stored on the server and is never sent to customers' browsers.

## Put it online (production)

Use any host that runs Node.js, for example a VPS, Render, Railway, or Hostinger/cPanel Node.js hosting.

```
npm install
npm run build
npm start
```

Environment variables to set on the host:

| Variable | Required | Meaning |
|---|---|---|
| `ADMIN_PASSWORD` | Yes | Password for `/admin` |
| `PORT` | No | Port to listen on (default 3000; most hosts set this for you) |
| `DATA_DIR` | No | Folder where the connected sheet is saved (default `./data`) |

**Important:** the connected sheet is saved to `data/config.json`. On hosts whose disk resets on every deploy
(Render or Railway without a volume), attach a persistent disk and set `DATA_DIR` to it. Otherwise the admin
has to reconnect the sheet after each deploy.

Static-only hosts (Netlify or Vercel static, GitHub Pages) **won't work**, because the server is needed.

## Change the admin password

Change `ADMIN_PASSWORD` on the host (or in `.env`) and restart the app.
After 10 wrong passwords, admin login locks for 15 minutes.

## Troubleshooting

| Message | Fix |
|---|---|
| "Sheet isn't shared" | Share → General access → **Anyone with the link** → Viewer |
| "Tab wasn't found" | Open the right tab and copy the link again (it contains `#gid=…`) |
| "Set ADMIN_PASSWORD…" | Add `ADMIN_PASSWORD` to `.env` or the host's environment, then restart |
| "Server not running" | Start the app with `npm run dev` (local) or `npm start` (production) |
| "No stock column found" | Add a **Ready Stock** column (see the column guide in the admin portal) |
