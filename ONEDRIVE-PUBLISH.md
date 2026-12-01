# Publish dashboard updates to OneDrive

Whenever you add a feature and push to **main**, publish a new portable zip to:

**OneDrive / SharePoint folder:**  
[wafer dashboard](https://altera-my.sharepoint.com/my?id=%2Fpersonal%2Fparthiban%5Fparumjothee%5Faltera%5Fcom%2FDocuments%2Fwafer%20dashboard&viewid=50512479%2Dc164%2D4c78%2D8330%2D3b463eba4ce9)

**CSV data folders (keep files here for `pull-csv-and-start.bat`):**

| File | SharePoint folder |
|------|-------------------|
| `wafer-data.csv` | [probe](https://altera-my.sharepoint.com/my?id=%2Fpersonal%2Fparthiban%5Fparumjothee%5Faltera%5Fcom%2FDocuments%2Fwafer%20dashboard%2Fprobe&viewid=50512479%2Dc164%2D4c78%2D8330%2D3b463eba4ce9) |
| `class-units.csv` | [bin-analysis](https://altera-my.sharepoint.com/personal/parthiban_parumjothee_altera_com/Documents/wafer%20dashboard/bin-analysis?web=1) |

On a PC with OneDrive sync, double-click **`pull-csv-and-start.bat`** (git checkout) or **`PULL-CSV-AND-START.bat`** (portable zip) to copy those CSVs into `data\` and start the dashboard (**no git pull**).

**Other users:** share the OneDrive folder + portable zip; they set `localSyncFolder` once in `onedrive-data.config.json`. Full steps: `SETUP-FOR-OTHER-USERS.txt`.

Target file for portable zip publish (always **overwrite**):  
`wafer-dashboard-portable.zip`

---

## A) Local publish (simplest if OneDrive is synced)

1. Sync the **wafer dashboard** folder to this PC with the OneDrive client.
2. Edit `onedrive-publish.config.json` and set:

```json
"localSyncFolder": "C:\\Users\\parthiban.parumjoth\\OneDrive - Altera\\wafer dashboard"
```

(Use your real synced path.)

3. Run:

```bat
.\publish-to-onedrive.bat
```

(From PowerShell/CMD in the repo folder. PowerShell needs the `.\` prefix.)

This builds the portable app, zips it, and **overwrites** `wafer-dashboard-portable.zip` in that folder.

---

## B) GitHub → OneDrive on every push to main

Workflow: `.github/workflows/publish-onedrive.yml`

### One-time Azure app setup

1. Azure Portal → **App registrations** → New registration  
2. API permissions → Microsoft Graph → **Application** → `Files.ReadWrite.All` → **Grant admin consent**  
3. Certificates & secrets → New client secret  
4. Note **Tenant ID**, **Application (client) ID**, secret value  

### GitHub repo secrets

| Secret | Value |
|--------|--------|
| `AZURE_TENANT_ID` | Directory (tenant) ID |
| `AZURE_CLIENT_ID` | Application (client) ID |
| `AZURE_CLIENT_SECRET` | Client secret |
| `ONEDRIVE_USER` | `parthiban.parumjothee@altera.com` |

Then every push to `main` rebuilds and uploads the zip (overwrite).

---

## Users: get the update

In their portable folder:

1. Double-click **`UPDATE-DASHBOARD.bat`**
2. It loads the latest zip from:
   - Synced OneDrive folder `wafer dashboard`, or
   - The share link in `update-url.txt`
3. App files are overwritten; **their CSV files are kept**
4. Run **`START-DASHBOARD.bat`** again

### Optional: put a share link in the package

1. In OneDrive web, share `wafer-dashboard-portable.zip` (people in Altera / org)  
2. Copy the link into `onedrive-publish.config.json` → `updateDownloadUrl`  
3. Re-publish so new packages include `update-url.txt`

Replacing the zip **in place** (same name) keeps the same share link working.
