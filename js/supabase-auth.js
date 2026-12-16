// =====================================================
// APEX VELOCITY - SUPABASE AUTH
// =====================================================

const SUPABASE_URL = 'https://bdlqttisxixmoptetzqj.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJkbHF0dGlzeGl4bW9wdGV0enFqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNzQ1MjAsImV4cCI6MjExMjk1MDUyMH0.7gfNCc9JorMdN1quI5KMpWB_B6YasaXMaWzGRUrZK5M';

let supabase = null;
let currentUser = null;
let currentPlayer = null;

// =====================================================
// INIT
// =====================================================
function initSupabase() {
  if (window.supabase) {
    supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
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
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      currentUser = session.user;
      await loadPlayerData();
    }
    showGameUI();
  } catch (e) {
    console.error('Auth check failed:', e);
    showGameUI();
  }
}

// =====================================================
// SIGN UP
// =====================================================
async function signUp(email, password, username) {
  try {
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { username } }
    });

    // Already registered - just sign in
    if (authError) {
      if (authError.message.toLowerCase().includes('already registered') ||
          authError.message.toLowerCase().includes('already exists') ||
          authError.status === 400) {
        showToastMsg('Account exists! Signing in... 🏎️');
        return await signIn(email, password);
      }
      throw authError;
    }

    // New user created
    if (authData.user) {
      // Create player profile in DB
      const { error: profileError } = await supabase.from('players').insert([{
        user_id: authData.user.id,
        username: username,
        email: email,
        coins: 5000,
      }]);

      // Ignore duplicate error
      if (profileError && profileError.code !== '23505') {
        console.warn('Profile create warning:', profileError.message);
      }

      // Auto sign in
      const signInResult = await signIn(email, password);
      if (signInResult.success) {
        showToastMsg('Welcome ' + username + '! 🎉');
      }
      return signInResult;
    }

    showToastMsg('Welcome ' + username + '! 🎉');
    return { success: true };

  } catch (error) {
    console.error('Sign up error:', error);
    showToastMsg(error.message || 'Failed - try different email');
    return { success: false, error };
  }
}

// =====================================================
// SIGN IN
// =====================================================
async function signIn(email, password) {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.message.toLowerCase().includes('invalid')) {
        showToastMsg('Wrong email or password ❌');
      } else {
        showToastMsg(error.message);
      }
      throw error;
    }
    return { success: true };
  } catch (error) {
    console.error('Sign in error:', error);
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
    showToastMsg('Logged out!');
    location.reload();
  } catch (error) {
    console.error('Sign out error:', error);
  }
}

// =====================================================
// LOAD PLAYER DATA
// =====================================================
async function loadPlayerData() {
  if (!currentUser || !supabase) return;
  try {
    const { data, error } = await supabase
      .from('players')
      .select('*')
      .eq('user_id', currentUser.id)
      .single();

    if (error && error.code === 'PGRST116') {
      // No profile yet - create one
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

    // Sync coins with game save
    if (window.Save && data.coins > 0) {
      Save.d.coins = Math.max(Save.d.coins, data.coins);
      Save.store();
      const el = document.getElementById('coins');
      if (el) el.textContent = Save.d.coins.toLocaleString('en-US');
    }

    return data;
  } catch (e) {
    console.error('Load player data error:', e);
  }
}

// =====================================================
// SAVE GAME STATE
// =====================================================
async function saveGameState() {
  if (!currentUser || !currentPlayer || !supabase) return;
  try {
    const coins = window.Save ? Save.d.coins : currentPlayer.coins;
    await supabase.from('players')
      .update({ coins, last_login: new Date().toISOString() })
      .eq('id', currentPlayer.id);
  } catch (e) {
    console.error('Save error:', e);
  }
}

// Auto-save every 60 seconds
setInterval(() => {
  if (currentUser && currentPlayer) saveGameState();
}, 60000);

window.addEventListener('beforeunload', () => {
  if (currentUser && currentPlayer) saveGameState();
});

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
