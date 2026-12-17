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
    const options = { data: { username } };
    if (location.protocol.startsWith('http')) options.emailRedirectTo = location.origin;
    const { data, error } = await withTimeout(sb.auth.signUp({ email, password, options }));
    if (error) throw error;
    // With email confirmation on there is no session yet; the profile is created at first sign in.
    return { success: true, needsConfirm: !data.session };
  } catch (error) {
    console.error('Sign up error:', error);
    showToastMsg(error.message || 'Sign up failed');
    if (/timeout/i.test(error.message)) enableGuestModeBtn();
    return { success: false, error };
  }
}

// =====================================================
// SIGN IN
// =====================================================
async function signIn(email, password) {
  if (!sb) { showToastMsg('No internet. Play as Guest.'); return { success: false }; }
  try {
    const { data, error } = await withTimeout(
      sb.auth.signInWithPassword({ email, password })
    );
    if (error) throw error; // show Supabase's own reason, e.g. "Email not confirmed"
    return { success: true };
  } catch (error) {
    const msg = error.message.includes('timeout')
      ? 'No internet! Play as Guest 👇'
      : (error.message || 'Sign in failed');
    showToastMsg(msg);
    if (error.message.includes('timeout')) enableGuestModeBtn();
    return { success: false, error };
  }
}

// =====================================================
// SIGN OUT
// =====================================================
async function signOut() {
  try {
    await saveGameState();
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
async function loadPlayerData() {
  if (!currentUser || !sb) return;
  try {
    const { data, error } = await withTimeout(
      sb.from('players').select('*').eq('user_id', currentUser.id).single()
    );

    if (error && error.code === 'PGRST116') {
      const username = currentUser.user_metadata?.username || currentUser.email.split('@')[0];
      const row = { user_id: currentUser.id, username, email: currentUser.email, coins: 5000 };
      let made = await sb.from('players').insert([row]).select().single();
      if (made.error) { // username already taken: add a short suffix
        row.username = username.slice(0, 40) + '-' + currentUser.id.slice(0, 4);
        made = await sb.from('players').insert([row]).select().single();
      }
      if (made.error) throw made.error;
      currentPlayer = made.data;
      return made.data;
    }

    if (error) throw error;
    currentPlayer = data;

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
