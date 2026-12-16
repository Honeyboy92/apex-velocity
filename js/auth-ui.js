// =====================================================
// APEX VELOCITY - AUTH UI
// =====================================================

// =====================================================
// SHOW GAME UI (always called after auth check)
// =====================================================
function showGameUI() {
  // Remove auth screen if open
  const authScreen = document.getElementById('authScreen');
  if (authScreen) authScreen.remove();

  // Make sure lobby is visible
  const lobby = document.getElementById('lobby');
  if (lobby) lobby.style.display = '';

  // Update footer buttons
  updateFooterButtons();
}

// =====================================================
// FOOTER BUTTONS
// =====================================================
function updateFooterButtons() {
  const footer = document.querySelector('#lobby footer');
  if (!footer) return;

  // Remove old dynamic buttons
  ['loginBtn','logoutBtn','userDisplay','multiplayerBtn'].forEach(id => {
    const el = document.getElementById(id);
    // only remove dynamically added ones (not the static multiplayerBtn in HTML)
  });

  if (currentUser && currentPlayer) {
    // Show username
    if (!document.getElementById('userDisplay')) {
      const span = document.createElement('span');
      span.id = 'userDisplay';
      span.className = 'username-display';
      span.textContent = '👤 ' + currentPlayer.username;
      footer.insertBefore(span, footer.firstChild);
    }

    // Show logout button
    if (!document.getElementById('logoutBtn')) {
      const btn = document.createElement('button');
      btn.id = 'logoutBtn';
      btn.textContent = '🚪 Logout';
      btn.onclick = signOut;
      footer.appendChild(btn);
    }

    // Show multiplayer button
    const mpBtn = document.getElementById('multiplayerBtn');
    if (mpBtn) mpBtn.hidden = false;

  } else {
    // Show login button
    if (!document.getElementById('loginBtn')) {
      const btn = document.createElement('button');
      btn.id = 'loginBtn';
      btn.className = 'primary';
      btn.textContent = '🔐 Sign In / Sign Up';
      btn.onclick = showAuthUI;
      footer.insertBefore(btn, footer.firstChild);
    }

    // Hide multiplayer button (needs login)
    const mpBtn = document.getElementById('multiplayerBtn');
    if (mpBtn) mpBtn.hidden = true;
  }
}

// =====================================================
// SHOW AUTH UI
// =====================================================
function showAuthUI() {
  if (document.getElementById('authScreen')) return;

  const html = `
  <div id="authScreen" class="auth-overlay">
    <div class="auth-container">
      <div class="auth-header">
        <h1>APEX <span>VELOCITY</span></h1>
        <p>Sign in to save progress & play multiplayer</p>
      </div>

      <div id="signInForm" class="auth-form">
        <h2>Sign In</h2>
        <input type="email" id="siEmail" placeholder="Email" autocomplete="email">
        <input type="password" id="siPassword" placeholder="Password" autocomplete="current-password">
        <button class="primary" onclick="handleSignIn()">Sign In</button>
        <p class="auth-switch">No account? <a onclick="showSignUpForm()">Sign Up</a></p>
        <button class="guest-btn" onclick="playAsGuest()">Play as Guest (no save)</button>
      </div>

      <div id="signUpForm" class="auth-form" style="display:none">
        <h2>Create Account</h2>
        <input type="text" id="suUsername" placeholder="Username (e.g. SpeedRacer99)" autocomplete="username">
        <input type="email" id="suEmail" placeholder="Email" autocomplete="email">
        <input type="password" id="suPassword" placeholder="Password (min 6 chars)" autocomplete="new-password">
        <button class="primary" onclick="handleSignUp()">Create Account</button>
        <p class="auth-switch">Have account? <a onclick="showSignInForm()">Sign In</a></p>
        <button class="guest-btn" onclick="playAsGuest()">Play as Guest (no save)</button>
      </div>

      <div class="auth-footer">
        <p>🏎️ Race · Drift · Boost · Fly</p>
      </div>
    </div>
  </div>`;

  document.body.insertAdjacentHTML('beforeend', html);

  // Hide lobby while auth is showing
  const lobby = document.getElementById('lobby');
  if (lobby) lobby.style.display = 'none';
}

// =====================================================
// FORM SWITCHING
// =====================================================
function showSignUpForm() {
  document.getElementById('signInForm').style.display = 'none';
  document.getElementById('signUpForm').style.display = 'block';
}
function showSignInForm() {
  document.getElementById('signUpForm').style.display = 'none';
  document.getElementById('signInForm').style.display = 'block';
}

// =====================================================
// PLAY AS GUEST
// =====================================================
function playAsGuest() {
  const screen = document.getElementById('authScreen');
  if (screen) screen.remove();
  const lobby = document.getElementById('lobby');
  if (lobby) lobby.style.display = '';
  showToastMsg('Playing as guest 👾');
}

// =====================================================
// HANDLE SIGN IN
// =====================================================
async function handleSignIn() {
  const email = document.getElementById('siEmail').value.trim();
  const password = document.getElementById('siPassword').value;

  if (!email || !password) { showToastMsg('Fill in all fields!'); return; }

  // Disable button while loading
  const btn = document.querySelector('#signInForm button.primary');
  btn.disabled = true;
  btn.textContent = 'Signing in...';

  const result = await signIn(email, password);

  if (!result.success) {
    btn.disabled = false;
    btn.textContent = 'Sign In';
  }
  // On success, onAuthStateChange will call showGameUI automatically
}

// =====================================================
// HANDLE SIGN UP
// =====================================================
async function handleSignUp() {
  const username = document.getElementById('suUsername').value.trim();
  const email = document.getElementById('suEmail').value.trim();
  const password = document.getElementById('suPassword').value;

  if (!username || !email || !password) { showToastMsg('Fill in all fields!'); return; }
  if (username.length < 3) { showToastMsg('Username min 3 chars'); return; }
  if (password.length < 6) { showToastMsg('Password min 6 chars'); return; }

  const btn = document.querySelector('#signUpForm button.primary');
  btn.disabled = true;
  btn.textContent = 'Creating...';

  const result = await signUp(email, password, username);

  if (result.success) {
    showToastMsg('Account created! Check email to verify 📧');
    // Switch to sign in
    showSignInForm();
    document.getElementById('siEmail').value = email;
  }

  btn.disabled = false;
  btn.textContent = 'Create Account';
}

// =====================================================
// EXPOSE GLOBALLY
// =====================================================
window.showAuthUI = showAuthUI;
window.showSignUpForm = showSignUpForm;
window.showSignInForm = showSignInForm;
window.playAsGuest = playAsGuest;
window.handleSignIn = handleSignIn;
window.handleSignUp = handleSignUp;
window.showGameUI = showGameUI;
