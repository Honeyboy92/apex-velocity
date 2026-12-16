-- =====================================================
-- APEX VELOCITY - MULTIPLAYER & FRIENDS SYSTEM
-- =====================================================
-- Run this in Supabase SQL Editor (after main schema)
-- =====================================================

-- =====================================================
-- FRIENDS SYSTEM
-- =====================================================

CREATE TABLE IF NOT EXISTS friendships (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_id UUID REFERENCES players(id) ON DELETE CASCADE,
  friend_id UUID REFERENCES players(id) ON DELETE CASCADE,
  status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'accepted', 'blocked'
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(player_id, friend_id)
);

-- =====================================================
-- ONLINE PLAYERS (Real-time presence)
-- =====================================================

CREATE TABLE IF NOT EXISTS online_players (
  player_id UUID PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  username VARCHAR(50),
  status VARCHAR(20) DEFAULT 'lobby', -- 'lobby', 'racing', 'away'
  current_car_id INTEGER,
  last_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- MULTIPLAYER LOBBIES
-- =====================================================

CREATE TABLE IF NOT EXISTS multiplayer_lobbies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  host_id UUID REFERENCES players(id) ON DELETE CASCADE,
  lobby_name VARCHAR(100),
  max_players INTEGER DEFAULT 6,
  current_players INTEGER DEFAULT 1,
  status VARCHAR(20) DEFAULT 'waiting', -- 'waiting', 'starting', 'racing', 'finished'
  weather VARCHAR(20) DEFAULT 'clear',
  laps INTEGER DEFAULT 3,
  password VARCHAR(50),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  started_at TIMESTAMP WITH TIME ZONE
);

-- =====================================================
-- LOBBY PLAYERS (Who's in which lobby)
-- =====================================================

CREATE TABLE IF NOT EXISTS lobby_players (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lobby_id UUID REFERENCES multiplayer_lobbies(id) ON DELETE CASCADE,
  player_id UUID REFERENCES players(id) ON DELETE CASCADE,
  username VARCHAR(50),
  car_id INTEGER,
  car_name VARCHAR(100),
  position INTEGER DEFAULT 0,
  ready BOOLEAN DEFAULT FALSE,
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(lobby_id, player_id)
);

-- =====================================================
-- MULTIPLAYER RACE RESULTS
-- =====================================================

CREATE TABLE IF NOT EXISTS multiplayer_results (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lobby_id UUID REFERENCES multiplayer_lobbies(id) ON DELETE CASCADE,
  player_id UUID REFERENCES players(id) ON DELETE CASCADE,
  username VARCHAR(50),
  position INTEGER NOT NULL,
  finish_time FLOAT,
  coins_earned INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- CHAT MESSAGES
-- =====================================================

CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lobby_id UUID REFERENCES multiplayer_lobbies(id) ON DELETE CASCADE,
  player_id UUID REFERENCES players(id) ON DELETE CASCADE,
  username VARCHAR(50),
  message TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- PLAYER STATS (Extended)
-- =====================================================

ALTER TABLE players ADD COLUMN IF NOT EXISTS online_wins INTEGER DEFAULT 0;
ALTER TABLE players ADD COLUMN IF NOT EXISTS online_races INTEGER DEFAULT 0;
ALTER TABLE players ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'offline';
ALTER TABLE players ADD COLUMN IF NOT EXISTS last_online TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- =====================================================
-- ROW LEVEL SECURITY POLICIES
-- =====================================================

-- Enable RLS
ALTER TABLE friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE online_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE multiplayer_lobbies ENABLE ROW LEVEL SECURITY;
ALTER TABLE lobby_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE multiplayer_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

-- Friendships: Can see own friendships and friend requests
CREATE POLICY "Users can view own friendships"
  ON friendships FOR SELECT
  USING (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()) 
    OR friend_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

CREATE POLICY "Users can create friendships"
  ON friendships FOR INSERT
  WITH CHECK (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

CREATE POLICY "Users can update own friendships"
  ON friendships FOR UPDATE
  USING (player_id IN (SELECT id FROM players WHERE user_id = auth.uid())
    OR friend_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

CREATE POLICY "Users can delete own friendships"
  ON friendships FOR DELETE
  USING (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

-- Online players: Everyone can see who's online
CREATE POLICY "Anyone can view online players"
  ON online_players FOR SELECT
  USING (true);

CREATE POLICY "Users can update own presence"
  ON online_players FOR INSERT
  WITH CHECK (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

CREATE POLICY "Users can update own online status"
  ON online_players FOR UPDATE
  USING (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

-- Lobbies: Everyone can view open lobbies
CREATE POLICY "Anyone can view lobbies"
  ON multiplayer_lobbies FOR SELECT
  USING (true);

CREATE POLICY "Users can create lobbies"
  ON multiplayer_lobbies FOR INSERT
  WITH CHECK (host_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

CREATE POLICY "Host can update own lobby"
  ON multiplayer_lobbies FOR UPDATE
  USING (host_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

CREATE POLICY "Host can delete own lobby"
  ON multiplayer_lobbies FOR DELETE
  USING (host_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

-- Lobby players: Everyone can see lobby members
CREATE POLICY "Anyone can view lobby players"
  ON lobby_players FOR SELECT
  USING (true);

CREATE POLICY "Users can join lobbies"
  ON lobby_players FOR INSERT
  WITH CHECK (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

CREATE POLICY "Users can update own lobby status"
  ON lobby_players FOR UPDATE
  USING (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

CREATE POLICY "Users can leave lobbies"
  ON lobby_players FOR DELETE
  USING (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

-- Results: Everyone can view results
CREATE POLICY "Anyone can view multiplayer results"
  ON multiplayer_results FOR SELECT
  USING (true);

CREATE POLICY "System can insert results"
  ON multiplayer_results FOR INSERT
  WITH CHECK (true);

-- Chat: Everyone in lobby can see messages
CREATE POLICY "Anyone can view chat in their lobbies"
  ON chat_messages FOR SELECT
  USING (true);

CREATE POLICY "Users can send messages"
  ON chat_messages FOR INSERT
  WITH CHECK (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

-- =====================================================
-- FUNCTIONS
-- =====================================================

-- Function to search players by username
CREATE OR REPLACE FUNCTION search_players(search_term TEXT)
RETURNS TABLE (
  player_id UUID,
  username VARCHAR(50),
  coins INTEGER,
  total_wins INTEGER,
  is_online BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    p.id,
    p.username,
    p.coins,
    p.total_wins,
    op.player_id IS NOT NULL as is_online
  FROM players p
  LEFT JOIN online_players op ON p.id = op.player_id
  WHERE LOWER(p.username) LIKE LOWER('%' || search_term || '%')
  LIMIT 20;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get friend list with online status
CREATE OR REPLACE FUNCTION get_friends_list(p_player_id UUID)
RETURNS TABLE (
  friend_id UUID,
  username VARCHAR(50),
  status VARCHAR(20),
  is_online BOOLEAN,
  current_status VARCHAR(20)
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    p.id,
    p.username,
    f.status,
    op.player_id IS NOT NULL as is_online,
    COALESCE(op.status, 'offline') as current_status
  FROM friendships f
  JOIN players p ON (
    CASE 
      WHEN f.player_id = p_player_id THEN p.id = f.friend_id
      ELSE p.id = f.player_id
    END
  )
  LEFT JOIN online_players op ON p.id = op.player_id
  WHERE (f.player_id = p_player_id OR f.friend_id = p_player_id)
    AND f.status = 'accepted'
  ORDER BY is_online DESC, p.username ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to clean up old online players (call periodically)
CREATE OR REPLACE FUNCTION cleanup_online_players()
RETURNS void AS $$
BEGIN
  DELETE FROM online_players 
  WHERE last_seen < NOW() - INTERVAL '5 minutes';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- INDEXES for performance
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_friendships_player ON friendships(player_id);
CREATE INDEX IF NOT EXISTS idx_friendships_friend ON friendships(friend_id);
CREATE INDEX IF NOT EXISTS idx_friendships_status ON friendships(status);
CREATE INDEX IF NOT EXISTS idx_online_players_updated ON online_players(updated_at);
CREATE INDEX IF NOT EXISTS idx_lobbies_status ON multiplayer_lobbies(status);
CREATE INDEX IF NOT EXISTS idx_lobby_players_lobby ON lobby_players(lobby_id);
CREATE INDEX IF NOT EXISTS idx_chat_lobby ON chat_messages(lobby_id);
CREATE INDEX IF NOT EXISTS idx_players_username ON players(username);

-- =====================================================
-- REAL-TIME SUBSCRIPTIONS (Enable for all tables)
-- =====================================================

-- Enable real-time for multiplayer tables
ALTER PUBLICATION supabase_realtime ADD TABLE online_players;
ALTER PUBLICATION supabase_realtime ADD TABLE multiplayer_lobbies;
ALTER PUBLICATION supabase_realtime ADD TABLE lobby_players;
ALTER PUBLICATION supabase_realtime ADD TABLE chat_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE friendships;

-- =====================================================
-- DONE! Multiplayer system ready! 🎮
-- =====================================================
