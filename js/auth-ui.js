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
    ud.textContent   = '👤 ' + currentPlayer.username;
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
          <p class="auth-switch">No account? <a onclick="showSignUpForm()">Sign Up</a></p>
          <button class="guest-btn" onclick="playAsGuest()">▶ Play as Guest (no save)</button>
        </div>

        <div id="signUpForm" class="auth-form" style="display:none">
          <h2>Create Account</h2>
          <input type="text"     id="suUsername" placeholder="Username (e.g. SpeedKing99)" autocomplete="username">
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

// used by the multiplayer files
function showToast(msg) { showToastMsg(msg); }
