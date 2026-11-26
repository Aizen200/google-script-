# LIVE QUANTITY SNAPSHOT

Multi-brand B2B live stock and bulk-ordering dashboard (React + Vite, plain CSS).
Any signed-in Google user can attach their own Google Sheet; without one, a built-in demo dataset is shown.

```bash
cp .env.example .env   # add VITE_GOOGLE_CLIENT_ID
npm install
npm run dev            # http://localhost:5173
```

## Google Cloud setup (one time)

1. **Create or pick a project** at <https://console.cloud.google.com/>.
2. **Enable the API:** APIs & Services → Library → *Google Sheets API* → Enable.
3. **OAuth consent screen:** User type *External*. Add the scope
   `https://www.googleapis.com/auth/spreadsheets.readonly`. While the app is in *Testing*, add every
   Google account that should sign in under *Test users*.
4. **Credentials → Create credentials → OAuth client ID → Web application.**
   *Authorized JavaScript origins:* `http://localhost:5173` plus your production origin.
   No redirect URI is needed (the Token Client uses a popup).
5. Put the client ID in `.env` as `VITE_GOOGLE_CLIENT_ID=…apps.googleusercontent.com` and restart `npm run dev`.

> `spreadsheets.readonly` is a *sensitive* scope. To open sign-in to accounts outside your test-user
> list, Google requires app verification (publishing the consent screen).

## How the connection works

- **Sign in:** Google Identity Services *Token Client* opens a popup and returns a ~1 h access token
  for `spreadsheets.readonly`. The token is kept in `sessionStorage`, so a page reload doesn't need another
  popup. Closing the tab clears it. **Sign out** revokes it.
- **Attach a sheet:** click **Connect Sheet** in the header. Paste a Sheets URL or ID, then optionally pick
  a tab or type a range (`Inventory!A:Z`). *Auto* uses the tab in the URL's `#gid`, else the first visible tab.
- **Returning users:** the spreadsheet ID and range are saved in `localStorage`. On return, the
  dashboard shows demo data with a one-click **Connect Google** banner. Once the user signs in, their sheet
  loads automatically. GIS can't issue tokens without a user click, so that one click is required.
- **Live updates:** the sheet re-polls every 60 s while the tab is visible, and again when the tab regains focus.
- **Failure handling:**

  | Situation | What the user sees |
  |---|---|
  | Token expires / 401 | Last loaded data stays, badge shows **PAUSED**, **Reconnect Google** banner |
  | 403 no access | "No access to this spreadsheet" + **Switch Google account** |
  | Sheets API disabled | Instructions to enable it in the Cloud project |
  | 404 / bad tab / no header row | Specific message + **Change sheet** |
  | Popup blocked / closed / scope unticked | Explanation + **Try again** |

- **Per-source carts:** demo data and each spreadsheet keep their own cart.

## Sheet format

Only **Product Name** (or **SKU**) is required. The header row can be anywhere in the first 10 rows (title
rows above it are fine). Header matching ignores case, spaces, punctuation and unit suffixes like
`(₹)` or `(pcs)`. The modal shows which columns were recognised and which were ignored.

| Field | Accepted headers (examples) |
|---|---|
| SKU | SKU, ID, Item Code, Product Code, Model |
| Name | Product Name, Name, Item, Title |
| Brand | Brand, Make (missing → "Unbranded"; "xech"/"XECH" are merged) |
| Category | Category, Type, Product Type |
| Image / Video | Image URL, Image, Photo · Video URL, Video, YouTube (a "Yes" value shows the badge without a link). Google Drive share links become thumbnails |
| Bulk / Corporate price | Bulk Price, B2B Price, Price, Rate · Corporate Price |
| GST % | GST %, GST, Tax (blank → 18; a `%`-formatted 0.18 → 18) |
| MOQ | MOQ, Min Order (blank → 1) |
| Ready stock | Ready Stock, Available, Stock, Qty, **or** warehouse columns Bhiwandi + Vasai + Aqua WH |
| Other stock | Other Stock, **or** Other Stores + Ecom |
| Blocked | Blocked Stock (total), **or** Blocked + B2B Block + Ecom Block |
| Incoming | Incoming Stock + Incoming Date / ETA, or `6000@2026-12-28; 4000@2027-01-20` |
| Components | Components, SKD, Components / SKD |
| Tags | Tags (comma, semicolon or pipe separated) |
| Breakdown text | Warehouse Breakdown: `Bhiwandi: 1,200 \| Vasai: 300` |

Numbers like `30,652`, `₹350`, `Rs. 1,299.50`, `12k` all parse. For prices, a blank, `N/A`, `-` or `0`
means "No Bulk Price". Dates read ISO, `28/12/2026`, `28-Dec-2026` or `Jan 5, 2027`. Ambiguous numeric
dates such as `05/01/2027` are read **day-first**. Rows named "Total" / "Subtotal" are skipped.

## Structure

```
src/
  services/
    googleAuth.js           GIS loader, Token Client, token storage, revoke
    googleSheets.js         Sheets API v4 client + flexible sheet → product normalizer
    errors.js               GoogleServiceError codes + user-facing copy
  data/
    normalize.js            raw row → product; ALL stock formulas + status rules
    inventorySource.js      fetchInventory(): connected sheet, else demo data
    sampleInventory.js      demo dataset
    orderService.js         submitOrder() — simulated
  hooks/
    useGoogleAuth.js        sign-in state, expiry timer, connect / sign out
    useSheetConnection.js   saved spreadsheet (localStorage)
    useInventory.js         load / poll / stale-on-expiry / fallback to demo
    useInventoryFilters.js  filters, brand facets (from the data), totals
    useCart.js              per-source cart with GST totals
  components/               BrandBar, Hero, Toolbar, FilterBar, ProductCard, CartDrawer,
                            ConnectSheetModal, NoticeBanner, StatusFooter
```

### Stock formulas (`src/data/normalize.js`)

| Field | Formula |
|---|---|
| Ready stock | explicit column, else Bhiwandi + Vasai + Aqua WH |
| Other stock | explicit column, else Other Stores + Ecom |
| Blocked stock | explicit column, else Blocked + B2B block + Ecom block |
| Total stock | Ready + Other + Blocked |
| Incoming | sum of incoming batches (not part of Total) |

Status: `HIGH READY STOCK` ≥ 10,000 ready · `READY STOCK` > 0 · `INCOMING` 0 ready but incoming > 0.
Quantity tier chips filter on ready stock.
