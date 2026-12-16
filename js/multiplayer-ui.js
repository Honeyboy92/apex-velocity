// =====================================================
// APEX VELOCITY - MULTIPLAYER UI
// =====================================================

// Show multiplayer menu
function showMultiplayerMenu() {
  if (!currentUser) {
    showToast('Login required for multiplayer', 'error');
    showAuthUI();
    return;
  }

  const html = `
    <div id="multiplayerMenu" class="modal">
      <div class="panel multiplayer-panel">
        <div class="mp-header">
          <h2>🎮 Multiplayer</h2>
          <button onclick="closeMultiplayerMenu()" class="close-btn">✕</button>
        </div>
        
        <div class="mp-tabs">
          <button class="mp-tab active" data-tab="lobbies">Lobbies</button>
          <button class="mp-tab" data-tab="friends">Friends</button>
          <button class="mp-tab" data-tab="online">Online (${onlinePlayers.length})</button>
        </div>

        <!-- Lobbies Tab -->
        <div id="lobbiesTab" class="mp-tab-content active">
          <div class="mp-actions">
            <button onclick="showCreateLobbyDialog()" class="primary">➕ Create Lobby</button>
            <button onclick="refreshLobbies()">🔄 Refresh</button>
          </div>
          <div id="lobbiesList" class="mp-list">
            <p class="loading">Loading lobbies...</p>
          </div>
        </div>

        <!-- Friends Tab -->
        <div id="friendsTab" class="mp-tab-content">
          <div class="mp-search">
            <input type="text" id="playerSearch" placeholder="Search players..." autocomplete="off">
            <button onclick="handlePlayerSearch()">🔍</button>
          </div>
          <div id="searchResults" class="mp-list"></div>
          <h3>Your Friends (${friendsList.length})</h3>
          <div id="friendsList" class="mp-list">
            ${friendsList.length === 0 ? '<p class="empty">No friends yet</p>' : ''}
          </div>
        </div>

        <!-- Online Players Tab -->
        <div id="onlineTab" class="mp-tab-content">
          <div id="onlineList" class="mp-list">
            <p class="loading">Loading...</p>
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', html);
  
  // Add tab switching
  document.querySelectorAll('.mp-tab').forEach(tab => {
    tab.onclick = () => switchTab(tab.dataset.tab);
  });

  // Load data
  refreshLobbies();
  updateFriendsList();
  updateOnlinePlayersList();
}

// Close multiplayer menu
function closeMultiplayerMenu() {
  const menu = document.getElementById('multiplayerMenu');
  if (menu) menu.remove();
}

// Switch tabs
function switchTab(tabName) {
  document.querySelectorAll('.mp-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.mp-tab-content').forEach(c => c.classList.remove('active'));
  
  document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
  document.getElementById(`${tabName}Tab`).classList.add('active');
}

// =====================================================
// LOBBIES UI
// =====================================================

// Refresh lobbies list
async function refreshLobbies() {
  const list = document.getElementById('lobbiesList');
  if (!list) return;

  list.innerHTML = '<p class="loading">Loading...</p>';

  const lobbies = await loadLobbies();

  if (lobbies.length === 0) {
    list.innerHTML = '<p class="empty">No lobbies available. Create one!</p>';
    return;
  }

  list.innerHTML = lobbies.map(lobby => {
    const playerCount = lobby.lobby_players[0]?.count || 0;
    const isFull = playerCount >= lobby.max_players;
    const hasPassword = !!lobby.password;

    return `
      <div class="lobby-item ${isFull ? 'full' : ''}">
        <div class="lobby-info">
          <h4>${lobby.lobby_name} ${hasPassword ? '🔒' : ''}</h4>
          <p>${playerCount}/${lobby.max_players} players · ${lobby.weather}</p>
        </div>
        <button onclick="handleJoinLobby('${lobby.id}', ${hasPassword})" 
                ${isFull ? 'disabled' : ''} 
                class="primary">
          ${isFull ? 'Full' : 'Join'}
        </button>
      </div>
    `;
  }).join('');
}

// Show create lobby dialog
function showCreateLobbyDialog() {
  const dialog = `
    <div id="createLobbyDialog" class="modal">
      <div class="panel" style="max-width:400px">
        <h2>Create Lobby</h2>
        <input type="text" id="lobbyName" placeholder="Lobby name" maxlength="50" value="${currentPlayer.username}'s Race">
        <select id="maxPlayers">
          <option value="2">2 Players</option>
          <option value="4">4 Players</option>
          <option value="6" selected>6 Players</option>
          <option value="8">8 Players</option>
        </select>
        <input type="password" id="lobbyPassword" placeholder="Password (optional)" autocomplete="off">
        <div style="display:flex;gap:8px;margin-top:12px">
          <button onclick="handleCreateLobby()" class="primary">Create</button>
          <button onclick="closeCreateLobbyDialog()">Cancel</button>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', dialog);
}

// Close create lobby dialog
function closeCreateLobbyDialog() {
  const dialog = document.getElementById('createLobbyDialog');
  if (dialog) dialog.remove();
}

// Handle create lobby
async function handleCreateLobby() {
  const name = document.getElementById('lobbyName').value.trim();
  const maxPlayers = parseInt(document.getElementById('maxPlayers').value);
  const password = document.getElementById('lobbyPassword').value.trim() || null;

  if (!name) {
    showToast('Enter lobby name', 'error');
    return;
  }

  closeCreateLobbyDialog();
  
  const lobby = await createLobby(name, maxPlayers, password);
  
  if (lobby) {
    closeMultiplayerMenu();
    showLobbyRoom();
  }
}

// Handle join lobby
async function handleJoinLobby(lobbyId, hasPassword) {
  let password = null;
  
  if (hasPassword) {
    password = prompt('Enter lobby password:');
    if (!password) return;
  }

  const success = await joinLobby(lobbyId, password);
  
  if (success) {
    closeMultiplayerMenu();
    showLobbyRoom();
  }
}

// =====================================================
// LOBBY ROOM UI
// =====================================================

// Show lobby room
function showLobbyRoom() {
  if (!currentLobby) return;

  const html = `
    <div id="lobbyRoom" class="modal">
      <div class="panel lobby-room-panel">
        <div class="lobby-header">
          <div>
            <h2>${currentLobby.lobby_name}</h2>
            <p class="lobby-info-text">Waiting for players...</p>
          </div>
          <button onclick="handleLeaveLobby()" class="close-btn">✕ Leave</button>
        </div>

        <div class="lobby-content">
          <div class="lobby-players">
            <h3>Players</h3>
            <div id="lobbyPlayersList"></div>
          </div>

          <div class="lobby-chat">
            <h3>Chat</h3>
            <div id="chatMessages"></div>
            <div class="chat-input">
              <input type="text" id="chatInput" placeholder="Type message..." maxlength="200">
              <button onclick="handleSendChat()">Send</button>
            </div>
          </div>
        </div>

        <div class="lobby-actions">
          <button onclick="toggleReady()" id="readyBtn" class="primary">Ready</button>
          ${currentLobby.host_id === currentPlayer.id ? 
            '<button onclick="handleStartRace()" id="startBtn" disabled>Start Race</button>' : ''}
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', html);

  // Chat input enter key
  document.getElementById('chatInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleSendChat();
  });

  updateLobbyPlayers();
}

// Update lobby players list
async function updateLobbyPlayers() {
  if (!currentLobby) return;

  const list = document.getElementById('lobbyPlayersList');
  if (!list) return;

  try {
    const { data: players } = await supabase
      .from('lobby_players')
      .select('*')
      .eq('lobby_id', currentLobby.id)
      .order('joined_at');

    if (!players) return;

    list.innerHTML = players.map(p => `
      <div class="lobby-player ${p.ready ? 'ready' : ''}">
        <span>${p.username} ${p.player_id === currentLobby.host_id ? '👑' : ''}</span>
        <span>${p.ready ? '✅ Ready' : '⏳ Not ready'}</span>
      </div>
    `).join('');

    // Check if all ready (for host)
    if (currentLobby.host_id === currentPlayer.id) {
      const allReady = players.length >= 2 && players.every(p => p.ready);
      const startBtn = document.getElementById('startBtn');
      if (startBtn) startBtn.disabled = !allReady;
    }
  } catch (error) {
    console.error('Update lobby players error:', error);
  }
}

// Toggle ready status
async function toggleReady() {
  if (!currentLobby) return;

  const btn = document.getElementById('readyBtn');
  const isReady = btn.classList.contains('ready');
  
  await setReady(!isReady);
  
  btn.classList.toggle('ready');
  btn.textContent = isReady ? 'Ready' : 'Not Ready';
}

// Handle send chat
function handleSendChat() {
  const input = document.getElementById('chatInput');
  const message = input.value.trim();

  if (!message) return;

  sendChatMessage(message);
  input.value = '';
}

// Add chat message to UI
function addChatMessage(msg) {
  const chat = document.getElementById('chatMessages');
  if (!chat) return;

  const isOwn = msg.player_id === currentPlayer.id;
  
  const msgEl = document.createElement('div');
  msgEl.className = `chat-message ${isOwn ? 'own' : ''}`;
  msgEl.innerHTML = `<b>${msg.username}:</b> ${escapeHtml(msg.message)}`;
  
  chat.appendChild(msgEl);
  chat.scrollTop = chat.scrollHeight;
}

// Handle leave lobby
async function handleLeaveLobby() {
  if (!confirm('Leave lobby?')) return;
  
  await leaveLobby();
  
  const room = document.getElementById('lobbyRoom');
  if (room) room.remove();
}

// Handle start race
async function handleStartRace() {
  if (!currentLobby) return;
  
  await startMultiplayerRace();
  
  // TODO: Start actual race
  showToast('Multiplayer racing coming soon!', 'info');
}

// =====================================================
// FRIENDS UI
// =====================================================

// Update friends list
function updateFriendsList() {
  const list = document.getElementById('friendsList');
  if (!list || friendsList.length === 0) return;

  list.innerHTML = friendsList.map(friend => `
    <div class="friend-item ${friend.is_online ? 'online' : ''}">
      <div class="friend-info">
        <span>${friend.is_online ? '🟢' : '⚪'} ${friend.username}</span>
        <small>${friend.current_status}</small>
      </div>
      <div class="friend-actions">
        ${friend.is_online ? '<button onclick="inviteToLobby(\'' + friend.friend_id + '\')">Invite</button>' : ''}
        <button onclick="removeFriend('${friend.friend_id}')">Remove</button>
      </div>
    </div>
  `).join('');
}

// Handle player search
async function handlePlayerSearch() {
  const input = document.getElementById('playerSearch');
  const searchTerm = input.value.trim();

  if (searchTerm.length < 2) {
    showToast('Enter at least 2 characters', 'error');
    return;
  }

  const results = await searchPlayers(searchTerm);
  const resultsDiv = document.getElementById('searchResults');

  if (results.length === 0) {
    resultsDiv.innerHTML = '<p class="empty">No players found</p>';
    return;
  }

  resultsDiv.innerHTML = results.map(player => {
    const isSelf = player.player_id === currentPlayer.id;
    const isFriend = friendsList.some(f => f.friend_id === player.player_id);

    return `
      <div class="player-item">
        <div class="player-info">
          <span>${player.is_online ? '🟢' : '⚪'} ${player.username}</span>
          <small>${player.total_wins} wins · ${player.coins} coins</small>
        </div>
        ${!isSelf && !isFriend ? 
          `<button onclick="sendFriendRequest('${player.player_id}')" class="primary">Add Friend</button>` 
          : ''}
      </div>
    `;
  }).join('');
}

// =====================================================
// ONLINE PLAYERS UI
// =====================================================

// Update online players list
function updateOnlinePlayersList() {
  const list = document.getElementById('onlineList');
  if (!list) return;

  if (onlinePlayers.length === 0) {
    list.innerHTML = '<p class="empty">No players online</p>';
    return;
  }

  list.innerHTML = onlinePlayers.map(player => {
    const isSelf = player.player_id === currentPlayer?.id;
    
    return `
      <div class="online-item ${isSelf ? 'self' : ''}">
        <div class="online-info">
          <span>🟢 ${player.username} ${isSelf ? '(You)' : ''}</span>
          <small>${player.status}</small>
        </div>
      </div>
    `;
  }).join('');

  // Update tab counter
  const tab = document.querySelector('[data-tab="online"]');
  if (tab) tab.textContent = `Online (${onlinePlayers.length})`;
}

// =====================================================
// HELPERS
// =====================================================

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// =====================================================
// MAKE GLOBALLY AVAILABLE
// =====================================================

window.showMultiplayerMenu = showMultiplayerMenu;
window.closeMultiplayerMenu = closeMultiplayerMenu;
window.refreshLobbies = refreshLobbies;
window.showCreateLobbyDialog = showCreateLobbyDialog;
window.closeCreateLobbyDialog = closeCreateLobbyDialog;
window.handleCreateLobby = handleCreateLobby;
window.handleJoinLobby = handleJoinLobby;
window.handleLeaveLobby = handleLeaveLobby;
window.toggleReady = toggleReady;
window.handleSendChat = handleSendChat;
window.handleStartRace = handleStartRace;
window.handlePlayerSearch = handlePlayerSearch;
