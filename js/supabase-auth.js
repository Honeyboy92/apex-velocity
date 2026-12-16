// =====================================================
// APEX VELOCITY - SUPABASE AUTHENTICATION & API
// =====================================================
// Replace with your Supabase credentials
// =====================================================

const SUPABASE_URL = 'https://bdlqttisxixmoptetzqj.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJkbHF0dGlzeGl4bW9wdGV0enFqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNzQ1MjAsImV4cCI6MjExMjk1MDUyMH0.7gfNCc9JorMdN1quI5KMpWB_B6YasaXMaWzGRUrZK5M';

// Initialize Supabase client
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// =====================================================
// AUTH STATE MANAGEMENT
// =====================================================
let currentUser = null;
let currentPlayer = null;

// Check if user is logged in
async function checkAuthState() {
  const { data: { session } } = await supabase.auth.getSession();
  
  if (session) {
    currentUser = session.user;
    await loadPlayerData();
    showGameUI();
  } else {
    // Show game UI even without login (optional login)
    showGameUI();
    // Optionally show auth prompt
    // showAuthUI();
  }
}

// Listen for auth changes
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_IN') {
    currentUser = session.user;
    loadPlayerData();
    showGameUI();
  } else if (event === 'SIGNED_OUT') {
    currentUser = null;
    currentPlayer = null;
    showAuthUI();
  }
});

// =====================================================
// AUTHENTICATION FUNCTIONS
// =====================================================

// Sign up new user
async function signUp(email, password, username) {
  try {
    // Create auth user
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: email,
      password: password,
    });

    if (authError) throw authError;

    // Create player profile
    const { error: profileError } = await supabase
      .from('players')
      .insert([{
        user_id: authData.user.id,
        username: username,
        email: email,
        coins: 5000,
      }]);

    if (profileError) throw profileError;

    // Create starter car (Vortex)
    const { data: playerData } = await supabase
      .from('players')
      .select('id')
      .eq('user_id', authData.user.id)
      .single();

    const { error: carError } = await supabase
      .from('owned_cars')
      .insert([{
        player_id: playerData.id,
        car_id: 0,
        car_name: 'Vortex',
        is_selected: true
      }]);

    if (carError) throw carError;

    showToast('Account created! Welcome to Apex Velocity! 🎉', 'success');
    return { success: true };
  } catch (error) {
    console.error('Sign up error:', error);
    showToast(error.message, 'error');
    return { success: false, error };
  }
}

// Sign in existing user
async function signIn(email, password) {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email,
      password: password,
    });

    if (error) throw error;

    // Update last login
    await supabase
      .from('players')
      .update({ last_login: new Date().toISOString() })
      .eq('user_id', data.user.id);

    showToast('Welcome back! 🏎️', 'success');
    return { success: true };
  } catch (error) {
    console.error('Sign in error:', error);
    showToast(error.message, 'error');
    return { success: false, error };
  }
}

// Sign out
async function signOut() {
  try {
    await saveGameState(); // Save before logging out
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    
    showToast('Logged out successfully', 'success');
    location.reload();
  } catch (error) {
    console.error('Sign out error:', error);
    showToast(error.message, 'error');
  }
}

// =====================================================
// PLAYER DATA FUNCTIONS
// =====================================================

// Load player data from database
async function loadPlayerData() {
  try {
    const { data: playerData, error } = await supabase
      .from('players')
      .select('*')
      .eq('user_id', currentUser.id)
      .single();

    if (error) throw error;

    currentPlayer = playerData;
    
    // Load owned cars
    await loadOwnedCars();
    
    // Load selected car upgrades
    await loadCarUpgrades();
    
    // Update UI
    updateCoinsDisplay(currentPlayer.coins);
    
    return playerData;
  } catch (error) {
    console.error('Load player data error:', error);
  }
}

// Load owned cars
async function loadOwnedCars() {
  try {
    const { data, error } = await supabase
      .from('owned_cars')
      .select('*')
      .eq('player_id', currentPlayer.id);

    if (error) throw error;

    // Update game state with owned cars
    if (window.gameState) {
      window.gameState.ownedCars = data.map(car => ({
        id: car.car_id,
        name: car.car_name,
        paint: car.paint_color,
        neon: car.neon_color,
        finish: car.finish,
        rims: car.rims,
        spoiler: car.spoiler,
        isSelected: car.is_selected
      }));
    }

    return data;
  } catch (error) {
    console.error('Load owned cars error:', error);
  }
}

// Load car upgrades
async function loadCarUpgrades() {
  try {
    const { data: selectedCar } = await supabase
      .from('owned_cars')
      .select('id')
      .eq('player_id', currentPlayer.id)
      .eq('is_selected', true)
      .single();

    if (!selectedCar) return;

    const { data: upgrades, error } = await supabase
      .from('car_upgrades')
      .select('*')
      .eq('owned_car_id', selectedCar.id)
      .single();

    if (error && error.code !== 'PGRST116') throw error;

    // Update game state with upgrades
    if (window.gameState && upgrades) {
      window.gameState.upgrades = {
        engine: upgrades.engine,
        turbo: upgrades.turbo,
        transmission: upgrades.transmission,
        tires: upgrades.tires,
        suspension: upgrades.suspension,
        brakes: upgrades.brakes,
        weight: upgrades.weight,
        nos: upgrades.nos
      };
    }

    return upgrades;
  } catch (error) {
    console.error('Load car upgrades error:', error);
  }
}

// Save game state to database
async function saveGameState() {
  if (!currentUser || !currentPlayer) return;

  try {
    // Update player coins and stats
    await supabase
      .from('players')
      .update({
        coins: window.gameState?.coins || currentPlayer.coins,
        total_races: currentPlayer.total_races,
        total_wins: currentPlayer.total_wins,
      })
      .eq('id', currentPlayer.id);

    // Update owned cars
    if (window.gameState?.ownedCars) {
      for (const car of window.gameState.ownedCars) {
        await supabase
          .from('owned_cars')
          .upsert({
            player_id: currentPlayer.id,
            car_id: car.id,
            car_name: car.name,
            paint_color: car.paint,
            neon_color: car.neon,
            finish: car.finish,
            rims: car.rims,
            spoiler: car.spoiler,
            is_selected: car.isSelected
          }, { onConflict: 'player_id,car_id' });
      }
    }

    // Update car upgrades
    if (window.gameState?.upgrades) {
      const { data: selectedCar } = await supabase
        .from('owned_cars')
        .select('id')
        .eq('player_id', currentPlayer.id)
        .eq('is_selected', true)
        .single();

      if (selectedCar) {
        await supabase
          .from('car_upgrades')
          .upsert({
            owned_car_id: selectedCar.id,
            ...window.gameState.upgrades
          }, { onConflict: 'owned_car_id' });
      }
    }

  } catch (error) {
    console.error('Save game state error:', error);
  }
}

// Save race result
async function saveRaceResult(position, coinsEarned, raceType, weather, raceTime) {
  if (!currentUser || !currentPlayer) return;

  try {
    // Save race history
    await supabase
      .from('race_history')
      .insert([{
        player_id: currentPlayer.id,
        car_id: window.gameState?.currentCarId || 0,
        position: position,
        coins_earned: coinsEarned,
        race_type: raceType,
        weather: weather,
        race_time: raceTime
      }]);

    // Update player stats
    const isWin = position === 1;
    await supabase
      .from('players')
      .update({
        total_races: currentPlayer.total_races + 1,
        total_wins: isWin ? currentPlayer.total_wins + 1 : currentPlayer.total_wins,
        coins: currentPlayer.coins + coinsEarned
      })
      .eq('id', currentPlayer.id);

    currentPlayer.total_races++;
    if (isWin) currentPlayer.total_wins++;
    currentPlayer.coins += coinsEarned;

  } catch (error) {
    console.error('Save race result error:', error);
  }
}

// Save time trial
async function saveTimeTrial(carId, time, weather) {
  if (!currentUser || !currentPlayer) return;

  try {
    const { data: existing } = await supabase
      .from('time_trials')
      .select('best_time')
      .eq('player_id', currentPlayer.id)
      .eq('car_id', carId)
      .eq('weather', weather)
      .single();

    if (!existing || time < existing.best_time) {
      await supabase
        .from('time_trials')
        .upsert({
          player_id: currentPlayer.id,
          car_id: carId,
          best_time: time,
          weather: weather
        }, { onConflict: 'player_id,car_id,weather' });

      showToast('New best time! 🏆', 'success');
    }
  } catch (error) {
    console.error('Save time trial error:', error);
  }
}

// Get leaderboard
async function getLeaderboard(limit = 10) {
  try {
    const { data, error } = await supabase
      .from('leaderboard')
      .select('*')
      .limit(limit);

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Get leaderboard error:', error);
    return [];
  }
}

// =====================================================
// AUTO-SAVE
// =====================================================
// Auto-save every 30 seconds
setInterval(() => {
  if (currentUser && currentPlayer) {
    saveGameState();
  }
}, 30000);

// Save on page unload
window.addEventListener('beforeunload', () => {
  if (currentUser && currentPlayer) {
    saveGameState();
  }
});

// =====================================================
// INITIALIZE
// =====================================================
window.addEventListener('DOMContentLoaded', () => {
  checkAuthState();
});
