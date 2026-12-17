// =====================================================
// APEX VELOCITY - SUPABASE AUTH
// =====================================================

const SUPABASE_URL = 'https://bdlqttisxixmoptetzqj.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJkbHF0dGlzeGl4bW9wdGV0enFqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNzQ1MjAsImV4cCI6MjExMjk1MDUyMH0.7gfNCc9JorMdN1quI5KMpWB_B6YasaXMaWzGRUrZK5M';

let supabase = null;
let currentUser = null;
let currentPlayer = null;

// =====================================================
// TIMEOUT HELPER
// =====================================================
function withTimeout(promise, ms = 8000) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('timeout')), ms)
    )
  ]);
}

// =====================================================
// INIT - persistSession keeps login across page nav
// =====================================================
function initSupabase() {
  if (!window.supabase) { setTimeout(initSupabase, 200); return; }

  supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      storageKey: 'apex-velocity-auth',
      storage: window.localStorage,
      autoRefreshToken: true,
      detectSessionInUrl: false
    }
  });

  // Show game immediately - don't block on auth
  showGameUI();

  // Check existing session in background
  checkAuthState();

  // Listen for future auth changes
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
}

document.addEventListener('DOMContentLoaded', initSupabase);

// =====================================================
// CHECK AUTH STATE
// =====================================================
async function checkAuthState() {
  try {
    const { data: { session } } = await withTimeout(supabase.auth.getSession(), 5000);
    if (session) {
      currentUser = session.user;
      await loadPlayerData();
      showGameUI();
    }
  } catch (e) {
    console.error('Auth check:', e.message);
  }
}

// =====================================================
// SIGN UP
// =====================================================
async function signUp(email, password, username) {
  if (!supabase) { showToastMsg('No internet - Play as Guest'); return { success: false }; }
  try {
    const { data, error } = await withTimeout(
      supabase.auth.signUp({ email, password, options: { data: { username } } })
    );
    if (error) throw error;

    // Profile will be created in loadPlayerData on first login
    if (data.session) {
      // Email confirmation OFF - signed in immediately
      return { success: true };
    } else {
      // Email confirmation ON
      showToastMsg('Check your email to confirm! 📧');
      return { success: true, needsConfirm: true };
    }
  } catch (error) {
    const msg = error.message.includes('timeout')
      ? 'No internet! Play as Guest 👇'
      : error.message || 'Sign up failed';
    showToastMsg(msg);
    if (error.message.includes('timeout')) enableGuestModeBtn();
    return { success: false, error };
  }
}

// =====================================================
// SIGN IN
// =====================================================
async function signIn(email, password) {
  if (!supabase) { showToastMsg('No internet - Play as Guest'); return { success: false }; }
  try {
    const { data, error } = await withTimeout(
      supabase.auth.signInWithPassword({ email, password })
    );
    if (error) throw error;
    return { success: true };
  } catch (error) {
    const msg = error.message.includes('timeout')
      ? 'No internet! Play as Guest 👇'
      : error.message || 'Sign in failed';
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
  } catch (e) {}
  currentUser = null;
  currentPlayer = null;
  location.reload();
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

    // No profile yet - create one
    if (error && error.code === 'PGRST116') {
      const username = currentUser.user_metadata?.username
        || currentUser.email.split('@')[0];
      const { data: newPlayer, error: insertError } = await supabase
        .from('players')
        .insert([{ user_id: currentUser.id, username, email: currentUser.email, coins: 5000 }])
        .select()
        .single();
      if (!insertError) {
        currentPlayer = newPlayer;
        return newPlayer;
      }
    }

    if (error) throw error;
    currentPlayer = data;

    // Sync coins with local save
    if (typeof Save !== 'undefined' && data.coins > 0) {
      Save.d.coins = Math.max(Save.d.coins, data.coins);
      Save.store();
      const el = document.getElementById('coins');
      if (el) el.textContent = Save.d.coins.toLocaleString('en-US');
    }

    return data;
  } catch (e) {
    console.error('Load player error:', e.message);
  }
}

// =====================================================
// SAVE GAME STATE
// =====================================================
async function saveGameState() {
  if (!currentUser || !currentPlayer || !supabase) return;
  try {
    const coins = typeof Save !== 'undefined' ? Save.d.coins : currentPlayer.coins;
    await withTimeout(
      supabase.from('players')
        .update({ coins, last_login: new Date().toISOString() })
        .eq('id', currentPlayer.id)
    );
  } catch (e) {
    console.error('Save error:', e.message);
  }
}

setInterval(() => { if (currentUser && currentPlayer) saveGameState(); }, 60000);
window.addEventListener('beforeunload', () => { if (currentUser && currentPlayer) saveGameState(); });

// =====================================================
// GUEST MODE BUTTON HIGHLIGHT
// =====================================================
function enableGuestModeBtn() {
  const btn = document.querySelector('.guest-btn');
  if (!btn) return;
  btn.style.background = 'linear-gradient(90deg,#059669,#10b981)';
  btn.style.color = '#fff';
  btn.textContent = '▶ Play as Guest (Click Here!)';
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
