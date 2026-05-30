// ── Init ──────────────────────────────────────────────────────────────────────

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// ── State ─────────────────────────────────────────────────────────────────────

let partyId           = null;
let partyData         = null;
let guestName         = null;
let scoringWineId     = null;
let editingWineId     = null;
let resultsPreviewing = false;
let unsubParty        = null;
let unsubScores       = null;

// ── Utility ───────────────────────────────────────────────────────────────────

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  window.scrollTo(0, 0);
}

function setLoading(on) {
  document.getElementById('loading').classList.toggle('hidden', !on);
}

function scoreDocId(name, wineId) {
  const safe = encodeURIComponent(name).replace(/%/g, '_');
  return `${safe}__${wineId}`;
}

function wineLabel(index) {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return index < 26 ? `Wine ${letters[index]}` : `Wine ${index + 1}`;
}

function randomId() {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

// ── Bootstrap ─────────────────────────────────────────────────────────────────

window.addEventListener('load', async () => {
  // Enter-key shortcuts
  document.getElementById('party-name').addEventListener('keydown', e => {
    if (e.key === 'Enter') createParty();
  });
  document.getElementById('guest-name-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') submitGuestName();
  });
  document.getElementById('new-wine-region').addEventListener('keydown', e => {
    if (e.key === 'Enter') addWine();
  });
  document.getElementById('extra-variety').addEventListener('keydown', e => {
    if (e.key === 'Enter') addExtraVariety();
  });
  document.getElementById('extra-region').addEventListener('keydown', e => {
    if (e.key === 'Enter') addExtraRegion();
  });

  const params = new URLSearchParams(window.location.search);
  partyId      = params.get('party');
  const isHost = params.get('host') === '1';

  if (!partyId) { showScreen('screen-create'); return; }

  setLoading(true);
  try {
    const doc = await db.collection('parties').doc(partyId).get();
    if (!doc.exists) {
      alert('Party not found. Check your link.');
      showScreen('screen-create');
      return;
    }
    partyData = doc.data();
    isHost ? startHostDashboard() : startGuestFlow();
  } catch (e) {
    alert('Could not connect. Check your internet connection.');
    console.error(e);
  } finally {
    setLoading(false);
  }
});

// ── Create Party ──────────────────────────────────────────────────────────────

async function createParty() {
  const name = document.getElementById('party-name').value.trim();
  if (!name) { alert('Please enter a party name.'); return; }

  setLoading(true);
  try {
    partyId = randomId();
    await db.collection('parties').doc(partyId).set({
      name, status: 'open', wines: [], varieties: [], regions: [], wineCount: 0,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    window.location.href = buildUrl({ party: partyId, host: '1' });
  } catch (e) {
    alert('Error creating party. Try again.');
    console.error(e);
  } finally {
    setLoading(false);
  }
}

function buildUrl(params) {
  const base = window.location.href.split('?')[0];
  return `${base}?${new URLSearchParams(params).toString()}`;
}

// ── Host Dashboard ────────────────────────────────────────────────────────────

function startHostDashboard() {
  showScreen('screen-host');

  unsubParty = db.collection('parties').doc(partyId).onSnapshot(doc => {
    partyData = doc.data();
    renderHostWines();
    renderExtraOptions();
  });

  unsubScores = db.collection('parties').doc(partyId).collection('scores')
    .onSnapshot(snap => {
      const guests = new Set(snap.docs.map(d => d.data().guestName));
      const g = guests.size, s = snap.size;
      document.getElementById('host-score-count').textContent =
        `${g} guest${g !== 1 ? 's' : ''} · ${s} score${s !== 1 ? 's' : ''}`;
    });
}

function renderHostWines() {
  document.getElementById('host-party-name').textContent = partyData.name;
  const wines = partyData.wines || [];
  const el    = document.getElementById('wine-list');

  if (wines.length === 0) {
    el.innerHTML = '<p class="empty-msg">No wines added yet.</p>';
    return;
  }

  el.innerHTML = wines.map(w => `
    <div class="wine-item">
      <span class="wine-item-label">${w.label}</span>
      <span class="wine-item-info">${w.wineName ? w.wineName + ' — ' : ''}${w.trueVariety} · ${w.trueRegion}</span>
      <div class="wine-item-actions">
        <button class="btn-edit" onclick="editWine('${w.id}')">Edit</button>
        <button class="btn-remove" onclick="removeWine('${w.id}')">Remove</button>
      </div>
    </div>
  `).join('');
}

function renderExtraOptions() {
  const varieties = partyData.varieties || [];
  const regions   = partyData.regions   || [];

  document.getElementById('extra-varieties-list').innerHTML = varieties.map(v => `
    <span class="tag">${v}
      <span class="tag-remove" onclick="removeVariety('${v.replace(/'/g, "\\'")}')">×</span>
    </span>
  `).join('');

  document.getElementById('extra-regions-list').innerHTML = regions.map(r => `
    <span class="tag">${r}
      <span class="tag-remove" onclick="removeRegion('${r.replace(/'/g, "\\'")}')">×</span>
    </span>
  `).join('');
}

// ── Add / Edit / Remove Wine ──────────────────────────────────────────────────

async function addWine() {
  if (editingWineId) { await saveWineEdit(); return; }

  const name    = document.getElementById('new-wine-name').value.trim();
  const variety = document.getElementById('new-wine-variety').value.trim();
  const region  = document.getElementById('new-wine-region').value.trim();
  if (!variety || !region) { alert('Please enter both variety and region.'); return; }

  const count = partyData.wineCount ?? partyData.wines.length;
  const wine  = { id: Date.now().toString(), label: wineLabel(count), wineName: name, trueVariety: variety, trueRegion: region };

  const varieties = [...new Set([...(partyData.varieties || []), variety])];
  const regions   = [...new Set([...(partyData.regions   || []), region])];

  setLoading(true);
  try {
    await db.collection('parties').doc(partyId).update({
      wines: firebase.firestore.FieldValue.arrayUnion(wine),
      varieties, regions,
      wineCount: firebase.firestore.FieldValue.increment(1)
    });
    document.getElementById('new-wine-name').value    = '';
    document.getElementById('new-wine-variety').value = '';
    document.getElementById('new-wine-region').value  = '';
  } catch (e) {
    alert('Error adding wine.');
    console.error(e);
  } finally {
    setLoading(false);
  }
}

function editWine(wineId) {
  const wine = (partyData.wines || []).find(w => w.id === wineId);
  if (!wine) return;

  editingWineId = wineId;
  document.getElementById('new-wine-name').value    = wine.wineName || '';
  document.getElementById('new-wine-variety').value = wine.trueVariety;
  document.getElementById('new-wine-region').value  = wine.trueRegion;
  document.getElementById('add-wine-title').textContent = `Editing ${wine.label}`;
  document.getElementById('add-wine-btn').textContent   = 'Save Changes';
  document.getElementById('cancel-edit-btn').classList.remove('hidden');
  document.querySelector('.add-wine-form').scrollIntoView({ behavior: 'smooth' });
}

async function saveWineEdit() {
  const name    = document.getElementById('new-wine-name').value.trim();
  const variety = document.getElementById('new-wine-variety').value.trim();
  const region  = document.getElementById('new-wine-region').value.trim();
  if (!variety || !region) { alert('Please enter both variety and region.'); return; }

  const updatedWines = (partyData.wines || []).map(w =>
    w.id === editingWineId ? { ...w, wineName: name, trueVariety: variety, trueRegion: region } : w
  );

  setLoading(true);
  try {
    await db.collection('parties').doc(partyId).update({ wines: updatedWines });
    cancelEdit();
  } catch (e) {
    alert('Error saving changes.');
    console.error(e);
  } finally {
    setLoading(false);
  }
}

function cancelEdit() {
  editingWineId = null;
  document.getElementById('new-wine-name').value    = '';
  document.getElementById('new-wine-variety').value = '';
  document.getElementById('new-wine-region').value  = '';
  document.getElementById('add-wine-title').textContent = 'Add a Wine';
  document.getElementById('add-wine-btn').textContent   = 'Add Wine';
  document.getElementById('cancel-edit-btn').classList.add('hidden');
}

async function removeWine(wineId) {
  const wine = (partyData.wines || []).find(w => w.id === wineId);
  if (!wine) return;
  if (!confirm(`Remove ${wine.label} (${wine.trueVariety})?`)) return;
  if (editingWineId === wineId) cancelEdit();

  setLoading(true);
  try {
    await db.collection('parties').doc(partyId).update({
      wines: firebase.firestore.FieldValue.arrayRemove(wine)
    });
  } catch (e) {
    alert('Error removing wine.');
    console.error(e);
  } finally {
    setLoading(false);
  }
}

async function addExtraVariety() {
  const val = document.getElementById('extra-variety').value.trim();
  if (!val) return;
  const varieties = [...new Set([...(partyData.varieties || []), val])];
  await db.collection('parties').doc(partyId).update({ varieties });
  document.getElementById('extra-variety').value = '';
}

async function removeVariety(val) {
  const varieties = (partyData.varieties || []).filter(v => v !== val);
  await db.collection('parties').doc(partyId).update({ varieties });
}

async function addExtraRegion() {
  const val = document.getElementById('extra-region').value.trim();
  if (!val) return;
  const regions = [...new Set([...(partyData.regions || []), val])];
  await db.collection('parties').doc(partyId).update({ regions });
  document.getElementById('extra-region').value = '';
}

async function removeRegion(val) {
  const regions = (partyData.regions || []).filter(r => r !== val);
  await db.collection('parties').doc(partyId).update({ regions });
}

// ── QR Code ───────────────────────────────────────────────────────────────────

function showQR() {
  const guestUrl = buildUrl({ party: partyId });
  document.getElementById('guest-url-display').textContent = guestUrl;
  const container = document.getElementById('qr-code');
  container.innerHTML = '';
  new QRCode(container, { text: guestUrl, width: 220, height: 220, correctLevel: QRCode.CorrectLevel.M });
  document.getElementById('modal-qr').classList.remove('hidden');
}

function hideQR() {
  document.getElementById('modal-qr').classList.add('hidden');
}

// ── Close / Preview Results ───────────────────────────────────────────────────

async function closeParty() {
  if (!confirm('Close the party? Guests will no longer be able to submit scores.')) return;

  setLoading(true);
  try {
    await db.collection('parties').doc(partyId).update({ status: 'closed' });
    if (unsubParty)  { unsubParty();  unsubParty  = null; }
    if (unsubScores) { unsubScores(); unsubScores = null; }
    resultsPreviewing = false;
    await showResults();
  } catch (e) {
    alert('Error closing party.');
    console.error(e);
  } finally {
    setLoading(false);
  }
}

async function previewResults() {
  resultsPreviewing = true;
  await showResults();
}

function backToDashboard() {
  resultsPreviewing = false;
  showScreen('screen-host');
}

function printResults() {
  window.print();
}

// ── Guest Flow ────────────────────────────────────────────────────────────────

function startGuestFlow() {
  if (partyData.status === 'closed') { showResults(); return; }

  const saved = localStorage.getItem(`wine_guest_${partyId}`);
  if (saved) {
    guestName = saved;
    loadGuestWineList();
    return;
  }

  document.getElementById('guest-party-title').textContent = partyData.name;
  showScreen('screen-guest-name');
}

async function submitGuestName() {
  const name = document.getElementById('guest-name-input').value.trim();
  if (!name) { alert('Please enter your name.'); return; }

  setLoading(true);
  try {
    // Warn if name already has scores (possible duplicate)
    const existing = await db.collection('parties').doc(partyId)
      .collection('scores').where('guestName', '==', name).limit(1).get();

    if (!existing.empty) {
      const ok = confirm(
        `"${name}" has already submitted scores.\n\nAre you returning to update your own scores? Click OK to continue as ${name}, or Cancel to use a different name.`
      );
      if (!ok) { setLoading(false); return; }
    }

    guestName = name;
    localStorage.setItem(`wine_guest_${partyId}`, name);
    await loadGuestWineList();
  } catch (e) {
    alert('Error. Try again.');
    console.error(e);
  } finally {
    setLoading(false);
  }
}

async function loadGuestWineList() {
  setLoading(true);
  try {
    const doc = await db.collection('parties').doc(partyId).get();
    partyData = doc.data();

    if (partyData.status === 'closed') { await showResults(); return; }

    const scoresSnap = await db.collection('parties').doc(partyId)
      .collection('scores').where('guestName', '==', guestName).get();

    const scoreMap = {};
    scoresSnap.docs.forEach(d => { const x = d.data(); scoreMap[x.wineId] = x; });

    document.getElementById('guest-greeting').textContent = `Hi, ${guestName}! 🍷`;

    const wines = partyData.wines || [];
    const list  = document.getElementById('guest-wine-list');

    if (wines.length === 0) {
      list.innerHTML = '<p class="empty-msg">The host hasn\'t added any wines yet. Check back soon!</p>';
    } else {
      const allScored = wines.every(w => scoreMap[w.id]);

      list.innerHTML = wines.map(w => {
        const prev = scoreMap[w.id];
        return `
          <div class="wine-card ${prev ? 'scored' : ''}" onclick="openScoreScreen('${w.id}')">
            <div>
              <div class="wine-card-label">${w.label}</div>
              ${prev
                ? `<span class="badge done">✓ Scored</span>
                   <div class="prev-score-detail">${prev.score} pts · ${prev.guessedVariety} · ${prev.guessedRegion}</div>`
                : `<span class="badge">Tap to score</span>`
              }
            </div>
            <span class="wine-card-arrow">›</span>
          </div>
        `;
      }).join('');

      if (allScored) {
        list.innerHTML += `
          <div class="all-done-banner">
            <div class="all-done-emoji">🎉</div>
            <div class="all-done-text">
              <strong>You're all done!</strong><br>
              Hang tight for the host to reveal results.
            </div>
          </div>
        `;
      }
    }

    showScreen('screen-guest-wines');
  } catch (e) {
    alert('Error loading wines. Try refreshing.');
    console.error(e);
  } finally {
    setLoading(false);
  }
}

// ── Scoring ───────────────────────────────────────────────────────────────────

async function openScoreScreen(wineId) {
  scoringWineId = wineId;
  const wine = (partyData.wines || []).find(w => w.id === wineId);
  document.getElementById('score-wine-label').textContent = wine.label;

  const varieties = [...(partyData.varieties || [])].sort((a, b) => a.localeCompare(b));
  const regions   = [...(partyData.regions   || [])].sort((a, b) => a.localeCompare(b));

  document.getElementById('variety-select').innerHTML =
    '<option value="">Select a variety…</option>' +
    varieties.map(v => `<option value="${v}">${v}</option>`).join('');

  document.getElementById('region-select').innerHTML =
    '<option value="">Select a region…</option>' +
    regions.map(r => `<option value="${r}">${r}</option>`).join('');

  setLoading(true);
  try {
    const docId    = scoreDocId(guestName, wineId);
    const existing = await db.collection('parties').doc(partyId).collection('scores').doc(docId).get();

    if (existing.exists) {
      const d = existing.data();
      document.getElementById('score-slider').value         = d.score;
      document.getElementById('score-display').textContent  = d.score;
      document.getElementById('variety-select').value       = d.guessedVariety;
      document.getElementById('region-select').value        = d.guessedRegion;
    } else {
      document.getElementById('score-slider').value         = 5;
      document.getElementById('score-display').textContent  = '5';
    }
  } finally {
    setLoading(false);
  }

  showScreen('screen-score');
}

function updateScoreDisplay(val) {
  document.getElementById('score-display').textContent = val;
}

async function submitScore() {
  const score   = parseFloat(document.getElementById('score-slider').value);
  const variety = document.getElementById('variety-select').value;
  const region  = document.getElementById('region-select').value;
  if (!variety) { alert('Please select a variety.'); return; }
  if (!region)  { alert('Please select a region.'); return; }

  const docId = scoreDocId(guestName, scoringWineId);
  setLoading(true);
  try {
    await db.collection('parties').doc(partyId).collection('scores').doc(docId).set({
      guestName, wineId: scoringWineId, score, guessedVariety: variety, guessedRegion: region,
      submittedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    await loadGuestWineList();
  } catch (e) {
    alert('Error submitting score. Try again.');
    console.error(e);
  } finally {
    setLoading(false);
  }
}

function backToWineList() {
  loadGuestWineList();
}

// ── Results ───────────────────────────────────────────────────────────────────

async function showResults() {
  setLoading(true);
  try {
    const partyDoc   = await db.collection('parties').doc(partyId).get();
    const party      = partyDoc.data();
    const scoresSnap = await db.collection('parties').doc(partyId).collection('scores').get();
    const scores     = scoresSnap.docs.map(d => d.data());

    document.getElementById('results-party-name').textContent = party.name;
    document.getElementById('btn-back-dashboard').classList.toggle('hidden', !resultsPreviewing);

    const { leaderboard, awards } = calculateResults(party.wines || [], scores);
    renderAwards(awards);
    renderLeaderboard(leaderboard);
    renderWineBreakdown(party.wines || [], scores);

    showScreen('screen-results');
  } catch (e) {
    alert('Error loading results.');
    console.error(e);
  } finally {
    setLoading(false);
  }
}

function getTimestamp(score) {
  const ts = score.submittedAt;
  if (!ts) return 0;
  return typeof ts.toMillis === 'function' ? ts.toMillis() : 0;
}

function calculateResults(wines, scores) {
  const guestMap = {};

  scores.forEach(s => {
    if (!guestMap[s.guestName]) {
      guestMap[s.guestName] = { name: s.guestName, scores: [], correctVariety: 0, correctRegion: 0, totalScore: 0 };
    }
    const g    = guestMap[s.guestName];
    const wine = wines.find(w => w.id === s.wineId);
    g.scores.push(s);
    g.totalScore += s.score;
    if (wine) {
      if (s.guessedVariety.toLowerCase() === wine.trueVariety.toLowerCase()) g.correctVariety++;
      if (s.guessedRegion.toLowerCase()  === wine.trueRegion.toLowerCase())  g.correctRegion++;
    }
  });

  const guests = Object.values(guestMap).map(g => ({
    ...g,
    totalCorrect: g.correctVariety + g.correctRegion,
    avgScore: g.scores.length ? +(g.totalScore / g.scores.length).toFixed(2) : 0
  }));

  const leaderboard = [...guests].sort((a, b) =>
    b.totalCorrect - a.totalCorrect || b.avgScore - a.avgScore
  );

  const awards = [];
  if (guests.length === 0) return { leaderboard, awards };

  const avg = arr => arr.reduce((s, x) => s + x.score, 0) / arr.length;

  const best = (fn, emoji, title, desc) => {
    const max = Math.max(...guests.map(fn));
    awards.push({ emoji, title, desc, winners: guests.filter(g => fn(g) === max).map(g => g.name) });
  };

  const worst = (fn, emoji, title, desc) => {
    const min = Math.min(...guests.map(fn));
    awards.push({ emoji, title, desc, winners: guests.filter(g => fn(g) === min).map(g => g.name) });
  };

  best(g => g.totalCorrect,   '🏆', 'Sommelier Supreme', 'Most correct guesses overall');
  best(g => g.correctVariety, '🍇', 'Variety Victor',    'Most correct variety guesses');
  worst(g => g.correctVariety,'🫤', 'Notes of Grapes',   'Least correct variety guesses');
  best(g => g.correctRegion,  '🗺️',  'Region Ranger',     'Most correct region guesses');
  worst(g => g.correctRegion, '🏠', 'Homebody',          'Least correct region guesses');
  best(g => g.avgScore,       '✨', 'The Optimist',      'Gave the highest average score');
  worst(g => g.avgScore,      '🧐', 'The Critic',        'Gave the lowest average score');

  // Requires ≥4 wines scored so first 3 and last 3 are meaningfully distinct
  const heartEligible = guests.filter(g => g.scores.length >= 4);
  if (heartEligible.length > 0) {
    const growth = g => {
      const sorted = [...g.scores].sort((a, b) => getTimestamp(a) - getTimestamp(b));
      return avg(sorted.slice(-3)) - avg(sorted.slice(0, 3));
    };
    const maxGrowth = Math.max(...heartEligible.map(growth));
    awards.push({
      emoji: '❤️‍🔥',
      title: 'Wine Makes the Heart Grow Fonder',
      desc:  'Biggest average score increase from first to last 3 wines',
      winners: heartEligible.filter(g => Math.abs(growth(g) - maxGrowth) < 0.01).map(g => g.name)
    });
  }

  return { leaderboard, awards };
}

function renderAwards(awards) {
  const el = document.getElementById('awards-section');
  if (awards.length === 0) {
    el.innerHTML = '<h2>Awards</h2><p class="empty-msg">No scores submitted yet.</p>';
    return;
  }
  el.innerHTML = '<h2>Awards</h2>' + awards.map(a => `
    <div class="award-card">
      <div class="award-emoji">${a.emoji}</div>
      <div class="award-info">
        <span class="award-title">${a.title}</span>
        <span class="award-desc">${a.desc}</span>
        <span class="award-winners">${a.winners.join(', ')}</span>
      </div>
    </div>
  `).join('');
}

function renderLeaderboard(leaderboard) {
  const el = document.getElementById('leaderboard-section');
  if (leaderboard.length === 0) { el.innerHTML = ''; return; }
  el.innerHTML = `
    <h2>Leaderboard</h2>
    <table>
      <thead><tr><th>#</th><th>Guest</th><th>Correct</th><th>Avg Score</th></tr></thead>
      <tbody>
        ${leaderboard.map((g, i) => `
          <tr>
            <td class="rank-num">${i + 1}</td>
            <td>${g.name}</td>
            <td>${g.totalCorrect}</td>
            <td>${g.avgScore.toFixed(1)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function renderWineBreakdown(wines, scores) {
  const el = document.getElementById('wine-breakdown-section');
  if (wines.length === 0) { el.innerHTML = ''; return; }
  el.innerHTML = '<h2>Wine Breakdown</h2>' + wines.map(wine => {
    const ws  = scores.filter(s => s.wineId === wine.id);
    const avg = ws.length ? (ws.reduce((s, x) => s + x.score, 0) / ws.length).toFixed(1) : '—';
    const cv  = ws.filter(s => s.guessedVariety.toLowerCase() === wine.trueVariety.toLowerCase()).length;
    const cr  = ws.filter(s => s.guessedRegion.toLowerCase()  === wine.trueRegion.toLowerCase()).length;
    return `
      <div class="breakdown-card">
        <div class="breakdown-header">
          <span class="breakdown-label">${wine.label}${wine.wineName ? ' — ' + wine.wineName : ''}</span>
          <span class="breakdown-answer">${wine.trueVariety} · ${wine.trueRegion}</span>
        </div>
        <div class="breakdown-stats">
          <span class="stat-chip">Avg score: ${avg}</span>
          <span class="stat-chip">Variety: ${cv}/${ws.length} correct</span>
          <span class="stat-chip">Region: ${cr}/${ws.length} correct</span>
        </div>
      </div>
    `;
  }).join('');
}
