// =====================================================
// APEX VELOCITY - MULTIPLAYER SYSTEM (v6)
// presence, friends, lobbies, invites. Racing itself lives in online.js
// =====================================================

let onlinePlayers = [];
let friendsList = [];
let friendRequests = [];
let currentLobby = null;
let lobbyChannel = null;
let onlineChannel = null;
let userChannel = null;
let presenceTimer = null;

// Tell the person to run the v6 SQL file when a new database function is missing.
function dbMissing(error) {
  if (error && (error.code === 'PGRST202' || /could not find the function|schema cache/i.test(error.message || ''))) {
    showToast('Database update missing: run supabase-v6.sql in Supabase (see SUPABASE-SETUP.md)');
    return true;
  }
  return false;
}

// Lobby passwords are stored as a hash, never as plain text.
async function hashText(t) {
  try {
    if (window.crypto && crypto.subtle) {
      const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('apex:' + t));
      return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
    }
  } catch (e) { /* fall through */ }
  return 'plain:' + t;
}

function selectedCar() {
  return (typeof CARS !== 'undefined' && CARS.find(c => c.id === Save.d.sel)) || (typeof CARS !== 'undefined' ? CARS[0] : { id: 'bavaria', name: 'Bavaria GT-Spec' });
}

// =====================================================
// ONLINE PRESENCE
// =====================================================
async function goOnline() {
  if (!currentUser || !currentPlayer || !sb) return;
  try {
    await sb.from('online_players').upsert({
      player_id: currentPlayer.id,
      username: currentPlayer.username,
      status: currentLobby ? 'racing' : 'lobby',
      last_seen: new Date().toISOString()
    });
  } catch (error) {
    console.error('Go online error:', error);
  }
  clearInterval(presenceTimer);                       // the old code stacked a new timer on every sign-in event
  presenceTimer = setInterval(updatePresence, 30000);
  subscribeToOnlinePlayers();
  subscribeToUserChannels();
}

async function updatePresence() {
  if (!currentUser || !currentPlayer || !sb) return;
  try {
    await sb.from('online_players').upsert({
      player_id: currentPlayer.id,
      username: currentPlayer.username,
      last_seen: new Date().toISOString(),
      status: currentLobby ? 'racing' : 'lobby'
    });
  } catch (e) { /* offline: next tick retries */ }
}

async function goOffline() {
  clearInterval(presenceTimer);
  if (!currentPlayer || !sb) return;
  try { await sb.from('online_players').delete().eq('player_id', currentPlayer.id); } catch (e) { /* ignore */ }
}

let onlineRefreshTimer = null;
function subscribeToOnlinePlayers() {
  if (onlineChannel) { sb.removeChannel(onlineChannel); onlineChannel = null; }
  onlineChannel = sb.channel('online-players')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'online_players' }, () => {
      clearTimeout(onlineRefreshTimer);
      onlineRefreshTimer = setTimeout(loadOnlinePlayers, 400);
    })
    .subscribe();
}

async function loadOnlinePlayers() {
  if (!sb) return;
  try {
    const since = new Date(Date.now() - 120000).toISOString();   // ignore people who closed the tab
    const { data, error } = await sb.from('online_players').select('*').gte('last_seen', since).order('username');
    if (error) throw error;
    onlinePlayers = data || [];
    if (typeof updateOnlinePlayersList === 'function') updateOnlinePlayersList();
  } catch (error) {
    console.error('Load online players error:', error);
  }
}

// Personal channel: lobby invites and friend request alerts
function subscribeToUserChannels() {
  if (userChannel) { sb.removeChannel(userChannel); userChannel = null; }
  const me = currentPlayer.id;
  userChannel = sb.channel('user-' + me)
    .on('broadcast', { event: 'invite' }, ({ payload }) => { if (typeof showInviteBanner === 'function') showInviteBanner(payload); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'friendships', filter: 'friend_id=eq.' + me }, () => {
      showToast('New friend request!'); loadFriendsList();
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'friendships', filter: 'player_id=eq.' + me }, () => {
      showToast('Friend request accepted!'); loadFriendsList();
    })
    .subscribe();
}

// =====================================================
// FRIENDS SYSTEM
// =====================================================
async function searchPlayers(searchTerm) {
  if (!searchTerm || searchTerm.length < 2) return [];
  try {
    const { data, error } = await sb.rpc('search_players', { search_term: searchTerm });
    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Search players error:', error);
    showToast('Search failed');
    return [];
  }
}

async function sendFriendRequest(friendPlayerId) {
  if (!currentPlayer) return;
  try {
    const { data, error } = await sb.rpc('send_friend_request', { p_friend_id: friendPlayerId });
    if (error) throw error;
    const msg = {
      sent: 'Friend request sent! 👋', accepted: 'You are now friends! 🎉', already: 'Request already sent',
      self: 'That is you 🙂', not_found: 'Player not found', no_player: 'Sign in again'
    }[data] || 'Done';
    showToast(msg);
    loadFriendsList();
  } catch (error) {
    if (!dbMissing(error)) { console.error('Send friend request error:', error); showToast('Could not send request'); }
  }
}

async function respondFriendRequest(friendshipId, accept) {
  try {
    const { error } = await sb.rpc('respond_friend_request', { p_friendship_id: friendshipId, p_accept: accept });
    if (error) throw error;
    showToast(accept ? 'Friend added! 🎉' : 'Request declined');
    loadFriendsList();
  } catch (error) {
    if (!dbMissing(error)) { console.error('Respond friend request error:', error); showToast('Could not update request'); }
  }
}

async function removeFriend(friendPlayerId) {     // takes the FRIEND'S PLAYER ID (the old code passed it where a friendship id was expected)
  if (!confirm('Remove this friend?')) return;
  try {
    const { error } = await sb.rpc('remove_friend', { p_friend_id: friendPlayerId });
    if (error) throw error;
    showToast('Friend removed');
    loadFriendsList();
  } catch (error) {
    if (!dbMissing(error)) { console.error('Remove friend error:', error); showToast('Could not remove friend'); }
  }
}

async function loadFriendsList() {
  if (!currentPlayer || !sb) return;
  try {
    const [f, r] = await Promise.all([
      sb.rpc('get_friends_list', { p_player_id: currentPlayer.id }),
      sb.rpc('get_friend_requests', { p_player_id: currentPlayer.id })
    ]);
    if (f.error) throw f.error;
    friendsList = f.data || [];
    friendRequests = r.error ? [] : (r.data || []);
    if (r.error) dbMissing(r.error);
    if (typeof updateFriendsList === 'function') updateFriendsList();
  } catch (error) {
    console.error('Load friends list error:', error);
  }
}

// Invite a friend straight into your lobby (they get a banner with Join / No thanks)
function inviteToLobby(friendPlayerId) {
  if (!currentLobby) { showToast('Create or join a lobby first, then invite'); return; }
  const payload = {
    lobby_id: currentLobby.id, lobby_name: currentLobby.lobby_name, from: currentPlayer.username,
    pw: currentLobby.password || null
  };
  const ch = sb.channel('user-' + friendPlayerId);
  ch.subscribe(status => {
    if (status === 'SUBSCRIBED') {
      ch.send({ type: 'broadcast', event: 'invite', payload }).then(() => { showToast('Invite sent 📨'); sb.removeChannel(ch); });
    }
  });
  setTimeout(() => { try { sb.removeChannel(ch); } catch (e) { /* ignore */ } }, 8000);
}

// =====================================================
// MULTIPLAYER LOBBIES
// =====================================================
async function createLobby(lobbyName, maxPlayers = 6, password = null) {
  if (!currentPlayer) { showToast('Login required for multiplayer'); return null; }
  if (currentLobby) await leaveLobby();
  try {
    const pwHash = password ? await hashText(password) : null;
    const { data: lobby, error: lobbyError } = await sb.from('multiplayer_lobbies').insert([{
      host_id: currentPlayer.id, lobby_name: lobbyName, max_players: maxPlayers,
      password: pwHash, status: 'waiting', weather: Save.d.weather
    }]).select().single();
    if (lobbyError) throw lobbyError;

    const car = selectedCar();
    const { error: joinError } = await sb.from('lobby_players').insert([{
      lobby_id: lobby.id, player_id: currentPlayer.id, username: currentPlayer.username,
      car_id: 0, car_name: car.name, ready: true            // the host is always ready
    }]);
    if (joinError) throw joinError;

    currentLobby = lobby;
    subscribeToLobby(lobby.id);
    updatePresence();
    showToast('Lobby created! 🎮');
    return lobby;
  } catch (error) {
    console.error('Create lobby error:', error);
    showToast('Failed to create lobby: ' + (error.message || ''));
    return null;
  }
}

async function joinLobby(lobbyId, password = null, pwHash = null) {
  if (!currentPlayer) { showToast('Login required for multiplayer'); return false; }
  if (currentLobby) await leaveLobby();
  try {
    const { data: lobby, error: lobbyError } = await sb.from('multiplayer_lobbies')
      .select('*, lobby_players(count)').eq('id', lobbyId).maybeSingle();
    if (lobbyError) throw lobbyError;
    if (!lobby) { showToast('Lobby not found (the host may have left)'); return false; }
    if (lobby.status !== 'waiting') { showToast('That race has already started'); return false; }

    if (lobby.password) {
      const given = pwHash || await hashText(password || '');
      if (given !== lobby.password) { showToast('Incorrect password'); return false; }
    }
    const playerCount = lobby.lobby_players?.[0]?.count || 0;
    if (playerCount >= lobby.max_players) { showToast('Lobby is full'); return false; }

    const car = selectedCar();
    const { error: joinError } = await sb.from('lobby_players').insert([{
      lobby_id: lobbyId, player_id: currentPlayer.id, username: currentPlayer.username,
      car_id: 0, car_name: car.name, ready: false
    }]);
    if (joinError && joinError.code !== '23505') throw joinError;   // 23505 = you were already in it

    currentLobby = lobby;
    subscribeToLobby(lobbyId);
    updatePresence();
    showToast('Joined lobby! 🎮');
    return true;
  } catch (error) {
    console.error('Join lobby error:', error);
    showToast('Failed to join lobby: ' + (error.message || ''));
    return false;
  }
}

async function leaveLobby() {
  if (!currentLobby || !currentPlayer) return;
  const lobby = currentLobby;
  currentLobby = null;
  try {
    if (lobbyChannel && lobby.host_id === currentPlayer.id) {
      await lobbyChannel.send({ type: 'broadcast', event: 'closed', payload: {} });   // tell everyone inside
    }
    await sb.from('lobby_players').delete().eq('lobby_id', lobby.id).eq('player_id', currentPlayer.id);
    if (lobby.host_id === currentPlayer.id) await sb.from('multiplayer_lobbies').delete().eq('id', lobby.id);
  } catch (error) {
    console.error('Leave lobby error:', error);
  }
  if (lobbyChannel) { sb.removeChannel(lobbyChannel); lobbyChannel = null; }
  if (typeof Online !== 'undefined') Online.setChannel(null);
  updatePresence();
}

// The host closed the lobby while we were inside it
function onLobbyClosed() {
  if (!currentLobby || currentLobby.host_id === currentPlayer.id) return;
  currentLobby = null;
  if (lobbyChannel) { sb.removeChannel(lobbyChannel); lobbyChannel = null; }
  if (typeof Online !== 'undefined') Online.setChannel(null);
  const room = document.getElementById('lobbyRoom');
  if (room) room.remove();
  showToast('The host closed the lobby');
}

// One realtime channel per lobby: table changes + chat + live race messages
function subscribeToLobby(lobbyId) {
  if (lobbyChannel) { sb.removeChannel(lobbyChannel); lobbyChannel = null; }
  lobbyChannel = sb.channel('lobby-' + lobbyId)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'lobby_players', filter: `lobby_id=eq.${lobbyId}` },
      () => { if (typeof updateLobbyPlayers === 'function') updateLobbyPlayers(); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `lobby_id=eq.${lobbyId}` },
      payload => { if (typeof addChatMessage === 'function') addChatMessage(payload.new); })
    .on('broadcast', { event: 'start' }, ({ payload }) => Online.onStart(payload))
    .on('broadcast', { event: 'state' }, ({ payload }) => Online.onState(payload))
    .on('broadcast', { event: 'closed' }, () => onLobbyClosed())
    .subscribe();
  Online.setChannel(lobbyChannel);
}

async function setReady(ready) {
  if (!currentLobby || !currentPlayer) return;
  try {
    const { error } = await sb.from('lobby_players').update({ ready })
      .eq('lobby_id', currentLobby.id).eq('player_id', currentPlayer.id);
    if (error) throw error;
    showToast(ready ? 'Ready! ✅' : 'Not ready');
  } catch (error) {
    console.error('Set ready error:', error);
  }
}

async function sendChatMessage(message) {
  if (!currentLobby || !currentPlayer || !message.trim()) return;
  try {
    await sb.from('chat_messages').insert([{
      lobby_id: currentLobby.id, player_id: currentPlayer.id,
      username: currentPlayer.username, message: message.trim().slice(0, 200)
    }]);
  } catch (error) {
    console.error('Send chat error:', error);
  }
}

async function loadLobbies() {
  try {
    const since = new Date(Date.now() - 2 * 3600 * 1000).toISOString();   // hide abandoned lobbies
    const { data, error } = await sb.from('multiplayer_lobbies')
      .select('*, lobby_players(count)').eq('status', 'waiting').gte('created_at', since)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Load lobbies error:', error);
    return [];
  }
}

// =====================================================
// START MULTIPLAYER RACE (host only)
// =====================================================
async function startMultiplayerRace() {
  if (!currentLobby || !currentPlayer || currentLobby.host_id !== currentPlayer.id) return;
  try {
    const { data: players, error } = await sb.from('lobby_players')
      .select('player_id,username,ready,joined_at').eq('lobby_id', currentLobby.id).order('joined_at');
    if (error) throw error;
    if (!players || players.length < 2) { showToast('Need at least 2 players'); return; }
    if (!players.every(p => p.ready || p.player_id === currentPlayer.id)) { showToast('Not all players are ready'); return; }

    await sb.from('multiplayer_lobbies').update({ status: 'racing', started_at: new Date().toISOString() }).eq('id', currentLobby.id);
    const cfg = {
      lobby: currentLobby.id, map: Save.d.map, weather: Save.d.weather, laps: 3,
      grid: players.map(p => ({ id: p.player_id, name: p.username }))
    };
    await lobbyChannel.send({ type: 'broadcast', event: 'start', payload: cfg });   // everybody else
    Online.onStart(cfg);                                                             // and the host (a sender does not hear itself)
  } catch (error) {
    console.error('Start multiplayer race error:', error);
    showToast('Could not start the race');
  }
}

// After the podium: back to the lobby room so the group can race again
async function afterOnlineRace() {
  if (!currentLobby || !currentPlayer) return;
  try {
    if (currentLobby.host_id === currentPlayer.id) {
      await sb.from('multiplayer_lobbies').update({ status: 'waiting' }).eq('id', currentLobby.id);
    } else {
      await sb.from('lobby_players').update({ ready: false }).eq('lobby_id', currentLobby.id).eq('player_id', currentPlayer.id);
    }
  } catch (e) { /* ignore */ }
  if (typeof showLobbyRoom === 'function' && !document.getElementById('lobbyRoom')) showLobbyRoom();
}

// Best-effort stats (needs supabase-fix.sql for the results table rule)
async function reportOnlineResult(place, timeSec) {
  if (!currentLobby || !currentPlayer || !sb) return;
  try {
    await sb.from('multiplayer_results').insert([{
      lobby_id: currentLobby.id, player_id: currentPlayer.id, username: currentPlayer.username,
      position: place, finish_time: timeSec, coins_earned: 0
    }]);
    await sb.from('players').update({
      online_races: (currentPlayer.online_races || 0) + 1,
      online_wins: (currentPlayer.online_wins || 0) + (place === 1 ? 1 : 0)
    }).eq('id', currentPlayer.id);
    currentPlayer.online_races = (currentPlayer.online_races || 0) + 1;
    if (place === 1) currentPlayer.online_wins = (currentPlayer.online_wins || 0) + 1;
  } catch (e) { console.error('Report result error:', e); }
}

// =====================================================
// CLEANUP ON PAGE UNLOAD
// =====================================================
window.addEventListener('beforeunload', () => {
  goOffline();
  if (currentLobby) leaveLobby();
});

// Auto go online when logged in (auth events normally do this; kept for pages that load already signed in)
if (typeof currentUser !== 'undefined' && currentUser && currentPlayer) {
  goOnline();
  loadFriendsList();
  loadOnlinePlayers();
}
