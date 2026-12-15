# Apex Velocity: publishing and AdSense setup

Checked 16 December 2026. Google and Cloudflare change their screens, so button names may differ slightly.
AdSense approval is never guaranteed, and in-game (H5 Games) ads need a second, separate approval.

## Before you start
- You must be 18 or older. If you are younger, a parent or guardian applies with their own Google Account and receives the payments.
- Buy your own domain name (paid yearly), for example apexvelocity-game.com. Check it is available.
- Do not use Vercel's free Hobby plan for a site with ads: it is for non-commercial use. Cloudflare Pages is used below.

## 1. Test on your computer
Unzip the folder and double-click index.html. The orange "Watch ad" buttons appear here in TEST MODE only.

## 2. Upload to Cloudflare Pages
1. Create a free account at cloudflare.com.
2. Dashboard > Workers & Pages > Create application > Get started > Drag and drop your files.
3. Enter the project name apex-velocity, drag in the zip, and select Deploy site.
4. Open the pages.dev address it gives you and play a race on a computer and a phone.

## 3. Connect your domain
1. Add the domain to Cloudflare and change its nameservers (at the company that sold it) to the two Cloudflare shows.
2. Workers & Pages > apex-velocity > Custom domains > Set up a custom domain > enter the domain > Continue.

## 4. Make the site ready for review
- Open /privacy.html, /about.html and /how-to-play.html on your domain.
- Google reviews the whole site for original, useful content. A game page alone may be judged thin,
  so add more of your own writing: track guide, car guide, update notes.

## 5. Apply for AdSense
1. Sign up at adsense.google.com with your Google Account. Choose Pakistan (or your real country) and use your legal name and address.
2. Sites > New site > enter your domain > Save.
3. Choose a verification method (code snippet is easiest). Paste it inside <head> in index.html, where the ADSENSE comment is.
4. Upload the whole folder again (Pages > your project > new deployment), then select Verify and Request review.
5. Wait. It usually takes a few days and can take 2 to 4 weeks.

## 6. Add ads.txt
Rename ads.txt.example to ads.txt, put your own publisher number in it, upload again, and check that yourdomain/ads.txt opens.

## 7. Apply for H5 Games Ads and switch ads on
1. After AdSense approves you, apply at https://adsense.google.com/start/h5-games-ads/ (Apply now).
2. When Google accepts you, replace the ADSENSE comment in index.html with this (use your own ca-pub number):

```html
<script async data-adbreak-test="on"
  src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-XXXXXXXXXXXXXXXX"
  crossorigin="anonymous"></script>
<script>
  window.adsbygoogle = window.adsbygoogle || [];
  var adBreak = function (o) { adsbygoogle.push(o); };
  var adConfig = adBreak;
</script>
```

3. Upload and test: Google shows mock ads in this mode.
4. When everything works, delete data-adbreak-test="on" and upload once more.

The game already calls the ads in these places: +1,000 coins, supercar test drive, nitro refill (pause menu),
double coins (results), and one ad break when you return to the garage after a race.

## 8. Rules that protect your account
- Never click your own ads, and never ask friends or players to click them.
- Give a reward only after a rewarded ad is watched (the game does this).
- If you have visitors from Europe or the UK, set up a consent message in AdSense under Privacy & messaging.

## 9. Getting paid
- Add your tax information. Verify identity when asked (45 days to submit documents).
- At 10 USD earned Google posts a PIN to your address. Enter it within 4 months.
- Add a bank account. Payments start at 100 USD and are sent between the 21st and 26th of the following month.

## Official pages
- https://support.google.com/adsense/answer/9724
- https://support.google.com/adsense/answer/7584263
- https://support.google.com/adsense/answer/1709858
- https://support.google.com/adsense/answer/1709871
- https://developers.google.com/ad-placement/docs/example
- https://developers.cloudflare.com/pages/get-started/direct-upload/
