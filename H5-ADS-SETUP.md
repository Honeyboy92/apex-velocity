# 🎮 H5 Games Ads Setup Guide

Complete guide to enable **rewarded video ads** in Apex Velocity game.

---

## ⚠️ IMPORTANT: Prerequisites

Before H5 Games ads work, you MUST:

1. ✅ **Regular AdSense approved** (wait 1-4 weeks after applying)
2. ✅ **Site live** with traffic for a few days
3. ✅ **Apply separately** for H5 Games Ads

**H5 Games ads ≠ Regular AdSense ads!** They are a separate product.

---

## 🚀 Current Status

✅ **H5 Ads code ADDED** to your game!  
✅ **Test mode ON** - You'll see mock/test ads  
✅ **Watch ad buttons ready** (4 types):
  - +1,000 coins (lobby)
  - Test drive unlock (car panel)
  - Refill nitro (pause menu)
  - Double coins (race results)

---

## 📋 Step-by-Step Setup

### **Step 1: Get Regular AdSense Approved First**

1. Wait for email: "Your site has been approved for AdSense"
2. This can take **1-4 weeks**
3. Check: https://adsense.google.com/

**Don't proceed to Step 2 until regular AdSense is approved!**

---

### **Step 2: Apply for H5 Games Ads**

1. Go to: https://adsense.google.com/start/h5-games-ads/
2. Click **"Apply now"**
3. Fill in:
   - **Game URL:** https://apex-velocity-coral.vercel.app
   - **Game type:** Racing
   - **Platform:** Web (HTML5)
4. Submit application
5. **Wait 1-2 weeks** for approval

**Email will say:** "Congratulations! Your game is approved for H5 Games ads"

---

### **Step 3: Test Ads (Current - Test Mode)**

**Right now your game shows TEST ADS:**

1. Open: https://apex-velocity-coral.vercel.app
2. Click **"▶ Watch ad: +1,000 coins"**
3. You'll see a **mock ad** (not real)
4. After watching, coins will be added
5. Browser console (F12) shows: `✅ H5 Ads initialized`

**This is NORMAL! Test mode helps you verify everything works before going live.**

---

### **Step 4: Go Live (After H5 Approval)**

Once Google approves H5 Games ads:

1. **Open:** `index.html`
2. **Find this line** (around line 10):
```html
<script async data-adbreak-test="on"
```
3. **Remove:** `data-adbreak-test="on"`
4. **Final code should look like:**
```html
<script async
  src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3963335720001081"
  crossorigin="anonymous"></script>
```
5. **Save and push to GitHub:**
```bash
git add index.html
git commit -m "Enable live H5 ads"
git push origin main
```

**Now REAL ads will show and you'll earn money!** 💰

---

## 🎮 Ad Types in Your Game

### **1. Rewarded: +1,000 Coins** 💰
- **Location:** Lobby (footer area)
- **Button:** Orange "Watch ad" button
- **Reward:** 1,000 Apex Coins instantly
- **Frequency:** Max 1 every 30 seconds

### **2. Rewarded: Test Drive** 🏎️
- **Location:** Car panel (when car is locked)
- **Button:** "Watch ad: 1-race test drive"
- **Reward:** Unlock expensive car for 1 race
- **Great for:** Trying supercars before buying

### **3. Rewarded: Refill Nitro** 🔥
- **Location:** Pause menu (during race)
- **Button:** "Watch ad: refill Nitro"
- **Reward:** Full nitro tank instantly
- **Use case:** When stuck in race, need boost

### **4. Rewarded: Double Coins** 💰💰
- **Location:** Race results screen
- **Button:** "Watch ad: double coins"
- **Reward:** 2x the coins you just earned
- **Example:** Earned 500 → Watch ad → Get 1,000 total

### **5. Interstitial: Race Break** (Auto)
- **Location:** Automatically between races
- **Frequency:** Every 3-5 races
- **User action:** None - shows automatically
- **Skippable:** After 5 seconds

---

## 💰 Expected Earnings

### **H5 Games Ads Pay MORE than display ads!**

| Traffic | Rewarded Ads/Day | Earnings/Day | Monthly |
|---------|------------------|--------------|---------|
| 100 plays | 50 ads | $2-5 | $60-150 |
| 500 plays | 250 ads | $10-25 | $300-750 |
| 1,000 plays | 500 ads | $20-50 | $600-1,500 |
| 5,000 plays | 2,500 ads | $100-250 | $3,000-7,500 |
| 10,000 plays | 5,000 ads | $200-500 | $6,000-15,000 |

**RPM (Revenue per 1000 views):** $4-10 for H5 games  
**Better than:** Display ads ($0.50-3 RPM)

---

## 🔧 Technical Details

### **Files Added:**

1. **`js/h5-ads.js`** - Main ad logic (270 lines)
   - Ad initialization
   - Rewarded video functions
   - Cooldown system (30s between ads)
   - Test mode support

2. **`index.html`** - Updated with:
   - H5 ads SDK script
   - `adBreak` and `adConfig` initialization
   - Button onclick handlers

### **How It Works:**

```javascript
// Player clicks "Watch ad" button
showAdForCoins() 
  ↓
// Google shows video ad
adBreak({ type: 'reward', ... })
  ↓
// Player watches full ad
adViewed: () => { ... }
  ↓
// Reward given (coins/nitro/unlock)
giveCoinsReward(1000)
  ↓
// Saved to database
saveGameState()
```

---

## 🐛 Troubleshooting

### **Problem: "Ads not available" message**

**Causes:**
- AdBlocker enabled → Disable it
- Not approved yet → Wait for approval
- Wrong publisher ID → Check ca-pub number
- Network error → Check internet

### **Problem: Buttons hidden (not showing)**

**Causes:**
- `adsReady = false` → Check browser console (F12)
- AdSense not loaded → Check script src
- JavaScript error → Check console for errors

### **Problem: Test ads not showing**

**Solution:**
1. Check `data-adbreak-test="on"` is in index.html
2. Clear browser cache (Ctrl+Shift+Del)
3. Open in Incognito mode
4. Check console for errors

### **Problem: Real ads not showing (after approval)**

**Solution:**
1. Remove `data-adbreak-test="on"` from index.html
2. Wait 1-2 hours for Google to process
3. Check AdSense dashboard for errors
4. Verify ca-pub ID is correct

---

## ✅ Testing Checklist

**Before H5 Approval (Test Mode):**
- [ ] Site loads without errors
- [ ] "Watch ad" buttons visible
- [ ] Click button → mock ad shows
- [ ] After ad → reward given
- [ ] Coins update correctly
- [ ] Console shows "✅ H5 Ads initialized"
- [ ] 30s cooldown works

**After H5 Approval (Live Ads):**
- [ ] Removed `data-adbreak-test="on"`
- [ ] Real video ads show
- [ ] Ads are relevant (not broken)
- [ ] Rewards still work
- [ ] AdSense dashboard shows impressions
- [ ] Earnings appear in reports

---

## 📊 Monitoring Performance

### **In AdSense Dashboard:**

1. Go to: https://adsense.google.com/
2. Click **"H5 Games"** or **"Ad units"**
3. Check metrics:
   - **Impressions** - How many ads shown
   - **Clicks** - Not relevant (video ads)
   - **Earnings** - Money made
   - **RPM** - Revenue per 1000 views
   - **Fill rate** - % of ad requests filled

### **In Browser Console (F12):**

```javascript
// Check if ads initialized
console.log(adsReady); // Should be true

// Manually trigger test ad
showAdForCoins();

// Check last ad time
console.log(lastAdTime);
```

---

## 🚨 Important Rules

### **DON'T:**
❌ Click your own ads (even test ads)  
❌ Ask friends/family to click ads  
❌ Use VPN to test from different locations  
❌ Show ads too frequently (spam)  
❌ Force users to watch ads (should be optional)  
❌ Give rewards before ad completes  

### **DO:**
✅ Make ads optional (for bonuses)  
✅ Show ads at natural breaks  
✅ Give valuable rewards (coins, power-ups)  
✅ Respect user choice (skip option)  
✅ Monitor fill rates in AdSense  
✅ Follow Google's ad policies  

---

## 📱 Mobile Optimization

H5 ads work great on mobile:

✅ Touch-friendly ad buttons  
✅ Full-screen video ads  
✅ Auto-pause game during ad  
✅ Resume after ad completes  
✅ Works in Chrome, Safari, Firefox  

**Test on:**
- iPhone Safari
- Android Chrome
- iPad
- Various screen sizes

---

## 🎯 Optimization Tips

### **Increase Ad Views:**

1. **Strategic Placement:**
   - After failed race: "Watch ad for retry with full nitro"
   - Before tough race: "Watch ad for temporary boost"
   - After achievement: "Watch ad to triple reward"

2. **Better Rewards:**
   - 2,000 coins instead of 1,000
   - Unlock rare cars temporarily
   - Special paint colors
   - Exclusive tracks

3. **Social Proof:**
   - "1,234 players earned coins today!"
   - "Watch 1 ad = Unlock supercar"
   - Progress bar showing ad rewards

4. **Limited Offers:**
   - "Watch ad: 5x coins (3 available today!)"
   - Daily ad rewards (increasing each day)
   - Weekly special: "10,000 coins for 1 ad"

---

## 📧 Support & Resources

**Google Support:**
- H5 Games Help: https://support.google.com/adsense/answer/7584263
- Ad Implementation: https://developers.google.com/ad-placement/docs/h5-games

**Apply for H5 Games:**
- Application: https://adsense.google.com/start/h5-games-ads/

**AdSense Dashboard:**
- Dashboard: https://adsense.google.com/

**Check Console Logs:**
Press F12 → Console tab → Look for:
- `✅ H5 Ads initialized`
- `Ad starting...`
- `Ad finished`
- `Ad break done`

---

## 🎉 Summary

✅ **H5 ads code ADDED** to game  
✅ **4 reward types** ready  
✅ **Test mode ON** (mock ads showing)  
✅ **Cooldown system** (30s between ads)  
✅ **Database integration** (saves rewards)  
✅ **Mobile optimized**  

**Next Steps:**
1. ⏳ Wait for regular AdSense approval
2. 📝 Apply for H5 Games ads
3. ⏳ Wait 1-2 weeks for H5 approval
4. 🔧 Remove `data-adbreak-test="on"`
5. 💰 Start earning!

---

**Your game is ready! Now just wait for Google approvals! 🚀**
