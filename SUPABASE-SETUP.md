# 🚀 Apex Velocity - Supabase Backend Setup

Complete guide to set up authentication and cloud save system.

---

## Step 1: Create Supabase Project

1. Go to: https://supabase.com/
2. Click **"Start your project"** (Free account)
3. Sign up with GitHub or Email
4. Click **"New Project"**
5. Fill in:
   - **Name:** `apex-velocity`
   - **Database Password:** (create a strong password - SAVE IT!)
   - **Region:** Choose closest to Pakistan (Singapore or Mumbai)
   - **Pricing Plan:** Free
6. Click **"Create new project"**
7. Wait 2-3 minutes for setup

---

## Step 2: Run SQL Schema

1. In Supabase dashboard, go to **SQL Editor** (left sidebar)
2. Click **"New query"**
3. Open the file: `supabase-schema.sql`
4. **Copy ALL the SQL code** from that file
5. **Paste** it into the SQL Editor
6. Click **"Run"** (or press Ctrl+Enter)
7. You should see: ✅ "Success. No rows returned"

**What this does:**
- Creates all database tables (players, cars, upgrades, races)
- Sets up security rules (Row Level Security)
- Creates indexes for fast queries

---

## Step 3: Get Your API Credentials

1. Go to **Settings** (gear icon in left sidebar)
2. Click **API** in the settings menu
3. Find these two values:

   **A) Project URL**
   ```
   Example: https://xyzabcdefgh.supabase.co
   ```

   **B) anon public key** (long text starting with eyJ...)
   ```
   Example: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSI...
   ```

4. **COPY both values** - you'll need them in the next step!

---

## Step 4: Configure Your Game

1. Open: `js/supabase-auth.js`
2. Find these lines at the top:

```javascript
const SUPABASE_URL = 'YOUR_SUPABASE_URL';
const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY';
```

3. Replace with YOUR values:

```javascript
const SUPABASE_URL = 'https://xyzabcdefgh.supabase.co'; // Your Project URL
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'; // Your anon key
```

4. **Save the file**

---

## Step 5: Enable Email Authentication

1. In Supabase dashboard, go to **Authentication** → **Providers**
2. Find **Email** provider
3. Make sure it's **enabled** (green toggle)
4. Scroll down to **Email Templates** (optional customization):
   - Confirm signup
   - Magic Link
   - Change Email Address

5. **Important Settings:**
   - **Confirm email:** Turn OFF for testing (turn ON for production)
   - **Enable email confirmations:** OFF for now

---

## Step 6: Test Locally

1. Open `index.html` in your browser
2. You should see **Sign In / Sign Up** screen
3. Create a test account:
   - Username: `testplayer`
   - Email: `test@example.com`
   - Password: `test1234`
4. Click **"Create Account"**
5. You should be logged in and see the game!

---

## Step 7: Verify Database

1. Go to Supabase → **Table Editor**
2. Check these tables have data:
   - **players** - Your test player should be here
   - **owned_cars** - Starter car (Vortex) should be here
3. Play a race and check:
   - **race_history** - Race results save here
   - Coins should update in **players** table

---

## Step 8: Deploy to Vercel

1. Push your code to GitHub (see below)
2. Vercel will auto-deploy
3. Test on live site: `https://apex-velocity-coral.vercel.app`

**Security Note:** Your `SUPABASE_ANON_KEY` is safe to expose in frontend code. Supabase uses Row Level Security (RLS) to protect data.

---

## 🔐 Security Features

✅ **Row Level Security (RLS)**
- Users can only see/edit their own data
- Other players' data is protected

✅ **Password Hashing**
- Supabase handles secure password storage

✅ **JWT Authentication**
- Secure token-based auth

✅ **Auto-save**
- Game saves every 30 seconds
- Saves on page close

---

## 📊 Database Tables

### **players**
- User profile, coins, stats

### **owned_cars**
- Cars player owns with customization

### **car_upgrades**
- Engine, turbo, etc. for each car

### **race_history**
- All completed races

### **time_trials**
- Best lap times leaderboard

---

## 🎮 Features Enabled

✅ Sign Up / Sign In
✅ Cloud save (progress syncs across devices)
✅ Auto-save every 30 seconds
✅ Coins & cars saved to cloud
✅ Race history tracking
✅ Leaderboard system ready
✅ Multi-device sync
✅ Secure authentication

---

## 🐛 Troubleshooting

**Problem:** "Invalid API key"
- **Solution:** Check you copied the full anon key (it's very long!)

**Problem:** "Failed to fetch"
- **Solution:** Check your Project URL is correct

**Problem:** "Row Level Security policy violated"
- **Solution:** Make sure you ran the SQL schema

**Problem:** "Email not confirmed"
- **Solution:** Disable email confirmation in Auth settings

**Problem:** Data not saving
- **Solution:** Open browser console (F12) and check for errors

---

## 📱 Testing Checklist

- [ ] Sign up works
- [ ] Sign in works
- [ ] Coins display correctly
- [ ] Buy a car - saves to database
- [ ] Upgrade car - saves to database
- [ ] Finish a race - saves to history
- [ ] Logout and login - progress restored
- [ ] Test on different browser - data syncs
- [ ] Check Supabase tables - data appears

---

## 🎯 Next Steps

After basic setup works:

1. **Add Leaderboard UI** - Show top players
2. **Add Profile Page** - View stats, win rate
3. **Add Friends System** - Challenge friends
4. **Add Achievements** - Unlock badges
5. **Add Daily Rewards** - Login bonuses
6. **Enable Email Verification** - For production

---

## 💡 Useful Supabase Queries

**Check total players:**
```sql
SELECT COUNT(*) FROM players;
```

**Top 10 richest players:**
```sql
SELECT username, coins FROM players ORDER BY coins DESC LIMIT 10;
```

**Most popular car:**
```sql
SELECT car_name, COUNT(*) as owned 
FROM owned_cars 
GROUP BY car_name 
ORDER BY owned DESC;
```

**Run these in SQL Editor to monitor your game!**

---

## 🆘 Need Help?

- **Supabase Docs:** https://supabase.com/docs
- **Supabase Discord:** https://discord.supabase.com/
- **Check browser console** for error messages (F12)

---

**You're all set! 🎉 Now push to GitHub and test!**
