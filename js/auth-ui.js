// =====================================================
// APEX VELOCITY - AUTHENTICATION UI
// =====================================================

// Show authentication screen
function showAuthUI() {
  // Check if already showing
  if (document.getElementById('authScreen')) return;
  
  const authHTML = `
    <div id="authScreen" class="auth-overlay">
      <div class="auth-container">
        <div class="auth-header">
          <h1>APEX <span>VELOCITY</span></h1>
          <p>Sign in to save your progress</p>
        </div>

        <!-- Sign In Form -->
        <div id="signInForm" class="auth-form">
          <h2>Sign In</h2>
          <input type="email" id="signInEmail" placeholder="Email" autocomplete="email">
          <input type="password" id="signInPassword" placeholder="Password" autocomplete="current-password">
          <button onclick="handleSignIn()" class="primary">Sign In</button>
          <p class="auth-switch">Don't have an account? <a onclick="showSignUpForm()">Sign Up</a></p>
          <button onclick="playAsGuest()" style="margin-top:12px;background:#475569">Play as Guest</button>
        </div>

        <!-- Sign Up Form -->
        <div id="signUpForm" class="auth-form" style="display: none;">
          <h2>Sign Up</h2>
          <input type="text" id="signUpUsername" placeholder="Username" autocomplete="username">
          <input type="email" id="signUpEmail" placeholder="Email" autocomplete="email">
          <input type="password" id="signUpPassword" placeholder="Password (min 6 characters)" autocomplete="new-password">
          <button onclick="handleSignUp()" class="primary">Create Account</button>
          <p class="auth-switch">Already have an account? <a onclick="showSignInForm()">Sign In</a></p>
          <button onclick="playAsGuest()" style="margin-top:12px;background:#475569">Play as Guest</button>
        </div>

        <div class="auth-footer">
          <p>🏎️ Race, drift, and compete with players worldwide!</p>
        </div>
      </div>
    </div>
  `;

  // Insert auth UI
  document.body.insertAdjacentHTML('beforeend', authHTML);
  
  // Hide game UI
  const lobby = document.getElementById('lobby');
  if (lobby) lobby.style.display = 'none';
}

// Play as guest (skip login)
function playAsGuest() {
  const authScreen = document.getElementById('authScreen');
  if (authScreen) authScreen.remove();
  showGameUI();
  showToast('Playing as guest - progress won\'t be saved', 'info');
}

// Show game UI
function showGameUI() {
  const authScreen = document.getElementById('authScreen');
  if (authScreen) authScreen.remove();
  
  const lobby = document.getElementById('lobby');
  if (lobby) lobby.style.display = 'block';
  
  // Add appropriate button (login or logout)
  if (currentUser && currentPlayer) {
    addLogoutButton();
    // Show multiplayer button when logged in
    const mpBtn = document.getElementById('multiplayerBtn');
    if (mpBtn) mpBtn.hidden = false;
  } else {
    addLoginButton();
    // Hide multiplayer button for guests
    const mpBtn = document.getElementById('multiplayerBtn');
    if (mpBtn) mpBtn.hidden = true;
  }
}

// Switch to sign up form
function showSignUpForm() {
  document.getElementById('signInForm').style.display = 'none';
  document.getElementById('signUpForm').style.display = 'block';
}

// Switch to sign in form
function showSignInForm() {
  document.getElementById('signUpForm').style.display = 'none';
  document.getElementById('signInForm').style.display = 'block';
}

// Handle sign in
async function handleSignIn() {
  const email = document.getElementById('signInEmail').value.trim();
  const password = document.getElementById('signInPassword').value;

  if (!email || !password) {
    showToast('Please fill in all fields', 'error');
    return;
  }

  const result = await signIn(email, password);
  
  if (result.success) {
    document.getElementById('authScreen').remove();
  }
}

// Handle sign up
async function handleSignUp() {
  const username = document.getElementById('signUpUsername').value.trim();
  const email = document.getElementById('signUpEmail').value.trim();
  const password = document.getElementById('signUpPassword').value;

  if (!username || !email || !password) {
    showToast('Please fill in all fields', 'error');
    return;
  }

  if (username.length < 3) {
    showToast('Username must be at least 3 characters', 'error');
    return;
  }

  if (password.length < 6) {
    showToast('Password must be at least 6 characters', 'error');
    return;
  }

  const result = await signUp(email, password, username);
  
  if (result.success) {
    showToast('Check your email to verify your account', 'success');
  }
}

// Add logout button to UI
function addLogoutButton() {
  const footer = document.querySelector('footer.panel');
  
  if (!footer.querySelector('#logoutBtn')) {
    // Add username display
    if (currentPlayer) {
      const usernameDisplay = document.createElement('div');
      usernameDisplay.className = 'username-display';
      usernameDisplay.innerHTML = `<b>👤 ${currentPlayer.username}</b>`;
      footer.insertBefore(usernameDisplay, footer.firstChild);
    }
    
    // Add logout button
    const logoutBtn = document.createElement('button');
    logoutBtn.id = 'logoutBtn';
    logoutBtn.textContent = 'Logout';
    logoutBtn.onclick = signOut;
    footer.appendChild(logoutBtn);
  }
}

// Add login button if not logged in
function addLoginButton() {
  const footer = document.querySelector('footer.panel');
  
  if (!currentUser && !footer.querySelector('#loginBtn')) {
    const loginBtn = document.createElement('button');
    loginBtn.id = 'loginBtn';
    loginBtn.textContent = '🔐 Login to Save Progress';
    loginBtn.className = 'primary';
    loginBtn.onclick = showAuthUI;
    loginBtn.style.order = '-1';
    footer.insertBefore(loginBtn, footer.firstChild);
  }
}

// Toast notification helper
function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  
  toast.textContent = message;
  toast.className = type;
  toast.style.display = 'block';
  
  setTimeout(() => {
    toast.style.display = 'none';
  }, 3000);
}

// Update coins display
function updateCoinsDisplay(coins) {
  const coinsEl = document.getElementById('coins');
  if (coinsEl) {
    coinsEl.textContent = coins.toLocaleString();
  }
}
