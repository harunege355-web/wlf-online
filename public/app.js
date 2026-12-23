let ws = null;
let teamsCache = [];
let selectedMode = 'CAREER';
let myClientId = '';
let myTeamId = '';
let currentRoom = null;

const lobbyModal = document.getElementById('lobbyModal');
const modeCareerBtn = document.getElementById('modeCareerBtn');
const modeDraftBtn = document.getElementById('modeDraftBtn');
const connStatus = document.getElementById('connStatus');
const joinBtn = document.getElementById('joinBtn');
const teamSelect = document.getElementById('teamSelect');
const roomCodeInput = document.getElementById('roomCodeInput');
const playerNameInput = document.getElementById('playerNameInput');
const startWeekBtn = document.getElementById('startWeekBtn');

function wsUrl() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}`;
}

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

function renderCareer(room) {
  document.getElementById('careerView').classList.remove('hidden');
  document.getElementById('draftView').classList.add('hidden');
  document.getElementById('weekBadge').classList.remove('hidden');
  startWeekBtn.classList.remove('hidden');

  const activeWeek = room.liveWeek ? room.liveWeek.week : Math.min(34, room.currentWeek);
  document.getElementById('weekBadge').innerHTML = `Hafta: <strong>${Math.min(34, activeWeek)} / 34</strong>`;
  document.getElementById('liveWeekTitle').textContent = room.liveWeek
    ? `Hafta ${room.liveWeek.week} — ${room.liveWeek.minute}' (${room.liveWeek.finished ? 'Bitti' : 'Canlı'})`
    : `Hafta ${Math.min(34, room.currentWeek)} — 9 Maç Hazır`;

  startWeekBtn.disabled = Boolean(room.liveWeek && room.liveWeek.active) || room.currentWeek > 34;

  const weekObj = room.liveWeek || room.schedule[Math.min(33, room.currentWeek - 1)];
  const matches = weekObj ? weekObj.matches : [];
  const teamMap = Object.fromEntries((room.teams || teamsCache).map((t) => [t.id, t]));

  document.getElementById('matchesGrid').innerHTML = matches
    .map((m) => {
      const h = teamMap[m.homeId]?.short || m.homeId;
      const a = teamMap[m.awayId]?.short || m.awayId;
      const evHtml = (m.events || [])
        .slice(0, 4)
        .map((e) => `<li>${e.text}</li>`)
        .join('');
      return `
        <div class="match-box">
          <div class="match-top">
            <span>${h}</span>
            <span class="match-score">${m.homeScore} - ${m.awayScore}</span>
            <span>${a}</span>
          </div>
          <div class="muted">xG: ${m.homeXg.toFixed(2)} - ${m.awayXg.toFixed(2)}</div>
          <ul class="match-events">${evHtml || '<li>Henüz olay yok</li>'}</ul>
        </div>
      `;
    })
    .join('');

  document.getElementById('standingsBody').innerHTML = (room.standings || [])
    .map(
      (s, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${s.name}</td>
        <td>${s.played}</td>
        <td>${s.won}</td>
        <td>${s.drawn}</td>
        <td>${s.lost}</td>
        <td>${s.gd}</td>
        <td><strong>${s.pts}</strong></td>
      </tr>
    `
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
        </div>
      `;
    })
    .join('');

  document.getElementById('feedList').innerHTML = (room.feed || [])
    .map((f) => `<li><strong>[${f.time}]</strong> ${f.text}</li>`)
    .join('');
}

function renderDraft(room) {
  document.getElementById('careerView').classList.add('hidden');
  document.getElementById('draftView').classList.remove('hidden');
  document.getElementById('weekBadge').classList.add('hidden');
  startWeekBtn.classList.add('hidden');

  const d = room.draft;
  const phaseLabel = d.phase === 'DONE' ? 'Tamamlandı' : d.phase === 'PROTECT' ? 'Koruma Seçimi' : 'Takas Seçimi';
  document.getElementById('draftStatusBadge').textContent = `Tur ${d.round} / ${d.maxRounds} — ${phaseLabel}`;

  const slots = d.slots || [];
  document.getElementById('draftBoards').innerHTML = slots
    .map((slot) => {
      const isMine = slot.clientId === myClientId;
      const rows = (slot.squad || [])
        .map((p) => {
          let actionBtn = '';
          if (d.phase === 'PROTECT' && isMine) {
            actionBtn = `<button class="btn btn-accent" onclick="draftProtect('${p.id}')">Koru</button>`;
          } else if (d.phase === 'PICK' && !isMine) {
            actionBtn = `<button class="btn btn-primary" onclick="draftPick('${p.id}')">Al</button>`;
          }
          return `
            <div class="squad-row">
              <span><strong>${p.name}</strong> <span class="muted">(${p.pos} · ${p.ovr})</span></span>
              ${actionBtn}
            </div>
          `;
        })
        .join('');

      return `
        <div class="squad-card">
          <h3>${slot.teamName} <span class="muted">(${slot.name})</span></h3>
          ${rows || '<div class="muted">Oyuncu yok</div>'}
        </div>
      `;
    })
    .join('');

  document.getElementById('draftHistory').innerHTML = (d.history || [])
    .map((h) => `<li>${h}</li>`)
    .join('');

  document.getElementById('draftFeedList').innerHTML = (room.feed || [])
    .map((f) => `<li><strong>[${f.time}]</strong> ${f.text}</li>`)
    .join('');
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

function placeBid(playerId, amount) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: 'place_bid', playerId, amount }));
}

function draftProtect(playerId) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: 'draft_protect', playerId }));
}

function draftPick(playerId) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: 'draft_pick', playerId }));
}

window.placeBid = placeBid;
window.draftProtect = draftProtect;
window.draftPick = draftPick;

document.querySelectorAll('[data-mentality]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-mentality]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    if (!currentRoom || !currentRoom.liveWeek || !ws || ws.readyState !== WebSocket.OPEN) return;
    const myMatch = currentRoom.liveWeek.matches.find(
      (m) => m.homeId === myTeamId || m.awayId === myTeamId
    );
    if (!myMatch) return;
    ws.send(
      JSON.stringify({
        type: 'set_match_mentality',
        matchId: myMatch.id,
        mentality: btn.dataset.mentality
      })
    );
  });
});

startWeekBtn.addEventListener('click', () => {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: 'start_week' }));
});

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
    } else if (msg.type === 'joined' || msg.type === 'room_sync' || msg.type === 'week_start' || msg.type === 'week_end') {
      if (msg.type === 'joined') lobbyModal.classList.add('hidden');
      renderRoom(msg.room);
    } else if (msg.type === 'week_tick' && currentRoom) {
      currentRoom.liveWeek = msg.liveWeek;
      renderCareer(currentRoom);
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
