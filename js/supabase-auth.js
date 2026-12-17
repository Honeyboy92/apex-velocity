// =====================================================
// APEX VELOCITY - SUPABASE AUTH
// =====================================================

const SUPABASE_URL = 'https://bdlqttisxixmoptetzqj.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJkbHF0dGlzeGl4bW9wdGV0enFqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNzQ1MjAsImV4cCI6MjExMjk1MDUyMH0.7gfNCc9JorMdN1quI5KMpWB_B6YasaXMaWzGRUrZK5M';

let sb = null;
let currentUser = null;
let currentPlayer = null;

// =====================================================
// TIMEOUT HELPER - prevent infinite hang
// =====================================================
function withTimeout(promise, ms = 8000) {
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Connection timeout - check internet')), ms)
  );
  return Promise.race([promise, timeout]);
}


// =====================================================
// FRIENDLY ERRORS (the raw Supabase text is confusing on a phone)
// =====================================================
function friendlyAuthError(error) {
  const m = String((error && error.message) || error || '');
  if (/email not confirmed/i.test(m)) return 'Email not confirmed yet. Open the link we emailed you (check Spam), then sign in.';
  if (/invalid login credentials/i.test(m)) return 'Wrong email or password.';
  if (/rate limit|too many/i.test(m)) return 'Too many attempts. Wait a few minutes and try again.';
  if (/already registered|already been registered|user already/i.test(m)) return 'This email already has an account. Tap Sign In instead.';
  if (/password should be|weak password/i.test(m)) return 'Password is too weak. Use at least 6 characters.';
  if (/valid email|invalid email|unable to validate email/i.test(m)) return 'That email address does not look right.';
  if (/failed to fetch|networkerror|load failed|timeout/i.test(m)) return 'Cannot reach the server. Check your internet, or play as Guest.';
  if (/database error saving new user/i.test(m)) return 'Server could not create the profile. Try a different username.';
  return m || 'Something went wrong. Try again.';
}
function cleanUsername(raw) {
  return String(raw || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 20);
}

// =====================================================
// INIT
// =====================================================
function initSupabase() {
  if (window.supabase) {
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    
    // Show game IMMEDIATELY - don't wait for auth
    showGameUI();
    
    // Then check auth in background
    checkAuthState();

    sb.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) {
        currentUser = session.user;
        setTimeout(() => loadPlayerData().then(() => { showGameUI(); if (typeof goOnline === 'function') { goOnline(); loadFriendsList(); loadOnlinePlayers(); } }), 0);
      } else if (event === 'PASSWORD_RECOVERY') {
        if (typeof showNewPasswordUI === 'function') showNewPasswordUI();
      } else if (event === 'SIGNED_OUT') {
        currentUser = null;
        currentPlayer = null;
        showGameUI();
      }
    });
  } else {
    setTimeout(initSupabase, 200);
  }
}

document.addEventListener('DOMContentLoaded', initSupabase);

// =====================================================
// AUTH STATE
// =====================================================
async function checkAuthState() {
  try {
    const { data: { session } } = await withTimeout(sb.auth.getSession(), 5000);
    if (session) {
      currentUser = session.user;
      await loadPlayerData();
      if (typeof goOnline === 'function') setTimeout(() => { goOnline(); loadFriendsList(); loadOnlinePlayers(); }, 0);
    }
  } catch (e) {
    console.error('Auth check failed:', e);
  }
  // Always show game - login is optional
  showGameUI();
}

// =====================================================
// SIGN UP
// =====================================================
async function signUp(email, password, username) {
  if (!sb) { showToastMsg('No internet. Play as Guest.'); return { success: false }; }
  try {
    username = cleanUsername(username);
    if (username.length < 3) throw new Error('Username needs 3+ letters or numbers (no spaces).');

    // Is the name free? (needs supabase-v6.sql; if that is not installed yet we simply skip the check)
    try {
      const chk = await withTimeout(sb.rpc('username_available', { p_name: username }), 6000);
      if (!chk.error && chk.data === false) throw new Error('That username is taken. Pick another.');
    } catch (e) { if (/taken/.test(e.message)) throw e; }

    const options = { data: { username } };
    if (location.protocol.startsWith('http')) options.emailRedirectTo = location.origin;
    const { data, error } = await withTimeout(sb.auth.signUp({ email, password, options }));
    if (error) throw error;
    // Supabase hides "already registered" by returning a user with no identities.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('This email already has an account. Tap Sign In instead.');
    }
    return { success: true, needsConfirm: !data.session };
  } catch (error) {
    console.error('Sign up error:', error);
    showToastMsg(friendlyAuthError(error));
    if (/timeout|fetch/i.test(error.message || '')) enableGuestModeBtn();
    return { success: false, error };
  }
}

// =====================================================
// SIGN IN
// =====================================================
async function signIn(email, password) {
  if (!sb) { showToastMsg('No internet. Play as Guest.'); return { success: false }; }
  try {
    const { error } = await withTimeout(sb.auth.signInWithPassword({ email, password }));
    if (error) throw error;
    return { success: true };
  } catch (error) {
    console.error('Sign in error:', error);
    showToastMsg(friendlyAuthError(error));
    if (/timeout|fetch/i.test(error.message || '')) enableGuestModeBtn();
    return { success: false, error };
  }
}

// =====================================================
// RESEND CONFIRMATION + PASSWORD RESET
// =====================================================
async function resendConfirmation(email) {
  if (!sb || !email) { showToastMsg('Type your email first'); return false; }
  try {
    const { error } = await withTimeout(sb.auth.resend({ type: 'signup', email,
      options: location.protocol.startsWith('http') ? { emailRedirectTo: location.origin } : undefined }));
    if (error) throw error;
    showToastMsg('Confirmation email sent. Check Spam too.');
    return true;
  } catch (e) { showToastMsg(friendlyAuthError(e)); return false; }
}
async function resetPassword(email) {
  if (!sb || !email) { showToastMsg('Type your email first'); return false; }
  try {
    const { error } = await withTimeout(sb.auth.resetPasswordForEmail(email,
      location.protocol.startsWith('http') ? { redirectTo: location.origin } : undefined));
    if (error) throw error;
    showToastMsg('Reset link sent. Check your email.');
    return true;
  } catch (e) { showToastMsg(friendlyAuthError(e)); return false; }
}
async function setNewPassword(pw) {
  try {
    const { error } = await withTimeout(sb.auth.updateUser({ password: pw }));
    if (error) throw error;
    showToastMsg('Password changed');
    return true;
  } catch (e) { showToastMsg(friendlyAuthError(e)); return false; }
}

// =====================================================
// SIGN OUT
// =====================================================
async function signOut() {
  try {
    await saveGameState();
    if (typeof leaveLobby === 'function') await leaveLobby();
    if (typeof goOffline === 'function') await goOffline();
    await sb.auth.signOut();
    currentUser = null;
    currentPlayer = null;
    location.reload();
  } catch (e) {
    location.reload();
  }
}

// =====================================================
// LOAD PLAYER DATA
// =====================================================
let loadingPlayer = null;
function loadPlayerData() {
  // Two auth events fire together on page load; without this both tried to create the profile.
  if (!loadingPlayer) loadingPlayer = loadPlayerDataOnce().finally(() => { loadingPlayer = null; });
  return loadingPlayer;
}
async function loadPlayerDataOnce() {
  if (!currentUser || !sb) return;
  try {
    const { data, error } = await withTimeout(
      sb.from('players').select('*').eq('user_id', currentUser.id).maybeSingle()
    );
    if (error) throw error;

    if (!data) {
      let username = cleanUsername(currentUser.user_metadata?.username || currentUser.email.split('@')[0]);
      if (username.length < 3) username = 'Racer' + Math.floor(1000 + Math.random() * 9000);
      const row = { user_id: currentUser.id, username, email: currentUser.email, coins: 5000 };
      let made = await sb.from('players').insert([row]).select().single();
      if (made.error && made.error.code === '23505') { // username taken: add a short suffix
        row.username = username.slice(0, 15) + '-' + currentUser.id.slice(0, 4);
        made = await sb.from('players').insert([row]).select().single();
      }
      if (made.error) {
        // The other event may have created it a moment ago.
        const again = await sb.from('players').select('*').eq('user_id', currentUser.id).maybeSingle();
        if (again.data) { currentPlayer = again.data; return again.data; }
        throw made.error;
      }
      currentPlayer = made.data;
      return made.data;
    }

    currentPlayer = data;

    // 👑 VIP: Billu aur Muneeb ko 999999999999 coins + all cars
    const vipNames = ['billu','muneeb'];
    if(vipNames.includes(data.username.toLowerCase())){
      if(supabase) await supabase.from('players').update({coins:999999999999}).eq('id', data.id);
      currentPlayer.coins = 999999999999;
      data.coins = 999999999999;
      // Give all cars in local save
      if(typeof Save !== 'undefined'){
        Save.d.coins = 999999999999;
        Save.d.owned = ['bavaria','kurogane','stallion','marinelli','veloce','aquila'];
        Save.store();
      }
      console.log('👑 VIP:', data.username, '- 999999999999 coins!');
      showToastMsg('👑 VIP: 999,999,999,999 coins!');
    }

    if (typeof Save !== 'undefined' && data.coins > 0) {
      Save.d.coins = Math.max(Save.d.coins, data.coins);
      Save.store();
      const el = document.getElementById('coins');
      if (el) el.textContent = Save.d.coins.toLocaleString('en-US');
      if (typeof renderLobby === 'function') renderLobby();
    }
    return data;
  } catch (e) {
    console.error('Load player error:', e);
    showToastMsg('Signed in, but your profile could not load: ' + friendlyAuthError(e));
  }
}

// =====================================================
// SAVE GAME STATE
// =====================================================
async function saveGameState() {
  if (!currentUser || !currentPlayer || !sb) return;
  try {
    const coins = typeof Save !== 'undefined' ? Save.d.coins : currentPlayer.coins;
    await withTimeout(sb.from('players')
      .update({ coins, last_login: new Date().toISOString() })
      .eq('id', currentPlayer.id));
  } catch (e) {
    console.error('Save error:', e);
  }
}

setInterval(() => {
  if (currentUser && currentPlayer) saveGameState();
}, 60000);

window.addEventListener('beforeunload', () => {
  if (currentUser && currentPlayer) saveGameState();
});

// =====================================================
// HIGHLIGHT GUEST BUTTON on timeout
// =====================================================
function enableGuestModeBtn() {
  const btn = document.querySelector('.guest-btn');
  if (btn) {
    btn.style.background = 'linear-gradient(90deg,#059669,#10b981)';
    btn.style.color = '#fff';
    btn.textContent = '▶ Play as Guest (Click Here!)';
    btn.style.animation = 'adPulse 1s infinite';
  }
}

// =====================================================
// TOAST
// =====================================================
function showToastMsg(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}
