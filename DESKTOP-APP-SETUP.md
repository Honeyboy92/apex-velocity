# 🖥️ Apex Velocity - Desktop App Setup

## Option 1: NW.js (Easiest - No install needed!)

### Step 1: Download NW.js
1. Go to: https://nwjs.io/
2. Click "Download" → Choose "Normal" version (latest)
3. Download: `nwjs-v0.X.X-win-x64.zip`
4. Extract the ZIP anywhere (e.g. Desktop)

### Step 2: Create package.json (already done!)
File `package.json` already has the config.

### Step 3: Run the game
1. Copy ALL your game files into the nwjs folder
2. Double click `nw.exe`
3. Game opens as desktop app! ✅

---

## Option 2: Electron (Better - needs Node.js)

### Step 1: Install Electron manually

Download Electron directly:
👉 https://github.com/electron/electron/releases/tag/v28.3.3

Download: `electron-v28.3.3-win32-x64.zip`

Extract to: `node_modules/electron/dist/`

### Step 2: Run
```
npm start
```

### Step 3: Build .exe installer
```
npm run build-win
```

Output: `dist/Apex Velocity Setup.exe`

---

## Option 3: Tauri (Smallest .exe - Rust based)

Smallest file size (~5MB vs Electron's 100MB+)
Needs Rust installed: https://rustup.rs/

---

## Recommended: Use Chrome as Desktop App! (EASIEST!)

No install needed at all!

### In Chrome:
1. Open: https://apex-velocity-coral.vercel.app
2. Click ⋮ (3 dots menu) → More tools → Create shortcut
3. Check "Open as window"
4. Click Create

**Game opens as standalone window - NO browser bar!** ✅
**Works offline too (after first load)!** ✅
**Friends can do same thing!** ✅

This is literally the same as a desktop app - just without downloading anything!
