# Apex Velocity v8 - what is new

Built on your ApexVelocity-Latest (v5 graphics + menu) + the v6 online features + your ezyZip1 changes.

## 1. One-time Supabase setup (needed for friends + online racing)
1. SQL Editor: run `supabase-v6.sql` (safe to run twice).
2. Authentication > Providers > Email: turn **Confirm email OFF** (free Supabase only sends a few emails an hour, so sign-up hits "rate limit").
3. Authentication > URL Configuration: Site URL = your Vercel address, and add it under Redirect URLs.
4. Reserve the VIP names: sign up the accounts `billu` and `muneeb` yourself first. Usernames are unique, so nobody else can take them
   (the VIP perk checks the username).

## 2. What changed
- Home screen rebuilt like your reference image (emoji logo and icons, PLAY button, Lobby / Maps / Garage / Shop / Settings / Quit,
  profile + level bar, coins, gems, New Maps / Multiplayer / Daily Rewards cards). Garage, dialogs, sign in, multiplayer, HUD and
  touch buttons all use the same new style.
- A realistic driver (face, hair, racing suit, gloves, boots, helmet in hand) stands next to your car on the home screen and in the garage.
  The same character model is used on the podium, with elbows and knees.
- Car handling: the body now leans into every turn with a springy overshoot (steer right = leans right), more when drifting.
  In flight the car banks like a plane when you steer; W climbs, S dives.
- Space = drift (from your ezyZip1 build), Shift = nitro. A DRIFT button (swirl) was added for touch.
- Podium ceremony, online racing, friend requests, hardened sign in (all from v6).
- Gems: +1 for winning a race, bonus gems on daily reward days 3, 5 and 7. Level bar fills from race coins.

## 3. Fixed from your ezyZip1 build
- `services.js` exported a function (`applyVIPCoins`) that did not exist, which breaks the whole game on load.
- VIP wrote 999,999,999,999 coins to the database, but that column is a 32-bit integer, so the save failed and could break sign in.
  VIP now unlocks every car and sets 999,999,999 coins locally, and saves are capped at 2 billion.
- In the old multiplayer files the Supabase variable was called `sb` while the new auth file called it `supabase`, so multiplayer did nothing.
