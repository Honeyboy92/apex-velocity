-- Run once in the Supabase SQL Editor, after the two earlier SQL files.
-- 1) Anyone could insert fake race results.
DROP POLICY IF EXISTS "System can insert results" ON multiplayer_results;
CREATE POLICY "Players insert own results" ON multiplayer_results FOR INSERT
  WITH CHECK (player_id IN (SELECT id FROM players WHERE user_id = auth.uid()));
-- 2) Anyone could read any player's friend list: check that the caller owns the id.
ALTER FUNCTION get_friends_list(UUID) SECURITY INVOKER;
ALTER FUNCTION get_friends_list(UUID) RENAME TO get_friends_list_inner;
CREATE OR REPLACE FUNCTION get_friends_list(p_player_id UUID)
RETURNS TABLE (friend_id UUID, username VARCHAR(50), status VARCHAR(20), is_online BOOLEAN, current_status VARCHAR(20))
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM players p WHERE p.id = p_player_id AND p.user_id = auth.uid()) THEN RETURN; END IF;
  RETURN QUERY SELECT * FROM get_friends_list_inner(p_player_id);
END $$;
