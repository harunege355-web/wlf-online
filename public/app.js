
let selectedDayFilter = 'ALL';
let selectedLogFilter = 'ALL';
let stadiumAnimFrame = null;
let stadiumHypeEnergy = 0.45;
const stadiumParticles = [];

function spawnGoalConfetti(count = 48) {
  for (let i = 0; i < count; i++) {
    stadiumParticles.push({
      x: 480 + (Math.random() - 0.5) * 260,
      y: 95 + (Math.random() - 0.5) * 40,
      vx: (Math.random() - 0.5) * 7.5,
      vy: -2.5 - Math.random() * 5.2,
      life: 1.0,
      color: ['#fde047', '#a855f7', '#22c55e', '#38bdf8', '#f97316'][i % 5],
      size: 3 + Math.random() * 4
    });
  }
  stadiumHypeEnergy = 1.0;
}

function startStadiumCanvasLoop() {
  const canvas = document.getElementById('stadiumCanvas');
  if (!canvas || stadiumAnimFrame) return;
  const ctx = canvas.getContext('2d');
  let t = 0;

  function draw() {
    t += 0.045;
    stadiumHypeEnergy = Math.max(0.35, stadiumHypeEnergy - 0.004);
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Stadyum projektör ışıkları
    const beamAlpha = 0.12 + stadiumHypeEnergy * 0.14;
    for (const bx of [w * 0.18, w * 0.5, w * 0.82]) {
      const grad = ctx.createLinearGradient(bx, 0, bx + Math.sin(t + bx) * 45, h);
      grad.addColorStop(0, `rgba(253, 224, 71, ${beamAlpha})`);
      grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bx - 22, 0);
      ctx.lineTo(bx + 22, 0);
      ctx.lineTo(bx + 135, h);
      ctx.lineTo(bx - 135, h);
      ctx.closePath();
      ctx.fill();
    }

    // Dalgalanan taraftar tribünü (üst ve alt şerit)
    const cols = 48;
    const colW = w / cols;
    const palette = ['#7c3aed', '#f59e0b', '#16a34a', '#ef4444', '#38bdf8'];
    for (let i = 0; i < cols; i++) {
      const wave = Math.sin(t * 2.1 + i * 0.38) * (7 + stadiumHypeEnergy * 11);
      const color = palette[i % palette.length];
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.58 + 0.25 * Math.sin(t * 3 + i);
      ctx.fillRect(i * colW, 10 + wave, colW - 2, 22);
      ctx.fillRect(i * colW, h - 38 - wave * 0.7, colW - 2, 22);
    }
    ctx.globalAlpha = 1;

    // Konfeti / meşale kıvılcımları
    for (let i = stadiumParticles.length - 1; i >= 0; i--) {
      const p = stadiumParticles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.14;
      p.life -= 0.018;
      if (p.life <= 0) {
        stadiumParticles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    stadiumAnimFrame = requestAnimationFrame(draw);
  }
  stadiumAnimFrame = requestAnimationFrame(draw);
}

function renderWeekFixtures(room) {
  const grid = document.getElementById('weekFixturesGrid');
  if (!grid || !room) return;
  const weekNum = Math.min(34, room.currentWeek);
  const weekObj = room.schedule[weekNum - 1];
  if (!weekObj) return;

  const teamMap = Object.fromEntries((room.teams || teamsCache).map((t) => [t.id, t]));
  const prog = (room.weekProgress && room.weekProgress[weekNum]) || {};
  const days = selectedDayFilter === 'ALL' ? ['Cmt', 'Paz', 'Pzt'] : [selectedDayFilter];
  const dayNames = { Cmt: 'Cumartesi', Paz: 'Pazar', Pzt: 'Pazartesi' };

  grid.innerHTML = days.map((d) => {
    const matches = weekObj.matches.filter((m) => (m.matchDay || 'Cmt') === d);
    const items = matches.map((m) => {
      const live = prog[m.id] || m;
      const isMine = m.homeId === myTeamId || m.awayId === myTeamId;
      const hShort = teamMap[m.homeId]?.short || m.homeId;
      const aShort = teamMap[m.awayId]?.short || m.awayId;
      const scoreText = live.played ? `${live.homeScore} - ${live.awayScore}` : (live.minute ? `${live.minute}' ${live.homeScore}-${live.awayScore}` : 'VS');
      return `<div class="fixture-mini ${isMine ? 'mine' : ''}">
        <span>${hShort} - ${aShort}</span>
        <strong>${scoreText}</strong>
      </div>`;
    }).join('');
    return `<div class="day-col"><div class="day-col-title"><span>${dayNames[d]}</span><span>${matches.length} maç</span></div>${items || '<div class="muted">Maç yok</div>'}</div>`;
  }).join('');
}

document.querySelectorAll('.day-filter').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedDayFilter = btn.dataset.day;
    document.querySelectorAll('.day-filter').forEach((b) => b.classList.toggle('active', b.dataset.day === selectedDayFilter));
    if (currentRoom) renderWeekFixtures(currentRoom);
  });
});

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

const FORMATION_SLOTS = {
  '4-3-3': [
    { label: 'SLV', pos: 'FV', row: 0 },
    { label: 'SNT', pos: 'FV', row: 0 },
    { label: 'SĞV', pos: 'FV', row: 0 },
    { label: 'MO',  pos: 'OS', row: 1 },
    { label: 'MDO', pos: 'OS', row: 1 },
    { label: 'MO2', pos: 'OS', row: 1 },
    { label: 'SLB', pos: 'DF', row: 2 },
    { label: 'STP', pos: 'DF', row: 2 },
    { label: 'STP2',pos: 'DF', row: 2 },
    { label: 'SĞB', pos: 'DF', row: 2 },
    { label: 'KL',  pos: 'KL', row: 3 }
  ],
  '4-2-3-1': [
    { label: 'SNT', pos: 'FV', row: 0 },
    { label: 'SLK', pos: 'OS', row: 1 },
    { label: 'OOS', pos: 'OS', row: 1 },
    { label: 'SĞK', pos: 'OS', row: 1 },
    { label: 'MDO', pos: 'OS', row: 2 },
    { label: 'MDO2',pos: 'OS', row: 2 },
    { label: 'SLB', pos: 'DF', row: 3 },
    { label: 'STP', pos: 'DF', row: 3 },
    { label: 'STP2',pos: 'DF', row: 3 },
    { label: 'SĞB', pos: 'DF', row: 3 },
    { label: 'KL',  pos: 'KL', row: 4 }
  ],
  '3-5-2': [
    { label: 'FV',  pos: 'FV', row: 0 },
    { label: 'FV2', pos: 'FV', row: 0 },
    { label: 'SLK', pos: 'OS', row: 1 },
    { label: 'MO',  pos: 'OS', row: 1 },
    { label: 'OOS', pos: 'OS', row: 1 },
    { label: 'MO2', pos: 'OS', row: 1 },
    { label: 'SĞK', pos: 'OS', row: 1 },
    { label: 'STP', pos: 'DF', row: 2 },
    { label: 'STP2',pos: 'DF', row: 2 },
    { label: 'STP3',pos: 'DF', row: 2 },
    { label: 'KL',  pos: 'KL', row: 3 }
  ]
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
  spawnGoalConfetti(isConceded ? 24 : 64);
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

function assignPlayersToSlots(xiPlayers, formation) {
  const slots = FORMATION_SLOTS[formation] || FORMATION_SLOTS['4-3-3'];
  const remaining = [...xiPlayers];
  const assignments = slots.map((s) => ({ slot: s, player: null }));

  // 1) Önce birebir mevki eşleşmesi
  for (const a of assignments) {
    const idx = remaining.findIndex((p) => p.pos === a.slot.pos);
    if (idx !== -1) {
      a.player = remaining.splice(idx, 1)[0];
    }
  }
  // 2) Kalan oyuncuları boş slotlara yerleştir
  for (const a of assignments) {
    if (!a.player && remaining.length) {
      a.player = remaining.shift();
    }
  }
  return assignments;
}

function renderPitchBoard(xiPlayers, formation) {
  const board = document.getElementById('pitchBoard');
  const slots = FORMATION_SLOTS[formation] || FORMATION_SLOTS['4-3-3'];
  const maxRow = Math.max(...slots.map((s) => s.row));
  const assignments = assignPlayersToSlots(xiPlayers, formation);

  const rowsHtml = [];
  for (let r = 0; r <= maxRow; r++) {
    const rowItems = assignments.filter((a) => a.slot.row === r);
    const nodes = rowItems.map(({ slot, player }) => {
      if (!player) {
        return `<div class="player-node mismatch"><div class="p-slot">${slot.label}</div><div class="p-name">Boş</div></div>`;
      }
      const sel = selectedSwapPlayerId === player.id ? 'selected' : '';
      const posClass = player.pos === 'KL' ? 'pos-gk' : player.pos === 'DF' ? 'pos-df' : player.pos === 'OS' ? 'pos-mf' : 'pos-fw';
      const mismatchClass = player.pos !== slot.pos ? 'mismatch' : '';
      const statusTag = player.injuredWeeks ? 'SAK' : player.bannedWeeks ? 'CEZ' : player.ovr;
      return `
        <div class="player-node ${posClass} ${mismatchClass} ${sel}" data-pid="${player.id}" onclick="selectForSwap('${player.id}')">
          <div class="p-slot">${slot.label} · ${player.pos}</div>
          <div class="p-ovr">${statusTag}</div>
          <div class="p-name">${player.name}</div>
        </div>`;
    }).join('');
    rowsHtml.push(`<div class="pitch-row">${nodes}</div>`);
  }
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
      return `<div class="squad-row ${sel}" data-pid="${p.id}">
        <span><strong>${p.name}</strong> <span class="muted">(${p.pos} · ${p.ovr})</span></span>
        <button class="btn btn-accent" ${disabled ? 'disabled' : ''} onclick="selectForSwap('${p.id}')">${selectedSwapPlayerId === p.id ? 'Seçildi' : 'Değiş / Al'}</button>
      </div>`;
    })
    .join('');
  bindDragAndDrop();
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
      spawnPitchShotEffect(false, false);
      triggerLiveShotArc(true, false);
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
      spawnPitchShotEffect(false, false);
      triggerLiveShotArc(false, false);
      showGoalAnimation(isHomeMine, scorer?.name || 'Oyuncu', localMatch.minute);
    }
  }

  if (Math.random() < 0.012) {
    const target = mySquad[Math.floor(Math.random() * Math.min(11, mySquad.length))];
    if (target) {
      const rCard = Math.random();
      triggerScreenShake('stadiumBox');
      if (rCard < 0.4) {
        target.injuredWeeks = 1;
        localMatch.events.unshift({ minute: localMatch.minute, type: 'INJ', text: `${localMatch.minute}' SAKATLIK: ${target.name} (1 hafta)` });
      } else if (rCard < 0.72) {
        target.yellowCard = true;
        localMatch.events.unshift({ minute: localMatch.minute, type: 'YEL', text: `${localMatch.minute}' SARI KART: ${target.name}` });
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
      rating: p.rating || 6.5,
      yellowCard: Boolean(p.yellowCard)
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
  bindDragAndDrop();
}

function renderMyMatchUI() {
  if (!currentRoom || !localMatch) return;
  const teamMap = Object.fromEntries((currentRoom.teams || teamsCache).map((t) => [t.id, t]));
  const h = teamMap[localMatch.homeId];
  const a = teamMap[localMatch.awayId];

  applyTeamLogo(document.getElementById('homeLogo'), localMatch.homeId);
  applyTeamLogo(document.getElementById('awayLogo'), localMatch.awayId);

  const dayBadge = document.getElementById('matchDayBadge');
  if (dayBadge) dayBadge.textContent = `Gün: ${localMatch.matchDay || 'Cmt'}`;
  document.getElementById('myMatchTitle').textContent = `Hafta ${localMatch.weekNum} (${localMatch.matchDay || 'Cmt'}) — Senin Maçın`;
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
  startStadiumCanvasLoop();
  renderWeekFixtures(room);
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
  startStadiumCanvasLoop();
  renderWeekFixtures(room);
  populateSubSelects();
  renderMyMatchUI();

  const sBadge = document.getElementById('seasonBadge');
  if (sBadge) sBadge.textContent = `Sezon ${room.season || 1}`;
  document.getElementById('standingsBody').innerHTML = (room.standings || [])
    .map((s, i) => {
      const cls = i < 4 ? 'ucl-row' : i < 5 ? 'top5-row' : i >= 15 ? 'rel-row' : '';
      const formArr = (room.formHistory && room.formHistory[s.teamId]) || [];
      const formHtml = formArr.map((r) => `<span class="form-pill form-${r}">${r}</span>`).join('') || '<span class="muted">-</span>';
      return `<tr class="${cls}">
        <td>${i + 1}</td><td>${s.name}</td><td>${s.played}</td><td>${s.won}</td>
        <td>${s.drawn}</td><td>${s.lost}</td><td>${s.gf}</td><td>${s.ga}</td><td>${s.gd}</td><td>${formHtml}</td><td><strong>${s.pts}</strong></td>
      </tr>`;
    })
    .join('');

  renderClubNegotiations(room);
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

  const filteredFeed = (room.feed || []).filter((f) => {
    if (selectedLogFilter === 'TRANSFER') return /TRANSFER|KİRALAMA|SERBEST|TEKLİF|GÖRÜŞME/i.test(f.text);
    if (selectedLogFilter === 'MATCH') return /Hafta|CEZA|SAKATLIK|GOL|SEZON/i.test(f.text);
    return true;
  });
  document.getElementById('feedList').innerHTML = filteredFeed
    .map((f) => `<li><strong>[${f.time}]</strong> ${f.text}</li>`)
    .join('');
  bindDragAndDrop();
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
    } else if (msg.type === 'save_snapshot' && msg.snapshot) {
      const blob = new Blob([JSON.stringify(msg.snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `wlf-${msg.snapshot.code}-s${msg.snapshot.season || 1}-w${msg.snapshot.currentWeek || 1}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } else if (msg.type === 'transfer_result') {
      const fb = document.getElementById('transferFeedback');
      if (fb && msg.deal) {
        fb.textContent = msg.deal.status === 'ACCEPTED'
          ? `Transfer tamamlandı: ${msg.deal.playerName} kadroya katıldı!`
          : `Kulüp karşı teklif verdi: €${msg.deal.counterFee}M`;
      }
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

let draggedPlayerId = null;

function swapPlayers(sourceId, targetId) {
  if (!currentRoom || !sourceId || !targetId || sourceId === targetId) return;
  const squad = currentRoom.squads[myTeamId] || [];
  const srcObj = squad.find((p) => p.id === sourceId);
  const tgtObj = squad.find((p) => p.id === targetId);
  if (!srcObj || !tgtObj) return;
  if ((srcObj.injuredWeeks || 0) > 0 || (srcObj.bannedWeeks || 0) > 0) return;
  if ((tgtObj.injuredWeeks || 0) > 0 || (tgtObj.bannedWeeks || 0) > 0) return;

  const aIdx = draftXIIds.indexOf(sourceId);
  const bIdx = draftXIIds.indexOf(targetId);

  if (aIdx !== -1 && bIdx !== -1) {
    [draftXIIds[aIdx], draftXIIds[bIdx]] = [draftXIIds[bIdx], draftXIIds[aIdx]];
  } else if (aIdx !== -1 && bIdx === -1) {
    draftXIIds[aIdx] = targetId;
  } else if (aIdx === -1 && bIdx !== -1) {
    draftXIIds[bIdx] = sourceId;
  }
  selectedSwapPlayerId = null;
  renderTacticsScreen(currentRoom);
}

function movePlayerToBench(playerId) {
  if (!currentRoom || !playerId) return;
  const idx = draftXIIds.indexOf(playerId);
  if (idx === -1) return;
  const squad = currentRoom.squads[myTeamId] || [];
  const xiSet = new Set(draftXIIds);
  const candidate = squad.find(
    (p) => !xiSet.has(p.id) && (p.injuredWeeks || 0) === 0 && (p.bannedWeeks || 0) === 0
  );
  if (!candidate) return;
  draftXIIds[idx] = candidate.id;
  selectedSwapPlayerId = null;
  renderTacticsScreen(currentRoom);
}

function bindDragAndDrop() {
  const draggables = document.querySelectorAll('#pitchBoard .player-node[data-pid], #benchList .squad-row[data-pid]');
  draggables.forEach((el) => {
    el.setAttribute('draggable', 'true');
    el.addEventListener('dragstart', (e) => {
      draggedPlayerId = el.dataset.pid;
      el.classList.add('dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', draggedPlayerId);
      }
    });
    el.addEventListener('dragend', () => {
      el.classList.remove('dragging');
      document.querySelectorAll('.drag-over').forEach((n) => n.classList.remove('drag-over'));
      draggedPlayerId = null;
    });
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      el.classList.add('drag-over');
    });
    el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('drag-over');
      const srcId = draggedPlayerId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
      const tgtId = el.dataset.pid;
      if (srcId && tgtId && srcId !== tgtId) swapPlayers(srcId, tgtId);
    });
  });

  const benchCard = document.querySelector('#tab-tactics .squad-card');
  if (benchCard && !document.getElementById('benchDropzone')) {
    const dz = document.createElement('div');
    dz.id = 'benchDropzone';
    dz.className = 'bench-dropzone';
    dz.textContent = 'Sahadaki oyuncuyu buraya sürükleyerek yedekle değiştir';
    benchCard.appendChild(dz);
  }
  const dz = document.getElementById('benchDropzone');
  if (dz) {
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('drag-over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('drag-over'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('drag-over');
      const srcId = draggedPlayerId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
      if (srcId) movePlayerToBench(srcId);
    });
  }
}


function renderClubNegotiations(room) {
  const teamSel = document.getElementById('transferTeamSelect');
  const targetSel = document.getElementById('transferTargetPlayerSelect');
  const swapSel = document.getElementById('transferSwapPlayerSelect');
  const dealsBox = document.getElementById('transferDealsList');
  if (!teamSel || !targetSel || !swapSel || !dealsBox || !room) return;

  const prevTeam = teamSel.value;
  const otherTeams = (room.teams || teamsCache).filter((t) => t.id !== myTeamId);
  teamSel.innerHTML = otherTeams.map((t) => `<option value="${t.id}">${t.name} (OVR ${t.power})</option>`).join('');
  if (prevTeam && otherTeams.some((t) => t.id === prevTeam)) teamSel.value = prevTeam;

  const chosenTeamId = teamSel.value || (otherTeams[0] && otherTeams[0].id);
  const targetSquad = (chosenTeamId && room.squads && room.squads[chosenTeamId]) || [];
  targetSel.innerHTML = targetSquad
    .map((p) => {
      const est = Math.max(4, Math.round((p.ovr - 62) * 1.45));
      return `<option value="${p.id}">${p.name} (${p.pos} · ${p.ovr} · ~€${est}M)</option>`;
    })
    .join('');

  const mySquad = (room.squads && room.squads[myTeamId]) || [];
  swapSel.innerHTML = '<option value="">Takas oyuncusu ekleme (opsiyonel)</option>' +
    mySquad.slice(11).map((p) => `<option value="${p.id}">${p.name} (${p.pos} · ${p.ovr})</option>`).join('');

  const deals = room.transfers || [];
  if (!deals.length) {
    dealsBox.innerHTML = '<div class="muted">Henüz kulüp görüşmesi yok.</div>';
  } else {
    dealsBox.innerHTML = deals.map((d) => {
      let actions = '';
      if (d.status === 'PENDING' && d.targetTeamId === myTeamId) {
        actions = `
          <div class="controls-row">
            <button class="btn btn-primary" onclick="respondTransfer('${d.id}', 'ACCEPT')">Kabul</button>
            <button class="btn btn-ghost" onclick="respondTransfer('${d.id}', 'COUNTER', ${d.offerFee + 4})">+€4M İste</button>
            <button class="btn btn-ghost" onclick="respondTransfer('${d.id}', 'REJECT')">Red</button>
          </div>`;
      } else if (d.status === 'COUNTERED' && d.fromTeamId === myTeamId && d.counterFee) {
        actions = `<button class="btn btn-accent" onclick="proposeCounterAccept('${d.targetTeamId}', '${d.playerId}', ${d.counterFee})">Karşı Teklifi Kabul (€${d.counterFee}M)</button>`;
      }
      return `
        <div class="deal-card">
          <div>
            <strong>${d.playerName}</strong> <span class="muted">(${d.playerPos} · ${d.playerOvr})</span>
            <div class="muted">${d.fromTeamName} → ${d.targetTeamName} · €${d.offerFee}M${d.offerPlayerName ? ' + ' + d.offerPlayerName : ''}${d.counterFee ? ' · Karşı: €' + d.counterFee + 'M' : ''}</div>
          </div>
          <div class="controls-row">
            <span class="deal-badge deal-${d.status}">${d.status}</span>
            ${actions}
          </div>
        </div>`;
    }).join('');
  }
}

document.getElementById('transferTeamSelect')?.addEventListener('change', () => {
  if (currentRoom) renderClubNegotiations(currentRoom);
});

document.getElementById('sendTransferBtn')?.addEventListener('click', () => {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const targetTeamId = document.getElementById('transferTeamSelect').value;
  const playerId = document.getElementById('transferTargetPlayerSelect').value;
  const offerPlayerId = document.getElementById('transferSwapPlayerSelect').value || null;
  const offerFee = Number(document.getElementById('transferFeeInput').value || 0);
  if (!targetTeamId || !playerId || offerFee <= 0) return;
  ws.send(JSON.stringify({ type: 'propose_transfer', targetTeamId, playerId, offerFee, offerPlayerId }));
});

function respondTransfer(dealId, action, counterFee) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'respond_transfer', dealId, action, counterFee }));
  }
}
function proposeCounterAccept(targetTeamId, playerId, offerFee) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'propose_transfer', targetTeamId, playerId, offerFee, offerPlayerId: null }));
  }
}
window.respondTransfer = respondTransfer;
window.proposeCounterAccept = proposeCounterAccept;


function renderLoansAndFreeAgents(room) {
  const loansBox = document.getElementById('loansList');
  const faBox = document.getElementById('freeAgentsList');
  if (loansBox) {
    const loans = room.loans || [];
    loansBox.innerHTML = loans.length
      ? loans.map((l) => `<div class="deal-card"><div><strong>${l.playerName}</strong> <span class="muted">(${l.fromTeamName} ← ${l.toTeamName})</span><div class="muted">€${l.loanFee}M · %${l.wageShare} maaş${l.buyOption ? ' · Opsiyon €' + l.buyOption + 'M' : ''}</div></div><span class="deal-badge deal-${l.status}">${l.status}</span></div>`).join('')
      : '<div class="muted">Aktif kiralama yok.</div>';
  }
  if (faBox) {
    const agents = room.freeAgents || [];
    faBox.innerHTML = agents.length
      ? agents.map((a) => `<div class="market-item"><div><strong>${a.name}</strong> <span class="muted">(${a.pos} · ${a.ovr} · İmza €${a.wage}M)</span></div><div class="controls-row"><button class="btn btn-primary" onclick="signFreeAgent('${a.id}', 'STAR')">İlk 11 İmza</button><button class="btn btn-ghost" onclick="signFreeAgent('${a.id}', 'ROTATION')">Rotasyon</button></div></div>`).join('')
      : '<div class="muted">Serbest oyuncu havuzu boş.</div>';
  }
}

const origRenderClubNeg = renderClubNegotiations;
renderClubNegotiations = function(room) {
  origRenderClubNeg(room);
  renderLoansAndFreeAgents(room);
};

document.getElementById('sendLoanBtn')?.addEventListener('click', () => {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const targetTeamId = document.getElementById('transferTeamSelect').value;
  const playerId = document.getElementById('transferTargetPlayerSelect').value;
  const loanFee = Number(document.getElementById('loanFeeInput').value || 2);
  const wageShare = Number(document.getElementById('loanWageInput').value || 50);
  const buyOption = Number(document.getElementById('loanBuyInput').value || 0);
  if (!targetTeamId || !playerId) return;
  ws.send(JSON.stringify({ type: 'propose_loan', targetTeamId, playerId, loanFee, wageShare, buyOption }));
});

function signFreeAgent(agentId, role) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'sign_free_agent', agentId, role }));
  }
}
window.signFreeAgent = signFreeAgent;

document.querySelectorAll('.log-filter').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedLogFilter = btn.dataset.log;
    document.querySelectorAll('.log-filter').forEach((b) => b.classList.toggle('active', b.dataset.log === selectedLogFilter));
    if (currentRoom) renderCareer(currentRoom);
  });
});

document.getElementById('exportSaveBtn')?.addEventListener('click', () => {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'export_save' }));
});

document.getElementById('importSaveInput')?.addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file || !ws || ws.readyState !== WebSocket.OPEN) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const snapshot = JSON.parse(String(reader.result || '{}'));
      ws.send(JSON.stringify({ type: 'import_save', snapshot }));
    } catch {}
  };
  reader.readAsText(file);
});


const pitchTrails = [];
const pitchRings = [];
let pitchFxFrame = null;

function triggerScreenShake(targetId = 'stadiumBox') {
  const el = document.getElementById(targetId);
  if (!el) return;
  el.classList.remove('shake-hit');
  void el.offsetWidth;
  el.classList.add('shake-hit');
  setTimeout(() => el.classList.remove('shake-hit'), 420);
}

function triggerGoalVignette(isConceded) {
  let vig = document.getElementById('goalVignette');
  if (!vig) {
    vig = document.createElement('div');
    vig.id = 'goalVignette';
    vig.className = 'goal-vignette';
    document.body.appendChild(vig);
  }
  vig.classList.toggle('conceded', Boolean(isConceded));
  vig.classList.add('active');
  setTimeout(() => vig.classList.remove('active'), 950);
}

function spawnPitchShotEffect(isGoal = false, isDerby = false) {
  const canvas = document.getElementById('pitchFxCanvas');
  if (!canvas) return;
  const w = canvas.width;
  const h = canvas.height;
  const x1 = w * (0.35 + Math.random() * 0.3);
  const y1 = h * (0.55 + Math.random() * 0.25);
  const x2 = w * (0.38 + Math.random() * 0.24);
  const y2 = h * (0.08 + Math.random() * 0.12);
  pitchTrails.push({
    x1, y1, x2, y2,
    life: 1.0,
    color: isDerby ? '#fde047' : isGoal ? '#4ade80' : '#38bdf8'
  });
  pitchRings.push({
    x: x2, y: y2, r: 8, maxR: isGoal ? 68 : 42, life: 1.0,
    color: isGoal ? '#fde047' : '#f97316'
  });
}

function startPitchFxLoop() {
  const canvas = document.getElementById('pitchFxCanvas');
  if (!canvas || pitchFxFrame) return;
  const ctx = canvas.getContext('2d');

  function loop() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let i = pitchTrails.length - 1; i >= 0; i--) {
      const tr = pitchTrails[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, tr.life);
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = 4;
      ctx.shadowBlur = 14;
      ctx.shadowColor = tr.color;
      ctx.beginPath();
      ctx.moveTo(tr.x1, tr.y1);
      ctx.lineTo(tr.x2, tr.y2);
      ctx.stroke();
      ctx.restore();
      tr.life -= 0.035;
      if (tr.life <= 0) pitchTrails.splice(i, 1);
    }

    for (let i = pitchRings.length - 1; i >= 0; i--) {
      const rg = pitchRings[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, rg.life);
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      rg.r += (rg.maxR - rg.r) * 0.16;
      rg.life -= 0.032;
      if (rg.life <= 0) pitchRings.splice(i, 1);
    }

    pitchFxFrame = requestAnimationFrame(loop);
  }
  pitchFxFrame = requestAnimationFrame(loop);
}

const origShowGoalAnim = showGoalAnimation;
showGoalAnimation = function(isConceded, scorer, minute) {
  const isDerby = Boolean(
    localMatch &&
    ['GS', 'FB', 'BJK', 'TS'].includes(localMatch.homeId) &&
    ['GS', 'FB', 'BJK', 'TS'].includes(localMatch.awayId)
  );
  triggerGoalVignette(isConceded);
  triggerScreenShake('stadiumBox');
  spawnPitchShotEffect(true, isDerby);
  origShowGoalAnim(isConceded, scorer, minute);
};

const origRenderMyMatchUI = renderMyMatchUI;
renderMyMatchUI = function() {
  origRenderMyMatchUI();
  startPitchFxLoop();
  const box = document.getElementById('stadiumBox');
  if (box && localMatch) {
    const isDerby =
      ['GS', 'FB', 'BJK', 'TS'].includes(localMatch.homeId) &&
      ['GS', 'FB', 'BJK', 'TS'].includes(localMatch.awayId);
    box.classList.toggle('derby-glow', isDerby);
  }
};


const liveEngine = {
  initialized: false,
  weather: 'CLEAR',
  camera: 'TV',
  showOverlay: true,
  ball: { x: 480, y: 220, vx: 0, vy: 0, trail: [] },
  homePlayers: [],
  awayPlayers: [],
  passArcs: [],
  varFlash: 0,
  possHomeTicks: 1,
  possTotalTicks: 2,
  rainDrops: [],
  smokePuffs: []
};

function initLiveEngine() {
  if (liveEngine.initialized) return;
  liveEngine.initialized = true;

  const baseHome = [
    [0.06, 0.50], [0.22, 0.18], [0.22, 0.39], [0.22, 0.61], [0.22, 0.82],
    [0.40, 0.26], [0.40, 0.50], [0.40, 0.74], [0.58, 0.22], [0.62, 0.50], [0.58, 0.78]
  ];
  const baseAway = [
    [0.94, 0.50], [0.78, 0.18], [0.78, 0.39], [0.78, 0.61], [0.78, 0.82],
    [0.60, 0.26], [0.60, 0.50], [0.60, 0.74], [0.42, 0.22], [0.38, 0.50], [0.42, 0.78]
  ];

  liveEngine.homePlayers = baseHome.map(([nx, ny], i) => ({
    id: 'h' + i, nx, ny, tx: nx, ty: ny, x: nx * 960, y: ny * 440, role: i === 0 ? 'GK' : i < 5 ? 'DF' : i < 8 ? 'MF' : 'FW'
  }));
  liveEngine.awayPlayers = baseAway.map(([nx, ny], i) => ({
    id: 'a' + i, nx, ny, tx: nx, ty: ny, x: nx * 960, y: ny * 440, role: i === 0 ? 'GK' : i < 5 ? 'DF' : i < 8 ? 'MF' : 'FW'
  }));

  for (let i = 0; i < 90; i++) {
    liveEngine.rainDrops.push({ x: Math.random() * 960, y: Math.random() * 440, len: 10 + Math.random() * 14, sp: 7 + Math.random() * 6 });
  }
  for (let i = 0; i < 14; i++) {
    liveEngine.smokePuffs.push({ x: Math.random() * 960, y: 20 + Math.random() * 55, r: 22 + Math.random() * 35, vx: (Math.random() - 0.5) * 0.4 });
  }

  document.getElementById('weatherSelect')?.addEventListener('change', (e) => {
    liveEngine.weather = e.target.value;
  });
  document.getElementById('cameraSelect')?.addEventListener('change', (e) => {
    liveEngine.camera = e.target.value;
  });
  document.getElementById('toggleOverlayBtn')?.addEventListener('click', (e) => {
    liveEngine.showOverlay = !liveEngine.showOverlay;
    e.target.textContent = `Baskı Haritası: ${liveEngine.showOverlay ? 'Açık' : 'Kapalı'}`;
  });

  requestAnimationFrame(liveEngineLoop);
}

function triggerLiveShotArc(isHomeAttack, isGoal) {
  const startX = liveEngine.ball.x;
  const startY = liveEngine.ball.y;
  const endX = isHomeAttack ? 912 : 48;
  const endY = 175 + Math.random() * 90;
  liveEngine.passArcs.push({
    x1: startX, y1: startY, x2: endX, y2: endY,
    life: 1.0, color: isGoal ? '#fde047' : '#38bdf8', width: isGoal ? 4.5 : 2.5
  });
  liveEngine.ball.vx = (endX - startX) * 0.08;
  liveEngine.ball.vy = (endY - startY) * 0.08;
  if (isGoal) liveEngine.varFlash = 1.0;
}

function stepLiveEnginePhysics() {
  const w = 960, h = 440;
  const running = Boolean(isRunning && localMatch && !localMatch.played);
  const bxNorm = liveEngine.ball.x / w;

  if (running) {
    liveEngine.possTotalTicks += 1;
    if (bxNorm > 0.5) liveEngine.possHomeTicks += 1;
    const drift = (Math.random() - 0.48) * 18;
    liveEngine.ball.vx += drift * 0.08 + (0.5 - bxNorm) * 0.25;
    liveEngine.ball.vy += (Math.random() - 0.5) * 3.4;
    if (Math.random() < 0.04) {
      const fromHome = bxNorm <= 0.55;
      const roster = fromHome ? liveEngine.homePlayers : liveEngine.awayPlayers;
      const p = roster[1 + Math.floor(Math.random() * (roster.length - 1))];
      if (p) {
        liveEngine.passArcs.push({
          x1: liveEngine.ball.x, y1: liveEngine.ball.y, x2: p.x, y2: p.y,
          life: 1.0, color: fromHome ? '#4ade80' : '#f87171', width: 2
        });
        liveEngine.ball.vx = (p.x - liveEngine.ball.x) * 0.075;
        liveEngine.ball.vy = (p.y - liveEngine.ball.y) * 0.075;
      }
    }
  } else {
    liveEngine.ball.vx += (w * 0.5 - liveEngine.ball.x) * 0.015;
    liveEngine.ball.vy += (h * 0.5 - liveEngine.ball.y) * 0.015;
  }

  liveEngine.ball.x += liveEngine.ball.vx;
  liveEngine.ball.y += liveEngine.ball.vy;
  liveEngine.ball.vx *= 0.93;
  liveEngine.ball.vy *= 0.93;

  const padX = 36, padY = 28;
  if (liveEngine.ball.x < padX) { liveEngine.ball.x = padX; liveEngine.ball.vx *= -0.7; }
  if (liveEngine.ball.x > w - padX) { liveEngine.ball.x = w - padX; liveEngine.ball.vx *= -0.7; }
  if (liveEngine.ball.y < padY) { liveEngine.ball.y = padY; liveEngine.ball.vy *= -0.7; }
  if (liveEngine.ball.y > h - padY) { liveEngine.ball.y = h - padY; liveEngine.ball.vy *= -0.7; }

  liveEngine.ball.trail.push({ x: liveEngine.ball.x, y: liveEngine.ball.y });
  if (liveEngine.ball.trail.length > 14) liveEngine.ball.trail.shift();

  const shiftX = (liveEngine.ball.x / w - 0.5) * 0.24;
  const shiftY = (liveEngine.ball.y / h - 0.5) * 0.14;

  for (const p of liveEngine.homePlayers) {
    const tx = Math.max(0.05, Math.min(0.92, p.nx + shiftX * (p.role === 'GK' ? 0.15 : 1)));
    const ty = Math.max(0.10, Math.min(0.90, p.ny + shiftY * (p.role === 'GK' ? 0.2 : 1)));
    p.x += (tx * w - p.x) * 0.055;
    p.y += (ty * h - p.y) * 0.055;
  }
  for (const p of liveEngine.awayPlayers) {
    const tx = Math.max(0.08, Math.min(0.95, p.nx + shiftX * (p.role === 'GK' ? 0.15 : 1)));
    const ty = Math.max(0.10, Math.min(0.90, p.ny + shiftY * (p.role === 'GK' ? 0.2 : 1)));
    p.x += (tx * w - p.x) * 0.055;
    p.y += (ty * h - p.y) * 0.055;
  }

  const possH = Math.round((liveEngine.possHomeTicks / Math.max(1, liveEngine.possTotalTicks)) * 100);
  const possEl = document.getElementById('hudPossession');
  const momEl = document.getElementById('hudMomentum');
  const varEl = document.getElementById('hudVarBadge');
  if (possEl) possEl.textContent = `Topa Sahip Olma: ${possH}% - ${100 - possH}%`;
  if (momEl) momEl.textContent = bxNorm > 0.62 ? 'Baskı: Ev Sahibi' : bxNorm < 0.38 ? 'Baskı: Deplasman' : 'Baskı: Dengeli';
  if (varEl) {
    if (liveEngine.varFlash > 0.05) {
      varEl.textContent = 'VAR: Kontrol Edildi ✓';
      varEl.style.background = 'rgba(34,197,94,0.28)';
    } else {
      varEl.textContent = 'VAR: Hazır';
      varEl.style.background = 'rgba(255,255,255,0.09)';
    }
  }
  liveEngine.varFlash = Math.max(0, liveEngine.varFlash - 0.015);
}

function drawPitchLines(ctx, w, h) {
  const stripes = 12;
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#14532d' : '#166534';
    ctx.fillRect(i * sw, 0, sw, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 28, w - 72, h - 56);
  ctx.beginPath(); ctx.moveTo(w / 2, 28); ctx.lineTo(w / 2, h - 28); ctx.stroke();
  ctx.beginPath(); ctx.arc(w / 2, h / 2, 58, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeRect(36, h / 2 - 95, 118, 190);
  ctx.strokeRect(w - 154, h / 2 - 95, 118, 190);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 3;
  ctx.strokeRect(22, h / 2 - 44, 14, 88);
  ctx.strokeRect(w - 36, h / 2 - 44, 14, 88);
}

function liveEngineLoop() {
  const canvas = document.getElementById('liveMatchCanvas');
  if (canvas) {
    stepLiveEnginePhysics();
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.save();

    if (liveEngine.camera === 'BALL') {
      const zoom = 1.24;
      const cx = Math.max(w / (2 * zoom), Math.min(w - w / (2 * zoom), liveEngine.ball.x));
      const cy = Math.max(h / (2 * zoom), Math.min(h - h / (2 * zoom), liveEngine.ball.y));
      ctx.translate(w / 2, h / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-cx, -cy);
    }

    drawPitchLines(ctx, w, h);

    if (liveEngine.showOverlay) {
      const grad = ctx.createRadialGradient(liveEngine.ball.x, liveEngine.ball.y, 12, liveEngine.ball.x, liveEngine.ball.y, 175);
      grad.addColorStop(0, 'rgba(253, 224, 71, 0.25)');
      grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    for (let i = liveEngine.passArcs.length - 1; i >= 0; i--) {
      const a = liveEngine.passArcs[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, a.life);
      ctx.strokeStyle = a.color;
      ctx.lineWidth = a.width;
      ctx.beginPath();
      ctx.moveTo(a.x1, a.y1);
      ctx.quadraticCurveTo((a.x1 + a.x2) / 2, Math.min(a.y1, a.y2) - 45, a.x2, a.y2);
      ctx.stroke();
      ctx.restore();
      a.life -= 0.028;
      if (a.life <= 0) liveEngine.passArcs.splice(i, 1);
    }

    for (const p of liveEngine.homePlayers) {
      ctx.fillStyle = p.role === 'GK' ? '#38bdf8' : '#ef4444';
      ctx.beginPath(); ctx.arc(p.x, p.y, 11, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    }
    for (const p of liveEngine.awayPlayers) {
      ctx.fillStyle = p.role === 'GK' ? '#a855f7' : '#facc15';
      ctx.beginPath(); ctx.arc(p.x, p.y, 11, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#090d16'; ctx.stroke();
    }

    for (let i = 0; i < liveEngine.ball.trail.length; i++) {
      const tr = liveEngine.ball.trail[i];
      ctx.fillStyle = `rgba(255,255,255,${(i / liveEngine.ball.trail.length) * 0.35})`;
      ctx.beginPath(); ctx.arc(tr.x, tr.y, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(liveEngine.ball.x, liveEngine.ball.y, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#090d16'; ctx.lineWidth = 1.5; ctx.stroke();

    if (liveEngine.weather === 'RAIN') {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
      ctx.lineWidth = 1.2;
      for (const d of liveEngine.rainDrops) {
        ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 4, d.y + d.len); ctx.stroke();
        d.x -= 2.2; d.y += d.sp;
        if (d.y > h) { d.y = -15; d.x = Math.random() * (w + 120); }
      }
    } else if (liveEngine.weather === 'FOG') {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
      for (const s of liveEngine.smokePuffs) {
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
        s.x += s.vx;
        if (s.x < -60) s.x = w + 60;
        if (s.x > w + 60) s.x = -60;
      }
    }

    if (liveEngine.varFlash > 0.05) {
      ctx.fillStyle = `rgba(34, 197, 94, ${liveEngine.varFlash * 0.24})`;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }
  requestAnimationFrame(liveEngineLoop);
}

const origRenderMyMatchUI_v15 = renderMyMatchUI;
renderMyMatchUI = function() {
  origRenderMyMatchUI_v15();
  initLiveEngine();
};

const origShowGoalAnim_v15 = showGoalAnimation;
showGoalAnimation = function(isConceded, scorer, minute) {
  initLiveEngine();
  const isHomeAttack = localMatch ? (localMatch.homeId === myTeamId ? !isConceded : isConceded) : !isConceded;
  triggerLiveShotArc(isHomeAttack, true);
  origShowGoalAnim_v15(isConceded, scorer, minute);
};
