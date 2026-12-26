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
  let W = 0, H = 0, particles = [];
  const PARTICLE_COUNT = 46;

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
    particles = Array.from({ length: PARTICLE_COUNT }, createParticle);

  }
  function createParticle() {
    return { x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .3, vy: -.15 - Math.random() * .4,
      r: .8 + Math.random() * 1.6, alpha: .1 + Math.random() * .4, col: Math.random() < .6 ? '#22d3ee' : Math.random() < .5 ? '#3b82f6' : '#a855f7' };
  }

  function tick() {
    ctx.clearRect(0, 0, W, H);
    const lobbyEl = document.getElementById('lobby');
    const inLobby = lobbyEl && !lobbyEl.hidden && lobbyEl.style.display !== 'none';
    if (!inLobby) { requestAnimationFrame(tick); return; }
    ctx.globalCompositeOperation = 'lighter';

    for (const p of particles) {
      p.x += p.vx; p.y += p.vy;
      if (p.y < -4 || p.x < -4 || p.x > W + 4) { p.x = Math.random() * W; p.y = H + 4; p.vy = -.15 - Math.random() * .4; p.vx = (Math.random() - .5) * .3; }
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fillStyle = p.col; ctx.globalAlpha = p.alpha; ctx.fill();
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    requestAnimationFrame(tick);
  }
  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(tick);
})();


/* ───────────────────────────────────────────────────
   VIEW MANAGEMENT
─────────────────────────────────────────────────── */
let _currentView = 'main'; // 'main' | 'garage'
window.homeView = 'main';

function showMainMenu() {
  _currentView = 'main'; window.homeView = 'main';
  const main = document.getElementById('menuMain'), garage = document.getElementById('menuGarage'), lobby = document.getElementById('lobby');
  if (main)   main.style.display = '';
  if (garage) garage.style.display = 'none';
  if (lobby)  lobby.dataset.view = 'main';
  _setActiveNav(null);
  updateSidebarPlayer();
}

function showGarageMenu(focusUpgrades) {
  _currentView = 'garage'; window.homeView = 'garage';
  const main = document.getElementById('menuMain'), garage = document.getElementById('menuGarage'), lobby = document.getElementById('lobby');
  if (main)   main.style.display = 'none';
  if (garage) garage.style.display = 'flex';
  if (lobby)  lobby.dataset.view = 'garage';
  if (typeof renderLobby === 'function') renderLobby();
  if (focusUpgrades === true) {
    const box = document.getElementById('upgradesBox');
    if (box) { box.open = true; setTimeout(() => box.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); }
  }
}

function _setActiveNav(activeId) {
  for (const id of ['raceBtn', 'navMultiplayer', 'navMaps', 'navGarage', 'navShop', 'navSettings']) {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('active', el.id === activeId);
  }
}

/* ───────────────────────────────────────────────────
   MENU BUTTON HANDLERS
─────────────────────────────────────────────────── */
function navPlay() {
  if (typeof Sound !== 'undefined') Sound.init();
  if (typeof startRace === 'function') startRace('race');
}

function navShop() { showGarageMenu(true); }

function navMultiplayer() {
  if (typeof currentPlayer === 'undefined' || !currentPlayer) {
    if (typeof showToastMsg === 'function') showToastMsg('Sign in to play online 🌐');
    if (typeof showAuthUI === 'function') showAuthUI();
    return;
  }
  if (typeof showMultiplayerMenu === 'function') showMultiplayerMenu();
}

function gemInfo() {
  if (typeof toast === 'function') toast('💎 Win races to earn gems');
}

function navQuit() {
  const isElectron = !!(window.electronAPI || navigator.userAgent.toLowerCase().includes('electron'));
  if (isElectron) { if (confirm('Quit Apex Velocity?')) window.close(); return; }
  if (document.getElementById('quitDialog')) return;
  document.body.insertAdjacentHTML('beforeend', `
    <div id="quitDialog" class="modal" onclick="if(event.target===this)this.remove()">
      <div class="dialog" style="max-width:380px;text-align:center">
        <div class="dialog-head"><h2>🚪 Leave the game?</h2></div>
        <div class="dialog-body">
          <p class="muted">Your progress is saved automatically. Thanks for racing! 🏁</p>
          <button class="primary" onclick="document.getElementById('quitDialog').remove()">🏎️ Keep racing</button>
          <button class="btn-danger" onclick="window.close();setTimeout(()=>{document.getElementById('quitDialog')?.remove();toast('You can close this tab now 👋')},150)">Leave</button>
        </div>
      </div>
    </div>`);
}

function profileClick() {
  if (typeof currentPlayer !== 'undefined' && currentPlayer) { if (typeof openSettings === 'function') openSettings(); }
  else if (typeof showAuthUI === 'function') showAuthUI();
}

/* ───────────────────────────────────────────────────
   PLAYER LEVEL, XP BAR, GEMS
─────────────────────────────────────────────────── */
const XP_PER_LEVEL = 4000;
function getPlayerLevel() {
  if (typeof Save === 'undefined') return 1;
  return Math.floor((Save.d.xp || 0) / XP_PER_LEVEL) + 1;
}

function updateSidebarPlayer() {
  const nameEl = document.getElementById('sidebarPlayerName'), levelEl = document.getElementById('sidebarPlayerLevel');
  if (!nameEl || !levelEl) return;
  let name = 'Guest';
  if (typeof currentPlayer !== 'undefined' && currentPlayer && currentPlayer.username) name = currentPlayer.username;
  else if (typeof currentUser !== 'undefined' && currentUser && currentUser.email) name = currentUser.email.split('@')[0];
  nameEl.textContent = name;                      // textContent: names can never inject HTML
  levelEl.textContent = `Level ${getPlayerLevel()}`;
  const bar = document.getElementById('profBar');
  if (bar && typeof Save !== 'undefined') bar.style.width = (((Save.d.xp || 0) % XP_PER_LEVEL) / XP_PER_LEVEL * 100).toFixed(0) + '%';
  const gems = document.getElementById('gems');
  if (gems && typeof Save !== 'undefined') gems.textContent = (Save.d.gems || 0).toLocaleString('en-US');
}

document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    if (typeof renderLobby === 'function') {
      const _orig = renderLobby;
      window.renderLobby = function () { _orig(); updateSidebarPlayer(); _syncGarageMapLabel(); };
    }
    showMainMenu();
    updateSidebarPlayer();
    _syncGarageMapLabel();
    checkDailyRewardOnLoad();
  }, 0);
});

function _syncGarageMapLabel() {
  const mapBtnName = document.getElementById('mapBtnName'), garageBtnName = document.getElementById('garageBtnName');
  if (mapBtnName && garageBtnName) garageBtnName.textContent = mapBtnName.textContent;
}

(function () {
  const chip = document.getElementById('sidebarPlayer');
  if (chip) chip.addEventListener('click', profileClick);
})();


/* ───────────────────────────────────────────────────
   DAILY REWARDS
─────────────────────────────────────────────────── */
const DAILY_KEY_LAST   = 'apexVelocity.lastReward';
const DAILY_KEY_STREAK = 'apexVelocity.rewardStreak';
const DAILY_AMOUNTS    = [500, 750, 1000, 1250, 1500, 2000, 3000]; // streak day 1-7+
const DAILY_ICONS      = ['🌟','⭐','💫','✨','🏆','💎','👑'];
const DAILY_GEMS       = [0, 0, 1, 0, 2, 0, 5];   // bonus gems on day 3, 5 and 7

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
    if (coinsEl)  coinsEl.textContent  = `${icon} +${amount.toLocaleString('en-US')} coins` + (DAILY_GEMS[dayIdx] ? `  ·  💎 +${DAILY_GEMS[dayIdx]}` : '');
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
    Save.d.gems = (Save.d.gems || 0) + DAILY_GEMS[dayIdx];
    Save.store();
  }

  // Persist claim
  localStorage.setItem(DAILY_KEY_LAST, state.today);
  localStorage.setItem(DAILY_KEY_STREAK, String(newStreak));

  // Update UI
  if (typeof renderLobby === 'function') renderLobby();
  if (typeof toast === 'function') toast(`+${amount.toLocaleString('en-US')} coins! 🎁` + (DAILY_GEMS[dayIdx] ? `  +${DAILY_GEMS[dayIdx]} 💎` : ''));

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
window.navShop           = navShop;
window.gemInfo           = gemInfo;
window.profileClick      = profileClick;
window.showDailyRewards  = showDailyRewards;
window.closeDailyRewards = closeDailyRewards;
window.claimDailyReward  = claimDailyReward;
window.updateSidebarPlayer = updateSidebarPlayer;
window.getPlayerLevel    = getPlayerLevel;
