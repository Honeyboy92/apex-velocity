# Apex Velocity v6 - what changed and what YOU must do once

## 1. Supabase (5 minutes, required for friends + online)
1. SQL Editor -> paste all of `supabase-v6.sql` -> Run. (Safe to run twice.)
2. Authentication -> Providers -> Email -> turn **Confirm email OFF** (easiest: sign-up logs the player in immediately).
   If you keep it ON, free Supabase only sends a few emails per hour, so sign-ups will hit "rate limit".
3. Authentication -> URL Configuration -> Site URL = your Vercel address, and add the same address under Redirect URLs
   (otherwise confirmation / reset links open the wrong page).
4. Database -> Replication: make sure `lobby_players`, `chat_messages`, `online_players`, `multiplayer_lobbies`, `friendships` are enabled for Realtime
   (they already were if you ran supabase-multiplayer.sql).

## 2. What was fixed
- Sign up / sign in: clear error messages, username check, Forgot password, Resend confirmation, Enter key, double profile-creation bug.
- Friends: requests could never be accepted (no UI / no query) - now Accept/Decline; Remove used the wrong id; Invite called a function that did not exist.
- Security: usernames were inserted as raw HTML (anyone could run code in other players' browsers) - now escaped; lobby passwords stored hashed.
- Presence: ghost "online" players and a timer leak fixed.

## 3. New
- Real online racing: host presses Start, everyone races live (8 position updates/second over Supabase Realtime), names shown above cars.
  No traffic and no car-to-car crashes online (they would desync).
- Podium ceremony after every race (and online race): top 3 cars drive in, drivers pop out of the roof, jump down, walk to the podium,
  a presenter hangs bronze/silver/gold medals and hands the winner the trophy. Usernames float above each driver. Skip button + Continue.
