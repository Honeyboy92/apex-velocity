'use strict';
/* ═══════════════════════════════════════════════════
   APEX VELOCITY  ·  MENU SYSTEM  v7
   Manages view switching, particles, daily rewards,
   player level chip, and sidebar navigation.
═══════════════════════════════════════════════════ */

/* ───────────────────────────────────────────────────
   PARTICLES
─────────────────────────────────────────────────── */
(function initParticles() {
  const canvas = document.getElementById('particles');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let W, H, particles;

  const PARTICLE_COUNT = 70;
  const GRID_COLS = 24;
  const GRID_ROWS = 14;

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function createParticle() {
    return {
      x: Math.random() * W,
      y: Math.random() * H,
      vx: (Math.random() - 0.5) * 0.3,
      vy: -0.15 - Math.random() * 0.4,
      r: 0.8 + Math.random() * 1.6,
      alpha: 0.1 + Math.random() * 0.4,
      col: Math.random() < 0.6 ? '#22d3ee' : Math.random() < 0.5 ? '#3b82f6' : '#a855f7',
    };
  }

  function spawnAll() {
    particles = Array.from({ length: PARTICLE_COUNT }, createParticle);
  }

  function drawGrid(ctx) {
    ctx.strokeStyle = 'rgba(255,255,255,0.025)';
    ctx.lineWidth = 1;
    const cw = W / GRID_COLS;
    const rh = H / GRID_ROWS;
    for (let c = 0; c <= GRID_COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cw, 0);
      ctx.lineTo(c * cw, H);
      ctx.stroke();
    }
    for (let r = 0; r <= GRID_ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * rh);
      ctx.lineTo(W, r * rh);
      ctx.stroke();
    }
  }

  let raf;
  function tick() {
    ctx.clearRect(0, 0, W, H);

    // Only draw when lobby is visible (perf: skip during race)
    const lobbyEl = document.getElementById('lobby');
    const inLobby = lobbyEl && !lobbyEl.hidden && lobbyEl.style.display !== 'none';
    if (!inLobby) { raf = requestAnimationFrame(tick); return; }

    drawGrid(ctx);

    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -4 || p.x < -4 || p.x > W + 4) {
        p.x = Math.random() * W;
        p.y = H + 4;
        p.vy = -0.15 - Math.random() * 0.4;
        p.vx = (Math.random() - 0.5) * 0.3;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.col;
      ctx.globalAlpha = p.alpha;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(tick);
  }

  window.addEventListener('resize', () => { resize(); });
  resize();
  spawnAll();
  raf = requestAnimationFrame(tick);
})();


/* ───────────────────────────────────────────────────
   VIEW MANAGEMENT
─────────────────────────────────────────────────── */
let _currentView = 'main'; // 'main' | 'garage'

function showMainMenu() {
  _currentView = 'main';
  const main   = document.getElementById('menuMain');
  const garage = document.getElementById('menuGarage');
  if (main)   { main.style.display = 'flex'; }
  if (garage) { garage.style.display = 'none'; }
  _setActiveNav(null);
  updateSidebarPlayer();
}

function showGarageMenu() {
  _currentView = 'garage';
  const main   = document.getElementById('menuMain');
  const garage = document.getElementById('menuGarage');
  if (main)   { main.style.display = 'none'; }
  if (garage) { garage.style.display = 'flex'; }
  _setActiveNav('navGarage');
  if (typeof renderLobby === 'function') renderLobby();
}

function _setActiveNav(activeId) {
  const ids = ['navPlay','navGarage','navMaps','navMultiplayer','navSettings'];
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('active', el.id === activeId);
  }
}


/* ───────────────────────────────────────────────────
   SIDEBAR BUTTON HANDLERS
─────────────────────────────────────────────────── */
function navPlay() {
  if (typeof Sound !== 'undefined') Sound.init();
  if (typeof startRace === 'function') startRace('race');
}

function navMultiplayer() {
  if (typeof showMultiplayerMenu === 'function') {
    showMultiplayerMenu();
  } else {
    // showMultiplayerMenu not loaded yet – will re-call after scripts ready
    window.addEventListener('multiplayerReady', showMultiplayerMenu, { once: true });
  }
}

function navQuit() {
  if (window.electronAPI || (typeof require !== 'undefined')) {
    if (confirm('Quit Apex Velocity?')) {
      try {
        // Electron context
        window.close();
      } catch (e) {
        console.warn('Quit failed:', e);
      }
    }
  }
}

// Show or hide the Quit button only in Electron
(function checkElectron() {
  const quitBtn = document.getElementById('navQuit');
  if (quitBtn) {
    const isElectron = typeof window !== 'undefined' &&
      (window.electronAPI || navigator.userAgent.toLowerCase().includes('electron'));
    quitBtn.style.display = isElectron ? 'flex' : 'none';
  }
})();


/* ───────────────────────────────────────────────────
   PLAYER LEVEL & SIDEBAR CHIP
─────────────────────────────────────────────────── */
function getPlayerLevel() {
  if (typeof Save === 'undefined') return 1;
  return Math.floor((Save.d.coins || 0) / 5000) + 1;
}

function updateSidebarPlayer() {
  const nameEl  = document.getElementById('sidebarPlayerName');
  const levelEl = document.getElementById('sidebarPlayerLevel');
  if (!nameEl || !levelEl) return;

  let name = 'Guest';
  if (typeof currentPlayer !== 'undefined' && currentPlayer && currentPlayer.username) {
    name = currentPlayer.username;
  } else if (typeof currentUser !== 'undefined' && currentUser && currentUser.email) {
    name = currentUser.email.split('@')[0];
  }

  const level = getPlayerLevel();
  nameEl.textContent  = name;
  levelEl.textContent = `Level ${level}`;

  // Also update the user-pill in topbar-right
  const userDisplay = document.getElementById('userDisplay');
  if (userDisplay && userDisplay.style.display !== 'none') {
    userDisplay.textContent = '👤 ' + name;
  }
}

// Keep chip fresh whenever renderLobby() is called by game.js
// We monkey-patch renderLobby after it has been defined
document.addEventListener('DOMContentLoaded', () => {
  // Wait one tick so game.js's renderLobby is defined
  setTimeout(() => {
    if (typeof renderLobby === 'function') {
      const _orig = renderLobby;
      window.renderLobby = function () {
        _orig();
        updateSidebarPlayer();
        _syncGarageMapLabel();
      };
    }
    updateSidebarPlayer();
    _syncGarageMapLabel();
    checkDailyRewardOnLoad();
  }, 0);
});

function _syncGarageMapLabel() {
  const mapBtnName    = document.getElementById('mapBtnName');
  const garageBtnName = document.getElementById('garageBtnName');
  if (mapBtnName && garageBtnName) {
    garageBtnName.textContent = mapBtnName.textContent;
  }
}

// Sidebar player chip click → open settings
(function () {
  const chip = document.getElementById('sidebarPlayer');
  if (chip) chip.addEventListener('click', () => {
    if (typeof openSettings === 'function') openSettings();
  });
})();


/* ───────────────────────────────────────────────────
   DAILY REWARDS
─────────────────────────────────────────────────── */
const DAILY_KEY_LAST   = 'apexVelocity.lastReward';
const DAILY_KEY_STREAK = 'apexVelocity.rewardStreak';
const DAILY_AMOUNTS    = [500, 750, 1000, 1250, 1500, 2000, 3000]; // streak day 1-7+
const DAILY_ICONS      = ['🌟','⭐','💫','✨','🏆','💎','👑'];

function _todayStr() {
  return new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"
}

function getDailyState() {
  const last   = localStorage.getItem(DAILY_KEY_LAST) || '';
  const streak = parseInt(localStorage.getItem(DAILY_KEY_STREAK) || '0', 10);
  const today  = _todayStr();
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  let currentStreak = streak;
  if (last === today) {
    // already claimed today
    return { claimed: true, streak: currentStreak, today };
  }
  if (last !== yesterday) {
    // streak broken (or first time)
    currentStreak = 0;
  }
  return { claimed: false, streak: currentStreak, today };
}

function showDailyRewards() {
  const modal = document.getElementById('dailyRewardsModal');
  if (!modal) return;

  const state = getDailyState();
  const dayIdx = Math.min(state.streak, DAILY_AMOUNTS.length - 1);
  const amount = DAILY_AMOUNTS[dayIdx];
  const icon   = DAILY_ICONS[dayIdx];

  const titleEl  = document.getElementById('dailyTitle');
  const subEl    = document.getElementById('dailySub');
  const coinsEl  = document.getElementById('dailyCoins');
  const claimBtn = document.getElementById('dailyClaimBtn');
  const dotsEl   = document.getElementById('dailyStreakDots');
  const streakLbl= document.getElementById('dailyStreakLabel');

  if (state.claimed) {
    if (titleEl)  titleEl.textContent  = 'Already claimed today!';
    if (subEl)    subEl.textContent    = 'Come back tomorrow for more coins.';
    if (coinsEl)  coinsEl.textContent  = '';
    if (claimBtn) { claimBtn.textContent = 'See you tomorrow 👋'; claimBtn.disabled = true; }
  } else {
    if (titleEl)  titleEl.textContent  = `Day ${state.streak + 1} Reward!`;
    if (subEl)    subEl.textContent    = state.streak > 0
      ? `${state.streak}-day streak — keep it up!`
      : 'Start your streak today!';
    if (coinsEl)  coinsEl.textContent  = `${icon} +${amount.toLocaleString('en-US')} coins`;
    if (claimBtn) { claimBtn.textContent = `Claim ${amount.toLocaleString('en-US')} coins`; claimBtn.disabled = false; }
  }

  // Build streak dots (7 days)
  if (dotsEl) {
    dotsEl.innerHTML = '';
    for (let d = 0; d < 7; d++) {
      const dot = document.createElement('div');
      dot.className = 'streak-dot';
      if (d < state.streak) dot.classList.add('earned');
      else if (d === state.streak && !state.claimed) dot.classList.add('today');
      dot.textContent = DAILY_ICONS[d];
      dotsEl.appendChild(dot);
    }
  }
  if (streakLbl) {
    streakLbl.textContent = state.streak > 0
      ? `${state.streak} day streak`
      : 'Start your streak';
  }

  // Update card subtitle
  const cardSub = document.getElementById('dailyCardSub');
  if (cardSub) {
    cardSub.textContent = state.claimed
      ? '✓ Claimed – back tomorrow'
      : `+${amount.toLocaleString('en-US')} coins waiting`;
  }

  modal.style.display = 'grid';
}

function closeDailyRewards() {
  const modal = document.getElementById('dailyRewardsModal');
  if (modal) modal.style.display = 'none';
}

function claimDailyReward() {
  const state = getDailyState();
  if (state.claimed) return;

  const dayIdx = Math.min(state.streak, DAILY_AMOUNTS.length - 1);
  const amount = DAILY_AMOUNTS[dayIdx];
  const newStreak = state.streak + 1;

  // Credit coins
  if (typeof Save !== 'undefined') {
    Save.d.coins += amount;
    Save.store();
  }

  // Persist claim
  localStorage.setItem(DAILY_KEY_LAST, state.today);
  localStorage.setItem(DAILY_KEY_STREAK, String(newStreak));

  // Update UI
  if (typeof renderLobby === 'function') renderLobby();
  if (typeof toast === 'function') toast(`+${amount.toLocaleString('en-US')} coins! 🎁`);

  closeDailyRewards();
}

function checkDailyRewardOnLoad() {
  const state = getDailyState();
  const cardSub = document.getElementById('dailyCardSub');
  if (cardSub) {
    if (state.claimed) {
      cardSub.textContent = '✓ Claimed – back tomorrow';
    } else {
      const dayIdx = Math.min(state.streak, DAILY_AMOUNTS.length - 1);
      cardSub.textContent = `+${DAILY_AMOUNTS[dayIdx].toLocaleString('en-US')} coins waiting`;
    }
  }

  // Auto-show on first visit of the day (but not on very first ever visit)
  const hasVisited = localStorage.getItem('apexVelocity.hasVisited');
  if (!hasVisited) {
    localStorage.setItem('apexVelocity.hasVisited', '1');
    return; // first ever load → don't auto-pop
  }
  if (!state.claimed) {
    // Show after a short delay so the 3D scene loads first
    setTimeout(showDailyRewards, 2200);
  }
}


/* ───────────────────────────────────────────────────
   EXPORTS (window globals)
─────────────────────────────────────────────────── */
window.showMainMenu      = showMainMenu;
window.showGarageMenu    = showGarageMenu;
window.navPlay           = navPlay;
window.navMultiplayer    = navMultiplayer;
window.navQuit           = navQuit;
window.showDailyRewards  = showDailyRewards;
window.closeDailyRewards = closeDailyRewards;
window.claimDailyReward  = claimDailyReward;
window.updateSidebarPlayer = updateSidebarPlayer;
window.getPlayerLevel    = getPlayerLevel;
