const path = require('path');
const crypto = require('crypto');
const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const PORT = process.env.PORT || 3000;

const SUPER_LIG_TEAMS = [
  { id: 'GS', name: 'Galatasaray', short: 'GS', power: 87 },
  { id: 'FB', name: 'Fenerbahçe', short: 'FB', power: 87 },
  { id: 'BJK', name: 'Beşiktaş', short: 'BJK', power: 84 },
  { id: 'TS', name: 'Trabzonspor', short: 'TS', power: 82 },
  { id: 'BAS', name: 'Başakşehir', short: 'BAŞ', power: 80 },
  { id: 'SAM', name: 'Samsunspor', short: 'SAM', power: 79 },
  { id: 'EYP', name: 'Eyüpspor', short: 'EYÜ', power: 78 },
  { id: 'GOZ', name: 'Göztepe', short: 'GÖZ', power: 78 },
  { id: 'KON', name: 'Konyaspor', short: 'KON', power: 77 },
  { id: 'ANT', name: 'Antalyaspor', short: 'ANT', power: 76 },
  { id: 'KAS', name: 'Kasımpaşa', short: 'KAS', power: 77 },
  { id: 'ALA', name: 'Alanyaspor', short: 'ALA', power: 76 },
  { id: 'SIV', name: 'Sivasspor', short: 'SİV', power: 76 },
  { id: 'KAY', name: 'Kayserispor', short: 'KAY', power: 75 },
  { id: 'GAZ', name: 'Gaziantep FK', short: 'GAZ', power: 75 },
  { id: 'RIZ', name: 'Çaykur Rizespor', short: 'RİZ', power: 76 },
  { id: 'BOD', name: 'Bodrum FK', short: 'BOD', power: 74 },
  { id: 'HAT', name: 'Hatayspor', short: 'HAT', power: 74 }
];

const DERBY_PAIRS = new Set([
  'GS|FB', 'FB|GS', 'GS|BJK', 'BJK|GS', 'FB|BJK', 'BJK|FB', 'TS|FB', 'FB|TS', 'TS|GS', 'GS|TS'
]);

const SQUAD_TEMPLATES = {
  GS: [
    { name: 'Fernando Muslera', pos: 'KL', ovr: 84 },
    { name: 'Davinson Sánchez', pos: 'DF', ovr: 85 },
    { name: 'Abdülkerim Bardakcı', pos: 'DF', ovr: 81 },
    { name: 'Lucas Torreira', pos: 'OS', ovr: 85 },
    { name: 'Gabriel Sara', pos: 'OS', ovr: 84 },
    { name: 'Dries Mertens', pos: 'OS', ovr: 82 },
    { name: 'Barış Alper Yılmaz', pos: 'FV', ovr: 83 },
    { name: 'Victor Osimhen', pos: 'FV', ovr: 88 },
    { name: 'Mauro Icardi', pos: 'FV', ovr: 86 },
    { name: 'Yunus Akgün', pos: 'OS', ovr: 81 },
    { name: 'Kaan Ayhan', pos: 'DF', ovr: 79 },
    { name: 'Roland Sallai', pos: 'FV', ovr: 79 },
    { name: 'Berkan Kutlu', pos: 'OS', ovr: 77 },
    { name: 'Elias Jelert', pos: 'DF', ovr: 77 }
  ],
  FB: [
    { name: 'Dominik Livaković', pos: 'KL', ovr: 84 },
    { name: 'Çağlar Söyüncü', pos: 'DF', ovr: 82 },
    { name: 'Alexander Djiku', pos: 'DF', ovr: 82 },
    { name: 'Fred', pos: 'OS', ovr: 84 },
    { name: 'Sofyan Amrabat', pos: 'OS', ovr: 83 },
    { name: 'Sebastian Szymański', pos: 'OS', ovr: 83 },
    { name: 'Dušan Tadić', pos: 'FV', ovr: 84 },
    { name: 'Allan Saint-Maximin', pos: 'FV', ovr: 83 },
    { name: 'Youssef En-Nesyri', pos: 'FV', ovr: 85 },
    { name: 'İrfan Can Kahveci', pos: 'OS', ovr: 81 },
    { name: 'Bright Osayi-Samuel', pos: 'DF', ovr: 80 },
    { name: 'Edin Džeko', pos: 'FV', ovr: 82 },
    { name: 'Mert Hakan Yandaş', pos: 'OS', ovr: 77 },
    { name: 'Jayden Oosterwolde', pos: 'DF', ovr: 79 }
  ],
  BJK: [
    { name: 'Mert Günok', pos: 'KL', ovr: 82 },
    { name: 'Gabriel Paulista', pos: 'DF', ovr: 82 },
    { name: 'Arthur Masuaku', pos: 'DF', ovr: 79 },
    { name: 'Gedson Fernandes', pos: 'OS', ovr: 83 },
    { name: 'Al-Musrati', pos: 'OS', ovr: 81 },
    { name: 'Rafa Silva', pos: 'OS', ovr: 85 },
    { name: 'Milot Rashica', pos: 'FV', ovr: 80 },
    { name: 'Ciro Immobile', pos: 'FV', ovr: 85 },
    { name: 'Semih Kılıçsoy', pos: 'FV', ovr: 80 },
    { name: 'João Mário', pos: 'OS', ovr: 79 },
    { name: 'Jonas Svensson', pos: 'DF', ovr: 78 },
    { name: 'Salih Uçan', pos: 'OS', ovr: 78 },
    { name: 'Mustafa Hekimoğlu', pos: 'FV', ovr: 75 }
  ],
  TS: [
    { name: 'Uğurcan Çakır', pos: 'KL', ovr: 84 },
    { name: 'Stefan Savić', pos: 'DF', ovr: 82 },
    { name: 'Pedro Malheiro', pos: 'DF', ovr: 78 },
    { name: 'Okay Yokuşlu', pos: 'OS', ovr: 80 },
    { name: 'Ozan Tufan', pos: 'OS', ovr: 78 },
    { name: 'Edin Višća', pos: 'FV', ovr: 80 },
    { name: 'Muhammed Cham', pos: 'OS', ovr: 80 },
    { name: 'Simon Banza', pos: 'FV', ovr: 82 },
    { name: 'Denis Drăguș', pos: 'FV', ovr: 78 },
    { name: 'Arseniy Batahov', pos: 'DF', ovr: 77 },
    { name: 'Eren Elmalı', pos: 'DF', ovr: 78 },
    { name: 'Enis Bardhi', pos: 'OS', ovr: 77 }
  ]
};

const GENERIC_NAMES = [
  ['Emre Demir', 'KL', 76], ['Kaan Yıldız', 'DF', 77], ['Burak Aksoy', 'DF', 76],
  ['Serkan Kaya', 'OS', 78], ['Hakan Çelik', 'OS', 77], ['Tolga Arslan', 'OS', 76],
  ['Onur Şahin', 'FV', 78], ['Cenk Aydın', 'FV', 77], ['Umut Koç', 'FV', 75],
  ['Doğukan Kurt', 'DF', 75], ['Yusuf Özdemir', 'OS', 76], ['Mertcan Yılmaz', 'FV', 74],
  ['Arda Güneş', 'OS', 74]
];

function buildSquad(teamId, teamName) {
  const tpl = SQUAD_TEMPLATES[teamId];
  const baseList = tpl
    ? tpl
    : GENERIC_NAMES.map(([name, pos, ovr], idx) => ({
        name: `${name} (${teamName.split(' ')[0]})`,
        pos,
        ovr: ovr + (idx % 2)
      }));

  return baseList.map((p, i) => ({
    id: `${teamId}_${i + 1}_${crypto.randomBytes(2).toString('hex')}`,
    name: p.name,
    pos: p.pos,
    ovr: p.ovr,
    stamina: 100,
    injuredWeeks: 0,
    bannedWeeks: 0,
    rating: 6.5
  }));
}


const MATCH_DAYS = ['Cmt', 'Paz', 'Pzt'];
function assignMatchDay(matchIdx, totalMatches) {
  if (matchIdx === 0) return 'Cmt';
  if (matchIdx === totalMatches - 1) return 'Pzt';
  if (matchIdx % 3 === 0) return 'Pzt';
  if (matchIdx % 2 === 1) return 'Cmt';
  return 'Paz';
}

function generateRoundRobin34(teams) {
  const ids = teams.map((t) => t.id);
  const n = ids.length;
  const halfRounds = n - 1;
  const firstHalf = [];
  const arr = [...ids];

  for (let r = 0; r < halfRounds; r++) {
    const matches = [];
    for (let i = 0; i < n / 2; i++) {
      const home = arr[i];
      const away = arr[n - 1 - i];
      const swap = r % 2 === 1 && i === 0;
      matches.push({
        id: `W${r + 1}_M${i + 1}`,
        matchDay: assignMatchDay(i, n / 2),
        homeId: swap ? away : home,
        awayId: swap ? home : away,
        played: false,
        homeScore: 0,
        awayScore: 0,
        homeXg: 0,
        awayXg: 0,
        homeShots: 0,
        awayShots: 0,
        homeMentality: 'BALANCED',
        awayMentality: 'BALANCED',
        events: []
      });
    }
    firstHalf.push(matches);
    const fixed = arr[0];
    const rest = arr.slice(1);
    rest.unshift(rest.pop());
    arr.splice(0, arr.length, fixed, ...rest);
  }

  const schedule = [];
  firstHalf.forEach((matches, idx) => {
    schedule.push({ week: idx + 1, matches, completed: false });
  });
  firstHalf.forEach((matches, idx) => {
    const weekNum = halfRounds + idx + 1;
    schedule.push({
      week: weekNum,
      completed: false,
      matches: matches.map((m, mIdx) => ({
        id: `W${weekNum}_M${mIdx + 1}`,
        matchDay: m.matchDay || assignMatchDay(mIdx, matches.length),
        homeId: m.awayId,
        awayId: m.homeId,
        played: false,
        homeScore: 0,
        awayScore: 0,
        homeXg: 0,
        awayXg: 0,
        homeShots: 0,
        awayShots: 0,
        homeMentality: 'BALANCED',
        awayMentality: 'BALANCED',
        events: []
      }))
    });
  });

  return schedule;
}

const MARKET_PLAYERS = [
  { id: 'm1', name: 'Kerem Aktürkoğlu', pos: 'FV', ovr: 84, value: 18 },
  { id: 'm2', name: 'Orkun Kökçü', pos: 'OS', ovr: 85, value: 24 },
  { id: 'm3', name: 'Ferdi Kadıoğlu', pos: 'DF', ovr: 84, value: 22 },
  { id: 'm4', name: 'Altay Bayındır', pos: 'KL', ovr: 80, value: 9 },
  { id: 'm5', name: 'Yusuf Yazıcı', pos: 'OS', ovr: 81, value: 12 }
];

const rooms = new Map();
const activeWeekSimTimers = new Map();

app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

function createInitialStandings() {
  const map = {};
  for (const t of SUPER_LIG_TEAMS) {
    map[t.id] = {
      teamId: t.id,
      name: t.name,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      pts: 0
    };
  }
  return map;
}

function createDraftState() {
  return {
    maxRounds: 3,
    round: 1,
    phase: 'PROTECT',
    phaseDeadline: Date.now() + 60000,
    slots: [],
    protectedByRound: {},
    picksByRound: {},
    history: [],
    lastSwapSummary: ''
  };
}

function createRoom(code, mode) {
  const cleanMode = mode === 'DRAFT' ? 'DRAFT' : 'CAREER';
  const squads = {};
  const budgets = {};
  const tactics = {};

  for (const t of SUPER_LIG_TEAMS) {
    const sq = buildSquad(t.id, t.name);
    squads[t.id] = sq;
    budgets[t.id] = t.power >= 84 ? 65 : t.power >= 80 ? 45 : 30;
    tactics[t.id] = {
      formation: '4-3-3',
      mentality: 'BALANCED',
      press: 'MID',
      tempo: 'NORMAL',
      startingXIIds: sq.slice(0, 11).map((p) => p.id)
    };
  }

  const room = {
    code,
    mode: cleanMode,
    maxPlayers: cleanMode === 'DRAFT' ? 2 : 18,
    players: {},
    lockedTeams: {},
    squads,
    budgets,
    tactics,
    transfers: [],
    loans: [],
    freeAgents: [
      { id: 'fa1', name: 'Mertcan Demir', pos: 'OS', ovr: 79, wage: 3, stamina: 100, injuredWeeks: 0, bannedWeeks: 0, rating: 6.5 },
      { id: 'fa2', name: 'Kerem Yılmaz', pos: 'DF', ovr: 78, wage: 2, stamina: 100, injuredWeeks: 0, bannedWeeks: 0, rating: 6.5 },
      { id: 'fa3', name: 'Emirhan Kaya', pos: 'FV', ovr: 80, wage: 4, stamina: 100, injuredWeeks: 0, bannedWeeks: 0, rating: 6.5 },
      { id: 'fa4', name: 'Deniz Arslan', pos: 'KL', ovr: 77, wage: 2, stamina: 100, injuredWeeks: 0, bannedWeeks: 0, rating: 6.5 }
    ],
    season: 1,
    formHistory: {},
    yellowCards: {},
    schedule: generateRoundRobin34(SUPER_LIG_TEAMS),
    currentWeek: 1,
    standings: createInitialStandings(),
    market: MARKET_PLAYERS.map((p) => ({
      ...p,
      highestBid: p.value,
      highestBidderName: null,
      highestBidderTeamId: null
    })),
    feed: [
      {
        time: 'LOBİ',
        text:
          cleanMode === 'DRAFT'
            ? `Draft odası ${code} açıldı (Maks. 2 kişi, 60sn tur sayacı, 3 tur takas + koruma).`
            : `Kariyer odası ${code} açıldı. 2D saha üzerinde İlk 11 seçimi + taraftar atmosferi aktif.`
      }
    ],
    weekProgress: {},
    bgMatchesState: {},
    draft: createDraftState()
  };

  rooms.set(code, room);
  return room;
}

function pushFeed(room, text) {
  const now = new Date();
  const time = now.toTimeString().slice(0, 5);
  room.feed.unshift({ time, text });
  room.feed = room.feed.slice(0, 45);
}

function getSortedStandings(room) {
  return Object.values(room.standings).sort(
    (a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.name.localeCompare(b.name, 'tr')
  );
}

function getTop5Set(room) {
  const sorted = getSortedStandings(room);
  return new Set(sorted.slice(0, 5).map((s) => s.teamId));
}

function computeTeamEffectivePower(room, teamId) {
  const baseTeam = SUPER_LIG_TEAMS.find((t) => t.id === teamId);
  const basePower = baseTeam ? baseTeam.power : 76;
  const squad = room.squads[teamId] || [];
  const tac = room.tactics[teamId];
  const xiIds = new Set(tac?.startingXIIds || squad.slice(0, 11).map((p) => p.id));
  const xi = squad.filter((p) => xiIds.has(p.id) && (p.injuredWeeks || 0) === 0 && (p.bannedWeeks || 0) === 0);
  if (!xi.length) return basePower;
  const avgOvr = xi.reduce((acc, p) => acc + (p.ovr || 76), 0) / xi.length;
  const form = (room.formHistory && room.formHistory[teamId]) || [];
  const formBonus = form.reduce((acc, r) => acc + (r === 'G' ? 0.45 : r === 'B' ? 0.1 : -0.35), 0);
  const posMatch = xi.filter((p) => p.pos === 'KL' || p.pos === 'DF' || p.pos === 'OS' || p.pos === 'FV').length;
  const chemBonus = (posMatch / 11) * 1.1;
  return avgOvr * 0.65 + basePower * 0.35 + formBonus + chemBonus;
}

function pickScorer(squad, xiIds) {
  const xi = squad.filter((p) => xiIds.has(p.id) && p.pos !== 'KL' && (p.injuredWeeks || 0) === 0 && (p.bannedWeeks || 0) === 0);
  const pool = xi.length ? xi : squad.filter((p) => p.pos !== 'KL');
  const fallback = pool.length ? pool : squad;
  const weighted = [];
  for (const p of fallback) {
    const w = (p.pos === 'FV' ? 6 : p.pos === 'OS' ? 3 : 1) * Math.max(1, (p.ovr || 75) - 65);
    for (let i = 0; i < Math.min(25, Math.round(w / 10)); i++) weighted.push(p);
  }
  return weighted[Math.floor(Math.random() * weighted.length)] || fallback[0];
}

function broadcastRoom(room, payload) {
  const raw = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === client.OPEN && client.meta && client.meta.roomCode === room.code) {
      client.send(raw);
    }
  }
}

function applyMatchToStandings(room, m) {
  const hs = room.standings[m.homeId];
  const as = room.standings[m.awayId];
  if (!hs || !as) return;
  hs.played += 1;
  as.played += 1;
  hs.gf += m.homeScore;
  hs.ga += m.awayScore;
  as.gf += m.awayScore;
  as.ga += m.homeScore;
  hs.gd = hs.gf - hs.ga;
  as.gd = as.gf - as.ga;
  room.formHistory = room.formHistory || {};
  room.formHistory[m.homeId] = room.formHistory[m.homeId] || [];
  room.formHistory[m.awayId] = room.formHistory[m.awayId] || [];

  if (m.homeScore > m.awayScore) {
    hs.won += 1;
    hs.pts += 3;
    as.lost += 1;
    room.formHistory[m.homeId] = [...room.formHistory[m.homeId], 'G'].slice(-5);
    room.formHistory[m.awayId] = [...room.formHistory[m.awayId], 'M'].slice(-5);
  } else if (m.awayScore > m.homeScore) {
    as.won += 1;
    as.pts += 3;
    hs.lost += 1;
    room.formHistory[m.awayId] = [...room.formHistory[m.awayId], 'G'].slice(-5);
    room.formHistory[m.homeId] = [...room.formHistory[m.homeId], 'M'].slice(-5);
  } else {
    hs.drawn += 1;
    as.drawn += 1;
    hs.pts += 1;
    as.pts += 1;
    room.formHistory[m.homeId] = [...room.formHistory[m.homeId], 'B'].slice(-5);
    room.formHistory[m.awayId] = [...room.formHistory[m.awayId], 'B'].slice(-5);
  }
}

function tickFitnessAfterWeek(room) {
  for (const teamId of Object.keys(room.squads)) {
    for (const p of room.squads[teamId]) {
      if (p.injuredWeeks > 0) p.injuredWeeks -= 1;
      if (p.bannedWeeks > 0) p.bannedWeeks -= 1;
      p.stamina = Math.min(100, (p.stamina ?? 100) + 22);
    }
  }
}

function shouldNotifyMatchGoal(room, homeId, awayId) {
  const top5 = getTop5Set(room);
  const isDerby = DERBY_PAIRS.has(`${homeId}|${awayId}`);
  return { notify: isDerby || top5.has(homeId) || top5.has(awayId), isDerby };
}

function ensureBackgroundWeekSim(room, weekNum) {
  if (room.mode !== 'CAREER') return;
  const key = `${room.code}:${weekNum}`;
  if (activeWeekSimTimers.has(key)) return;

  const weekObj = room.schedule[weekNum - 1];
  if (!weekObj || weekObj.completed) return;

  const humanTeams = new Set(Object.values(room.players).map((p) => p.teamId));
  const bgMatches = weekObj.matches.filter(
    (m) => !humanTeams.has(m.homeId) && !humanTeams.has(m.awayId)
  );

  room.bgMatchesState[weekNum] = room.bgMatchesState[weekNum] || {};
  for (const m of bgMatches) {
    if (!room.bgMatchesState[weekNum][m.id]) {
      room.bgMatchesState[weekNum][m.id] = {
        ...m,
        minute: 0,
        played: false,
        homeScore: 0,
        awayScore: 0,
        homeXg: 0,
        awayXg: 0,
        homeShots: 0,
        awayShots: 0,
        events: []
      };
    }
  }

  const timer = setInterval(() => {
    const r = rooms.get(room.code);
    if (!r || r.schedule[weekNum - 1]?.completed) {
      clearInterval(timer);
      activeWeekSimTimers.delete(key);
      return;
    }

    const bgMap = r.bgMatchesState[weekNum] || {};
    let anyFinished = false;

    for (const tpl of bgMatches) {
      const live = bgMap[tpl.id];
      if (!live || live.played) continue;

      live.minute = Math.min(90, live.minute + 3);
      const hTeam = SUPER_LIG_TEAMS.find((t) => t.id === live.homeId);
      const aTeam = SUPER_LIG_TEAMS.find((t) => t.id === live.awayId);
      const { notify, isDerby } = shouldNotifyMatchGoal(r, live.homeId, live.awayId);

      const hEff = computeTeamEffectivePower(r, live.homeId) + 2.2;
      const aEff = computeTeamEffectivePower(r, live.awayId);
      const diffFactor = Math.exp((hEff - aEff) / 14);

      const hSquad = r.squads[live.homeId] || [];
      const aSquad = r.squads[live.awayId] || [];
      const hXi = new Set((r.tactics[live.homeId]?.startingXIIds) || hSquad.slice(0, 11).map((p) => p.id));
      const aXi = new Set((r.tactics[live.awayId]?.startingXIIds) || aSquad.slice(0, 11).map((p) => p.id));

      if (Math.random() < 0.12 * Math.min(1.85, Math.max(0.55, diffFactor))) {
        live.homeShots += 1;
        live.homeXg = Number((live.homeXg + 0.08 + Math.random() * 0.24).toFixed(2));
        if (Math.random() < 0.30 * Math.min(1.4, Math.max(0.7, diffFactor))) {
          const scorer = pickScorer(hSquad, hXi);
          live.homeScore += 1;
          live.events.unshift({ minute: live.minute, type: 'GOAL', player: scorer?.name || 'Oyuncu' });
          if (notify) {
            broadcastRoom(r, {
              type: 'goal_toast',
              week: weekNum,
              isDerby,
              matchLabel: `${hTeam?.short} ${live.homeScore}-${live.awayScore} ${aTeam?.short}`,
              scorer: scorer?.name || 'Oyuncu',
              minute: live.minute
            });
          }
        }
      }

      if (Math.random() < 0.11 * Math.min(1.85, Math.max(0.55, 1 / diffFactor))) {
        live.awayShots += 1;
        live.awayXg = Number((live.awayXg + 0.08 + Math.random() * 0.22).toFixed(2));
        if (Math.random() < 0.29 * Math.min(1.4, Math.max(0.7, 1 / diffFactor))) {
          const scorer = pickScorer(aSquad, aXi);
          live.awayScore += 1;
          live.events.unshift({ minute: live.minute, type: 'GOAL', player: scorer?.name || 'Oyuncu' });
          if (notify) {
            broadcastRoom(r, {
              type: 'goal_toast',
              week: weekNum,
              isDerby,
              matchLabel: `${hTeam?.short} ${live.homeScore}-${live.awayScore} ${aTeam?.short}`,
              scorer: scorer?.name || 'Oyuncu',
              minute: live.minute
            });
          }
        }
      }

      if (live.minute >= 90) {
        live.played = true;
        r.weekProgress[weekNum] = r.weekProgress[weekNum] || {};
        r.weekProgress[weekNum][live.id] = { ...live };
        anyFinished = true;
      }
    }

    if (anyFinished) {
      finalizeWeekIfReady(r, weekNum);
      broadcastRoom(r, { type: 'room_sync', room: serializeRoom(r) });
    }
  }, 1500);

  activeWeekSimTimers.set(key, timer);
}

function finalizeWeekIfReady(room, weekNum) {
  const weekObj = room.schedule[weekNum - 1];
  if (!weekObj || weekObj.completed) return;
  const prog = room.weekProgress[weekNum] || {};
  const allDone = weekObj.matches.every((m) => prog[m.id]?.played);
  if (allDone) {
    weekObj.completed = true;
    weekObj.matches = weekObj.matches.map((m) => prog[m.id]);
    let topMatch = weekObj.matches[0];
    let topGoals = -1;
    for (const m of weekObj.matches) {
      applyMatchToStandings(room, m);
      const g = (m.homeScore || 0) + (m.awayScore || 0);
      if (g > topGoals) {
        topGoals = g;
        topMatch = m;
      }
    }
    tickFitnessAfterWeek(room);
    const hT = SUPER_LIG_TEAMS.find((t) => t.id === topMatch.homeId);
    const aT = SUPER_LIG_TEAMS.find((t) => t.id === topMatch.awayId);
    pushFeed(
      room,
      `Hafta ${weekNum}/34 Özeti: Haftanın maçı ${hT?.short} ${topMatch.homeScore}-${topMatch.awayScore} ${aT?.short} (${topGoals} gol).`
    );
    if (weekNum >= 34) {
      const sorted = getSortedStandings(room);
      const champ = sorted[0];
      const uclTeams = sorted.slice(0, 4).map((s) => s.teamId);
      const relTeams = sorted.slice(-3).map((s) => s.teamId);
      for (const t of SUPER_LIG_TEAMS) {
        let prize = 12;
        if (t.id === champ?.teamId) prize = 42;
        else if (uclTeams.includes(t.id)) prize = 28;
        else if (relTeams.includes(t.id)) prize = 6;
        room.budgets[t.id] = (room.budgets[t.id] ?? 20) + prize;
      }
      // Return loans
      for (const ln of (room.loans || [])) {
        if (!ln.returned) {
          room.squads[ln.toTeamId] = (room.squads[ln.toTeamId] || []).filter((p) => p.id !== ln.playerId);
          room.squads[ln.fromTeamId] = room.squads[ln.fromTeamId] || [];
          room.squads[ln.fromTeamId].push({ id: ln.playerId, name: ln.playerName, pos: ln.playerPos, ovr: ln.playerOvr, stamina: 100, injuredWeeks: 0, bannedWeeks: 0, rating: 6.5 });
          ln.returned = true;
        }
      }
      pushFeed(room, `SEZON ${room.season || 1} SONU: Şampiyon ${champ?.name}! Avrupa biletleri ve ödüller dağıtıldı. Sezon ${(room.season || 1) + 1} başlıyor.`);
      room.season = (room.season || 1) + 1;
      room.standings = createInitialStandings();
      room.schedule = generateRoundRobin34(SUPER_LIG_TEAMS);
      room.weekProgress = {};
      room.bgMatchesState = {};
      room.currentWeek = 1;
      ensureBackgroundWeekSim(room, 1);
    } else {
      room.currentWeek = weekNum + 1;
      ensureBackgroundWeekSim(room, room.currentWeek);
    }
  }
}

function serializeRoom(room) {
  const standingsArray = getSortedStandings(room);
  const effectivePowers = {};
  for (const t of SUPER_LIG_TEAMS) {
    effectivePowers[t.id] = Number(computeTeamEffectivePower(room, t.id).toFixed(1));
  }

  return {
    code: room.code,
    mode: room.mode,
    maxPlayers: room.maxPlayers,
    currentWeek: room.currentWeek,
    totalWeeks: 34,
    players: Object.values(room.players),
    lockedTeams: room.lockedTeams,
    teams: SUPER_LIG_TEAMS,
    effectivePowers,
    squads: room.squads,
    budgets: room.budgets,
    tactics: room.tactics,
    schedule: room.schedule,
    weekProgress: room.weekProgress,
    standings: standingsArray,
    market: room.market,
    transfers: room.transfers || [],
    loans: room.loans || [],
    freeAgents: room.freeAgents || [],
    season: room.season || 1,
    formHistory: room.formHistory || {},
    feed: room.feed,
    draft: room.draft
  };
}

function syncDraftSlots(room) {
  const players = Object.values(room.players);
  room.draft.slots = players.map((p) => ({
    clientId: p.id,
    name: p.name,
    teamId: p.teamId,
    teamName: p.teamName,
    squad: room.squads[p.teamId] || []
  }));
}

function resolveDraftRound(room) {
  const d = room.draft;
  const r = d.round;
  const prot = d.protectedByRound[r] || {};
  const picks = d.picksByRound[r] || {};
  const players = Object.values(room.players);
  if (players.length < 2) return;

  const pA = players[0];
  const pB = players[1];
  const squadA = room.squads[pA.teamId] || [];
  const squadB = room.squads[pB.teamId] || [];

  const pickAId = picks[pA.id];
  const pickBId = picks[pB.id];
  const protAId = prot[pA.id];
  const protBId = prot[pB.id];

  const playerFromB = squadB.find((x) => x.id === pickAId) || null;
  const playerFromA = squadA.find((x) => x.id === pickBId) || null;
  const parts = [];
  let ovrDelta = 0;

  if (playerFromB) {
    if (protBId && playerFromB.id === protBId) {
      parts.push(`Tur ${r}: ${pA.name}, ${playerFromB.name} istedi ama ${pB.name} korumuştu -> tur boş geçti.`);
    } else {
      room.squads[pB.teamId] = squadB.filter((x) => x.id !== playerFromB.id);
      room.squads[pA.teamId].push(playerFromB);
      ovrDelta += playerFromB.ovr || 78;
      parts.push(`Tur ${r}: ${playerFromB.name} (${playerFromB.ovr}), ${pB.name} -> ${pA.name}.`);
    }
  }

  if (playerFromA) {
    if (protAId && playerFromA.id === protAId) {
      parts.push(`Tur ${r}: ${pB.name}, ${playerFromA.name} istedi ama ${pA.name} korumuştu -> tur boş geçti.`);
    } else {
      room.squads[pA.teamId] = (room.squads[pA.teamId] || []).filter((x) => x.id !== playerFromA.id);
      room.squads[pB.teamId].push(playerFromA);
      ovrDelta -= playerFromA.ovr || 78;
      parts.push(`Tur ${r}: ${playerFromA.name} (${playerFromA.ovr}), ${pA.name} -> ${pB.name}.`);
    }
  }

  const line = parts.join(' | ') || `Tur ${r} tamamlandı.`;
  d.lastSwapSummary = `${line} (Net OVR farkı: ${ovrDelta >= 0 ? '+' : ''}${ovrDelta})`;
  d.history.unshift(d.lastSwapSummary);
  pushFeed(room, d.lastSwapSummary);

  if (r >= d.maxRounds) d.phase = 'DONE';
  else {
    d.round = r + 1;
    d.phase = 'PROTECT';
    d.phaseDeadline = Date.now() + 60000;
  }
  syncDraftSlots(room);
}

wss.on('connection', (ws) => {
  const clientId = crypto.randomUUID().slice(0, 8);
  ws.meta = { id: clientId, roomCode: null, name: 'Menajer', teamId: null };
  ws.send(JSON.stringify({ type: 'welcome', clientId, teams: SUPER_LIG_TEAMS }));

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.type === 'join_room') {
      const code = String(msg.roomCode || '').trim().toUpperCase();
      const mode = msg.mode === 'DRAFT' ? 'DRAFT' : 'CAREER';
      const team = SUPER_LIG_TEAMS.find((t) => t.id === msg.teamId);
      if (!code || !team) {
        ws.send(JSON.stringify({ type: 'error', message: 'Mod, oda kodu ve takım seçmelisin.' }));
        return;
      }

      const room = rooms.get(code) || createRoom(code, mode);
      if (room.mode !== mode) {
        ws.send(JSON.stringify({ type: 'error', message: `Bu oda ${room.mode} modunda açılmış.` }));
        return;
      }

      const currentCount = Object.keys(room.players).length;
      if (!room.players[clientId] && currentCount >= room.maxPlayers) {
        ws.send(JSON.stringify({ type: 'error', message: 'Draft odası en fazla 2 kişiliktir.' }));
        return;
      }

      const owner = room.lockedTeams[team.id];
      if (owner && owner !== clientId) {
        ws.send(JSON.stringify({ type: 'error', message: `${team.name} bu odada kilitli.` }));
        return;
      }

      if (ws.meta.teamId && room.lockedTeams[ws.meta.teamId] === clientId) {
        delete room.lockedTeams[ws.meta.teamId];
      }

      const name = String(msg.name || '').trim().slice(0, 20) || `Menajer-${clientId.slice(0, 4)}`;
      ws.meta.roomCode = room.code;
      ws.meta.name = name;
      ws.meta.teamId = team.id;

      room.lockedTeams[team.id] = clientId;
      room.players[clientId] = { id: clientId, name, teamId: team.id, teamName: team.name };
      if (room.mode === 'DRAFT') syncDraftSlots(room);
      else if (room.currentWeek <= 34) ensureBackgroundWeekSim(room, room.currentWeek);

      pushFeed(room, `${name} (${team.name}) odaya katıldı.`);
      ws.send(JSON.stringify({ type: 'joined', clientId, room: serializeRoom(room) }));
      broadcastRoom(room, { type: 'room_sync', room: serializeRoom(room) });
      return;
    }

    const room = ws.meta.roomCode ? rooms.get(ws.meta.roomCode) : null;
    if (!room) return;

    if (msg.type === 'save_tactics') {
      if (!ws.meta.teamId || !msg.tactics) return;
      const sq = room.squads[ws.meta.teamId] || [];
      const validIds = new Set(sq.map((p) => p.id));
      const xiIds = Array.isArray(msg.tactics.startingXIIds)
        ? msg.tactics.startingXIIds.filter((id) => validIds.has(id)).slice(0, 11)
        : sq.slice(0, 11).map((p) => p.id);

      room.tactics[ws.meta.teamId] = {
        formation: ['4-3-3', '4-2-3-1', '3-5-2'].includes(msg.tactics.formation) ? msg.tactics.formation : '4-3-3',
        mentality: ['DEFENSIVE', 'BALANCED', 'OFFENSIVE'].includes(msg.tactics.mentality) ? msg.tactics.mentality : 'BALANCED',
        press: ['LOW', 'MID', 'HIGH'].includes(msg.tactics.press) ? msg.tactics.press : 'MID',
        tempo: ['SLOW', 'NORMAL', 'FAST'].includes(msg.tactics.tempo) ? msg.tactics.tempo : 'NORMAL',
        startingXIIds: xiIds
      };
      pushFeed(room, `${ws.meta.name}, ${room.tactics[ws.meta.teamId].formation} dizilişini ve İlk 11'ini kaydetti.`);
      broadcastRoom(room, { type: 'room_sync', room: serializeRoom(room) });
      return;
    }

    if (msg.type === 'submit_my_match') {
      if (room.mode !== 'CAREER') return;
      const weekNum = Number(msg.week || room.currentWeek);
      const weekObj = room.schedule[weekNum - 1];
      if (!weekObj || !msg.match || !msg.match.id) return;

      room.weekProgress[weekNum] = room.weekProgress[weekNum] || {};
      const existing = room.weekProgress[weekNum][msg.match.id];
      if (existing && existing.played) return;

      room.weekProgress[weekNum][msg.match.id] = { ...msg.match, played: true };

      if (msg.squadUpdates && ws.meta.teamId && room.squads[ws.meta.teamId]) {
        const updMap = Object.fromEntries(msg.squadUpdates.map((u) => [u.id, u]));
        for (const p of room.squads[ws.meta.teamId]) {
          if (updMap[p.id]) {
            p.stamina = updMap[p.id].stamina ?? p.stamina;
            p.injuredWeeks = updMap[p.id].injuredWeeks ?? p.injuredWeeks;
            p.bannedWeeks = updMap[p.id].bannedWeeks ?? p.bannedWeeks;
            p.rating = updMap[p.id].rating ?? p.rating;
            if (updMap[p.id].yellowCard) {
              room.yellowCards = room.yellowCards || {};
              room.yellowCards[p.id] = (room.yellowCards[p.id] || 0) + 1;
              if (room.yellowCards[p.id] >= 4) {
                p.bannedWeeks = Math.max(p.bannedWeeks || 0, 1);
                room.yellowCards[p.id] = 0;
                pushFeed(room, `CEZA SINIRI: ${p.name} 4. sarı kart nedeniyle 1 maç cezalı!`);
              }
            }
          }
        }
      }

      const { notify, isDerby } = shouldNotifyMatchGoal(room, msg.match.homeId, msg.match.awayId);
      const goalEvents = (msg.match.events || []).filter((e) => e.type === 'GOAL');
      if (notify) {
        for (const ge of goalEvents) {
          const homeTeam = SUPER_LIG_TEAMS.find((t) => t.id === msg.match.homeId);
          const awayTeam = SUPER_LIG_TEAMS.find((t) => t.id === msg.match.awayId);
          broadcastRoom(room, {
            type: 'goal_toast',
            week: weekNum,
            isDerby,
            matchLabel: `${homeTeam?.short} ${msg.match.homeScore}-${msg.match.awayScore} ${awayTeam?.short}`,
            scorer: ge.player,
            minute: ge.minute
          });
        }
      }

      pushFeed(room, `${ws.meta.name}, Hafta ${weekNum} maçını bitirdi (${msg.match.homeScore}-${msg.match.awayScore}).`);
      finalizeWeekIfReady(room, weekNum);
      broadcastRoom(room, { type: 'room_sync', room: serializeRoom(room) });
      return;
    }



    if (msg.type === 'propose_loan') {
      if (room.mode !== 'CAREER' || !ws.meta.teamId) return;
      const targetTeamId = String(msg.targetTeamId || '');
      const playerId = String(msg.playerId || '');
      const loanFee = Math.max(1, Math.round(Number(msg.loanFee) || 2));
      const wageShare = Math.min(100, Math.max(0, Math.round(Number(msg.wageShare) ?? 50)));
      const buyOption = Math.max(0, Math.round(Number(msg.buyOption) || 0));

      if (!targetTeamId || targetTeamId === ws.meta.teamId) return;
      const sellerSquad = room.squads[targetTeamId] || [];
      const pObj = sellerSquad.find((p) => p.id === playerId);
      if (!pObj) return;

      const myBudget = room.budgets[ws.meta.teamId] ?? 0;
      if (myBudget < loanFee) {
        ws.send(JSON.stringify({ type: 'error', message: 'Kiralama bedeli için bütçe yetersiz.' }));
        return;
      }

      const isHumanOwner = Object.values(room.players).some((pl) => pl.teamId === targetTeamId);
      const sellerObj = SUPER_LIG_TEAMS.find((t) => t.id === targetTeamId);
      const buyerObj = SUPER_LIG_TEAMS.find((t) => t.id === ws.meta.teamId);

      const loanRecord = {
        id: `LN_${crypto.randomBytes(3).toString('hex')}`,
        fromTeamId: ws.meta.teamId,
        fromTeamName: buyerObj?.name || ws.meta.teamId,
        toTeamId: targetTeamId,
        toTeamName: sellerObj?.name || targetTeamId,
        playerId: pObj.id,
        playerName: pObj.name,
        playerPos: pObj.pos,
        playerOvr: pObj.ovr,
        loanFee,
        wageShare,
        buyOption,
        status: isHumanOwner ? 'PENDING' : 'ACCEPTED',
        returned: false
      };

      if (!isHumanOwner) {
        const accepted = loanFee >= Math.max(1, Math.round((pObj.ovr - 70) * 0.45)) || wageShare >= 50;
        if (accepted) {
          room.budgets[ws.meta.teamId] = myBudget - loanFee;
          room.budgets[targetTeamId] = (room.budgets[targetTeamId] ?? 20) + loanFee;
          room.squads[targetTeamId] = sellerSquad.filter((p) => p.id !== pObj.id);
          room.squads[ws.meta.teamId].push({ ...pObj, rating: 6.5 });
          room.loans = room.loans || [];
          room.loans.unshift(loanRecord);
          pushFeed(room, `KİRALAMA: ${pObj.name}, €${loanFee}M (%${wageShare} maaş) ile ${buyerObj?.short} takımında!`);
        } else {
          loanRecord.status = 'REJECTED';
          pushFeed(room, `KİRALAMA RED: ${sellerObj?.short}, ${pObj.name} için kiralama teklifini reddetti.`);
        }
      } else {
        room.loans = room.loans || [];
        room.loans.unshift(loanRecord);
        pushFeed(room, `KİRALAMA TEKLİFİ: ${buyerObj?.short} -> ${sellerObj?.short} (${pObj.name}, €${loanFee}M).`);
      }

      broadcastRoom(room, { type: 'room_sync', room: serializeRoom(room) });
      return;
    }

    if (msg.type === 'sign_free_agent') {
      if (room.mode !== 'CAREER' || !ws.meta.teamId) return;
      const faId = String(msg.agentId || '');
      const role = msg.role === 'STAR' ? 'STAR' : 'ROTATION';
      const idx = (room.freeAgents || []).findIndex((f) => f.id === faId);
      if (idx === -1) return;
      const agent = room.freeAgents[idx];
      const signingCost = role === 'STAR' ? agent.wage * 2 : agent.wage;
      const budget = room.budgets[ws.meta.teamId] ?? 0;
      if (budget < signingCost) {
        ws.send(JSON.stringify({ type: 'error', message: 'İmza ücreti için bütçe yetersiz.' }));
        return;
      }
      room.budgets[ws.meta.teamId] = budget - signingCost;
      room.freeAgents.splice(idx, 1);
      room.squads[ws.meta.teamId].push({
        id: `FA_${crypto.randomBytes(3).toString('hex')}`,
        name: agent.name,
        pos: agent.pos,
        ovr: agent.ovr,
        stamina: 100,
        injuredWeeks: 0,
        bannedWeeks: 0,
        rating: 6.5
      });
      const myTeamObj = SUPER_LIG_TEAMS.find((t) => t.id === ws.meta.teamId);
      pushFeed(room, `SERBEST TRANSFER: ${agent.name} (${agent.ovr}), ${role === 'STAR' ? 'İlk 11 rolüyle' : 'Rotasyon rolüyle'} ${myTeamObj?.short} kadrosuna katıldı!`);
      broadcastRoom(room, { type: 'room_sync', room: serializeRoom(room) });
      return;
    }

    if (msg.type === 'export_save') {
      ws.send(JSON.stringify({ type: 'save_snapshot', snapshot: serializeRoom(room) }));
      return;
    }

    if (msg.type === 'import_save') {
      const snap = msg.snapshot;
      if (!snap || snap.code !== room.code) return;
      if (snap.squads) room.squads = snap.squads;
      if (snap.budgets) room.budgets = snap.budgets;
      if (snap.tactics) room.tactics = snap.tactics;
      if (snap.standings) {
        const map = createInitialStandings();
        for (const s of snap.standings) {
          if (map[s.teamId]) map[s.teamId] = s;
        }
        room.standings = map;
      }
      if (snap.schedule) room.schedule = snap.schedule;
      if (snap.weekProgress) room.weekProgress = snap.weekProgress;
      if (snap.currentWeek) room.currentWeek = snap.currentWeek;
      if (snap.season) room.season = snap.season;
      if (snap.transfers) room.transfers = snap.transfers;
      if (snap.loans) room.loans = snap.loans;
      if (snap.freeAgents) room.freeAgents = snap.freeAgents;
      if (snap.formHistory) room.formHistory = snap.formHistory;
      pushFeed(room, `KAYIT YÜKLENDİ: ${ws.meta.name}, Sezon ${room.season} / Hafta ${room.currentWeek} kaydını geri yükledi.`);
      broadcastRoom(room, { type: 'room_sync', room: serializeRoom(room) });
      return;
    }

    if (msg.type === 'propose_transfer') {
      if (room.mode !== 'CAREER' || !ws.meta.teamId) return;
      const targetTeamId = String(msg.targetTeamId || '');
      const playerId = String(msg.playerId || '');
      const offerFee = Math.max(1, Math.round(Number(msg.offerFee) || 0));
      const offerPlayerId = msg.offerPlayerId ? String(msg.offerPlayerId) : null;

      if (!targetTeamId || targetTeamId === ws.meta.teamId) return;
      const targetSquad = room.squads[targetTeamId] || [];
      const mySquad = room.squads[ws.meta.teamId] || [];
      const targetPlayer = targetSquad.find((p) => p.id === playerId);
      if (!targetPlayer) return;

      const myBudget = room.budgets[ws.meta.teamId] ?? 0;
      const offerPlayer = offerPlayerId ? mySquad.find((p) => p.id === offerPlayerId) : null;

      const valuation = Math.max(4, Math.round((targetPlayer.ovr - 62) * 1.45));
      const offerValue = offerFee + (offerPlayer ? Math.max(3, Math.round((offerPlayer.ovr - 64) * 1.15)) : 0);
      const isHumanOwner = Object.values(room.players).some((pl) => pl.teamId === targetTeamId);

      const targetTeamObj = SUPER_LIG_TEAMS.find((t) => t.id === targetTeamId);
      const myTeamObj = SUPER_LIG_TEAMS.find((t) => t.id === ws.meta.teamId);

      const deal = {
        id: `TR_${crypto.randomBytes(3).toString('hex')}`,
        fromClientId: clientId,
        fromManager: ws.meta.name,
        fromTeamId: ws.meta.teamId,
        fromTeamName: myTeamObj?.name || ws.meta.teamId,
        targetTeamId,
        targetTeamName: targetTeamObj?.name || targetTeamId,
        playerId: targetPlayer.id,
        playerName: targetPlayer.name,
        playerPos: targetPlayer.pos,
        playerOvr: targetPlayer.ovr,
        offerFee,
        offerPlayerId: offerPlayer ? offerPlayer.id : null,
        offerPlayerName: offerPlayer ? offerPlayer.name : null,
        valuation,
        status: 'PENDING',
        createdAt: Date.now()
      };

      if (!isHumanOwner) {
        if (myBudget < offerFee) {
          ws.send(JSON.stringify({ type: 'error', message: 'Bütçen bu bonservis teklifi için yetersiz.' }));
          return;
        }
        const accepted = offerValue >= valuation * 0.92;
        if (accepted) {
          room.budgets[ws.meta.teamId] = myBudget - offerFee;
          room.budgets[targetTeamId] = (room.budgets[targetTeamId] ?? 25) + offerFee;
          room.squads[targetTeamId] = targetSquad.filter((p) => p.id !== targetPlayer.id);
          room.squads[ws.meta.teamId].push({ ...targetPlayer, rating: 6.5 });

          if (offerPlayer) {
            room.squads[ws.meta.teamId] = room.squads[ws.meta.teamId].filter((p) => p.id !== offerPlayer.id);
            room.squads[targetTeamId].push({ ...offerPlayer, rating: 6.5 });
          }

          room.tactics[ws.meta.teamId].startingXIIds = room.squads[ws.meta.teamId].slice(0, 11).map((p) => p.id);
          deal.status = 'ACCEPTED';
          pushFeed(
            room,
            `TRANSFER: ${targetPlayer.name} (${targetTeamObj?.short}), €${offerFee}M${offerPlayer ? ' + ' + offerPlayer.name : ''} karşılığında ${myTeamObj?.short} kadrosuna katıldı!`
          );
        } else {
          const counterFee = Math.max(offerFee + 2, Math.round(valuation * 1.05));
          deal.status = 'COUNTERED';
          deal.counterFee = counterFee;
          pushFeed(
            room,
            `GÖRÜŞME: ${targetTeamObj?.short}, ${targetPlayer.name} için €${offerFee}M'yi reddetti; karşı teklif €${counterFee}M.`
          );
        }
        room.transfers = room.transfers || [];
        room.transfers.unshift(deal);
        room.transfers = room.transfers.slice(0, 30);
        ws.send(JSON.stringify({ type: 'transfer_result', deal }));
        broadcastRoom(room, { type: 'room_sync', room: serializeRoom(room) });
        return;
      }

      room.transfers = room.transfers || [];
      room.transfers.unshift(deal);
      room.transfers = room.transfers.slice(0, 30);
      pushFeed(room, `TEKLİF: ${myTeamObj?.short}, ${targetTeamObj?.short}'dan ${targetPlayer.name} için €${offerFee}M teklif gönderdi.`);
      broadcastRoom(room, { type: 'room_sync', room: serializeRoom(room) });
      return;
    }

    if (msg.type === 'respond_transfer') {
      if (room.mode !== 'CAREER' || !ws.meta.teamId) return;
      const deal = (room.transfers || []).find((d) => d.id === msg.dealId && d.status === 'PENDING');
      if (!deal || deal.targetTeamId !== ws.meta.teamId) return;

      const action = msg.action === 'ACCEPT' ? 'ACCEPT' : msg.action === 'COUNTER' ? 'COUNTER' : 'REJECT';
      if (action === 'REJECT') {
        deal.status = 'REJECTED';
        pushFeed(room, `TEKLİF REDDEDİLDİ: ${deal.targetTeamName}, ${deal.playerName} teklifini geri çevirdi.`);
      } else if (action === 'COUNTER') {
        const counterFee = Math.max(deal.offerFee + 1, Math.round(Number(msg.counterFee) || deal.valuation));
        deal.status = 'COUNTERED';
        deal.counterFee = counterFee;
        pushFeed(room, `KARŞI TEKLİF: ${deal.targetTeamName}, ${deal.playerName} için €${counterFee}M istedi.`);
      } else {
        const buyerBudget = room.budgets[deal.fromTeamId] ?? 0;
        if (buyerBudget < deal.offerFee) {
          deal.status = 'REJECTED';
          pushFeed(room, `TRANSFER İPTAL: ${deal.fromTeamName} bütçesi yetersiz.`);
        } else {
          const sellerSquad = room.squads[deal.targetTeamId] || [];
          const buyerSquad = room.squads[deal.fromTeamId] || [];
          const pObj = sellerSquad.find((p) => p.id === deal.playerId);
          if (pObj) {
            room.budgets[deal.fromTeamId] = buyerBudget - deal.offerFee;
            room.budgets[deal.targetTeamId] = (room.budgets[deal.targetTeamId] ?? 25) + deal.offerFee;
            room.squads[deal.targetTeamId] = sellerSquad.filter((p) => p.id !== pObj.id);
            room.squads[deal.fromTeamId].push({ ...pObj, rating: 6.5 });
            if (deal.offerPlayerId) {
              const swapP = buyerSquad.find((p) => p.id === deal.offerPlayerId);
              if (swapP) {
                room.squads[deal.fromTeamId] = room.squads[deal.fromTeamId].filter((p) => p.id !== swapP.id);
                room.squads[deal.targetTeamId].push({ ...swapP, rating: 6.5 });
              }
            }
            deal.status = 'ACCEPTED';
            pushFeed(room, `TRANSFER ONAYLANDI: ${deal.playerName}, €${deal.offerFee}M ile ${deal.fromTeamName} takımında!`);
          }
        }
      }
      broadcastRoom(room, { type: 'room_sync', room: serializeRoom(room) });
      return;
    }

    if (msg.type === 'place_bid') {
      if (room.mode !== 'CAREER') return;
      const p = room.market.find((x) => x.id === msg.playerId);
      const amount = Number(msg.amount);
      const budget = room.budgets[ws.meta.teamId] ?? 0;
      if (!p || !Number.isFinite(amount) || amount <= p.highestBid || amount > budget) return;
      p.highestBid = amount;
      p.highestBidderName = ws.meta.name;
      p.highestBidderTeamId = ws.meta.teamId;
      pushFeed(room, `${ws.meta.name}, ${p.name} için €${amount}M teklif verdi (Bütçe: €${budget}M).`);
      broadcastRoom(room, { type: 'room_sync', room: serializeRoom(room) });
      return;
    }

    if (msg.type === 'draft_protect') {
      if (room.mode !== 'DRAFT') return;
      const d = room.draft;
      if (d.phase !== 'PROTECT') return;
      const r = d.round;
      d.protectedByRound[r] = d.protectedByRound[r] || {};
      d.protectedByRound[r][clientId] = msg.playerId;
      const players = Object.values(room.players);
      pushFeed(room, `${ws.meta.name}, Tur ${r} için 1 oyuncusunu koruma altına aldı.`);
      if (players.length >= 2 && players.every((p) => d.protectedByRound[r][p.id])) {
        d.phase = 'PICK';
        d.phaseDeadline = Date.now() + 60000;
        pushFeed(room, `Tur ${r} koruma bitti — şimdi rakibin kadrosundan 1 oyuncu seç!`);
      }
      syncDraftSlots(room);
      broadcastRoom(room, { type: 'room_sync', room: serializeRoom(room) });
      return;
    }

    if (msg.type === 'draft_pick') {
      if (room.mode !== 'DRAFT') return;
      const d = room.draft;
      if (d.phase !== 'PICK') return;
      const r = d.round;
      d.picksByRound[r] = d.picksByRound[r] || {};
      d.picksByRound[r][clientId] = msg.playerId;
      const players = Object.values(room.players);
      if (players.length >= 2 && players.every((p) => d.picksByRound[r][p.id])) {
        resolveDraftRound(room);
      } else {
        syncDraftSlots(room);
      }
      broadcastRoom(room, { type: 'room_sync', room: serializeRoom(room) });
    }
  });

  ws.on('close', () => {
    const { roomCode, teamId, name } = ws.meta || {};
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room) return;
    delete room.players[clientId];
    if (teamId && room.lockedTeams[teamId] === clientId) delete room.lockedTeams[teamId];
    if (room.mode === 'DRAFT') syncDraftSlots(room);
    pushFeed(room, `${name} odadan ayrıldı.`);
    broadcastRoom(room, { type: 'room_sync', room: serializeRoom(room) });
  });
});

server.listen(PORT, () => {
  console.log(`WLF Career & Draft Online v15 running on http://localhost:${PORT}`);
});
