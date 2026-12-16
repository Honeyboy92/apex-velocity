-- =====================================================
-- APEX VELOCITY - SUPABASE DATABASE SCHEMA
-- =====================================================
-- Copy and paste this into Supabase SQL Editor
-- =====================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- PLAYERS TABLE (User profiles)
-- =====================================================
CREATE TABLE IF NOT EXISTS players (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  username VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  coins INTEGER DEFAULT 5000,
  total_races INTEGER DEFAULT 0,
  total_wins INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_login TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- OWNED CARS TABLE (Cars player owns)
-- =====================================================
CREATE TABLE IF NOT EXISTS owned_cars (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_id UUID REFERENCES players(id) ON DELETE CASCADE,
  car_id INTEGER NOT NULL,
  car_name VARCHAR(100) NOT NULL,
  paint_color VARCHAR(7) DEFAULT '#ff6b1a',
  neon_color VARCHAR(7) DEFAULT '#00ffff',
  finish INTEGER DEFAULT 0,
  rims INTEGER DEFAULT 0,
  spoiler INTEGER DEFAULT 0,
  is_selected BOOLEAN DEFAULT FALSE,
  purchased_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(player_id, car_id)
);

-- =====================================================
-- CAR UPGRADES TABLE (Individual car upgrades)
-- =====================================================
CREATE TABLE IF NOT EXISTS car_upgrades (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owned_car_id UUID REFERENCES owned_cars(id) ON DELETE CASCADE,
  engine INTEGER DEFAULT 0,
  turbo INTEGER DEFAULT 0,
  transmission INTEGER DEFAULT 0,
  tires INTEGER DEFAULT 0,
  suspension INTEGER DEFAULT 0,
  brakes INTEGER DEFAULT 0,
  weight INTEGER DEFAULT 0,
  nos INTEGER DEFAULT 0,
  UNIQUE(owned_car_id)
);

-- =====================================================
-- RACE HISTORY TABLE (Player race records)
-- =====================================================
CREATE TABLE IF NOT EXISTS race_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_id UUID REFERENCES players(id) ON DELETE CASCADE,
  car_id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  coins_earned INTEGER DEFAULT 0,
  race_type VARCHAR(20) DEFAULT 'race',
  weather VARCHAR(20),
  race_time FLOAT,
  race_date TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- TIME TRIALS TABLE (Best lap times)
-- =====================================================
CREATE TABLE IF NOT EXISTS time_trials (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_id UUID REFERENCES players(id) ON DELETE CASCADE,
  car_id INTEGER NOT NULL,
  best_time FLOAT NOT NULL,
  weather VARCHAR(20),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(player_id, car_id, weather)
);

-- =====================================================
-- LEADERBOARD VIEW (Top players)
-- =====================================================
CREATE OR REPLACE VIEW leaderboard AS
SELECT 
  username,
  coins,
  total_races,
  total_wins,
  ROUND((total_wins::FLOAT / NULLIF(total_races, 0) * 100)::NUMERIC, 1) as win_rate
FROM players
ORDER BY coins DESC
LIMIT 100;

-- =====================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- =====================================================

-- Enable RLS on all tables
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE owned_cars ENABLE ROW LEVEL SECURITY;
ALTER TABLE car_upgrades ENABLE ROW LEVEL SECURITY;
ALTER TABLE race_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE time_trials ENABLE ROW LEVEL SECURITY;

-- Players: Users can only see and edit their own data
CREATE POLICY "Users can view own player data"
  ON players FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update own player data"
  ON players FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own player data"
  ON players FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Owned Cars: Users can only see and edit their own cars
CREATE POLICY "Users can view own cars"
  ON owned_cars FOR SELECT
  USING (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

CREATE POLICY "Users can insert own cars"
  ON owned_cars FOR INSERT
  WITH CHECK (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

CREATE POLICY "Users can update own cars"
  ON owned_cars FOR UPDATE
  USING (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

-- Car Upgrades: Users can only see and edit their own car upgrades
CREATE POLICY "Users can view own upgrades"
  ON car_upgrades FOR SELECT
  USING (owned_car_id IN (
    SELECT id FROM owned_cars WHERE player_id IN (
      SELECT id FROM players WHERE user_id = auth.uid()
    )
  ));

CREATE POLICY "Users can insert own upgrades"
  ON car_upgrades FOR INSERT
  WITH CHECK (owned_car_id IN (
    SELECT id FROM owned_cars WHERE player_id IN (
      SELECT id FROM players WHERE user_id = auth.uid()
    )
  ));

CREATE POLICY "Users can update own upgrades"
  ON car_upgrades FOR UPDATE
  USING (owned_car_id IN (
    SELECT id FROM owned_cars WHERE player_id IN (
      SELECT id FROM players WHERE user_id = auth.uid()
    )
  ));

-- Race History: Users can view own race history
CREATE POLICY "Users can view own race history"
  ON race_history FOR SELECT
  USING (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

CREATE POLICY "Users can insert own race history"
  ON race_history FOR INSERT
  WITH CHECK (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

-- Time Trials: Everyone can view leaderboard, users can update own times
CREATE POLICY "Anyone can view time trials"
  ON time_trials FOR SELECT
  USING (true);

CREATE POLICY "Users can insert own time trials"
  ON time_trials FOR INSERT
  WITH CHECK (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

CREATE POLICY "Users can update own time trials"
  ON time_trials FOR UPDATE
  USING (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

-- =====================================================
-- FUNCTIONS
-- =====================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for players table
CREATE TRIGGER update_players_updated_at
  BEFORE UPDATE ON players
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- INDEXES for better performance
-- =====================================================
CREATE INDEX IF NOT EXISTS idx_players_user_id ON players(user_id);
CREATE INDEX IF NOT EXISTS idx_owned_cars_player_id ON owned_cars(player_id);
CREATE INDEX IF NOT EXISTS idx_race_history_player_id ON race_history(player_id);
CREATE INDEX IF NOT EXISTS idx_time_trials_player_id ON time_trials(player_id);

-- =====================================================
-- DONE! Your database is ready! 🚀
-- =====================================================
