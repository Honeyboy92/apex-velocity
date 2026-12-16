// =====================================================
// APEX VELOCITY - SUPABASE AUTH
// =====================================================

const SUPABASE_URL = 'https://bdlqttisxixmoptetzqj.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJkbHF0dGlzeGl4bW9wdGV0enFqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNzQ1MjAsImV4cCI6MjExMjk1MDUyMH0.7gfNCc9JorMdN1quI5KMpWB_B6YasaXMaWzGRUrZK5M';

let supabase = null;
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
    supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    
    // Show game IMMEDIATELY - don't wait for auth
    showGameUI();
    
    // Then check auth in background
    checkAuthState();

    supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) {
        currentUser = session.user;
        loadPlayerData().then(() => showGameUI());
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
    const { data: { session } } = await withTimeout(supabase.auth.getSession(), 5000);
    if (session) {
      currentUser = session.user;
      await loadPlayerData();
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
  try {
    const { data: authData, error: authError } = await withTimeout(
      supabase.auth.signUp({ email, password, options: { data: { username } } })
    );

    if (authError) {
      if (authError.message.toLowerCase().includes('already registered') ||
          authError.message.toLowerCase().includes('already exists')) {
        showToastMsg('Account exists! Signing in... 🏎️');
        return await signIn(email, password);
      }
      throw authError;
    }

    if (authData.user) {
      // Create player profile
      await withTimeout(supabase.from('players').insert([{
        user_id: authData.user.id,
        username,
        email,
        coins: 5000,
      }]));

      return await signIn(email, password);
    }

    return { success: true };
  } catch (error) {
    console.error('Sign up error:', error);
    const msg = error.message.includes('timeout')
      ? 'No internet connection! Play as Guest 👇'
      : (error.message || 'Sign up failed');
    showToastMsg(msg);
    // Auto enable guest mode on timeout
    if (error.message.includes('timeout')) {
      enableGuestModeBtn();
    }
    return { success: false, error };
  }
}

// =====================================================
// SIGN IN
// =====================================================
async function signIn(email, password) {
  try {
    const { data, error } = await withTimeout(
      supabase.auth.signInWithPassword({ email, password })
    );
    if (error) {
      showToastMsg('Wrong email or password ❌');
      throw error;
    }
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
    await supabase.auth.signOut();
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
  if (!currentUser || !supabase) return;
  try {
    const { data, error } = await withTimeout(
      supabase.from('players').select('*').eq('user_id', currentUser.id).single()
    );

    if (error && error.code === 'PGRST116') {
      const username = currentUser.user_metadata?.username || currentUser.email.split('@')[0];
      await supabase.from('players').insert([{
        user_id: currentUser.id,
        username,
        email: currentUser.email,
        coins: 5000,
      }]);
      await loadPlayerData();
      return;
    }

    if (error) throw error;
    currentPlayer = data;

    if (window.Save && data.coins > 0) {
      Save.d.coins = Math.max(Save.d.coins, data.coins);
      Save.store();
      const el = document.getElementById('coins');
      if (el) el.textContent = Save.d.coins.toLocaleString('en-US');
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
  if (!currentUser || !currentPlayer || !supabase) return;
  try {
    const coins = window.Save ? Save.d.coins : currentPlayer.coins;
    await withTimeout(supabase.from('players')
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
