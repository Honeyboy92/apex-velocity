// =====================================================
// APEX VELOCITY - AUTH UI
// =====================================================

// Called after every auth state change
function showGameUI() {
  // Remove auth screen if open
  const authScreen = document.getElementById('authScreen');
  if (authScreen) authScreen.remove();

  // Restore lobby visibility
  const lobby = document.getElementById('lobby');
  if (lobby) lobby.style.display = '';

  if (currentUser && currentPlayer) {
    // Logged in state
    document.getElementById('loginBtn').style.display  = 'none';
    document.getElementById('logoutBtn').style.display = 'inline-flex';
    document.getElementById('multiplayerBtn').style.display = 'inline-flex';

    const ud = document.getElementById('userDisplay');
    ud.style.display = 'inline-flex';
    ud.textContent   = '👤 ' + currentPlayer.username; // textContent = safe
  } else {
    // Guest / logged out state
    document.getElementById('loginBtn').style.display  = 'inline-flex';
    document.getElementById('logoutBtn').style.display = 'none';
    document.getElementById('multiplayerBtn').style.display = 'none';

    const ud = document.getElementById('userDisplay');
    ud.style.display = 'none';
    ud.textContent   = '';
  }
}

// =====================================================
// AUTH MODAL
// =====================================================
function showAuthUI() {
  if (document.getElementById('authScreen')) return;

  document.body.insertAdjacentHTML('beforeend', `
    <div id="authScreen" class="auth-overlay">
      <div class="auth-container">
        <div class="auth-header">
          <h1>APEX <span>VELOCITY</span></h1>
          <p>Sign in to save progress & play multiplayer</p>
        </div>

        <div id="signInForm" class="auth-form">
          <h2>Sign In</h2>
          <input type="email"     id="siEmail"    placeholder="Email"    autocomplete="email">
          <input type="password"  id="siPassword" placeholder="Password" autocomplete="current-password">
          <button class="primary" onclick="handleSignIn()">Sign In</button>
          <p class="auth-switch"><a onclick="handleForgot()">Forgot password?</a> · <a onclick="handleResend()">Resend confirmation email</a></p>
          <p class="auth-switch">No account? <a onclick="showSignUpForm()">Sign Up</a></p>
          <button class="guest-btn" onclick="playAsGuest()">▶ Play as Guest (no save)</button>
        </div>

        <div id="signUpForm" class="auth-form" style="display:none">
          <h2>Create Account</h2>
          <input type="text"     id="suUsername" placeholder="Username (letters, numbers, _ -)" autocomplete="username" maxlength="20" autocapitalize="off">
          <input type="email"    id="suEmail"    placeholder="Email"    autocomplete="email">
          <input type="password" id="suPassword" placeholder="Password (min 6 chars)" autocomplete="new-password">
          <button class="primary" onclick="handleSignUp()">Create Account</button>
          <p class="auth-switch">Have account? <a onclick="showSignInForm()">Sign In</a></p>
          <button class="guest-btn" onclick="playAsGuest()">▶ Play as Guest (no save)</button>
        </div>

        <div class="auth-footer"><p>🏎️ Race · Drift · Boost · Fly</p></div>
      </div>
    </div>
  `);

  const lobby = document.getElementById('lobby');
  if (lobby) lobby.style.display = 'none';

  // Enter key submits the visible form
  for (const [ids, fn] of [[['siEmail', 'siPassword'], () => handleSignIn()], [['suUsername', 'suEmail', 'suPassword'], () => handleSignUp()]])
    for (const id of ids) document.getElementById(id).addEventListener('keydown', e => { if (e.key === 'Enter') fn(); });
}

function showSignUpForm() {
  document.getElementById('signInForm').style.display = 'none';
  document.getElementById('signUpForm').style.display = 'block';
}
function showSignInForm() {
  document.getElementById('signUpForm').style.display = 'none';
  document.getElementById('signInForm').style.display = 'block';
}

function playAsGuest() {
  const s = document.getElementById('authScreen');
  if (s) s.remove();
  const lobby = document.getElementById('lobby');
  if (lobby) lobby.style.display = '';
  showToastMsg('Playing as guest 👾');
}

// =====================================================
// SIGN IN HANDLER
// =====================================================
async function handleSignIn() {
  const email    = document.getElementById('siEmail').value.trim();
  const password = document.getElementById('siPassword').value;
  if (!email || !password) { showToastMsg('Fill all fields!'); return; }

  const btn = document.querySelector('#signInForm button.primary');
  btn.disabled = true; btn.textContent = 'Signing in...';

  const result = await signIn(email, password);
  if (!result.success) { btn.disabled = false; btn.textContent = 'Sign In'; }
  // success → onAuthStateChange fires → showGameUI()
}

// =====================================================
// SIGN UP HANDLER
// =====================================================
async function handleSignUp() {
  const username = document.getElementById('suUsername').value.trim();
  const email    = document.getElementById('suEmail').value.trim();
  const password = document.getElementById('suPassword').value;

  if (!username || !email || !password) { showToastMsg('Fill all fields!'); return; }
  if (cleanUsername(username) !== username) { showToastMsg('Username: only letters, numbers, _ and -'); return; }
  if (username.length < 3) { showToastMsg('Username min 3 chars'); return; }
  if (password.length < 6) { showToastMsg('Password min 6 chars'); return; }

  const btn = document.querySelector('#signUpForm button.primary');
  btn.disabled = true; btn.textContent = 'Creating...';

  const result = await signUp(email, password, username);
  if (result.success) {
    showToastMsg(result.needsConfirm ? 'Check your email to confirm, then sign in' : 'Account created');
    showSignInForm();
    document.getElementById('siEmail').value = email;
  }
  btn.disabled = false; btn.textContent = 'Create Account';
}

async function handleForgot() {
  const email = document.getElementById('siEmail').value.trim();
  await resetPassword(email);
}
async function handleResend() {
  const email = document.getElementById('siEmail').value.trim();
  await resendConfirmation(email);
}

// Shown when the person opens the password-reset link from their email
function showNewPasswordUI() {
  if (document.getElementById('newPwBox')) return;
  document.body.insertAdjacentHTML('beforeend', `
    <div id="newPwBox" class="modal"><div class="panel" style="max-width:360px">
      <h2>Choose a new password</h2>
      <input type="password" id="newPw" placeholder="New password (min 6 chars)" autocomplete="new-password">
      <button class="primary" onclick="handleNewPassword()">Save password</button>
    </div></div>`);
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

// =====================================================
// GLOBALS
// =====================================================
window.showAuthUI     = showAuthUI;
window.showSignUpForm = showSignUpForm;
window.showSignInForm = showSignInForm;
window.playAsGuest    = playAsGuest;
window.handleSignIn   = handleSignIn;
window.handleSignUp   = handleSignUp;
window.showGameUI     = showGameUI;
window.handleForgot   = handleForgot;
window.handleResend   = handleResend;
window.showNewPasswordUI = showNewPasswordUI;
window.handleNewPassword = handleNewPassword;

// used by the multiplayer files
function showToast(msg) { showToastMsg(msg); }
