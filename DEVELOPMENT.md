# 🛠️ BlinkDisk Development Guide

Welcome to the BlinkDisk development guide. This document will help you set up the project locally.

### ✅ Prerequisites

Ensure the following tools are installed on your system:

- **Node.js** as specified in [.nvmrc](.nvmrc)
- **pnpm** as specified by `packageManager` in [package.json](package.json)
- **Go** as specified in [apps/core/go.mod](apps/core/go.mod)
- **PostgreSQL** `v17.4` (available via docker-compose)
- **GNU Make** `v4.3`

### 🚀 Steps

1. **Clone the repository**

   ```bash
   git clone https://github.com/blinkdisk/blinkdisk.git
   cd blinkdisk
   ```

2. **Initialize submodules**

   ```bash
   git submodule update --init
   ```

3. **Install dependencies**

   ```bash
   pnpm install
   ```

4. **Build the core backend**

   ```bash
   cd apps/core
   make install
   cd ../..
   ```

   Rebuild after updating the core submodule. To keep worktrees independent, follow the [Core integration test](#core-integration-test) instructions to build a dedicated binary and set `BLINKDISK_CORE_PATH` to its absolute path for development. Packaged apps always use their bundled core.

5. **Set up environment variables**

   ```bash
   cp .env.template .env
   ```

   Modify `.env` with your local configuration if needed.

6. **Run the application**

   ```bash
   pnpm dev
   ```

   For local CloudBlink tests, run both the API and cloud services. The API connects to the cloud worker through Wrangler’s local registry. Starting a second copy of the cloud worker inside the API can lock the same local Durable Object databases.

### Core integration test

After updating [BlinkDisk Core](apps/core/BLINKDISK.md), run the following from the repository root.

```bash
mkdir -p build
GOBIN="$PWD/build" make -C apps/core install
BLINKDISK_CORE_PATH="$PWD/build/core" pnpm --filter @blinkdisk/electron exec vitest run src/vault/core.integration.test.ts
```

On Windows, use `core.exe`. The test uses a temporary filesystem vault and the real Electron server client to create a backup, import it in a fresh Core process and restore its contents. It is skipped when `BLINKDISK_CORE_PATH` is unset.

### Desktop release checks

- Build the desktop app with the matching core revision. After changing the core, rebuild it and restart Electron. Draft policies, pause controls and failure notifications require both processes to run the new code.
- In a disposable vault, choose **Add file or folder → Customize policy**. Save the draft, restart and run **Back up all**. Verify that the draft has no snapshots and can be discarded and recreated. Pause the profile, confirm the draft with a new exclusion and check that the first backup waits for resume and respects the exclusion.
- Pause a running backup for 15 minutes. Restart BlinkDisk during the pause and check that the backup retries when the timer expires. Confirm you can browse and restore during the pause. Follow the [battery and metered connection checks](apps/electron/src/network-cost/README.md) on each platform.
- Use a disposable source to test notifications. A failed backup should alert once. Repeating the failure immediately should stay silent. A successful backup should clear the incident. Verify that notifications omit names and paths, and that partial failures stay silent by default.
- On a fresh macOS profile, add a source in the signed app and open Home. Choose **Not now**, restart and check that the offer stays dismissed. Follow the [macOS notification permission checks](apps/electron/src/notification-permission/README.md) to verify denial and recovery.
- In development, **Account → Preferences → Start BlinkDisk at login** saves a local test value. Verify real startup with an installed build on each supported OS. Check that the first login starts BlinkDisk in the background, turning it off survives a manual launch and another login, and turning it back on restores background startup.
- Once the desktop UI is final, refresh the light and dark screenshots on the marketing site with fictional data. Check the homepage hero and structured data, blog, glossary, help articles and externally hosted images for older views of BlinkDisk.
