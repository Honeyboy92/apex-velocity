// =====================================================
// APEX VELOCITY - MULTIPLAYER UI (v6)
// Every player-written text goes through escapeHtml, so a username like <img onerror=...> cannot run code.
// =====================================================

function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- menu ----------
function showMultiplayerMenu() {
  if (!currentUser || !currentPlayer) {
    showToast('Login required for multiplayer');
    showAuthUI();
    return;
  }
  if (document.getElementById('multiplayerMenu')) return;

  document.body.insertAdjacentHTML('beforeend', `
    <div id="multiplayerMenu" class="modal">
      <div class="panel multiplayer-panel">
        <div class="mp-header">
          <h2>${I('gamepad')} Multiplayer</h2>
          <button onclick="closeMultiplayerMenu()" class="close-btn">${I('close')}</button>
        </div>
        <div class="mp-tabs">
          <button class="mp-tab active" data-tab="lobbies">Lobbies</button>
          <button class="mp-tab" data-tab="friends">Friends<span id="reqBadge"></span></button>
          <button class="mp-tab" data-tab="online">Online (${onlinePlayers.length})</button>
        </div>

        <div id="lobbiesTab" class="mp-tab-content active">
          <div class="mp-actions">
            <button onclick="showCreateLobbyDialog()" class="primary">${I('plus')} Create Lobby</button>
            <button onclick="refreshLobbies()">${I('refresh')} Refresh</button>
          </div>
          <div id="lobbiesList" class="mp-list"><p class="loading">Loading lobbies</p></div>
        </div>

        <div id="friendsTab" class="mp-tab-content">
          <div class="mp-search">
            <input type="text" id="playerSearch" placeholder="Search players by username..." autocomplete="off" autocapitalize="off">
            <button onclick="handlePlayerSearch()">${I('search')}</button>
          </div>
          <div id="searchResults" class="mp-list"></div>
          <div id="friendsBody"></div>
        </div>

        <div id="onlineTab" class="mp-tab-content">
          <div id="onlineList" class="mp-list"><p class="loading">Loading</p></div>
        </div>
      </div>
    </div>`);

  document.querySelectorAll('.mp-tab').forEach(tab => { tab.onclick = () => switchTab(tab.dataset.tab); });
  document.getElementById('playerSearch').addEventListener('keydown', e => { if (e.key === 'Enter') handlePlayerSearch(); });

  refreshLobbies();
  loadFriendsList();      // refresh from the server every time the menu opens
  loadOnlinePlayers();
  updateFriendsList();
  updateOnlinePlayersList();
}

function closeMultiplayerMenu() {
  const menu = document.getElementById('multiplayerMenu');
  if (menu) menu.remove();
}

function switchTab(tabName) {
  document.querySelectorAll('.mp-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.mp-tab-content').forEach(c => c.classList.remove('active'));
  document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
  document.getElementById(`${tabName}Tab`).classList.add('active');
}

// ---------- lobbies ----------
async function refreshLobbies() {
  const list = document.getElementById('lobbiesList');
  if (!list) return;
  list.innerHTML = '<p class="loading">Loading</p>';
  const lobbies = await loadLobbies();
  if (!document.getElementById('lobbiesList')) return;
  if (lobbies.length === 0) {
    list.innerHTML = '<p class="empty">No lobbies yet. Create one and invite a friend!</p>';
    return;
  }
  list.innerHTML = lobbies.map(lobby => {
    const playerCount = lobby.lobby_players?.[0]?.count || 0;
    const isFull = playerCount >= lobby.max_players;
    const hasPassword = !!lobby.password;
    return `
      <div class="lobby-item ${isFull ? 'full' : ''}">
        <div class="lobby-info">
          <h4>${escapeHtml(lobby.lobby_name)} ${hasPassword ? I('lock') : ''}</h4>
          <p>${playerCount}/${lobby.max_players} players</p>
        </div>
        <button onclick="handleJoinLobby('${lobby.id}', ${hasPassword})" ${isFull ? 'disabled' : ''} class="primary">${isFull ? 'Full' : 'Join'}</button>
      </div>`;
  }).join('');
}

function showCreateLobbyDialog() {
  if (document.getElementById('createLobbyDialog')) return;
  document.body.insertAdjacentHTML('beforeend', `
    <div id="createLobbyDialog" class="modal">
      <div class="panel" style="max-width:400px">
        <h2>Create Lobby</h2>
        <input type="text" id="lobbyName" placeholder="Lobby name" maxlength="50" value="${escapeHtml(currentPlayer.username)}'s Race">
        <select id="maxPlayers">
          <option value="2">2 Players</option>
          <option value="4">4 Players</option>
          <option value="6" selected>6 Players</option>
        </select>
        <input type="password" id="lobbyPassword" placeholder="Password (optional)" autocomplete="off">
        <p class="note">The race uses your current Map and Weather from the garage.</p>
        <div style="display:flex;gap:8px;margin-top:12px">
          <button onclick="handleCreateLobby()" class="primary">Create</button>
          <button onclick="closeCreateLobbyDialog()">Cancel</button>
        </div>
      </div>
    </div>`);
}

function closeCreateLobbyDialog() {
  const dialog = document.getElementById('createLobbyDialog');
  if (dialog) dialog.remove();
}

async function handleCreateLobby() {
  const name = document.getElementById('lobbyName').value.trim();
  const maxPlayers = parseInt(document.getElementById('maxPlayers').value);
  const password = document.getElementById('lobbyPassword').value.trim() || null;
  if (!name) { showToast('Enter lobby name'); return; }
  closeCreateLobbyDialog();
  const lobby = await createLobby(name, maxPlayers, password);
  if (lobby) { closeMultiplayerMenu(); showLobbyRoom(); }
}

async function handleJoinLobby(lobbyId, hasPassword, pwHash = null) {
  let password = null;
  if (hasPassword && !pwHash) {
    password = prompt('Enter lobby password:');
    if (!password) return;
  }
  const success = await joinLobby(lobbyId, password, pwHash);
  if (success) { closeMultiplayerMenu(); showLobbyRoom(); }
}

// ---------- invite banner ----------
function showInviteBanner(inv) {
  if (!inv || !inv.lobby_id) return;
  const old = document.getElementById('inviteBanner');
  if (old) old.remove();
  document.body.insertAdjacentHTML('beforeend', `
    <div id="inviteBanner" class="invite-banner">
      <b>${escapeHtml(inv.from)}</b> invites you to <b>${escapeHtml(inv.lobby_name)}</b>
      <span>
        <button class="primary" id="invYes">Join</button>
        <button id="invNo">No thanks</button>
      </span>
    </div>`);
  document.getElementById('invNo').onclick = () => document.getElementById('inviteBanner')?.remove();
  document.getElementById('invYes').onclick = () => {
    document.getElementById('inviteBanner')?.remove();
    closeMultiplayerMenu();
    handleJoinLobby(inv.lobby_id, !!inv.pw, inv.pw || null);
  };
  setTimeout(() => document.getElementById('inviteBanner')?.remove(), 30000);
}

// ---------- lobby room ----------
function showLobbyRoom() {
  if (!currentLobby || document.getElementById('lobbyRoom')) return;
  const isHost = currentLobby.host_id === currentPlayer.id;
  const mapName = (typeof MAPS !== 'undefined' && MAPS[Save.d.map]) ? MAPS[Save.d.map].label : Save.d.map;

  document.body.insertAdjacentHTML('beforeend', `
    <div id="lobbyRoom" class="modal">
      <div class="panel lobby-room-panel">
        <div class="lobby-header">
          <div>
            <h2>${escapeHtml(currentLobby.lobby_name)}</h2>
            <p class="lobby-info-text" id="lobbyHint">${isHost ? `Race on <b>${escapeHtml(mapName)}</b> (your garage Map &amp; Weather). Waiting for players...` : 'The host picks the map and weather. Press Ready.'}</p>
          </div>
          <button onclick="handleLeaveLobby()" class="close-btn">${I('close')} Leave</button>
        </div>
        <div class="lobby-content">
          <div class="lobby-players"><h3>Players</h3><div id="lobbyPlayersList"></div></div>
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
          ${isHost ? '<button onclick="handleStartRace()" id="startBtn" class="primary" disabled>Start Race</button>'
                   : '<button onclick="toggleReady()" id="readyBtn" class="primary">Ready</button>'}
        </div>
      </div>
    </div>`);

  document.getElementById('chatInput').addEventListener('keydown', e => { if (e.key === 'Enter') handleSendChat(); });
  updateLobbyPlayers();
}

async function updateLobbyPlayers() {
  if (!currentLobby) return;
  const list = document.getElementById('lobbyPlayersList');
  if (!list) return;
  try {
    const { data: players } = await sb.from('lobby_players').select('*').eq('lobby_id', currentLobby.id).order('joined_at');
    if (!players || !document.getElementById('lobbyPlayersList')) return;
    list.innerHTML = players.map(p => {
      const host = p.player_id === currentLobby.host_id;
      const ready = host || p.ready;
      return `<div class="lobby-player ${ready ? 'ready' : ''}">
        <span>${escapeHtml(p.username)} ${host ? I('crown') : ''}<small style="display:block;color:#64748b">${escapeHtml(p.car_name || '')}</small></span>
        <span>${ready ? I('check')+' Ready' : I('clock')+' Not ready'}</span></div>`;
    }).join('');

    if (currentLobby.host_id === currentPlayer.id) {
      const startBtn = document.getElementById('startBtn');
      if (startBtn) {
        const ok = players.length >= 2 && players.every(p => p.ready || p.player_id === currentPlayer.id);
        startBtn.disabled = !ok;
        startBtn.textContent = ok ? `Start Race (${players.length} players)` : (players.length < 2 ? 'Waiting for a 2nd player' : 'Waiting for everyone to be ready');
      }
    }
  } catch (error) {
    console.error('Update lobby players error:', error);
  }
}

async function toggleReady() {
  if (!currentLobby) return;
  const btn = document.getElementById('readyBtn');
  if (!btn) return;
  const isReady = btn.classList.contains('ready');
  await setReady(!isReady);
  btn.classList.toggle('ready');
  btn.textContent = isReady ? 'Ready' : 'Not Ready';
}

function handleSendChat() {
  const input = document.getElementById('chatInput');
  const message = input.value.trim();
  if (!message) return;
  sendChatMessage(message);
  input.value = '';
}

function addChatMessage(msg) {
  const chat = document.getElementById('chatMessages');
  if (!chat || !msg) return;
  const el = document.createElement('div');
  el.className = `chat-message ${msg.player_id === currentPlayer.id ? 'own' : ''}`;
  el.innerHTML = `<b>${escapeHtml(msg.username)}:</b> ${escapeHtml(msg.message)}`;
  chat.appendChild(el);
  chat.scrollTop = chat.scrollHeight;
}

async function handleLeaveLobby() {
  if (!confirm('Leave lobby?')) return;
  await leaveLobby();
  const room = document.getElementById('lobbyRoom');
  if (room) room.remove();
}

async function handleStartRace() {
  if (!currentLobby) return;
  const b = document.getElementById('startBtn');
  if (b) b.disabled = true;
  await startMultiplayerRace();      // everyone (including you) starts when the start message arrives
  setTimeout(() => { const s = document.getElementById('startBtn'); if (s) s.disabled = false; }, 3000);
}

// ---------- friends ----------
function updateFriendsList() {
  const badge = document.getElementById('reqBadge');
  if (badge) badge.textContent = friendRequests.length ? ` (${friendRequests.length})` : '';
  const body = document.getElementById('friendsBody');
  if (!body) return;

  const reqs = friendRequests.length ? `
    <h3>Friend requests (${friendRequests.length})</h3>
    <div class="mp-list">${friendRequests.map(r => `
      <div class="friend-item online">
        <div class="friend-info"><span>${escapeHtml(r.username)}</span><small>wants to be your friend</small></div>
        <div class="friend-actions">
          <button class="primary" onclick="respondFriendRequest('${r.friendship_id}', true)">Accept</button>
          <button onclick="respondFriendRequest('${r.friendship_id}', false)">Decline</button>
        </div>
      </div>`).join('')}</div>` : '';

  const friends = `
    <h3>Your friends (${friendsList.length})</h3>
    <div class="mp-list">${friendsList.length === 0 ? '<p class="empty">No friends yet. Search a username above.</p>' : friendsList.map(f => `
      <div class="friend-item ${f.is_online ? 'online' : ''}">
        <div class="friend-info"><span>${dot(f.is_online)} ${escapeHtml(f.username)}</span><small>${escapeHtml(f.is_online ? f.current_status : 'offline')}</small></div>
        <div class="friend-actions">
          ${f.is_online ? `<button class="primary" onclick="inviteToLobby('${f.friend_id}')">Invite</button>` : ''}
          <button onclick="removeFriend('${f.friend_id}')">Remove</button>
        </div>
      </div>`).join('')}</div>`;

  body.innerHTML = reqs + friends;
}

async function handlePlayerSearch() {
  const input = document.getElementById('playerSearch');
  const term = input.value.trim();
  if (term.length < 2) { showToast('Enter at least 2 characters'); return; }
  const results = await searchPlayers(term);
  const div = document.getElementById('searchResults');
  if (!div) return;
  if (results.length === 0) { div.innerHTML = '<p class="empty">No players found</p>'; return; }
  div.innerHTML = results.map(player => {
    const isSelf = player.player_id === currentPlayer.id;
    const isFriend = friendsList.some(f => f.friend_id === player.player_id);
    return `
      <div class="player-item">
        <div class="player-info">
          <span>${dot(player.is_online)} ${escapeHtml(player.username)}</span>
          <small>${player.total_wins || 0} wins</small>
        </div>
        ${!isSelf && !isFriend ? `<button onclick="sendFriendRequest('${player.player_id}')" class="primary">Add Friend</button>` : (isFriend ? '<small>Friends</small>' : '')}
      </div>`;
  }).join('');
}

// ---------- online players ----------
function updateOnlinePlayersList() {
  const tab = document.querySelector('[data-tab="online"]');
  if (tab) tab.textContent = `Online (${onlinePlayers.length})`;
  const list = document.getElementById('onlineList');
  if (!list) return;
  if (onlinePlayers.length === 0) { list.innerHTML = '<p class="empty">No players online</p>'; return; }
  list.innerHTML = onlinePlayers.map(player => {
    const isSelf = player.player_id === currentPlayer?.id;
    const isFriend = friendsList.some(f => f.friend_id === player.player_id);
    return `
      <div class="online-item ${isSelf ? 'self' : ''}">
        <div class="online-info"><span>${dot(true)} ${escapeHtml(player.username)} ${isSelf ? '(You)' : ''}</span><small>${escapeHtml(player.status)}</small></div>
        ${!isSelf && !isFriend ? `<button onclick="sendFriendRequest('${player.player_id}')">Add Friend</button>` : ''}
      </div>`;
  }).join('');
}

// ---------- globals ----------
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
window.respondFriendRequest = respondFriendRequest;
window.sendFriendRequest = sendFriendRequest;
window.removeFriend = removeFriend;
window.inviteToLobby = inviteToLobby;
