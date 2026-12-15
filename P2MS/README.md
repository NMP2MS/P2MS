# Purchasing Savings Tracker

A simple web page for logging purchasing savings and seeing the totals. It runs entirely in the browser: no server, no install, no build step.

## What it tracks

Each entry is one savings event:

| Type | Meaning | Savings |
|---|---|---|
| **Price reduction** | Same vendor, lower price | (old unit price − new unit price) × quantity |
| **Vendor switch** | Part moved to a cheaper vendor | (old vendor's price − new vendor's price) × quantity |

If the new price is higher, the entry counts as a cost increase (negative savings), and the page asks you to confirm before saving it.

The page shows:
- totals for this year, quarter and month
- charts of savings by month, by type and by vendor
- a sortable, filterable table of entries, with edit and delete

## Where the data lives

**Entries are stored only in your browser** (`localStorage`), not in this repository and not on GitHub. So:
- Pricing data never becomes public, even if the repository is.
- Each browser or PC has its own copy of the data. To move data or share it, use **Export CSV** and then **Import CSV**.
- Clearing your browser data deletes your entries. **Export a CSV backup regularly.** The page shows when you last exported.

Importing a file merges it into what's already there. Rows whose ID matches an existing entry replace that entry, and other rows are added as new entries. You can open an export in Excel, edit it and import it again.

## Try it

1. Open `index.html` in a browser.
2. Click **Import CSV** and choose `sample-data.csv`. That file holds 10 made-up entries, and the total should be **$5,335.50**.
3. To clear the sample data, delete the entries one at a time. Or clear the site's data in your browser.

## Publish on GitHub Pages

1. Upload these files to the repository. On github.com, use **Add file → Upload files**, keeping the `css/` and `js/` folders.
2. Go to **Settings → Pages**. Under Source, choose **Deploy from a branch**, then **main** and **/ (root)**, and click **Save**.
3. After a minute or so, the page is live at `https://nmp2ms.github.io/P2MS/`.

On the free GitHub plan, Pages works only for public repositories. That makes the code public, but not your entries (see above).

## Files

| File | Purpose |
|---|---|
| `index.html` | Page layout |
| `css/style.css` | Styles, with light and dark mode |
| `js/app.js` | Entries, storage, form, table, filters |
| `js/csv.js` | CSV import and export |
| `js/charts.js` | SVG bar charts |
| `sample-data.csv` | Demo data |
