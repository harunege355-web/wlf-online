let ws = null;
let teamsCache = [];
let selectedMode = 'CAREER';
let myClientId = '';
let myTeamId = '';
let currentRoom = null;

let localMatch = null;
let simTimer = null;
let simSpeed = 1;
let isRunning = false;
let morale = 75;
let subsLeft = 5;
let shoutBoost = { attack: 1.0, concede: 1.0 };
let pressAskedForWeek = 0;

const PRESS_QUESTIONS = [
  {
    q: 'Yorumcu: "Taraftar senden bu hafta agresif bir futbol bekliyor, planın ne?"',
    opts: [
      { label: 'Hücumla ezeceğiz! (Morale +8, Hücum +)', morale: 8, atk: 1.15, def: 1.12 },
      { label: 'Dengeli kalıp hata yapmayalım. (Morale +4)', morale: 4, atk: 1.0, def: 1.0 }
    ]
  },
  {
    q: 'Yorumcu: "Rakip formda görünüyor, kadroda baskı hisseden var mı?"',
    opts: [
      { label: 'Bizim takım büyük maçların takımı. (Morale +6)', morale: 6, atk: 1.06, def: 0.96 },
      { label: 'Savunma disiplinini önceleyeceğiz. (Defans +)', morale: 3, atk: 0.92, def: 0.85 }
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

function wsUrl() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}`;
}

function showGoalToast(payload) {
  const stack = document.getElementById('toastStack');
  const el = document.createElement('div');
  el.className = 'toast-item';
  el.innerHTML = `<strong>GOL! (H${payload.week} · ${payload.minute}')</strong><br/>${payload.scorer} — ${payload.matchLabel}`;
  stack.prepend(el);
  setTimeout(() => el.remove(), 4500);
}

function showGoalAnimation(isConceded, scorer, minute) {
  const banner = document.getElementById('goalBanner');
  const title = document.getElementById('goalBannerTitle');
  const sub = document.getElementById('goalBannerSub');
  banner.classList.toggle('conceded', isConceded);
  title.textContent = isConceded ? 'GOL YEDİK!' : 'GOOOOOL!';
  sub.textContent = `${scorer} · ${minute}'`;
  banner.classList.remove('hidden');
  setTimeout(() => banner.classList.add('hidden'), 2200);
}

function switchTab(tabName) {
  document.querySelectorAll('.nav-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `tab-${tabName}`));
}

document.querySelectorAll('.nav-tab').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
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

function pickScorer(squad) {
  const outfield = squad.filter((p) => p.pos !== 'KL');
  const pool = outfield.length ? outfield : squad;
  const weighted = [];
  for (const p of pool) {
    const w = p.pos === 'FV' ? 5 : p.pos === 'OS' ? 3 : 1;
    for (let i = 0; i < w; i++) weighted.push(p);
  }
  return weighted[Math.floor(Math.random() * weighted.length)];
}

function pickCardPlayer(squad) {
  const pool = squad.filter((p) => p.pos !== 'KL');
  const list = pool.length ? pool : squad;
  return list[Math.floor(Math.random() * list.length)];
}

function mentalityMod(m) {
  if (m === 'OFFENSIVE') return { attack: 1.38, concede: 1.32 };
  if (m === 'DEFENSIVE') return { attack: 0.72, concede: 0.68 };
  return { attack: 1.0, concede: 1.0 };
}

function stepLocalMatch() {
  if (!localMatch || localMatch.played || !currentRoom) return;
  const teams = currentRoom.teams || teamsCache;
  const homeTeam = teams.find((t) => t.id === localMatch.homeId);
  const awayTeam = teams.find((t) => t.id === localMatch.awayId);
  const homeSquad = currentRoom.squads[localMatch.homeId] || [];
  const awaySquad = currentRoom.squads[localMatch.awayId] || [];

  localMatch.minute = Math.min(90, (localMatch.minute || 0) + 2);
  const hMod = mentalityMod(localMatch.homeMentality || 'BALANCED');
  const aMod = mentalityMod(localMatch.awayMentality || 'BALANCED');
  const isHomeMine = localMatch.homeId === myTeamId;

  const myAtk = (isHomeMine ? hMod.attack : aMod.attack) * shoutBoost.attack * (0.85 + morale / 350);
  const myDef = (isHomeMine ? hMod.concede : aMod.concede) * shoutBoost.concede;
  const oppAtk = isHomeMine ? aMod.attack : hMod.attack;
  const oppDef = isHomeMine ? aMod.concede : hMod.concede;

  const hPow = ((homeTeam?.power || 78) / 80) * (isHomeMine ? myAtk : oppAtk);
  const aPow = ((awayTeam?.power || 78) / 80) * (!isHomeMine ? myAtk : oppAtk);

  if (Math.random() < 0.15 * hPow * (isHomeMine ? oppDef : myDef)) {
    localMatch.homeShots += 1;
    localMatch.homeXg = Number((localMatch.homeXg + 0.08 + Math.random() * 0.3).toFixed(2));
    if (Math.random() < 0.35) {
      const scorer = pickScorer(homeSquad);
      localMatch.homeScore += 1;
      localMatch.events.unshift({
        minute: localMatch.minute,
        type: 'GOAL',
        player: scorer?.name || 'Oyuncu',
        teamShort: homeTeam?.short || '',
        text: `${localMatch.minute}' GOL! ${scorer?.name || 'Oyuncu'} (${homeTeam?.short})`
      });
      showGoalAnimation(!isHomeMine, scorer?.name || 'Oyuncu', localMatch.minute);
    }
  }

  if (Math.random() < 0.14 * aPow * (!isHomeMine ? oppDef : myDef)) {
    localMatch.awayShots += 1;
    localMatch.awayXg = Number((localMatch.awayXg + 0.08 + Math.random() * 0.28).toFixed(2));
    if (Math.random() < 0.34) {
      const scorer = pickScorer(awaySquad);
      localMatch.awayScore += 1;
      localMatch.events.unshift({
        minute: localMatch.minute,
        type: 'GOAL',
        player: scorer?.name || 'Oyuncu',
        teamShort: awayTeam?.short || '',
        text: `${localMatch.minute}' GOL! ${scorer?.name || 'Oyuncu'} (${awayTeam?.short})`
      });
      showGoalAnimation(isHomeMine, scorer?.name || 'Oyuncu', localMatch.minute);
    }
  }

  if (Math.random() < 0.05) {
    const side = Math.random() < 0.5 ? 'home' : 'away';
    const p = pickCardPlayer(side === 'home' ? homeSquad : awaySquad);
    localMatch.events.unshift({
      minute: localMatch.minute,
      type: 'CARD',
      text: `${localMatch.minute}' Sarı kart: ${p?.name || 'Oyuncu'} (${side === 'home' ? homeTeam?.short : awayTeam?.short})`
    });
  }

  localMatch.events = localMatch.events.slice(0, 16);
  renderMyMatchUI();

  if (localMatch.minute >= 90) {
    stopLocalTimer();
    localMatch.played = true;
    ws.send(JSON.stringify({ type: 'submit_my_match', week: localMatch.weekNum, match: localMatch }));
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
  outSel.innerHTML = squad.slice(0, 11).map((p) => `<option value="${p.id}">Çıkan: ${p.name} (${p.pos} · ${p.ovr})</option>`).join('');
  inSel.innerHTML = squad.slice(11).map((p) => `<option value="${p.id}">Giren: ${p.name} (${p.pos} · ${p.ovr})</option>`).join('');
  if (!inSel.innerHTML) {
    inSel.innerHTML = squad.map((p) => `<option value="${p.id}">Giren: ${p.name} (${p.pos} · ${p.ovr})</option>`).join('');
  }
  document.getElementById('subInfo').textContent = `Kalan değişiklik hakkı: ${subsLeft}`;
}

function renderMyMatchUI() {
  if (!currentRoom || !localMatch) return;
  const teamMap = Object.fromEntries((currentRoom.teams || teamsCache).map((t) => [t.id, t]));
  const h = teamMap[localMatch.homeId];
  const a = teamMap[localMatch.awayId];

  document.getElementById('myMatchTitle').textContent = `Hafta ${localMatch.weekNum} — Senin Maçın`;
  document.getElementById('homeName').textContent = h?.name || localMatch.homeId;
  document.getElementById('awayName').textContent = a?.name || localMatch.awayId;
  document.getElementById('homeMent').textContent = localMatch.homeMentality || 'BALANCED';
  document.getElementById('awayMent').textContent = localMatch.awayMentality || 'BALANCED';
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
      localMatch.events.unshift({ minute: localMatch.minute || 0, type: 'SHOUT', text: `${localMatch.minute || 0}' Talimat: "Daha hırslı oynayın!"` });
    } else if (type === 'PRESS') {
      shoutBoost = { attack: 1.24, concede: 1.2 };
      localMatch.events.unshift({ minute: localMatch.minute || 0, type: 'SHOUT', text: `${localMatch.minute || 0}' Talimat: "Önde basın!"` });
    } else {
      shoutBoost = { attack: 0.9, concede: 0.76 };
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

  const { weekNum, match, alreadyPlayed } = getMyWeekMatch(room);
  if (match && (!localMatch || localMatch.id !== match.id || localMatch.weekNum !== weekNum || alreadyPlayed)) {
    stopLocalTimer();
    subsLeft = 5;
    shoutBoost = { attack: 1.0, concede: 1.0 };
    localMatch = {
      ...match,
      weekNum,
      minute: alreadyPlayed ? 90 : (match.minute || 0),
      played: alreadyPlayed,
      events: match.events || []
    };
    if (!alreadyPlayed && pressAskedForWeek !== weekNum) {
      pressAskedForWeek = weekNum;
      openPressModal();
    }
  }
  populateSubSelects();
  renderMyMatchUI();

  document.getElementById('standingsBody').innerHTML = (room.standings || [])
    .map(
      (s, i) => `
      <tr>
        <td>${i + 1}</td><td>${s.name}</td><td>${s.played}</td><td>${s.won}</td>
        <td>${s.drawn}</td><td>${s.lost}</td><td>${s.gf}</td><td>${s.ga}</td><td>${s.gd}</td><td><strong>${s.pts}</strong></td>
      </tr>`
    )
    .join('');

  document.getElementById('marketList').innerHTML = (room.market || [])
    .map((p) => {
      const nextBid = p.highestBid + 2;
      return `
        <div class="market-item">
          <div>
            <strong>${p.name}</strong> <span class="muted">(${p.pos} · ${p.ovr})</span>
            <div class="muted">€${p.highestBid}M ${p.highestBidderName ? '· ' + p.highestBidderName : ''}</div>
          </div>
          <button class="btn btn-ghost" onclick="placeBid('${p.id}', ${nextBid})">+€2M</button>
        </div>`;
    })
    .join('');

  document.getElementById('feedList').innerHTML = (room.feed || [])
    .map((f) => `<li><strong>[${f.time}]</strong> ${f.text}</li>`)
    .join('');
}

function renderDraft(room) {
  document.getElementById('careerView').classList.add('hidden');
  document.getElementById('careerNav').classList.add('hidden');
  document.getElementById('draftView').classList.remove('hidden');
  document.getElementById('weekBadge').textContent = 'DRAFT MODU';

  const d = room.draft;
  const label = d.phase === 'DONE' ? 'Tamamlandı' : d.phase === 'PROTECT' ? 'Koruma Seçimi' : 'Takas Seçimi';
  document.getElementById('draftStatusBadge').textContent = `Tur ${d.round} / ${d.maxRounds} — ${label}`;

  document.getElementById('draftBoards').innerHTML = (d.slots || [])
    .map((slot) => {
      const isMine = slot.clientId === myClientId;
      const rows = (slot.squad || [])
        .map((p) => {
          let btn = '';
          if (d.phase === 'PROTECT' && isMine) btn = `<button class="btn btn-accent" onclick="draftProtect('${p.id}')">Koru</button>`;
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

document.querySelectorAll('[data-mentality]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-mentality]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    if (!localMatch || localMatch.played) return;
    if (localMatch.homeId === myTeamId) localMatch.homeMentality = btn.dataset.mentality;
    else if (localMatch.awayId === myTeamId) localMatch.awayMentality = btn.dataset.mentality;
    renderMyMatchUI();
  });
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
