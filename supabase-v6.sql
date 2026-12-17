-- =====================================================
-- APEX VELOCITY v6 - run ONCE in Supabase > SQL Editor
-- (after supabase-schema.sql, supabase-multiplayer.sql and supabase-fix.sql)
-- Safe to run again: every statement is idempotent.
-- =====================================================

-- 1) Players could never leave the "online" list: there was no DELETE rule.
DROP POLICY IF EXISTS "Users can delete own presence" ON online_players;
CREATE POLICY "Users can delete own presence" ON online_players FOR DELETE
  USING (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));

-- 2) Lobby passwords are now stored as a hash (64 hex chars), so the column must be longer.
ALTER TABLE multiplayer_lobbies ALTER COLUMN password TYPE TEXT;

-- 3) Is a username free? (used on the Sign Up screen, works before login)
CREATE OR REPLACE FUNCTION username_available(p_name TEXT)
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT EXISTS (SELECT 1 FROM players WHERE lower(username) = lower(p_name));
$$;

-- 4) Send a friend request (also auto-accepts if they already sent you one)
CREATE OR REPLACE FUNCTION send_friend_request(p_friend_id UUID)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me UUID;
BEGIN
  SELECT id INTO me FROM players WHERE user_id = auth.uid();
  IF me IS NULL THEN RETURN 'no_player'; END IF;
  IF me = p_friend_id THEN RETURN 'self'; END IF;
  IF NOT EXISTS (SELECT 1 FROM players WHERE id = p_friend_id) THEN RETURN 'not_found'; END IF;
  IF EXISTS (SELECT 1 FROM friendships WHERE player_id = me AND friend_id = p_friend_id) THEN RETURN 'already'; END IF;
  IF EXISTS (SELECT 1 FROM friendships WHERE player_id = p_friend_id AND friend_id = me) THEN
    UPDATE friendships SET status = 'accepted' WHERE player_id = p_friend_id AND friend_id = me;
    RETURN 'accepted';
  END IF;
  INSERT INTO friendships (player_id, friend_id, status) VALUES (me, p_friend_id, 'pending');
  RETURN 'sent';
END $$;

-- 5) Requests waiting for YOU to accept (the old code had no way to see these)
CREATE OR REPLACE FUNCTION get_friend_requests(p_player_id UUID)
RETURNS TABLE (friendship_id UUID, from_id UUID, username VARCHAR(50), created_at TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM players pl WHERE pl.id = p_player_id AND pl.user_id = auth.uid()) THEN RETURN; END IF;
  RETURN QUERY
    SELECT f.id, f.player_id, p.username, f.created_at
    FROM friendships f JOIN players p ON p.id = f.player_id
    WHERE f.friend_id = p_player_id AND f.status = 'pending'
    ORDER BY f.created_at DESC;
END $$;

-- 6) Accept or decline a request sent to you
CREATE OR REPLACE FUNCTION respond_friend_request(p_friendship_id UUID, p_accept BOOLEAN)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me UUID;
BEGIN
  SELECT id INTO me FROM players WHERE user_id = auth.uid();
  IF me IS NULL THEN RETURN FALSE; END IF;
  IF NOT EXISTS (SELECT 1 FROM friendships WHERE id = p_friendship_id AND friend_id = me AND status = 'pending') THEN RETURN FALSE; END IF;
  IF p_accept THEN UPDATE friendships SET status = 'accepted' WHERE id = p_friendship_id;
  ELSE DELETE FROM friendships WHERE id = p_friendship_id; END IF;
  RETURN TRUE;
END $$;

-- 7) Remove a friend by their player id (works whoever sent the original request)
CREATE OR REPLACE FUNCTION remove_friend(p_friend_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me UUID;
BEGIN
  SELECT id INTO me FROM players WHERE user_id = auth.uid();
  IF me IS NULL THEN RETURN FALSE; END IF;
  DELETE FROM friendships
   WHERE (player_id = me AND friend_id = p_friend_id) OR (player_id = p_friend_id AND friend_id = me);
  RETURN TRUE;
END $$;

-- 8) Realtime for friend requests (ignore the error if it was already added)
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE friendships;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL;
END $$;
