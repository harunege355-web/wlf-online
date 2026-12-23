let ws = null;
let teamsCache = [];
let selectedMode = 'CAREER';
let myClientId = '';
let myTeamId = '';
let currentRoom = null;
let activeTab = 'tactics';

let localMatch = null;
let simTimer = null;
let simSpeed = 1;
let isRunning = false;
let morale = 75;
let subsLeft = 5;
let shoutBoost = { attack: 1.0, concede: 1.0 };
let pressAskedForWeek = 0;
let halftimeDoneForMatch = '';
let soundEnabled = true;
let crowdEnabled = true;
let redCardsInMatch = 0;
let draftTimerInterval = null;
let draftXIIds = [];
let selectedSwapPlayerId = null;

const FORMATION_ROWS = {
  '4-3-3': [3, 3, 4, 1],
  '4-2-3-1': [1, 3, 2, 4, 1],
  '3-5-2': [2, 5, 3, 1]
};

const CHANTS = [
  'Oley! Oley! Tribünler ayakta!',
  'Şampiyon sesleri stadyumu inletiyor!',
  'Her topa baskı — bu statta nefes alınmaz!',
  'Kale arkası meşaleleri yaktı, atmosfer 100+ dB!'
];

const PRESS_QUESTIONS = [
  {
    q: 'Yorumcu: "Taraftar senden bu hafta agresif bir futbol bekliyor, planın ne?"',
    opts: [
      { label: 'Hücumla ezeceğiz! (Morale +8, Hücum +)', morale: 8, atk: 1.14, def: 1.10 },
      { label: 'Dengeli kalıp hata yapmayalım. (Morale +4)', morale: 4, atk: 1.0, def: 1.0 }
    ]
  },
  {
    q: 'Yorumcu: "Rakip formda görünüyor, kadroda baskı hisseden var mı?"',
    opts: [
      { label: 'Bizim takım büyük maçların takımı. (Morale +6)', morale: 6, atk: 1.06, def: 0.96 },
      { label: 'Savunma disiplinini önceleyeceğiz. (Defans +)', morale: 3, atk: 0.92, def: 0.86 }
    ]
  }
];

const lobbyModal = document.getElementById('lobbyModal');
const modeCareerBtn = document.getElementById('modeCareerBtn');
const modeDraftBtn = document.getElementById('modeDraftBtn');
const connStatus = document.getElementById('connStatus');
const joinBtn = document.getElementById('joinBtn');
const teamSelect = document.getElementById('teamSelect');
const roomCodeInput = document.getElementById('roomCodeInput');
const playerNameInput = document.getElementById('playerNameInput');
const playPauseBtn = document.getElementById('playPauseBtn');
const speedBtn = document.getElementById('speedBtn');
const instantSimBtn = document.getElementById('instantSimBtn');
const pressModal = document.getElementById('pressModal');
const pressBtn = document.getElementById('pressBtn');
const closePressBtn = document.getElementById('closePressBtn');
const halftimeModal = document.getElementById('halftimeModal');
const soundToggleBtn = document.getElementById('soundToggleBtn');
const crowdToggleBtn = document.getElementById('crowdToggleBtn');
const topActionBtn = document.getElementById('topActionBtn');

function wsUrl() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}`;
}

function playGoalChime(isConceded) {
  if (!soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isConceded ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isConceded ? 260 : 520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(isConceded ? 140 : 780, ctx.currentTime + 0.32);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch {}
}

function playCrowdRoar(intensity = 1.0) {
  if (!soundEnabled || !crowdEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const bufferSize = ctx.sampleRate * 0.9;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 650;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = Math.min(0.12, 0.05 * intensity);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  } catch {}
}

function pulseStadium(text, roar = true) {
  const box = document.getElementById('stadiumBox');
  const ticker = document.getElementById('chantTicker');
  const badge = document.getElementById('atmosphereBadge');
  if (ticker) ticker.textContent = text;
  const db = roar ? 96 + Math.floor(Math.random() * 12) : 84 + Math.floor(Math.random() * 8);
  if (badge) badge.textContent = `Tribün: ${roar ? 'Patlıyor' : 'Coşkulu'} · Desibel ${db} dB`;
  if (box && crowdEnabled) {
    box.classList.add('hype');
    setTimeout(() => box.classList.remove('hype'), 1400);
  }
  if (roar) playCrowdRoar(1.2);
}

soundToggleBtn.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  soundToggleBtn.textContent = soundEnabled ? 'Ses: Açık' : 'Ses: Kapalı';
});

crowdToggleBtn.addEventListener('click', () => {
  crowdEnabled = !crowdEnabled;
  crowdToggleBtn.textContent = crowdEnabled ? 'Tribün: Açık' : 'Tribün: Kapalı';
  document.getElementById('stadiumBox')?.classList.toggle('crowd-off', !crowdEnabled);
});

document.getElementById('chantBtn').addEventListener('click', () => {
  const line = CHANTS[Math.floor(Math.random() * CHANTS.length)];
  pulseStadium(`📣 ${line}`, true);
});

function showGoalToast(payload) {
  const stack = document.getElementById('toastStack');
  const el = document.createElement('div');
  el.className = `toast-item ${payload.isDerby ? 'derby' : ''}`;
  const prefix = payload.isDerby ? 'DERBİ GOLÜ!' : 'İLK 5 GOL!';
  el.innerHTML = `<strong>${prefix} (H${payload.week} · ${payload.minute}')</strong><br/>${payload.scorer} — ${payload.matchLabel}`;
  stack.prepend(el);
  setTimeout(() => el.remove(), 4800);
}

function showGoalAnimation(isConceded, scorer, minute) {
  const banner = document.getElementById('goalBanner');
  const title = document.getElementById('goalBannerTitle');
  const sub = document.getElementById('goalBannerSub');
  banner.classList.toggle('conceded', isConceded);
  title.textContent = isConceded ? 'GOL YEDİK!' : 'GOOOOOL!';
  sub.textContent = `${scorer} · ${minute}'`;
  banner.classList.remove('hidden');
  playGoalChime(isConceded);
  pulseStadium(isConceded ? `Rakip tribün coştu! ${scorer} (${minute}')` : `GOOOOL! ${scorer} stadyumu yıktı (${minute}')!`, true);
  setTimeout(() => banner.classList.add('hidden'), 2200);
}

function applyTeamLogo(imgEl, teamId) {
  if (!imgEl || !teamId) return;
  imgEl.src = `/assets/${teamId}.png`;
  imgEl.onload = () => imgEl.classList.remove('hidden');
  imgEl.onerror = () => imgEl.classList.add('hidden');
}

function switchTab(tabName) {
  activeTab = tabName;
  document.querySelectorAll('.nav-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `tab-${tabName}`));
  topActionBtn.textContent = tabName === 'match' ? '← Taktik / İlk 11' : 'Maça Geç →';
}

document.querySelectorAll('.nav-tab').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

topActionBtn.addEventListener('click', () => {
  if (activeTab === 'match') {
    switchTab('tactics');
  } else {
    switchTab('match');
    pulseStadium('Takımlar tünelde — taraftar marşları yükseliyor!', true);
    if (localMatch && !localMatch.played && pressAskedForWeek !== localMatch.weekNum) {
      pressAskedForWeek = localMatch.weekNum;
      openPressModal();
    }
  }
});

document.getElementById('goMatchFromTacticsBtn').addEventListener('click', () => {
  switchTab('match');
  pulseStadium('Takımlar tünelde — taraftar marşları yükseliyor!', true);
  if (localMatch && !localMatch.played && pressAskedForWeek !== localMatch.weekNum) {
    pressAskedForWeek = localMatch.weekNum;
    openPressModal();
  }
});

function setMode(mode) {
  selectedMode = mode;
  modeCareerBtn.classList.toggle('active', mode === 'CAREER');
  modeDraftBtn.classList.toggle('active', mode === 'DRAFT');
}

modeCareerBtn.addEventListener('click', () => setMode('CAREER'));
modeDraftBtn.addEventListener('click', () => setMode('DRAFT'));

function populateTeams(teams, lockedTeams = {}) {
  const cur = teamSelect.value;
  teamSelect.innerHTML = '<option value="">Takım seçin...</option>';
  for (const t of teams) {
    const owner = lockedTeams[t.id];
    const locked = owner && owner !== myClientId;
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.disabled = Boolean(locked);
    opt.textContent = `${t.name} (OVR ${t.power})${locked ? ' — KİLİTLİ' : ''}`;
    teamSelect.appendChild(opt);
  }
  if (cur && !lockedTeams[cur]) teamSelect.value = cur;
}

function getMyWeekMatch(room) {
  const weekNum = Math.min(34, room.currentWeek);
  const weekObj = room.schedule[weekNum - 1];
  if (!weekObj) return { weekNum, match: null, alreadyPlayed: false };
  const tpl = weekObj.matches.find((m) => m.homeId === myTeamId || m.awayId === myTeamId);
  if (!tpl) return { weekNum, match: null, alreadyPlayed: false };
  const prog = (room.weekProgress && room.weekProgress[weekNum] && room.weekProgress[weekNum][tpl.id]) || null;
  return { weekNum, match: prog || tpl, alreadyPlayed: Boolean(prog && prog.played) };
}

function renderPitchBoard(xiPlayers, formation) {
  const board = document.getElementById('pitchBoard');
  const counts = FORMATION_ROWS[formation] || FORMATION_ROWS['4-3-3'];
  let offset = 0;
  const rowsHtml = counts.map((cnt) => {
    const slice = xiPlayers.slice(offset, offset + cnt);
    offset += cnt;
    const nodes = slice.map((p) => {
      const sel = selectedSwapPlayerId === p.id ? 'selected' : '';
      const tag = p.injuredWeeks ? 'SAK' : p.bannedWeeks ? 'CEZ' : p.pos;
      return `
        <div class="player-node ${sel}" onclick="selectForSwap('${p.id}')">
          <div class="p-ovr">${tag} · ${p.ovr}</div>
          <div class="p-name">${p.name}</div>
        </div>`;
    }).join('');
    return `<div class="pitch-row">${nodes}</div>`;
  });
  board.innerHTML = rowsHtml.join('');
}

function renderTacticsScreen(room) {
  const squad = room.squads[myTeamId] || [];
  const tac = room.tactics?.[myTeamId] || {
    formation: '4-3-3',
    mentality: 'BALANCED',
    press: 'MID',
    tempo: 'NORMAL',
    startingXIIds: squad.slice(0, 11).map((p) => p.id)
  };
  if (!draftXIIds.length) draftXIIds = [...tac.startingXIIds];

  document.getElementById('formationSelect').value = tac.formation;
  document.getElementById('tacticMentalitySelect').value = tac.mentality;
  document.getElementById('pressSelect').value = tac.press;
  document.getElementById('tempoSelect').value = tac.tempo;

  const xiSet = new Set(draftXIIds);
  const xi = squad.filter((p) => xiSet.has(p.id));
  const bench = squad.filter((p) => !xiSet.has(p.id));
  const avgOvr = xi.length ? (xi.reduce((s, p) => s + p.ovr, 0) / xi.length).toFixed(1) : '-';

  document.getElementById('xiSummary').textContent = `İlk 11: ${xi.length}/11 · XI OVR Ort: ${avgOvr}`;
  const selObj = squad.find((p) => p.id === selectedSwapPlayerId);
  document.getElementById('swapSelectionBadge').textContent = selObj ? `Seçili: ${selObj.name}` : 'Seçili: Yok';

  renderPitchBoard(xi, document.getElementById('formationSelect').value);

  document.getElementById('benchList').innerHTML = bench
    .map((p) => {
      const disabled = (p.injuredWeeks || 0) > 0 || (p.bannedWeeks || 0) > 0;
      const sel = selectedSwapPlayerId === p.id ? 'selected' : '';
      return `<div class="squad-row ${sel}">
        <span><strong>${p.name}</strong> <span class="muted">(${p.pos} · ${p.ovr})</span></span>
        <button class="btn btn-accent" ${disabled ? 'disabled' : ''} onclick="selectForSwap('${p.id}')">${selectedSwapPlayerId === p.id ? 'Seçildi' : 'Değiş / Al'}</button>
      </div>`;
    })
    .join('');
}

function selectForSwap(playerId) {
  if (!currentRoom) return;
  if (!selectedSwapPlayerId) {
    selectedSwapPlayerId = playerId;
    renderTacticsScreen(currentRoom);
    return;
  }
  if (selectedSwapPlayerId === playerId) {
    selectedSwapPlayerId = null;
    renderTacticsScreen(currentRoom);
    return;
  }
  const aIdx = draftXIIds.indexOf(selectedSwapPlayerId);
  const bIdx = draftXIIds.indexOf(playerId);

  if (aIdx !== -1 && bIdx !== -1) {
    [draftXIIds[aIdx], draftXIIds[bIdx]] = [draftXIIds[bIdx], draftXIIds[aIdx]];
  } else if (aIdx !== -1 && bIdx === -1) {
    draftXIIds[aIdx] = playerId;
  } else if (aIdx === -1 && bIdx !== -1) {
    draftXIIds[bIdx] = selectedSwapPlayerId;
  }
  selectedSwapPlayerId = null;
  renderTacticsScreen(currentRoom);
}
window.selectForSwap = selectForSwap;

document.getElementById('formationSelect').addEventListener('change', () => {
  if (currentRoom) renderTacticsScreen(currentRoom);
});

document.getElementById('autoPickBtn').addEventListener('click', () => {
  if (!currentRoom) return;
  const squad = [...(currentRoom.squads[myTeamId] || [])]
    .filter((p) => (p.injuredWeeks || 0) === 0 && (p.bannedWeeks || 0) === 0)
    .sort((a, b) => b.ovr - a.ovr);
  draftXIIds = squad.slice(0, 11).map((p) => p.id);
  selectedSwapPlayerId = null;
  renderTacticsScreen(currentRoom);
});

document.getElementById('saveTacticsBtn').addEventListener('click', () => {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const payload = {
    formation: document.getElementById('formationSelect').value,
    mentality: document.getElementById('tacticMentalitySelect').value,
    press: document.getElementById('pressSelect').value,
    tempo: document.getElementById('tempoSelect').value,
    startingXIIds: draftXIIds.slice(0, 11)
  };
  ws.send(JSON.stringify({ type: 'save_tactics', tactics: payload }));
});

function pickScorer(squad, xiSet) {
  const xi = squad.filter((p) => xiSet.has(p.id) && p.pos !== 'KL' && (p.injuredWeeks || 0) === 0 && (p.bannedWeeks || 0) === 0);
  const pool = xi.length ? xi : squad.filter((p) => p.pos !== 'KL');
  const fallback = pool.length ? pool : squad;
  const weighted = [];
  for (const p of fallback) {
    const w = (p.pos === 'FV' ? 6 : p.pos === 'OS' ? 3 : 1) * Math.max(1, (p.ovr || 75) - 65);
    for (let i = 0; i < Math.min(25, Math.round(w / 10)); i++) weighted.push(p);
  }
  const picked = weighted[Math.floor(Math.random() * weighted.length)] || fallback[0];
  if (picked) picked.rating = Math.min(9.9, Number(((picked.rating ?? 6.5) + 0.6).toFixed(1)));
  return picked;
}

function mentalityMod(m) {
  if (m === 'OFFENSIVE') return { attack: 1.32, concede: 1.28 };
  if (m === 'DEFENSIVE') return { attack: 0.75, concede: 0.72 };
  return { attack: 1.0, concede: 1.0 };
}

function formationMod(form) {
  if (form === '4-3-3') return { attack: 1.1, concede: 1.04 };
  if (form === '3-5-2') return { attack: 1.14, concede: 1.12 };
  return { attack: 1.03, concede: 0.98 };
}

function pressTempoMod(press, tempo) {
  const pMod = press === 'HIGH' ? { atk: 1.1, def: 1.12, stam: 1.35 } : press === 'LOW' ? { atk: 0.93, def: 0.89, stam: 0.78 } : { atk: 1.0, def: 1.0, stam: 1.0 };
  const tMod = tempo === 'FAST' ? { atk: 1.12, def: 1.1, stam: 1.3 } : tempo === 'SLOW' ? { atk: 0.92, def: 0.88, stam: 0.74 } : { atk: 1.0, def: 1.0, stam: 1.0 };
  return { atk: pMod.atk * tMod.atk, def: pMod.def * tMod.def, stam: pMod.stam * tMod.stam };
}

function openHalftimeModal() {
  stopLocalTimer();
  const isHome = localMatch.homeId === myTeamId;
  const myG = isHome ? localMatch.homeScore : localMatch.awayScore;
  const oppG = isHome ? localMatch.awayScore : localMatch.homeScore;
  document.getElementById('halftimeTitle').textContent =
    myG > oppG ? `${myG}-${oppG} öndeyiz — devre arası konuşması:` : myG < oppG ? `${myG}-${oppG} gerideyiz — devre arası konuşması:` : `${myG}-${oppG} eşitlik — devre arası konuşması:`;

  const opts = [
    { label: 'Bunu elimizden kaçırmayın! (Morale +7, Hücum +)', m: 7, atk: 1.14, def: 1.08 },
    { label: 'Daha fazla çaba gösterin! (Morale +5, Pres +)', m: 5, atk: 1.1, def: 1.1 },
    { label: 'Baskıyı unutun, kendi oyununuza bakın. (Morale +6, Defans +)', m: 6, atk: 0.96, def: 0.86 }
  ];
  const box = document.getElementById('halftimeOptions');
  box.innerHTML = '';
  opts.forEach((o) => {
    const b = document.createElement('button');
    b.className = 'btn btn-accent';
    b.textContent = o.label;
    b.onclick = () => {
      morale = Math.min(100, morale + o.m);
      shoutBoost = { attack: o.atk, concede: o.def };
      localMatch.events.unshift({ minute: 45, type: 'HT', text: `45' Devre arası: ${o.label.split(' (')[0]}` });
      halftimeModal.classList.add('hidden');
      renderMyMatchUI();
      startLocalTimer();
    };
    box.appendChild(b);
  });
  halftimeModal.classList.remove('hidden');
}

function stepLocalMatch() {
  if (!localMatch || localMatch.played || !currentRoom) return;
  const homeSquad = currentRoom.squads[localMatch.homeId] || [];
  const awaySquad = currentRoom.squads[localMatch.awayId] || [];
  const homeTac = currentRoom.tactics?.[localMatch.homeId] || { formation: '4-3-3', mentality: 'BALANCED', press: 'MID', tempo: 'NORMAL' };
  const awayTac = currentRoom.tactics?.[localMatch.awayId] || { formation: '4-3-3', mentality: 'BALANCED', press: 'MID', tempo: 'NORMAL' };

  localMatch.minute = Math.min(90, (localMatch.minute || 0) + 2);
  if (localMatch.minute === 46 && halftimeDoneForMatch !== `${localMatch.weekNum}_${localMatch.id}`) {
    halftimeDoneForMatch = `${localMatch.weekNum}_${localMatch.id}`;
    openHalftimeModal();
    return;
  }

  if (localMatch.minute % 14 === 0 && crowdEnabled) {
    pulseStadium(`📣 ${CHANTS[(localMatch.minute / 14) % CHANTS.length]}`, false);
  }

  const isHomeMine = localMatch.homeId === myTeamId;
  const hEff = (currentRoom.effectivePowers?.[localMatch.homeId] || 78) + 2.2;
  const aEff = currentRoom.effectivePowers?.[localMatch.awayId] || 78;

  const hM = mentalityMod(homeTac.mentality);
  const aM = mentalityMod(awayTac.mentality);
  const hF = formationMod(homeTac.formation);
  const aF = formationMod(awayTac.formation);
  const hPT = pressTempoMod(homeTac.press, homeTac.tempo);
  const aPT = pressTempoMod(awayTac.press, awayTac.tempo);

  const mySquad = currentRoom.squads[myTeamId] || [];
  const myPT = isHomeMine ? hPT : aPT;
  for (const p of mySquad.slice(0, 11)) {
    p.stamina = Math.max(25, (p.stamina ?? 100) - 1.15 * myPT.stam);
  }

  const redPenalty = Math.max(0.65, 1 - redCardsInMatch * 0.18);
  const hMult = hM.attack * hF.attack * hPT.atk * (isHomeMine ? shoutBoost.attack * redPenalty * (0.85 + morale / 350) : 1);
  const aMult = aM.attack * aF.attack * aPT.atk * (!isHomeMine ? shoutBoost.attack * redPenalty * (0.85 + morale / 350) : 1);
  const diffFactor = Math.exp((hEff - aEff) / 14);

  const hXi = new Set(homeTac.startingXIIds || homeSquad.slice(0, 11).map((p) => p.id));
  const aXi = new Set(awayTac.startingXIIds || awaySquad.slice(0, 11).map((p) => p.id));

  if (Math.random() < 0.12 * hMult * Math.min(1.85, Math.max(0.55, diffFactor))) {
    localMatch.homeShots += 1;
    localMatch.homeXg = Number((localMatch.homeXg + 0.08 + Math.random() * 0.25).toFixed(2));
    if (Math.random() < 0.31 * Math.min(1.4, Math.max(0.7, diffFactor))) {
      const scorer = pickScorer(homeSquad, hXi);
      localMatch.homeScore += 1;
      localMatch.events.unshift({
        minute: localMatch.minute,
        type: 'GOAL',
        player: scorer?.name || 'Oyuncu',
        text: `${localMatch.minute}' GOL! ${scorer?.name || 'Oyuncu'} (${localMatch.homeId})`
      });
      showGoalAnimation(!isHomeMine, scorer?.name || 'Oyuncu', localMatch.minute);
    }
  }

  if (Math.random() < 0.11 * aMult * Math.min(1.85, Math.max(0.55, 1 / diffFactor))) {
    localMatch.awayShots += 1;
    localMatch.awayXg = Number((localMatch.awayXg + 0.08 + Math.random() * 0.24).toFixed(2));
    if (Math.random() < 0.30 * Math.min(1.4, Math.max(0.7, 1 / diffFactor))) {
      const scorer = pickScorer(awaySquad, aXi);
      localMatch.awayScore += 1;
      localMatch.events.unshift({
        minute: localMatch.minute,
        type: 'GOAL',
        player: scorer?.name || 'Oyuncu',
        text: `${localMatch.minute}' GOL! ${scorer?.name || 'Oyuncu'} (${localMatch.awayId})`
      });
      showGoalAnimation(isHomeMine, scorer?.name || 'Oyuncu', localMatch.minute);
    }
  }

  if (Math.random() < 0.012) {
    const target = mySquad[Math.floor(Math.random() * Math.min(11, mySquad.length))];
    if (target) {
      if (Math.random() < 0.55) {
        target.injuredWeeks = 1;
        localMatch.events.unshift({ minute: localMatch.minute, type: 'INJ', text: `${localMatch.minute}' SAKATLIK: ${target.name} (1 hafta)` });
      } else {
        target.bannedWeeks = 1;
        redCardsInMatch += 1;
        localMatch.events.unshift({ minute: localMatch.minute, type: 'RED', text: `${localMatch.minute}' KIRMIZI KART: ${target.name} (1 maç ceza)` });
      }
    }
  }

  localMatch.events = localMatch.events.slice(0, 18);
  renderMyMatchUI();

  if (localMatch.minute >= 90) {
    stopLocalTimer();
    localMatch.played = true;
    pulseStadium('Bitiş düdüğü! Tribünler maç sonu alkışında.', false);
    const squadUpdates = mySquad.map((p) => ({
      id: p.id,
      stamina: p.stamina,
      injuredWeeks: p.injuredWeeks || 0,
      bannedWeeks: p.bannedWeeks || 0,
      rating: p.rating || 6.5
    }));
    ws.send(JSON.stringify({ type: 'submit_my_match', week: localMatch.weekNum, match: localMatch, squadUpdates }));
  }
}

function startLocalTimer() {
  stopLocalTimer();
  if (!localMatch || localMatch.played) return;
  isRunning = true;
  playPauseBtn.textContent = 'Duraklat';
  const intervalMs = Math.max(180, Math.round(900 / simSpeed));
  simTimer = setInterval(stepLocalMatch, intervalMs);
}

function stopLocalTimer() {
  isRunning = false;
  playPauseBtn.textContent = 'Başlat';
  if (simTimer) {
    clearInterval(simTimer);
    simTimer = null;
  }
}

function populateSubSelects() {
  if (!currentRoom || !myTeamId) return;
  const squad = currentRoom.squads[myTeamId] || [];
  const outSel = document.getElementById('subOutSelect');
  const inSel = document.getElementById('subInSelect');
  outSel.innerHTML = squad.slice(0, 11).map((p) => `<option value="${p.id}">Çıkan: ${p.name} (${p.pos} · ${Math.round(p.stamina ?? 100)}%)</option>`).join('');
  inSel.innerHTML = squad
    .slice(11)
    .filter((p) => (p.injuredWeeks || 0) === 0 && (p.bannedWeeks || 0) === 0)
    .map((p) => `<option value="${p.id}">Giren: ${p.name} (${p.pos} · ${p.ovr})</option>`)
    .join('');
  document.getElementById('subInfo').textContent = `Kalan değişiklik hakkı: ${subsLeft}`;

  document.getElementById('ratingsList').innerHTML = squad
    .slice(0, 11)
    .map((p) => {
      const tag = p.injuredWeeks ? ' [SAK]' : p.bannedWeeks ? ' [CEZ]' : '';
      return `<div class="rating-row"><span>${p.name}${tag}</span><strong>${(p.rating ?? 6.5).toFixed(1)} · ${Math.round(p.stamina ?? 100)}%</strong></div>`;
    })
    .join('');
}

function renderMyMatchUI() {
  if (!currentRoom || !localMatch) return;
  const teamMap = Object.fromEntries((currentRoom.teams || teamsCache).map((t) => [t.id, t]));
  const h = teamMap[localMatch.homeId];
  const a = teamMap[localMatch.awayId];

  applyTeamLogo(document.getElementById('homeLogo'), localMatch.homeId);
  applyTeamLogo(document.getElementById('awayLogo'), localMatch.awayId);

  document.getElementById('myMatchTitle').textContent = `Hafta ${localMatch.weekNum} — Senin Maçın`;
  document.getElementById('homeName').textContent = h?.name || localMatch.homeId;
  document.getElementById('awayName').textContent = a?.name || localMatch.awayId;
  document.getElementById('homePowerBadge').textContent = `OVR ${currentRoom.effectivePowers?.[localMatch.homeId] ?? h?.power ?? '-'}`;
  document.getElementById('awayPowerBadge').textContent = `OVR ${currentRoom.effectivePowers?.[localMatch.awayId] ?? a?.power ?? '-'}`;
  document.getElementById('matchMin').textContent = `${String(localMatch.minute || 0).padStart(2, '0')}'`;
  document.getElementById('matchScore').textContent = `${localMatch.homeScore} - ${localMatch.awayScore}`;
  document.getElementById('matchStats').textContent =
    `xG: ${localMatch.homeXg.toFixed(2)} - ${localMatch.awayXg.toFixed(2)} · Şut: ${localMatch.homeShots} - ${localMatch.awayShots} · Morale: ${morale}`;

  document.getElementById('myEventsList').innerHTML = (localMatch.events || []).length
    ? localMatch.events.map((e) => `<li>${e.text}</li>`).join('')
    : '<li class="muted">Maç öncesi soruyu yanıtla veya maçı başlat.</li>';

  playPauseBtn.disabled = Boolean(localMatch.played);
  instantSimBtn.disabled = Boolean(localMatch.played);
}

function openPressModal() {
  const item = PRESS_QUESTIONS[(localMatch?.weekNum || 1) % PRESS_QUESTIONS.length];
  document.getElementById('pressQuestion').textContent = item.q;
  const optsEl = document.getElementById('pressOptions');
  optsEl.innerHTML = '';
  item.opts.forEach((opt) => {
    const btn = document.createElement('button');
    btn.className = 'btn btn-ghost';
    btn.textContent = opt.label;
    btn.onclick = () => {
      morale = Math.min(100, morale + opt.morale);
      shoutBoost = { attack: opt.atk, concede: opt.def };
      pressModal.classList.add('hidden');
      renderMyMatchUI();
    };
    optsEl.appendChild(btn);
  });
  pressModal.classList.remove('hidden');
}

pressBtn.addEventListener('click', openPressModal);
closePressBtn.addEventListener('click', () => pressModal.classList.add('hidden'));

document.getElementById('subBtn').addEventListener('click', () => {
  if (!localMatch || localMatch.played || subsLeft <= 0) return;
  const squad = currentRoom.squads[myTeamId] || [];
  const outId = document.getElementById('subOutSelect').value;
  const inId = document.getElementById('subInSelect').value;
  const outIdx = squad.findIndex((p) => p.id === outId);
  const inIdx = squad.findIndex((p) => p.id === inId);
  if (outIdx === -1 || inIdx === -1 || outIdx === inIdx) return;

  const outP = squad[outIdx];
  const inP = squad[inIdx];
  squad[outIdx] = inP;
  squad[inIdx] = outP;
  subsLeft -= 1;

  localMatch.events.unshift({
    minute: localMatch.minute || 0,
    type: 'SUB',
    text: `${localMatch.minute || 0}' Değişiklik: ${inP.name} girdi, ${outP.name} çıktı.`
  });
  populateSubSelects();
  renderMyMatchUI();
});

document.querySelectorAll('[data-shout]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!localMatch || localMatch.played) return;
    const type = btn.dataset.shout;
    if (type === 'PASSION') {
      shoutBoost = { attack: 1.18, concede: 1.12 };
      morale = Math.min(100, morale + 5);
      pulseStadium('📣 Tribünler "Daha hırslı oynayın!" talimatını alkışladı!', true);
      localMatch.events.unshift({ minute: localMatch.minute || 0, type: 'SHOUT', text: `${localMatch.minute || 0}' Talimat: "Daha hırslı oynayın!"` });
    } else if (type === 'PRESS') {
      shoutBoost = { attack: 1.24, concede: 1.2 };
      pulseStadium('📣 Baskı başladı — taraftar ıslıkları yükseldi!', true);
      localMatch.events.unshift({ minute: localMatch.minute || 0, type: 'SHOUT', text: `${localMatch.minute || 0}' Talimat: "Önde basın!"` });
    } else {
      shoutBoost = { attack: 0.9, concede: 0.76 };
      pulseStadium('📣 Tribünler tempoyu sakinleştirdi.', false);
      localMatch.events.unshift({ minute: localMatch.minute || 0, type: 'SHOUT', text: `${localMatch.minute || 0}' Talimat: "Sakin kalın!"` });
    }
    renderMyMatchUI();
  });
});

function renderCareer(room) {
  document.getElementById('careerView').classList.remove('hidden');
  document.getElementById('careerNav').classList.remove('hidden');
  document.getElementById('draftView').classList.add('hidden');
  document.getElementById('weekBadge').innerHTML = `Hafta: <strong>${Math.min(34, room.currentWeek)} / 34</strong>`;
  const budget = room.budgets?.[myTeamId] ?? 0;
  document.getElementById('budgetBadge').textContent = `Bütçe: €${budget}M`;

  renderTacticsScreen(room);

  const { weekNum, match, alreadyPlayed } = getMyWeekMatch(room);
  if (match && (!localMatch || localMatch.id !== match.id || localMatch.weekNum !== weekNum || alreadyPlayed)) {
    stopLocalTimer();
    subsLeft = 5;
    redCardsInMatch = 0;
    shoutBoost = { attack: 1.0, concede: 1.0 };
    localMatch = {
      ...match,
      weekNum,
      minute: alreadyPlayed ? 90 : (match.minute || 0),
      played: alreadyPlayed,
      events: match.events || []
    };
  }
  populateSubSelects();
  renderMyMatchUI();

  document.getElementById('standingsBody').innerHTML = (room.standings || [])
    .map((s, i) => {
      const cls = i < 4 ? 'ucl-row' : i < 5 ? 'top5-row' : i >= 15 ? 'rel-row' : '';
      return `<tr class="${cls}">
        <td>${i + 1}</td><td>${s.name}</td><td>${s.played}</td><td>${s.won}</td>
        <td>${s.drawn}</td><td>${s.lost}</td><td>${s.gf}</td><td>${s.ga}</td><td>${s.gd}</td><td><strong>${s.pts}</strong></td>
      </tr>`;
    })
    .join('');

  document.getElementById('marketList').innerHTML = (room.market || [])
    .map((p) => {
      const nextBid = p.highestBid + 2;
      const canBid = nextBid <= budget;
      return `
        <div class="market-item">
          <div>
            <strong>${p.name}</strong> <span class="muted">(${p.pos} · ${p.ovr})</span>
            <div class="muted">€${p.highestBid}M ${p.highestBidderName ? '· ' + p.highestBidderName : ''}</div>
          </div>
          <button class="btn btn-ghost" ${canBid ? '' : 'disabled'} onclick="placeBid('${p.id}', ${nextBid})">+€2M</button>
        </div>`;
    })
    .join('');

  document.getElementById('feedList').innerHTML = (room.feed || [])
    .map((f) => `<li><strong>[${f.time}]</strong> ${f.text}</li>`)
    .join('');
}

function startDraftCountdown(deadline) {
  if (draftTimerInterval) clearInterval(draftTimerInterval);
  const badge = document.getElementById('draftTimerBadge');
  draftTimerInterval = setInterval(() => {
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    badge.textContent = `${left}s`;
  }, 500);
}

function renderDraft(room) {
  document.getElementById('careerView').classList.add('hidden');
  document.getElementById('careerNav').classList.add('hidden');
  document.getElementById('draftView').classList.remove('hidden');
  topActionBtn.classList.add('hidden');
  document.getElementById('weekBadge').textContent = 'DRAFT MODU';

  const d = room.draft;
  startDraftCountdown(d.phaseDeadline || Date.now() + 60000);
  const label = d.phase === 'DONE' ? 'Tamamlandı' : d.phase === 'PROTECT' ? 'Koruma Seçimi' : 'Takas Seçimi';
  document.getElementById('draftStatusBadge').textContent = `Tur ${d.round} / ${d.maxRounds} — ${label}`;
  document.getElementById('draftSummaryBanner').textContent = d.lastSwapSummary || '';

  const myProt = d.protectedByRound?.[d.round]?.[myClientId];
  document.getElementById('draftBoards').innerHTML = (d.slots || [])
    .map((slot) => {
      const isMine = slot.clientId === myClientId;
      const rows = (slot.squad || [])
        .map((p) => {
          let btn = '';
          if (isMine && myProt === p.id) btn = '<span class="pill">KORUNDU</span>';
          else if (d.phase === 'PROTECT' && isMine) btn = `<button class="btn btn-accent" onclick="draftProtect('${p.id}')">Koru</button>`;
          else if (d.phase === 'PICK' && !isMine) btn = `<button class="btn btn-primary" onclick="draftPick('${p.id}')">Al</button>`;
          return `<div class="squad-row"><span><strong>${p.name}</strong> <span class="muted">(${p.pos} · ${p.ovr})</span></span>${btn}</div>`;
        })
        .join('');
      return `<div class="squad-card"><h3>${slot.teamName} <span class="muted">(${slot.name})</span></h3>${rows}</div>`;
    })
    .join('');

  document.getElementById('draftHistory').innerHTML = (d.history || []).map((h) => `<li>${h}</li>`).join('');
}

function renderRoom(room) {
  currentRoom = room;
  document.getElementById('hudMode').textContent = room.mode === 'DRAFT' ? 'DRAFT' : 'KARİYER';
  document.getElementById('hudRoom').textContent = room.code;
  document.getElementById('hudPlayers').textContent = `${room.players.length}/${room.maxPlayers}`;
  populateTeams(room.teams || teamsCache, room.lockedTeams || {});
  if (room.mode === 'DRAFT') renderDraft(room);
  else renderCareer(room);
}

playPauseBtn.addEventListener('click', () => {
  if (isRunning) stopLocalTimer();
  else startLocalTimer();
});

speedBtn.addEventListener('click', () => {
  simSpeed = simSpeed === 1 ? 2 : simSpeed === 2 ? 4 : 1;
  speedBtn.textContent = `${simSpeed}x`;
  if (isRunning) startLocalTimer();
});

instantSimBtn.addEventListener('click', () => {
  stopLocalTimer();
  while (localMatch && !localMatch.played && localMatch.minute < 90) {
    stepLocalMatch();
  }
});

function placeBid(playerId, amount) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'place_bid', playerId, amount }));
}
function draftProtect(playerId) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'draft_protect', playerId }));
}
function draftPick(playerId) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'draft_pick', playerId }));
}
window.placeBid = placeBid;
window.draftProtect = draftProtect;
window.draftPick = draftPick;

joinBtn.addEventListener('click', () => {
  const roomCode = roomCodeInput.value.trim().toUpperCase();
  const teamId = teamSelect.value;
  const name = playerNameInput.value.trim();
  if (!roomCode || !teamId) {
    connStatus.textContent = 'Oda kodu ve takım seçmelisin.';
    return;
  }
  myTeamId = teamId;
  draftXIIds = [];
  selectedSwapPlayerId = null;
  ws.send(JSON.stringify({ type: 'join_room', mode: selectedMode, roomCode, teamId, name }));
});

function connect() {
  ws = new WebSocket(wsUrl());
  ws.addEventListener('open', () => {
    connStatus.textContent = 'Bağlandı. Mod, oda kodu ve takım seç.';
    joinBtn.disabled = false;
  });
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === 'welcome') {
      myClientId = msg.clientId;
      teamsCache = msg.teams;
      populateTeams(teamsCache, currentRoom?.lockedTeams || {});
    } else if (msg.type === 'joined' || msg.type === 'room_sync') {
      if (msg.type === 'joined') lobbyModal.classList.add('hidden');
      renderRoom(msg.room);
    } else if (msg.type === 'goal_toast') {
      showGoalToast(msg);
    } else if (msg.type === 'error') {
      connStatus.textContent = msg.message;
    }
  });
  ws.addEventListener('close', () => {
    joinBtn.disabled = true;
    connStatus.textContent = 'Bağlantı koptu, yeniden bağlanılıyor...';
    setTimeout(connect, 2000);
  });
}

connect();
