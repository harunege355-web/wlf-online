import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer } from "ws";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");
const PORT = Number(process.env.PORT || 3000);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

const TEAMS = [
  "Galatasaray", "Fenerbahçe", "Beşiktaş", "Trabzonspor", "Amed Sportif",
  "Başakşehir", "Kocaelispor", "Göztepe", "Kasımpaşa", "Çaykur Rizespor",
  "Çorum FK", "Samsunspor", "Gençlerbirliği", "Konyaspor", "Alanyaspor",
  "Erzurumspor FK", "Gaziantep FK", "Eyüpspor"
];

const INITIAL_MARKET = [
  { id: 1, pos: "ORT", name: "Batrakov", club: "Lokomotiv", ovr: 83, ask: 8500000, wageAsk: 42000, bonusAsk: 1200000 },
  { id: 2, pos: "DEF", name: "Pavlovic", club: "Milan", ovr: 84, ask: 11000000, wageAsk: 55000, bonusAsk: 1800000 },
  { id: 3, pos: "FOR", name: "Lookman", club: "Atalanta", ovr: 86, ask: 13500000, wageAsk: 72000, bonusAsk: 2400000 },
  { id: 4, pos: "ORT", name: "Sudakov", club: "Shakhtar", ovr: 82, ask: 7800000, wageAsk: 36000, bonusAsk: 950000 },
  { id: 5, pos: "DEF", name: "Hato", club: "Ajax", ovr: 81, ask: 9200000, wageAsk: 38000, bonusAsk: 1100000 },
  { id: 6, pos: "FOR", name: "Omorodion", club: "Porto", ovr: 84, ask: 12200000, wageAsk: 58000, bonusAsk: 1600000 },
  { id: 7, pos: "ORT", name: "Rios", club: "Palmeiras", ovr: 80, ask: 6400000, wageAsk: 29000, bonusAsk: 750000 },
  { id: 8, pos: "DEF", name: "Solet", club: "Udinese", ovr: 79, ask: 5600000, wageAsk: 26000, bonusAsk: 650000 },
  { id: 9, pos: "FOR", name: "Tzolis", club: "Club Brugge", ovr: 79, ask: 5900000, wageAsk: 27000, bonusAsk: 700000 },
  { id: 10, pos: "KL", name: "Restes", club: "Toulouse", ovr: 81, ask: 7200000, wageAsk: 32000, bonusAsk: 800000 },
  { id: 11, pos: "ORT", name: "Miretti", club: "Juventus", ovr: 78, ask: 4800000, wageAsk: 24000, bonusAsk: 550000 },
  { id: 12, pos: "FOR", name: "Karim Konaté", club: "Salzburg", ovr: 82, ask: 8900000, wageAsk: 40000, bonusAsk: 1150000 }
];

const rooms = new Map();

function createRoom(code) {
  return {
    code,
    week: 1,
    teams: new Map(),
    clients: new Set(),
    table: TEAMS.map((t) => ({ t, p: 0, w: 0, d: 0, l: 0, pts: 0 })),
    market: INITIAL_MARKET.map((m) => ({
      ...m, clubOffer: m.ask, lockedBy: null, highestBid: 0, highestTeam: null, soldTo: null
    })),
    liveMatch: null,
    feed: [`Oda ${code} oluşturuldu. Aynı haftada eşleşen oyuncular canlı derbiye girer.`]
  };
}

function getPairForRoom(room, teamA, teamB) {
  const idxA = TEAMS.indexOf(teamA);
  const idxB = TEAMS.indexOf(teamB);
  if (idxA === -1 || idxB === -1) return null;
  const homeFirst = (room.week + idxA + idxB) % 2 === 0;
  return {
    home: homeFirst ? teamA : teamB,
    away: homeFirst ? teamB : teamA
  };
}

function findActiveDerby(room) {
  const activeTeams = [...room.teams.keys()];
  for (let i = 0; i < activeTeams.length; i++) {
    for (let j = i + 1; j < activeTeams.length; j++) {
      const a = activeTeams[i];
      const b = activeTeams[j];
      const oppA = TEAMS.filter((t) => t !== a)[(room.week - 1) % (TEAMS.length - 1)];
      const oppB = TEAMS.filter((t) => t !== b)[(room.week - 1) % (TEAMS.length - 1)];
      if (oppA === b && oppB === a) {
        return getPairForRoom(room, a, b);
      }
    }
  }
  return null;
}

function applyTableResult(room, home, away, hGoals, aGoals) {
  const h = room.table.find((x) => x.t === home);
  const a = room.table.find((x) => x.t === away);
  if (!h || !a) return;
  h.p++; a.p++;
  if (hGoals > aGoals) { h.w++; h.pts += 3; a.l++; }
  else if (aGoals > hGoals) { a.w++; a.pts += 3; h.l++; }
  else { h.d++; a.d++; h.pts++; a.pts++; }
}

function serializeRoom(room) {
  return {
    type: "room_sync",
    room: room.code,
    week: room.week,
    takenTeams: [...room.teams.keys()],
    playerCount: room.clients.size,
    table: room.table,
    market: room.market,
    liveMatch: room.liveMatch,
    feed: room.feed.slice(0, 35)
  };
}

function broadcast(room, payload) {
  const data = JSON.stringify(payload);
  for (const client of room.clients) {
    if (client.readyState === 1) client.send(data);
  }
}

function startDerby(room, pair) {
  room.liveMatch = {
    week: room.week,
    home: pair.home,
    away: pair.away,
    min: 0,
    running: false,
    finished: false,
    score: [0, 0],
    shots: [0, 0],
    xg: [0, 0],
    mom: 50,
    tactics: {
      [pair.home]: { ment: "balanced", press: 0 },
      [pair.away]: { ment: "balanced", press: 0 }
    },
    lastEvent: `${pair.home} vs ${pair.away} canlı derbi masası hazır.`
  };
  room.feed.unshift(`CANLI DERBİ EŞLEŞMESİ: ${pair.home} vs ${pair.away} (Hafta ${room.week})`);
  broadcast(room, serializeRoom(room));
}

setInterval(() => {
  for (const room of rooms.values()) {
    const lm = room.liveMatch;
    if (!lm || !lm.running || lm.finished) continue;

    lm.min++;
    const hTac = lm.tactics[lm.home] || { ment: "balanced", press: 0 };
    const aTac = lm.tactics[lm.away] || { ment: "balanced", press: 0 };
    hTac.press = Math.max(0, hTac.press - 6);
    aTac.press = Math.max(0, aTac.press - 6);

    const hPow = 84 + (hTac.ment === "attack" ? 4 : hTac.ment === "defend" ? -3 : 0) + hTac.press * 0.04 + 2;
    const aPow = 84 + (aTac.ment === "attack" ? 4 : aTac.ment === "defend" ? -3 : 0) + aTac.press * 0.04;
    lm.mom = Math.max(30, Math.min(70, Math.round(50 + (hPow - aPow) * 1.4 + (Math.random() * 12 - 6))));

    if (Math.random() < 0.16) {
      const isHome = Math.random() < lm.mom / 100;
      const side = isHome ? 0 : 1;
      const xgAdd = 0.08 + Math.random() * 0.24;
      lm.shots[side]++;
      lm.xg[side] = Number((lm.xg[side] + xgAdd).toFixed(2));
      if (Math.random() < Math.min(0.36, xgAdd * 1.15)) {
        lm.score[side]++;
        lm.lastEvent = `${lm.min}' · GOOOL! ${isHome ? lm.home : lm.away} (${lm.score[0]}-${lm.score[1]})`;
        room.feed.unshift(lm.lastEvent);
      } else {
        lm.lastEvent = `${lm.min}' · Tehlikeli atak (${isHome ? lm.home : lm.away})`;
      }
    }

    if (lm.min >= 90) {
      lm.running = false;
      lm.finished = true;
      applyTableResult(room, lm.home, lm.away, lm.score[0], lm.score[1]);
      lm.lastEvent = `MS: ${lm.home} ${lm.score[0]} - ${lm.score[1]} ${lm.away}`;
      room.feed.unshift(`DERBİ SONUCU: ${lm.lastEvent}`);
      const winner = lm.score[0] > lm.score[1] ? lm.home : lm.score[1] > lm.score[0] ? lm.away : null;
      broadcast(room, { type: "derby_finished", liveMatch: lm, winner });
    }

    broadcast(room, { type: "derby_tick", liveMatch: lm, feed: room.feed.slice(0, 35) });
  }
}, 450);

const server = http.createServer((req, res) => {
  const cleanUrl = (req.url || "/").split("?")[0];
  const filePath = path.join(publicDir, cleanUrl === "/" ? "index.html" : cleanUrl);
  if (!filePath.startsWith(publicDir) || !fs.existsSync(filePath)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bulunamadı");
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
});

const wss = new WebSocketServer({ server });

wss.on("connection", (ws) => {
  ws.send(JSON.stringify({ type: "hello" }));

  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.type === "join_room") {
      const code = String(msg.room || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 12);
      const team = String(msg.team || "").trim();
      if (!code || !team || !TEAMS.includes(team)) {
        ws.send(JSON.stringify({ type: "error", message: "Geçerli oda kodu ve takım seç." }));
        return;
      }

      if (ws.roomCode && rooms.has(ws.roomCode)) {
        const oldRoom = rooms.get(ws.roomCode);
        oldRoom.clients.delete(ws);
        if (ws.team && oldRoom.teams.get(ws.team) === ws) oldRoom.teams.delete(ws.team);
      }

      const room = rooms.get(code) || createRoom(code);
      rooms.set(code, room);

      if (room.teams.has(team) && room.teams.get(team) !== ws) {
        ws.send(JSON.stringify({ type: "error", message: `${team} bu odada zaten seçilmiş.` }));
        return;
      }

      room.clients.add(ws);
      room.teams.set(team, ws);
      ws.roomCode = code;
      ws.team = team;

      room.feed.unshift(`${team} odaya katıldı.`);
      const pair = findActiveDerby(room);
      if (pair && (!room.liveMatch || room.liveMatch.week !== room.week)) {
        startDerby(room, pair);
      } else {
        broadcast(room, serializeRoom(room));
      }
      return;
    }

    const room = ws.roomCode && rooms.get(ws.roomCode);
    if (!room || !ws.team) return;

    if (msg.type === "derby_toggle" && room.liveMatch && !room.liveMatch.finished) {
      room.liveMatch.running = !room.liveMatch.running;
      room.feed.unshift(`${ws.team} derbiyi ${room.liveMatch.running ? "başlattı" : "duraklattı"}.`);
      broadcast(room, serializeRoom(room));
      return;
    }

    if (msg.type === "derby_tactic" && room.liveMatch) {
      const t = room.liveMatch.tactics[ws.team] || { ment: "balanced", press: 0 };
      if (msg.ment) t.ment = msg.ment;
      if (msg.pressBoost) t.press = Math.min(100, t.press + 35);
      room.liveMatch.tactics[ws.team] = t;
      room.feed.unshift(`${ws.team} kenar talimatı verdi (${t.ment.toUpperCase()} · Pres ${Math.round(t.press)}).`);
      broadcast(room, serializeRoom(room));
      return;
    }

    if (msg.type === "advance_week") {
      room.week++;
      room.liveMatch = null;
      const pair = findActiveDerby(room);
      if (pair) startDerby(room, pair);
      else broadcast(room, serializeRoom(room));
      return;
    }

    if (msg.type === "lock_player") {
      const player = room.market.find((p) => p.id === Number(msg.playerId));
      if (!player || player.soldTo) return;
      if (player.lockedBy && player.lockedBy !== ws.team) {
        ws.send(JSON.stringify({ type: "error", message: `${player.name} şu an ${player.lockedBy} ile görüşmede.` }));
        return;
      }
      player.lockedBy = ws.team;
      room.feed.unshift(`${ws.team}, ${player.name} için masaya oturdu.`);
      broadcast(room, serializeRoom(room));
      return;
    }

    if (msg.type === "submit_bid") {
      const player = room.market.find((p) => p.id === Number(msg.playerId));
      const bid = Number(msg.bid || 0);
      if (!player || player.soldTo) return;
      const minNeed = Math.max(player.clubOffer * 0.9, player.highestBid * 1.05);
      if (bid < minNeed) {
        ws.send(JSON.stringify({ type: "error", message: `En az €${Math.round(minNeed).toLocaleString("en-US")} gerekli.` }));
        return;
      }
      player.highestBid = bid;
      player.highestTeam = ws.team;
      room.feed.unshift(`${ws.team}, ${player.name} için €${Math.round(bid).toLocaleString("en-US")} teklif verdi.`);
      broadcast(room, serializeRoom(room));
      return;
    }

    if (msg.type === "complete_signing") {
      const player = room.market.find((p) => p.id === Number(msg.playerId));
      if (!player || player.soldTo) return;
      const price = player.highestBid || player.clubOffer;
      player.soldTo = ws.team;
      player.lockedBy = null;
      room.feed.unshift(`RESMİ İMZA: ${player.name} -> ${ws.team} (€${Math.round(price).toLocaleString("en-US")}).`);
      broadcast(room, { type: "signing_done", player, team: ws.team, price });
      broadcast(room, serializeRoom(room));
      return;
    }

    if (msg.type === "solo_result") {
      applyTableResult(room, msg.home, msg.away, Number(msg.hGoals || 0), Number(msg.aGoals || 0));
      room.feed.unshift(`Hafta ${room.week}: ${msg.home} ${msg.hGoals} - ${msg.aGoals} ${msg.away}`);
      broadcast(room, serializeRoom(room));
    }
  });

  ws.on("close", () => {
    const room = ws.roomCode && rooms.get(ws.roomCode);
    if (!room) return;
    room.clients.delete(ws);
    if (ws.team && room.teams.get(ws.team) === ws) room.teams.delete(ws.team);
    if (room.liveMatch && (room.liveMatch.home === ws.team || room.liveMatch.away === ws.team)) {
      room.liveMatch.running = false;
    }
    if (room.clients.size === 0) rooms.delete(room.code);
    else broadcast(room, serializeRoom(room));
  });
});

server.listen(PORT, () => console.log(`WLF Career Online running on http://localhost:${PORT}`));
