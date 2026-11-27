# Live Quantity Snapshot: setup

Two portals hosted on Vercel, plus one small backend on Render:

| Portal | Address | Who | What they can do |
|---|---|---|---|
| **User portal** | `https://your-site.vercel.app` | Customers | Browse products, filter, cart, download catalogue. No login. |
| **Admin portal** | `https://your-site.vercel.app/admin` | The owner | Log in with a password and choose which Google Sheet the user portal shows |

Nothing is deployed on Google. There's no Google Cloud project, no API key and no Apps Script.
The app's own small server reads the sheet through its share link.

## Folders

| Folder | What | Hosted on |
|---|---|---|
| `frontend/` | React + Vite: the user portal and the admin portal | Vercel |
| `backend/` | Small Node API (no dependencies): password check, reads the sheet | Render |

---

## Run it on your computer

1. Install Node.js 18.11 or newer.
2. Create `backend/.env` (see `backend/.env.example`):
   ```
   ADMIN_PASSWORD=choose-a-strong-password
   ```
3. From the project folder, run:
   ```
   npm run install:all
   npm run dev
   ```
   This starts the backend on port 3000 and the frontend on port 5173. The frontend forwards `/api` to the backend.
   To run them separately, use `npm run dev` inside `backend/` and inside `frontend/`, in two terminals.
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

The **pages** go on **Vercel** and the **backend** goes on **Render**. Deploy Render first, because Vercel needs its URL.

### 1. Backend on Render

Click **New → Web Service**, connect this GitHub repo, then fill in:

| Setting | Value |
|---|---|
| Language | Node |
| Branch | `main` |
| Root Directory | `backend` |
| Build Command | `npm install` |
| Start Command | `npm start` |

Environment variables:

| Variable | Required | Value |
|---|---|---|
| `ADMIN_PASSWORD` | Yes | Password for `/admin` |
| `ALLOWED_ORIGINS` | Yes | The Vercel address, e.g. `https://your-site.vercel.app`. Separate several with commas, no trailing `/` |
| `DATA_DIR` | No | Only with a paid Render disk: its mount path, e.g. `/var/data` |

To check it works, open `https://your-api.onrender.com/api/health`. It should show `{"ok":true}`.

### 2. Pages on Vercel

Click **Add New → Project** and import this GitHub repo. Set **Root Directory** to `frontend`.
Vercel then reads `frontend/vercel.json` (Vite, build `npm run build`, output `dist`).

Environment variable:

| Variable | Value |
|---|---|
| `VITE_API_URL` | The Render address, e.g. `https://your-api.onrender.com` |

`VITE_` variables are baked in at build time, so **redeploy on Vercel after changing it**.

### 3. Keep the backend awake (free plan)

Render's free plan sleeps after 15 minutes without traffic. The GitHub Action in
`.github/workflows/keep-render-alive.yml` pings `/api/health` every 10 minutes. In GitHub, add a repository
variable `RENDER_URL` set to the Render address.

**Important:** the connected sheet is saved to `backend/data/config.json` on Render. On the free plan that disk resets on every
deploy or restart, so the admin has to reconnect the sheet afterwards. A paid Render disk plus `DATA_DIR` avoids that.


## Change the admin password

Change `ADMIN_PASSWORD` on the host (or in `.env`) and restart the app.
After 10 wrong passwords, admin login locks for 15 minutes.

## Troubleshooting

| Message | Fix |
|---|---|
| "Sheet isn't shared" | Share → General access → **Anyone with the link** → Viewer |
| "Tab wasn't found" | Open the right tab and copy the link again (it contains `#gid=…`) |
| "Set ADMIN_PASSWORD…" | Add `ADMIN_PASSWORD` to `.env` or the host's environment, then restart |
| "Server not running" | Locally: run `npm run dev`. Online: check `VITE_API_URL` on Vercel, and that the Render service is live |
| "Couldn’t reach the server" | Render's free plan may be waking up (wait a minute), or `ALLOWED_ORIGINS` on Render doesn't include the exact Vercel address |
| "No stock column found" | Add a **Ready Stock** column (see the column guide in the admin portal) |
