const path = require('path');
const crypto = require('crypto');
const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const PORT = process.env.PORT || 3000;
const MATCH_TICK_MS = 1000; // 1 sn = 2 maç dakikası

// 18 Süper Lig takımı -> Çift devreli lig = 34 hafta (her hafta 9 maç, herkes eşit oynar)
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
    { name: 'Kaan Ayhan', pos: 'DF', ovr: 79 }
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
    { name: 'Bright Osayi-Samuel', pos: 'DF', ovr: 80 }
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
    { name: 'Jonas Svensson', pos: 'DF', ovr: 78 }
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
    { name: 'Eren Elmalı', pos: 'DF', ovr: 78 }
  ]
};

const GENERIC_NAMES = [
  ['Emre Demir', 'KL', 76], ['Kaan Yıldız', 'DF', 77], ['Burak Aksoy', 'DF', 76],
  ['Serkan Kaya', 'OS', 78], ['Hakan Çelik', 'OS', 77], ['Tolga Arslan', 'OS', 76],
  ['Onur Şahin', 'FV', 78], ['Cenk Aydın', 'FV', 77], ['Umut Koç', 'FV', 75],
  ['Doğukan Kurt', 'DF', 75], ['Yusuf Özdemir', 'OS', 76]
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
    ovr: p.ovr
  }));
}

function generateRoundRobin34(teams) {
  // 18 takım için Circle Method: 17 hafta ilk yarı + 17 hafta rövanş = 34 hafta
  const ids = teams.map((t) => t.id);
  const n = ids.length; // 18
  const halfRounds = n - 1; // 17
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

    // Sabit ilk eleman hariç döndür
    const fixed = arr[0];
    const rest = arr.slice(1);
    rest.unshift(rest.pop());
    arr.splice(0, arr.length, fixed, ...rest);
  }

  const schedule = [];
  firstHalf.forEach((matches, idx) => {
    schedule.push({
      week: idx + 1,
      matches
    });
  });

  firstHalf.forEach((matches, idx) => {
    const weekNum = halfRounds + idx + 1;
    schedule.push({
      week: weekNum,
      matches: matches.map((m, mIdx) => ({
        id: `W${weekNum}_M${mIdx + 1}`,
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
    phase: 'PROTECT', // PROTECT | PICK | DONE
    slots: [], // [{ clientId, name, teamId, teamName, squad }]
    protectedByRound: {}, // { [round]: { [clientId]: playerId } }
    picksByRound: {}, // { [round]: { [clientId]: targetPlayerId } }
    history: []
  };
}

function createRoom(code, mode) {
  const cleanMode = mode === 'DRAFT' ? 'DRAFT' : 'CAREER';
  const squads = {};
  for (const t of SUPER_LIG_TEAMS) {
    squads[t.id] = buildSquad(t.id, t.name);
  }

  const room = {
    code,
    mode: cleanMode,
    maxPlayers: cleanMode === 'DRAFT' ? 2 : 18,
    players: {},
    lockedTeams: {},
    squads,
    schedule: generateRoundRobin34(SUPER_LIG_TEAMS),
    currentWeek: 1,
    standings: createInitialStandings(),
    market: MARKET_PLAYERS.map((p) => ({
      ...p,
      highestBid: p.value,
      highestBidderName: null
    })),
    feed: [
      {
        time: 'LOBİ',
        text:
          cleanMode === 'DRAFT'
            ? `Draft odası ${code} açıldı (Maks. 2 kişi, 3 tur takas + koruma hakkı).`
            : `Kariyer odası ${code} açıldı (18 takım, 34 hafta senkronize lig).`
      }
    ],
    liveWeek: null,
    matchTimer: null,
    draft: createDraftState()
  };

  rooms.set(code, room);
  return room;
}

function pushFeed(room, text) {
  const now = new Date();
  const time = now.toTimeString().slice(0, 5);
  room.feed.unshift({ time, text });
  room.feed = room.feed.slice(0, 30);
}

function serializeRoom(room) {
  const standingsArray = Object.values(room.standings).sort(
    (a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.name.localeCompare(b.name, 'tr')
  );

  return {
    code: room.code,
    mode: room.mode,
    maxPlayers: room.maxPlayers,
    currentWeek: room.currentWeek,
    totalWeeks: 34,
    players: Object.values(room.players),
    lockedTeams: room.lockedTeams,
    teams: SUPER_LIG_TEAMS,
    squads: room.squads,
    schedule: room.schedule,
    standings: standingsArray,
    market: room.market,
    feed: room.feed,
    liveWeek: room.liveWeek,
    draft: room.draft
  };
}

function broadcastRoom(room, payload) {
  const raw = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === client.OPEN && client.meta && client.meta.roomCode === room.code) {
      client.send(raw);
    }
  }
}

function mentalityModifier(m) {
  if (m === 'OFFENSIVE') return { attack: 1.38, concede: 1.32 };
  if (m === 'DEFENSIVE') return { attack: 0.72, concede: 0.68 };
  return { attack: 1.0, concede: 1.0 };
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

function startSynchronizedWeek(room) {
  if (room.currentWeek > 34) return;
  if (room.matchTimer) {
    clearInterval(room.matchTimer);
    room.matchTimer = null;
  }

  const weekObj = room.schedule[room.currentWeek - 1];
  if (!weekObj) return;

  // Her maç için mevcut taktikleri koru, skoru sıfırla
  const matches = weekObj.matches.map((m) => ({
    ...m,
    played: false,
    homeScore: 0,
    awayScore: 0,
    homeXg: 0,
    awayXg: 0,
    homeShots: 0,
    awayShots: 0,
    homeMentality: m.homeMentality || 'BALANCED',
    awayMentality: m.awayMentality || 'BALANCED',
    events: []
  }));

  room.liveWeek = {
    week: room.currentWeek,
    minute: 1,
    half: 1,
    active: true,
    finished: false,
    matches
  };

  pushFeed(room, `Hafta ${room.currentWeek}/34 başladı — 9 maç aynı anda oynanıyor.`);
  broadcastRoom(room, { type: 'week_start', room: serializeRoom(room) });

  room.matchTimer = setInterval(() => {
    const lw = room.liveWeek;
    if (!lw || !lw.active) return;

    lw.minute = Math.min(90, lw.minute + 2);
    if (lw.minute === 45) lw.half = 2;

    for (const m of lw.matches) {
      const homeTeam = SUPER_LIG_TEAMS.find((t) => t.id === m.homeId);
      const awayTeam = SUPER_LIG_TEAMS.find((t) => t.id === m.awayId);
      const homeSquad = room.squads[m.homeId] || [];
      const awaySquad = room.squads[m.awayId] || [];

      const homeMod = mentalityModifier(m.homeMentality);
      const awayMod = mentalityModifier(m.awayMentality);
      const hPow = (homeTeam?.power || 78) / 80;
      const aPow = (awayTeam?.power || 78) / 80;

      // Ev sahibi şut / gol
      if (Math.random() < 0.14 * hPow * homeMod.attack * awayMod.concede) {
        const xgGain = Number((0.08 + Math.random() * 0.32).toFixed(2));
        m.homeShots += 1;
        m.homeXg = Number((m.homeXg + xgGain).toFixed(2));
        if (Math.random() < 0.35) {
          const scorer = pickScorer(homeSquad);
          m.homeScore += 1;
          m.events.unshift({
            minute: lw.minute,
            type: 'GOAL',
            side: 'home',
            player: scorer?.name || 'Oyuncu',
            text: `${lw.minute}' GOL! ${scorer?.name || 'Oyuncu'} (${homeTeam?.short})`
          });
        }
      }

      // Deplasman şut / gol
      if (Math.random() < 0.13 * aPow * awayMod.attack * homeMod.concede) {
        const xgGain = Number((0.08 + Math.random() * 0.3).toFixed(2));
        m.awayShots += 1;
        m.awayXg = Number((m.awayXg + xgGain).toFixed(2));
        if (Math.random() < 0.34) {
          const scorer = pickScorer(awaySquad);
          m.awayScore += 1;
          m.events.unshift({
            minute: lw.minute,
            type: 'GOAL',
            side: 'away',
            player: scorer?.name || 'Oyuncu',
            text: `${lw.minute}' GOL! ${scorer?.name || 'Oyuncu'} (${awayTeam?.short})`
          });
        }
      }

      // Kart / değişiklik olayı
      if (Math.random() < 0.045) {
        const side = Math.random() < 0.5 ? 'home' : 'away';
        const squad = side === 'home' ? homeSquad : awaySquad;
        const p = pickCardPlayer(squad);
        const isSub = lw.minute >= 58 && Math.random() < 0.45;
        m.events.unshift({
          minute: lw.minute,
          type: isSub ? 'SUB' : 'CARD',
          side,
          text: isSub
            ? `${lw.minute}' Değişiklik: ${p?.name || 'Oyuncu'} oyunda (${side === 'home' ? homeTeam?.short : awayTeam?.short})`
            : `${lw.minute}' Sarı kart: ${p?.name || 'Oyuncu'} (${side === 'home' ? homeTeam?.short : awayTeam?.short})`
        });
      }

      m.events = m.events.slice(0, 10);
    }

    if (lw.minute >= 90) {
      lw.active = false;
      lw.finished = true;
      clearInterval(room.matchTimer);
      room.matchTimer = null;

      // Puan durumunu ve fikstürü güncelle
      for (const m of lw.matches) {
        m.played = true;
        const hs = room.standings[m.homeId];
        const as = room.standings[m.awayId];
        if (hs && as) {
          hs.played += 1;
          as.played += 1;
          hs.gf += m.homeScore;
          hs.ga += m.awayScore;
          as.gf += m.awayScore;
          as.ga += m.homeScore;
          hs.gd = hs.gf - hs.ga;
          as.gd = as.gf - as.ga;

          if (m.homeScore > m.awayScore) {
            hs.won += 1;
            hs.pts += 3;
            as.lost += 1;
          } else if (m.awayScore > m.homeScore) {
            as.won += 1;
            as.pts += 3;
            hs.lost += 1;
          } else {
            hs.drawn += 1;
            as.drawn += 1;
            hs.pts += 1;
            as.pts += 1;
          }
        }
      }

      weekObj.matches = lw.matches;
      pushFeed(room, `Hafta ${room.currentWeek}/34 tamamlandı — tüm 9 maç puan durumuna işlendi.`);
      room.currentWeek = Math.min(35, room.currentWeek + 1);
      broadcastRoom(room, { type: 'week_end', room: serializeRoom(room) });
      return;
    }

    broadcastRoom(room, { type: 'week_tick', liveWeek: lw });
  }, MATCH_TICK_MS);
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

  const pickAId = picks[pA.id]; // A'nın B'den istediği oyuncu
  const pickBId = picks[pB.id]; // B'nin A'dan istediği oyuncu
  const protAId = prot[pA.id]; // A'nın kendi kadrosundan koruduğu oyuncu
  const protBId = prot[pB.id]; // B'nin kendi kadrosundan koruduğu oyuncu

  const playerFromB = squadB.find((x) => x.id === pickAId) || null;
  const playerFromA = squadA.find((x) => x.id === pickBId) || null;

  let summaryParts = [];

  // A, B'den oyuncu almak istiyor
  if (playerFromB) {
    if (protBId && playerFromB.id === protBId) {
      summaryParts.push(`Tur ${r}: ${pA.name}, ${playerFromB.name} istedi ama ${pB.name} korumuştu -> tur boş geçti.`);
    } else {
      room.squads[pB.teamId] = squadB.filter((x) => x.id !== playerFromB.id);
      room.squads[pA.teamId].push(playerFromB);
      summaryParts.push(`Tur ${r}: ${playerFromB.name}, ${pB.name} -> ${pA.name} takımına geçti.`);
    }
  }

  // B, A'dan oyuncu almak istiyor
  if (playerFromA) {
    if (protAId && playerFromA.id === protAId) {
      summaryParts.push(`Tur ${r}: ${pB.name}, ${playerFromA.name} istedi ama ${pA.name} korumuştu -> tur boş geçti.`);
    } else {
      room.squads[pA.teamId] = (room.squads[pA.teamId] || []).filter((x) => x.id !== playerFromA.id);
      room.squads[pB.teamId].push(playerFromA);
      summaryParts.push(`Tur ${r}: ${playerFromA.name}, ${pA.name} -> ${pB.name} takımına geçti.`);
    }
  }

  const line = summaryParts.join(' | ') || `Tur ${r} tamamlandı.`;
  d.history.unshift(line);
  pushFeed(room, line);

  if (r >= d.maxRounds) {
    d.phase = 'DONE';
  } else {
    d.round = r + 1;
    d.phase = 'PROTECT';
  }
  syncDraftSlots(room);
}

wss.on('connection', (ws) => {
  const clientId = crypto.randomUUID().slice(0, 8);
  ws.meta = { id: clientId, roomCode: null, name: 'Menajer', teamId: null };

  ws.send(JSON.stringify({ type: 'welcome', clientId, teams: SUPER_LIG_TEAMS }));

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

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
        ws.send(
          JSON.stringify({
            type: 'error',
            message: `Bu oda ${room.mode === 'DRAFT' ? 'DRAFT' : 'KARİYER'} modunda açılmış.`
          })
        );
        return;
      }

      const currentCount = Object.keys(room.players).length;
      if (!room.players[clientId] && currentCount >= room.maxPlayers) {
        ws.send(
          JSON.stringify({
            type: 'error',
            message: `Draft odası en fazla 2 kişiliktir (oda dolu).`
          })
        );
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

      if (room.mode === 'DRAFT') {
        syncDraftSlots(room);
      }

      pushFeed(room, `${name} (${team.name}) odaya katıldı.`);

      ws.send(JSON.stringify({ type: 'joined', clientId, room: serializeRoom(room) }));
      broadcastRoom(room, { type: 'room_sync', room: serializeRoom(room) });
      return;
    }

    const room = ws.meta.roomCode ? rooms.get(ws.meta.roomCode) : null;
    if (!room) return;

    if (msg.type === 'start_week') {
      if (room.mode !== 'CAREER') return;
      startSynchronizedWeek(room);
      return;
    }

    if (msg.type === 'set_match_mentality') {
      if (!room.liveWeek || !room.liveWeek.active) return;
      const m = room.liveWeek.matches.find((x) => x.id === msg.matchId);
      if (!m) return;
      const allowed = ['DEFENSIVE', 'BALANCED', 'OFFENSIVE'];
      if (!allowed.includes(msg.mentality)) return;

      if (m.homeId === ws.meta.teamId) m.homeMentality = msg.mentality;
      else if (m.awayId === ws.meta.teamId) m.awayMentality = msg.mentality;
      else return;

      broadcastRoom(room, { type: 'week_tick', liveWeek: room.liveWeek });
      return;
    }

    if (msg.type === 'place_bid') {
      if (room.mode !== 'CAREER') return;
      const p = room.market.find((x) => x.id === msg.playerId);
      const amount = Number(msg.amount);
      if (!p || !Number.isFinite(amount) || amount <= p.highestBid) return;
      p.highestBid = amount;
      p.highestBidderName = ws.meta.name;
      pushFeed(room, `${ws.meta.name}, ${p.name} için €${amount}M teklif verdi.`);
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
    if (teamId && room.lockedTeams[teamId] === clientId) {
      delete room.lockedTeams[teamId];
    }

    if (room.mode === 'DRAFT') {
      syncDraftSlots(room);
    }

    pushFeed(room, `${name} odadan ayrıldı.`);
    broadcastRoom(room, { type: 'room_sync', room: serializeRoom(room) });

    if (Object.keys(room.players).length === 0 && room.matchTimer) {
      clearInterval(room.matchTimer);
      room.matchTimer = null;
      room.liveWeek = null;
    }
  });
});

server.listen(PORT, () => {
  console.log(`WLF Career & Draft Online running on http://localhost:${PORT}`);
});
