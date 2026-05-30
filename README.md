# Wine Tasting Party App - Setup Guide

This takes about 15 minutes and requires a Google account. You do this once.
After that, the app lives at a permanent URL you can QR-code to any party.

---

## Part 1: Create a Firebase Project (the database)

1. Go to **https://console.firebase.google.com** and sign in with Google.

2. Click **"Add project"**.
   - Enter a project name: `wine-ranker` (or anything you like)
   - Disable Google Analytics (toggle it off — not needed)
   - Click **Create project** → wait for it to finish → click **Continue**

3. In the left sidebar, click **Build → Firestore Database**.
   - Click **Create database**
   - Choose **"Start in test mode"** → click **Next**
   - Pick any location (e.g. `us-east1`) → click **Enable**
   - Wait for it to provision.

4. Stay in Firestore. Click the **Rules** tab (top of the page).
   - Replace everything in the editor with:
     ```
     rules_version = '2';
     service cloud.firestore {
       match /databases/{database}/documents {
         match /{document=**} {
           allow read, write: if true;
         }
       }
     }
     ```
   - Click **Publish**.

5. In the left sidebar, click the **gear icon ⚙️ → Project settings**.
   - Scroll down to **"Your apps"**.
   - Click the **`</>`** (Web) icon.
   - App nickname: `wine-ranker` → click **Register app**.
   - You'll see a block of code like this:
     ```javascript
     const firebaseConfig = {
       apiKey: "AIza...",
       authDomain: "wine-ranker-xxxxx.firebaseapp.com",
       projectId: "wine-ranker-xxxxx",
       storageBucket: "wine-ranker-xxxxx.appspot.com",
       messagingSenderId: "123456789",
       appId: "1:123..."
     };
     ```
   - Copy all six values.

---

## Part 2: Paste Your Config

1. Open the file **`firebase-config.js`** in the `wine-ranker` folder (TextMate works great).
2. Replace each `PASTE_YOUR_..._HERE` placeholder with the matching value from step 5 above.
3. Save the file.

---

## Part 3: Deploy to Netlify (make it live on the internet)

1. Go to **https://app.netlify.com/drop** (no account needed).
2. Open Finder and navigate to your `wine-ranker` folder.
3. Drag the entire **`wine-ranker` folder** onto the Netlify drop zone in your browser.
4. Wait ~15 seconds. You'll get a URL like `https://shimmering-pie-a1b2c3.netlify.app`.
5. **Bookmark this URL** — it's your permanent app address.

---

## Part 4: Use the App

### As Host (you, the night of the party)

1. Open your bookmarked Netlify URL.
2. Click **"Create Party"** → name it (e.g. "Blind Tasting 2026") → click Create.
3. **Bookmark the new URL** — it has `?party=XXXXX&host=1` in it. This is your host link.
4. Add each wine: enter the true variety and true region → click **Add Wine**.
   - Wines are labeled Wine A, Wine B, etc. automatically.
5. Optionally add extra variety/region options to give guests more wrong answers to choose from.
6. Click **"Show Guest QR Code"** and display it on your phone or laptop so guests can scan.
7. When tasting is done, click **"Close Party & View Results"** to reveal the leaderboard and awards.

### As Guest (your friends)

1. Scan the QR code → enter your name → tap each wine and submit a score, variety guess, and region guess.
2. You can update scores any time before the host closes the party.
3. After the party is closed, the results screen appears automatically.

---

## Tips

- **Re-deploying**: If you ever update the app files, just drag the folder to Netlify Drop again. The URL stays the same if you drag to the same Netlify site (sign in to Netlify first so you can manage your site).
- **Multiple parties**: Each time you click "Create Party" a new party is created with a fresh code. Old parties stay in the database but don't interfere.
- **Lost your host link?** As long as you know the party code (the 6-character code in the URL), you can reconstruct it: `https://your-netlify-url.netlify.app?party=XXXXXX&host=1`
- **QR code generators**: If you want a nicer printed QR code, paste your guest URL into any free QR generator (qrcode-monkey.com, etc.) and print it.
