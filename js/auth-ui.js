// =====================================================
// APEX VELOCITY - AUTH UI (v8)  sign in / sign up / reset
// =====================================================

// Called after every auth state change
function showGameUI() {
  Gifts.bind();
  const authScreen = document.getElementById('authScreen');
  if (authScreen) authScreen.remove();

  const lobby = document.getElementById('lobby');
  if (lobby) { lobby.style.display = ''; lobby.hidden = false; }

  const loginBtn = document.getElementById('loginBtn');
  const mpBtn    = document.getElementById('multiplayerBtn');
  const loggedIn = !!(currentUser && currentPlayer);
  if (loginBtn) loginBtn.style.display = loggedIn ? 'none' : 'inline-flex';
  if (mpBtn)    mpBtn.style.display    = loggedIn ? 'flex' : 'none';
  if (typeof updateSidebarPlayer === 'function') updateSidebarPlayer();
  if (typeof refreshSettingsUI === 'function') refreshSettingsUI();
}

// =====================================================
// AUTH MODAL
// =====================================================
function showAuthUI(tab) {
  if (document.getElementById('authScreen')) return;

  document.body.insertAdjacentHTML('beforeend', `
    <div id="authScreen" class="auth-overlay">
      <div class="auth-container">
        <div class="auth-header">
          <div class="auth-logo">🏁</div>
          <h1><span>APEX</span> VELOCITY</h1>
          <p>Save progress, race friends, win trophies 🏆</p>
        </div>

        <div class="auth-tabs">
          <button id="tabIn" class="auth-tab active" onclick="showSignInForm()">Sign In</button>
          <button id="tabUp" class="auth-tab" onclick="showSignUpForm()">Create Account</button>
        </div>

        <div id="signInForm" class="auth-form">
          <label class="field"><span>✉️</span><input type="email" id="siEmail" placeholder="Email" autocomplete="email" autocapitalize="off"></label>
          <label class="field"><span>🔒</span><input type="password" id="siPassword" placeholder="Password" autocomplete="current-password">
            <button type="button" class="eye" onclick="togglePw('siPassword',this)" aria-label="Show password">👁️</button></label>
          <button class="primary auth-main" onclick="handleSignIn()">▶ Sign In</button>
          <p class="auth-links"><a onclick="handleForgot()">Forgot password?</a><a onclick="handleResend()">Resend confirmation email</a></p>
        </div>

        <div id="signUpForm" class="auth-form" style="display:none">
          <label class="field"><span>👤</span><input type="text" id="suUsername" placeholder="Username (letters, numbers, _ -)" autocomplete="username" maxlength="20" autocapitalize="off"></label>
          <label class="field"><span>✉️</span><input type="email" id="suEmail" placeholder="Email" autocomplete="email" autocapitalize="off"></label>
          <label class="field"><span>🔒</span><input type="password" id="suPassword" placeholder="Password (min 6 characters)" autocomplete="new-password">
            <button type="button" class="eye" onclick="togglePw('suPassword',this)" aria-label="Show password">👁️</button></label>
          <button class="primary auth-main" onclick="handleSignUp()">🚀 Create Account</button>
        </div>

        <div class="auth-or"><i></i><span>or</span><i></i></div>
        <button class="guest-btn" onclick="playAsGuest()">🎮 Play as Guest <small>(progress saved on this device only)</small></button>
        <button class="auth-close" onclick="playAsGuest(true)" aria-label="Close">✕</button>
      </div>
    </div>`);

  const lobby = document.getElementById('lobby');
  if (lobby) lobby.style.display = 'none';

  for (const [ids, fn] of [[['siEmail', 'siPassword'], () => handleSignIn()], [['suUsername', 'suEmail', 'suPassword'], () => handleSignUp()]])
    for (const id of ids) document.getElementById(id).addEventListener('keydown', e => { if (e.key === 'Enter') fn(); });
  if (tab === 'up') showSignUpForm();
}

function togglePw(id, btn) {
  const i = document.getElementById(id);
  i.type = i.type === 'password' ? 'text' : 'password';
  btn.textContent = i.type === 'password' ? '👁️' : '🙈';
}

function showSignUpForm() {
  document.getElementById('signInForm').style.display = 'none';
  document.getElementById('signUpForm').style.display = 'flex';
  document.getElementById('tabIn').classList.remove('active');
  document.getElementById('tabUp').classList.add('active');
}
function showSignInForm() {
  document.getElementById('signUpForm').style.display = 'none';
  document.getElementById('signInForm').style.display = 'flex';
  document.getElementById('tabUp').classList.remove('active');
  document.getElementById('tabIn').classList.add('active');
}

function playAsGuest(silent) {
  const s = document.getElementById('authScreen');
  if (s) s.remove();
  const lobby = document.getElementById('lobby');
  if (lobby) { lobby.style.display = ''; lobby.hidden = false; }
  if (silent !== true) showToastMsg('Playing as guest 👾');
}

// =====================================================
// HANDLERS
// =====================================================
async function handleSignIn() {
  const email    = document.getElementById('siEmail').value.trim();
  const password = document.getElementById('siPassword').value;
  if (!email || !password) { showToastMsg('Fill all fields!'); return; }

  const btn = document.querySelector('#signInForm .auth-main');
  btn.disabled = true; btn.textContent = 'Signing in...';
  const result = await signIn(email, password);
  if (!result.success) { btn.disabled = false; btn.textContent = '▶ Sign In'; }
  // success -> onAuthStateChange fires -> showGameUI()
}

async function handleSignUp() {
  const username = document.getElementById('suUsername').value.trim();
  const email    = document.getElementById('suEmail').value.trim();
  const password = document.getElementById('suPassword').value;

  if (!username || !email || !password) { showToastMsg('Fill all fields!'); return; }
  if (cleanUsername(username) !== username) { showToastMsg('Username: only letters, numbers, _ and -'); return; }
  if (username.length < 3) { showToastMsg('Username min 3 chars'); return; }
  if (password.length < 6) { showToastMsg('Password min 6 chars'); return; }

  const btn = document.querySelector('#signUpForm .auth-main');
  btn.disabled = true; btn.textContent = 'Creating...';
  const result = await signUp(email, password, username);
  if (result.success && result.needsConfirm) {
    showToastMsg('Check your email to confirm, then sign in 📧');
    showSignInForm();
    document.getElementById('siEmail').value = email;
  } else if (result.success) {
    showToastMsg('Account created 🎉');          // signed in already: onAuthStateChange closes this screen
  }
  btn.disabled = false; btn.textContent = '🚀 Create Account';
}

async function handleForgot() {
  await resetPassword(document.getElementById('siEmail').value.trim());
}
async function handleResend() {
  await resendConfirmation(document.getElementById('siEmail').value.trim());
}

// Shown when the person opens the password-reset link from their email
function showNewPasswordUI() {
  if (document.getElementById('newPwBox')) return;
  document.body.insertAdjacentHTML('beforeend', `
    <div id="newPwBox" class="modal"><div class="dialog" style="max-width:380px">
      <div class="dialog-head"><h2>🔑 Choose a new password</h2></div>
      <div class="dialog-body">
        <label class="field"><span>🔒</span><input type="password" id="newPw" placeholder="New password (min 6 characters)" autocomplete="new-password"></label>
        <button class="primary" onclick="handleNewPassword()">Save password</button>
      </div></div></div>`);
}
async function handleNewPassword() {
  const pw = document.getElementById('newPw').value;
  if (pw.length < 6) { showToastMsg('Password min 6 chars'); return; }
  if (await setNewPassword(pw)) { const b = document.getElementById('newPwBox'); if (b) b.remove(); }
}

// =====================================================
// TOAST HELPER
// =====================================================
function showToastMsg(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}
function showToast(msg) { showToastMsg(msg); }      // used by the multiplayer files

window.showAuthUI     = showAuthUI;
window.showSignUpForm = showSignUpForm;
window.showSignInForm = showSignInForm;
window.playAsGuest    = playAsGuest;
window.handleSignIn   = handleSignIn;
window.handleSignUp   = handleSignUp;
window.showGameUI     = showGameUI;
window.handleForgot   = handleForgot;
window.handleResend   = handleResend;
window.togglePw       = togglePw;
window.showNewPasswordUI = showNewPasswordUI;
window.handleNewPassword = handleNewPassword;
