// =====================================================
// APEX VELOCITY - H5 GAMES ADS INTEGRATION
// =====================================================
// Rewarded video ads for in-game rewards
// =====================================================

// Check if ads are available
let adsReady = false;
let testMode = true; // Set to false after H5 Games approval

// Toast helper (if not defined)
function showToast(message, type = 'info') {
  const toast = document.getElementById('toast');
  if (!toast) {
    console.log('Toast:', message);
    return;
  }
  
  toast.textContent = message;
  toast.className = 'show';
  
  setTimeout(() => {
    toast.classList.remove('show');
  }, 3000);
}

// Initialize ads when page loads
function initializeAds() {
  if (typeof adBreak !== 'undefined' && typeof adConfig !== 'undefined') {
    adsReady = true;
    console.log('✅ H5 Ads initialized');
    
    // Configure ad settings
    adConfig({
      preloadAdBreaks: 'on',
      sound: 'on',
      onReady: () => {
        console.log('✅ Ads ready to show');
        showAdButtons();
      }
    });
  } else {
    console.log('⚠️ Ads not available (AdBlocker or not approved yet)');
    hideAdButtons();
  }
}

// Show ad buttons when ads are ready
function showAdButtons() {
  const adButtons = [
    document.getElementById('adCoins'),
    document.getElementById('adDrive'),
    document.getElementById('adNitro'),
    document.getElementById('adDouble')
  ];
  
  adButtons.forEach(btn => {
    if (btn) btn.hidden = false;
  });
}

// Hide ad buttons if ads not available
function hideAdButtons() {
  const adButtons = [
    document.getElementById('adCoins'),
    document.getElementById('adDrive'),
    document.getElementById('adNitro'),
    document.getElementById('adDouble')
  ];
  
  adButtons.forEach(btn => {
    if (btn) btn.hidden = true;
  });
}

// =====================================================
// AD FUNCTIONS (called from game.js)
// =====================================================

// Show rewarded ad for +1000 coins
function showAdForCoins() {
  if (!adsReady) {
    showToast('Ads not available', 'error');
    return;
  }

  adBreak({
    type: 'reward',
    name: 'bonus-coins',
    beforeAd: () => {
      console.log('Ad starting...');
      // Pause game if needed
    },
    afterAd: () => {
      console.log('Ad finished');
    },
    adDismissed: () => {
      showToast('Ad skipped - no reward', 'error');
    },
    adViewed: () => {
      // User watched full ad - give reward
      giveCoinsReward(1000);
      showToast('+1,000 Apex Coins! 💰', 'success');
      
      // Save to database if logged in
      if (currentUser && currentPlayer) {
        currentPlayer.coins += 1000;
        saveGameState();
      }
    },
    adBreakDone: (placementInfo) => {
      console.log('Ad break done:', placementInfo);
    }
  });
}

// Show ad for test drive
function showAdForTestDrive() {
  if (!adsReady) {
    showToast('Ads not available', 'error');
    return;
  }

  adBreak({
    type: 'reward',
    name: 'test-drive',
    beforeAd: () => {},
    afterAd: () => {},
    adDismissed: () => {
      showToast('Ad skipped - no test drive', 'error');
    },
    adViewed: () => {
      unlockTestDrive();
      showToast('Test drive unlocked! 🏎️', 'success');
    },
    adBreakDone: (info) => {
      console.log('Test drive ad done:', info);
    }
  });
}

// Show ad for nitro refill
function showAdForNitro() {
  if (!adsReady) {
    showToast('Ads not available', 'error');
    return;
  }

  adBreak({
    type: 'reward',
    name: 'nitro-refill',
    beforeAd: () => {},
    afterAd: () => {},
    adDismissed: () => {
      showToast('Ad skipped', 'error');
    },
    adViewed: () => {
      refillNitro();
      showToast('Nitro refilled! 🔥', 'success');
    },
    adBreakDone: (info) => {
      console.log('Nitro ad done:', info);
    }
  });
}

// Show ad for double coins after race
function showAdForDoubleCoins(currentCoins) {
  if (!adsReady) {
    showToast('Ads not available', 'error');
    return;
  }

  adBreak({
    type: 'reward',
    name: 'double-coins',
    beforeAd: () => {},
    afterAd: () => {},
    adDismissed: () => {
      showToast('Ad skipped - normal coins only', 'error');
    },
    adViewed: () => {
      doubleRaceCoins(currentCoins);
      showToast('Coins doubled! 💰💰', 'success');
      
      // Save to database
      if (currentUser && currentPlayer) {
        currentPlayer.coins += currentCoins;
        saveGameState();
      }
    },
    adBreakDone: (info) => {
      console.log('Double coins ad done:', info);
    }
  });
}

// Show interstitial ad (ad break between races)
function showInterstitialAd() {
  if (!adsReady) return;

  adBreak({
    type: 'start',
    name: 'race-break',
    beforeAd: () => {
      console.log('Interstitial ad starting');
    },
    afterAd: () => {
      console.log('Interstitial ad finished');
    },
    adBreakDone: (info) => {
      console.log('Ad break done:', info);
    }
  });
}

// =====================================================
// GAME INTEGRATION HELPERS
// =====================================================

// Give coins reward (integrate with your game state)
function giveCoinsReward(amount) {
  if (window.gameState) {
    window.gameState.coins = (window.gameState.coins || 0) + amount;
    updateCoinsDisplay(window.gameState.coins);
  }
}

// Unlock test drive (integrate with your car system)
function unlockTestDrive() {
  if (window.gameState) {
    window.gameState.testDriveUnlocked = true;
    // Enable test drive in car selection
  }
}

// Refill nitro (integrate with your race state)
function refillNitro() {
  if (window.raceState) {
    window.raceState.nitro = 100; // Full nitro
  }
}

// Double race coins (integrate with race results)
function doubleRaceCoins(amount) {
  if (window.gameState) {
    window.gameState.coins = (window.gameState.coins || 0) + amount;
    updateCoinsDisplay(window.gameState.coins);
  }
}

// =====================================================
// AD FREQUENCY CONTROL
// =====================================================
let lastAdTime = 0;
const AD_COOLDOWN = 30000; // 30 seconds between ads

function canShowAd() {
  const now = Date.now();
  if (now - lastAdTime < AD_COOLDOWN) {
    const waitTime = Math.ceil((AD_COOLDOWN - (now - lastAdTime)) / 1000);
    showToast(`Wait ${waitTime}s before next ad`, 'error');
    return false;
  }
  lastAdTime = now;
  return true;
}

// Wrapper functions with cooldown
window.showAdForCoinsWithCooldown = function() {
  if (canShowAd()) showAdForCoins();
};

window.showAdForTestDriveWithCooldown = function() {
  if (canShowAd()) showAdForTestDrive();
};

window.showAdForNitroWithCooldown = function() {
  if (canShowAd()) showAdForNitro();
};

window.showAdForDoubleCoinsWithCooldown = function(coins) {
  if (canShowAd()) showAdForDoubleCoins(coins);
};

// =====================================================
// INITIALIZE ON PAGE LOAD
// =====================================================
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeAds);
} else {
  initializeAds();
}

// Helper for race results double coins
let lastRaceCoins = 0;
window.setLastRaceCoins = function(coins) {
  lastRaceCoins = coins;
};

window.handleDoubleCoinsAd = function() {
  if (canShowAd()) {
    showAdForDoubleCoins(lastRaceCoins);
  }
};

// Make functions globally available
window.showAdForCoins = showAdForCoins;
window.showAdForTestDrive = showAdForTestDrive;
window.showAdForNitro = showAdForNitro;
window.showAdForDoubleCoins = showAdForDoubleCoins;
window.showInterstitialAd = showInterstitialAd;

// =====================================================
// TEST MODE INFO
// =====================================================
console.log(`
🎮 H5 GAMES ADS STATUS:
- Test Mode: ${testMode ? 'ON (showing test ads)' : 'OFF (live ads)'}
- To disable test mode: Remove data-adbreak-test="on" from index.html
- Apply for H5 Games: https://adsense.google.com/start/h5-games-ads/
`);
