/**
 * Build portable zip and publish to OneDrive (overwrite same filename).
 *
 * Modes (first that works):
 * 1) Microsoft Graph upload - needs env:
 *      AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET
 *      optional ONEDRIVE_USER (defaults to config.driveUser)
 * 2) Local OneDrive sync folder copy - config.localSyncFolder or
 *      env WAFER_ONEDRIVE_FOLDER / common OneDrive paths
 *
 * Usage: npm run publish:onedrive
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const configPath = path.join(root, 'onedrive-publish.config.json')
let config
try {
  config = JSON.parse(fs.readFileSync(configPath, 'utf8'))
} catch (err) {
  console.error(`Invalid JSON in ${configPath}`)
  console.error(err.message)
  console.error(`
Windows paths in JSON must use double backslashes or forward slashes.

Wrong:
  "localSyncFolder": "C:\\Users\\you\\wafer-dashboard"

Right (OneDrive folder, not the git repo):
  "localSyncFolder": "C:\\\\Users\\\\parthiban.parumjoth\\\\OneDrive - Altera\\\\wafer dashboard"
or:
  "localSyncFolder": "C:/Users/parthiban.parumjoth/OneDrive - Altera/wafer dashboard"
`)
  process.exit(1)
}
if (config.localSyncFolder) {
  // Accept "C:/..." or "C:\\..."
  config.localSyncFolder = String(config.localSyncFolder).replace(/\//g, path.sep)
}

const zipName = config.zipName || 'wafer-dashboard-portable.zip'
const folderName = config.oneDriveFolder || 'wafer dashboard'
const portableDir = path.join(root, 'dist', 'wafer-dashboard-portable')
const zipPath = path.join(root, 'dist', zipName)

function run(cmd, args) {
  // Avoid shell:true + args (Node DEP0190). On Windows use *.cmd / powershell.exe.
  const exe =
    process.platform === 'win32' && cmd === 'npm'
      ? 'npm.cmd'
      : process.platform === 'win32' && cmd === 'powershell'
        ? 'powershell.exe'
        : cmd
  const r = spawnSync(exe, args, {
    cwd: root,
    stdio: 'inherit',
    shell: false,
    windowsHide: true,
  })
  if (r.error) console.error('Failed to run', exe, '-', r.error.message)
  if (r.status !== 0) process.exit(r.status || 1)
}

function zipPortable() {
  if (!fs.existsSync(portableDir)) {
    console.error('Missing portable folder - run pack first')
    process.exit(1)
  }
  fs.mkdirSync(path.dirname(zipPath), { recursive: true })
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath)

  if (process.platform === 'win32') {
    run('powershell', [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path '${portableDir}\\*' -DestinationPath '${zipPath}' -Force`,
    ])
  } else {
    const r = spawnSync('zip', ['-r', zipPath, '.'], {
      cwd: portableDir,
      stdio: 'inherit',
    })
    if (r.status !== 0) process.exit(r.status || 1)
  }
  console.log('Zip:', zipPath, `(${(fs.statSync(zipPath).size / 1024 / 1024).toFixed(1)} MB)`)
}

async function getGraphToken() {
  const tenant = process.env.AZURE_TENANT_ID
  const clientId = process.env.AZURE_CLIENT_ID
  const clientSecret = process.env.AZURE_CLIENT_SECRET
  if (!tenant || !clientId || !clientSecret) return null

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
  })
  const res = await fetch(
    `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    },
  )
  if (!res.ok) {
    throw new Error(`Token failed: ${res.status} ${await res.text()}`)
  }
  const json = await res.json()
  return json.access_token
}

async function uploadViaGraph(token) {
  const user = process.env.ONEDRIVE_USER || config.driveUser
  if (!user) throw new Error('No driveUser / ONEDRIVE_USER')

  const remotePath = `${folderName}/${zipName}`
  const encodedPath = remotePath
    .split('/')
    .map((p) => encodeURIComponent(p))
    .join('/')
  const sessionUrl = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(user)}/drive/root:/${encodedPath}:/createUploadSession`

  console.log('Uploading to OneDrive via Graph (overwrite):', remotePath)
  const sessionRes = await fetch(sessionUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      item: {
        '@microsoft.graph.conflictBehavior': 'replace',
        name: zipName,
      },
    }),
  })
  if (!sessionRes.ok) {
    throw new Error(
      `Create upload session failed: ${sessionRes.status} ${await sessionRes.text()}`,
    )
  }
  const { uploadUrl } = await sessionRes.json()
  const bytes = fs.readFileSync(zipPath)
  const total = bytes.length
  // 5 MiB chunks (Graph requires multiples of 320 KiB except last)
  const chunkSize = 5 * 1024 * 1024
  let start = 0
  let lastJson = null

  while (start < total) {
    const end = Math.min(start + chunkSize, total) - 1
    const chunk = bytes.subarray(start, end + 1)
    const res = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Length': String(chunk.length),
        'Content-Range': `bytes ${start}-${end}/${total}`,
      },
      body: chunk,
    })
    if (!(res.status === 202 || res.status === 201 || res.status === 200)) {
      throw new Error(`Chunk upload failed: ${res.status} ${await res.text()}`)
    }
    if (res.status === 200 || res.status === 201) {
      lastJson = await res.json()
    }
    console.log(
      `  uploaded ${Math.min(end + 1, total)} / ${total} bytes (${Math.round(((end + 1) / total) * 100)}%)`,
    )
    start = end + 1
  }

  console.log('Uploaded OK:', lastJson?.webUrl || lastJson?.id || remotePath)
  return lastJson
}

function candidateLocalFolders() {
  const list = []
  if (process.env.WAFER_ONEDRIVE_FOLDER) list.push(process.env.WAFER_ONEDRIVE_FOLDER)
  if (config.localSyncFolder) list.push(config.localSyncFolder)

  const home = process.env.USERPROFILE || process.env.HOME || ''
  const one = process.env.OneDrive || process.env.OneDriveCommercial || ''
  if (one) list.push(path.join(one, folderName))
  if (home) {
    list.push(path.join(home, 'OneDrive - Altera', folderName))
    list.push(path.join(home, 'OneDrive - Intel Corporation', folderName))
    list.push(path.join(home, 'Altera', folderName))
    list.push(path.join(home, 'OneDrive', folderName))
  }
  return [...new Set(list.filter(Boolean))]
}

function copyToLocalSync() {
  for (const dir of candidateLocalFolders()) {
    try {
      if (!fs.existsSync(dir)) continue
      fs.mkdirSync(dir, { recursive: true })
      const dest = path.join(dir, zipName)
      fs.copyFileSync(zipPath, dest)
      console.log('Copied (overwrite) to local OneDrive sync:', dest)
      return dest
    } catch (err) {
      console.warn('Skip local folder', dir, err.message)
    }
  }
  return null
}

function writeVersionIntoPortable() {
  const ver =
    (fs.existsSync(path.join(root, 'VERSION')) &&
      fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim()) ||
    '0.1'
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const stamp = new Date().toISOString()
  const text = [
    `version=${ver}`,
    `package=${pkg.version}`,
    `builtAt=${stamp}`,
    `zipName=${zipName}`,
    `oneDriveFolder=${folderName}`,
  ].join('\n')
  fs.writeFileSync(path.join(portableDir, 'VERSION.txt'), text + '\n', 'utf8')

  // Keep a stable update URL pointer inside the package if configured
  if (config.updateDownloadUrl) {
    fs.writeFileSync(
      path.join(portableDir, 'update-url.txt'),
      String(config.updateDownloadUrl).trim() + '\n',
      'utf8',
    )
  }
}

async function main() {
  console.log('=== Pack portable ===')
  // Run the pack script with the current Node binary: spawning npm.cmd with
  // shell:false fails silently (EINVAL) on Windows with Node >= 20.12.
  run(process.execPath, [path.join(root, 'scripts', 'pack-portable.mjs')])
  writeVersionIntoPortable()

  console.log('=== Zip ===')
  zipPortable()

  if (process.argv.includes('--zip-only')) {
    console.log('Zip only (--zip-only): skipping OneDrive upload.')
    return
  }

  console.log('=== Publish to OneDrive (overwrite) ===')
  let published = false

  try {
    const token = await getGraphToken()
    if (token) {
      await uploadViaGraph(token)
      published = true
    } else {
      console.log('Graph credentials not set - trying local OneDrive sync folder...')
    }
  } catch (err) {
    console.warn('Graph upload failed:', err.message)
  }

  if (!published) {
    const dest = copyToLocalSync()
    if (dest) published = true
  }

  if (!published) {
    console.error(`
Could not publish automatically.

Option A - local OneDrive sync:
  1. Sync "wafer dashboard" folder to this PC
  2. Set localSyncFolder in onedrive-publish.config.json
     or set env WAFER_ONEDRIVE_FOLDER to that folder
  3. Re-run: npm run publish:onedrive

Option B - GitHub Actions / Graph:
  Set secrets AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET
  App needs Files.ReadWrite.All (application) + admin consent
  Optional: ONEDRIVE_USER=${config.driveUser}

Zip is ready locally at:
  ${zipPath}

Manual: copy it into your OneDrive folder and overwrite:
  ${config.sharePointWebUrl || folderName}
`)
    process.exit(2)
  }

  console.log('')
  console.log('Publish complete (old zip overwritten).')
  console.log('Users: run UPDATE-DASHBOARD.bat in their portable folder.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
