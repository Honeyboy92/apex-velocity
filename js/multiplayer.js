// =====================================================
// APEX VELOCITY - MULTIPLAYER SYSTEM
// =====================================================

let onlinePlayers = [];
let friendsList = [];
let currentLobby = null;
let lobbySubscription = null;
let onlineSubscription = null;

// =====================================================
// ONLINE PRESENCE
// =====================================================

// Mark player as online
async function goOnline() {
  if (!currentUser || !currentPlayer) return;

  try {
    await supabase
      .from('online_players')
      .upsert({
        player_id: currentPlayer.id,
        username: currentPlayer.username,
        status: 'lobby',
        last_seen: new Date().toISOString()
      });

    // Update presence every 30 seconds
    setInterval(updatePresence, 30000);
    
    // Subscribe to online players changes
    subscribeToOnlinePlayers();
  } catch (error) {
    console.error('Go online error:', error);
  }
}

// Update presence
async function updatePresence() {
  if (!currentUser || !currentPlayer) return;

  await supabase
    .from('online_players')
    .update({
      last_seen: new Date().toISOString(),
      status: currentLobby ? 'racing' : 'lobby'
    })
    .eq('player_id', currentPlayer.id);
}

// Go offline
async function goOffline() {
  if (!currentPlayer) return;

  await supabase
    .from('online_players')
    .delete()
    .eq('player_id', currentPlayer.id);
}

// Subscribe to online players real-time
function subscribeToOnlinePlayers() {
  onlineSubscription = supabase
    .channel('online-players')
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'online_players'
    }, (payload) => {
      loadOnlinePlayers();
    })
    .subscribe();
}

// Load online players list
async function loadOnlinePlayers() {
  try {
    const { data, error } = await supabase
      .from('online_players')
      .select('*')
      .order('username');

    if (error) throw error;
    
    onlinePlayers = data || [];
    updateOnlinePlayersList();
  } catch (error) {
    console.error('Load online players error:', error);
  }
}

// =====================================================
// FRIENDS SYSTEM
// =====================================================

// Search players
async function searchPlayers(searchTerm) {
  if (!searchTerm || searchTerm.length < 2) return [];

  try {
    const { data, error } = await supabase
      .rpc('search_players', { search_term: searchTerm });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Search players error:', error);
    return [];
  }
}

// Send friend request
async function sendFriendRequest(friendPlayerId) {
  if (!currentPlayer) return;

  try {
    const { error } = await supabase
      .from('friendships')
      .insert([{
        player_id: currentPlayer.id,
        friend_id: friendPlayerId,
        status: 'pending'
      }]);

    if (error) throw error;
    
    showToast('Friend request sent! 👋', 'success');
    loadFriendsList();
  } catch (error) {
    if (error.code === '23505') {
      showToast('Friend request already exists', 'error');
    } else {
      console.error('Send friend request error:', error);
      showToast('Failed to send friend request', 'error');
    }
  }
}

// Accept friend request
async function acceptFriendRequest(friendshipId) {
  try {
    const { error } = await supabase
      .from('friendships')
      .update({ status: 'accepted' })
      .eq('id', friendshipId);

    if (error) throw error;
    
    showToast('Friend request accepted! 🎉', 'success');
    loadFriendsList();
  } catch (error) {
    console.error('Accept friend request error:', error);
  }
}

// Remove friend
async function removeFriend(friendshipId) {
  if (!confirm('Remove this friend?')) return;

  try {
    const { error } = await supabase
      .from('friendships')
      .delete()
      .eq('id', friendshipId);

    if (error) throw error;
    
    showToast('Friend removed', 'success');
    loadFriendsList();
  } catch (error) {
    console.error('Remove friend error:', error);
  }
}

// Load friends list
async function loadFriendsList() {
  if (!currentPlayer) return;

  try {
    const { data, error } = await supabase
      .rpc('get_friends_list', { p_player_id: currentPlayer.id });

    if (error) throw error;
    
    friendsList = data || [];
    updateFriendsList();
  } catch (error) {
    console.error('Load friends list error:', error);
  }
}

// =====================================================
// MULTIPLAYER LOBBIES
// =====================================================

// Create new lobby
async function createLobby(lobbyName, maxPlayers = 6, password = null) {
  if (!currentPlayer) {
    showToast('Login required for multiplayer', 'error');
    return null;
  }

  try {
    // Create lobby
    const { data: lobby, error: lobbyError } = await supabase
      .from('multiplayer_lobbies')
      .insert([{
        host_id: currentPlayer.id,
        lobby_name: lobbyName,
        max_players: maxPlayers,
        password: password,
        status: 'waiting'
      }])
      .select()
      .single();

    if (lobbyError) throw lobbyError;

    // Join own lobby
    const { error: joinError } = await supabase
      .from('lobby_players')
      .insert([{
        lobby_id: lobby.id,
        player_id: currentPlayer.id,
        username: currentPlayer.username,
        car_id: 0, // Will be set when player selects car
        car_name: 'Vortex',
        ready: false
      }]);

    if (joinError) throw joinError;

    currentLobby = lobby;
    subscribeToLobby(lobby.id);
    
    showToast('Lobby created! 🎮', 'success');
    return lobby;
  } catch (error) {
    console.error('Create lobby error:', error);
    showToast('Failed to create lobby', 'error');
    return null;
  }
}

// Join existing lobby
async function joinLobby(lobbyId, password = null) {
  if (!currentPlayer) {
    showToast('Login required for multiplayer', 'error');
    return false;
  }

  try {
    // Check lobby exists and has space
    const { data: lobby, error: lobbyError } = await supabase
      .from('multiplayer_lobbies')
      .select('*, lobby_players(count)')
      .eq('id', lobbyId)
      .single();

    if (lobbyError) throw lobbyError;

    if (!lobby) {
      showToast('Lobby not found', 'error');
      return false;
    }

    if (lobby.password && lobby.password !== password) {
      showToast('Incorrect password', 'error');
      return false;
    }

    const playerCount = lobby.lobby_players[0]?.count || 0;
    if (playerCount >= lobby.max_players) {
      showToast('Lobby is full', 'error');
      return false;
    }

    // Join lobby
    const { error: joinError } = await supabase
      .from('lobby_players')
      .insert([{
        lobby_id: lobbyId,
        player_id: currentPlayer.id,
        username: currentPlayer.username,
        car_id: 0,
        car_name: 'Vortex',
        ready: false
      }]);

    if (joinError) throw joinError;

    currentLobby = lobby;
    subscribeToLobby(lobbyId);
    
    showToast('Joined lobby! 🎮', 'success');
    return true;
  } catch (error) {
    console.error('Join lobby error:', error);
    showToast('Failed to join lobby', 'error');
    return false;
  }
}

// Leave lobby
async function leaveLobby() {
  if (!currentLobby || !currentPlayer) return;

  try {
    // Remove from lobby players
    await supabase
      .from('lobby_players')
      .delete()
      .eq('lobby_id', currentLobby.id)
      .eq('player_id', currentPlayer.id);

    // If host, delete lobby
    if (currentLobby.host_id === currentPlayer.id) {
      await supabase
        .from('multiplayer_lobbies')
        .delete()
        .eq('id', currentLobby.id);
    }

    // Unsubscribe
    if (lobbySubscription) {
      lobbySubscription.unsubscribe();
      lobbySubscription = null;
    }

    currentLobby = null;
    showToast('Left lobby', 'success');
  } catch (error) {
    console.error('Leave lobby error:', error);
  }
}

// Subscribe to lobby changes (real-time)
function subscribeToLobby(lobbyId) {
  lobbySubscription = supabase
    .channel(`lobby-${lobbyId}`)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'lobby_players',
      filter: `lobby_id=eq.${lobbyId}`
    }, (payload) => {
      updateLobbyPlayers();
    })
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'chat_messages',
      filter: `lobby_id=eq.${lobbyId}`
    }, (payload) => {
      if (payload.eventType === 'INSERT') {
        addChatMessage(payload.new);
      }
    })
    .subscribe();
}

// Set player ready status
async function setReady(ready) {
  if (!currentLobby || !currentPlayer) return;

  try {
    await supabase
      .from('lobby_players')
      .update({ ready: ready })
      .eq('lobby_id', currentLobby.id)
      .eq('player_id', currentPlayer.id);

    showToast(ready ? 'Ready! ✅' : 'Not ready', 'success');
  } catch (error) {
    console.error('Set ready error:', error);
  }
}

// Send chat message
async function sendChatMessage(message) {
  if (!currentLobby || !currentPlayer || !message.trim()) return;

  try {
    await supabase
      .from('chat_messages')
      .insert([{
        lobby_id: currentLobby.id,
        player_id: currentPlayer.id,
        username: currentPlayer.username,
        message: message.trim()
      }]);
  } catch (error) {
    console.error('Send chat error:', error);
  }
}

// Load available lobbies
async function loadLobbies() {
  try {
    const { data, error } = await supabase
      .from('multiplayer_lobbies')
      .select('*, lobby_players(count)')
      .eq('status', 'waiting')
      .order('created_at', { ascending: false });

    if (error) throw error;
    
    return data || [];
  } catch (error) {
    console.error('Load lobbies error:', error);
    return [];
  }
}

// =====================================================
// START MULTIPLAYER RACE
// =====================================================

async function startMultiplayerRace() {
  if (!currentLobby || currentLobby.host_id !== currentPlayer.id) return;

  try {
    // Check all players ready
    const { data: players } = await supabase
      .from('lobby_players')
      .select('ready')
      .eq('lobby_id', currentLobby.id);

    const allReady = players.every(p => p.ready);
    if (!players.allReady) {
      showToast('Not all players ready', 'error');
      return;
    }

    // Update lobby status
    await supabase
      .from('multiplayer_lobbies')
      .update({
        status: 'racing',
        started_at: new Date().toISOString()
      })
      .eq('id', currentLobby.id);

    // Start race (integrate with existing race system)
    // TODO: Modify startRace() to support multiplayer
    showToast('Race starting! 🏁', 'success');
  } catch (error) {
    console.error('Start multiplayer race error:', error);
  }
}

// =====================================================
// CLEANUP ON PAGE UNLOAD
// =====================================================

window.addEventListener('beforeunload', () => {
  goOffline();
  if (currentLobby) leaveLobby();
});

// =====================================================
// INITIALIZE
// =====================================================

// Auto go online when logged in
if (currentUser && currentPlayer) {
  goOnline();
  loadFriendsList();
  loadOnlinePlayers();
}
