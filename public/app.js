(() => {
  const byId = (id) => document.getElementById(id);
  const TEAMS = [
    "Galatasaray", "Fenerbahçe", "Beşiktaş", "Trabzonspor", "Amed Sportif",
    "Başakşehir", "Kocaelispor", "Göztepe", "Kasımpaşa", "Çaykur Rizespor",
    "Çorum FK", "Samsunspor", "Gençlerbirliği", "Konyaspor", "Alanyaspor",
    "Erzurumspor FK", "Gaziantep FK", "Eyüpspor"
  ];

  let ws = null, roomCode = "", userTeam = "", week = 1, budget = 15000000;
  let takenTeams = [], market = [], table = [], liveMatch = null, activeId = null;
  let localScore = [0, 0], localMin = 0, localRunning = false;
  let squad = ["Kaleci", "Sol Bek", "Stoper 1", "Stoper 2", "Sağ Bek", "Ön Libero", "Merkez 8", "10 Numara", "Sol Kanat", "Santrfor", "Sağ Kanat"];

  const fmt = (n) => "€" + Math.round(n).toLocaleString("en-US");
  const setText = (id, v) => { const el = byId(id); if (el) el.textContent = v; };
  const showErr = (m) => { const b = byId("errBanner"); if (b) { b.style.display = "block"; b.textContent = m; } };

  function renderFeed(lines) {
    byId("feed").innerHTML = (lines || []).map((line) => `<div class="ev">${line}</div>`).join("");
  }

  function connectWs() {
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    ws = new WebSocket(`${proto}//${location.host}`);
    ws.onopen = () => setText("lobbyHint", "Sunucuya bağlandı. Oda kodu ve takım seç.");
    ws.onclose = () => { setText("lobbyHint", "Bağlantı koptu, yeniden bağlanılıyor..."); setTimeout(connectWs, 1500); };
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === "error") { showErr(msg.message); return; }
      if (msg.type === "signing_done" && msg.team === userTeam) {
        budget = Math.max(0, budget - msg.price);
        squad.push(msg.player.name);
        renderSquad();
      }
      if (msg.type === "derby_finished") {
        liveMatch = msg.liveMatch;
        if (msg.winner === userTeam) budget += 2000000;
        else if (!msg.winner) budget += 750000;
        else budget += 300000;
      }
      if (msg.type === "derby_tick") {
        liveMatch = msg.liveMatch;
        renderFeed(msg.feed);
        renderMatch();
        return;
      }
      if (msg.type === "room_sync") {
        roomCode = msg.room; week = msg.week; takenTeams = msg.takenTeams || [];
        market = msg.market || []; table = msg.table || []; liveMatch = msg.liveMatch || null;
        setText("onlineCount", String(msg.playerCount || 1));
        setText("roomChip", roomCode);
        renderFeed(msg.feed);
        renderTeamOptions(); renderMarket(); renderLeague(); renderMatch();
      }
    };
  }

  function renderTeamOptions() {
    const sel = byId("teamSelect");
    const current = sel.value;
    sel.innerHTML = `<option value="">Takım seçin...</option>` + TEAMS.map((t) => {
      const taken = takenTeams.includes(t) && t !== userTeam;
      return `<option value="${t}" ${taken ? "disabled" : ""}>${t}${taken ? " (Dolu)" : ""}</option>`;
    }).join("");
    if (TEAMS.includes(current) && !takenTeams.includes(current)) sel.value = current;
    byId("startCareerBtn").disabled = !(byId("roomInput").value.trim() && sel.value);
  }

  function rival() {
    const others = TEAMS.filter((t) => t !== userTeam);
    return others[(week - 1) % others.length];
  }

  function renderMatch() {
    const isDerby = Boolean(liveMatch && liveMatch.week === week);
    const home = isDerby ? liveMatch.home : (week % 2 === 1 ? userTeam : rival());
    const away = isDerby ? liveMatch.away : (week % 2 === 1 ? rival() : userTeam);
    const sc = isDerby ? liveMatch.score : localScore;
    const clockMin = isDerby ? liveMatch.min : localMin;
    const mom = isDerby ? liveMatch.mom : 50;

    setText("clubChip", userTeam || "-");
    setText("budget", fmt(budget));
    setText("weekTxt", `Hafta ${week} · ${isDerby ? "CANLI DERBİ (ORTAK SAAT)" : (week % 2 === 1 ? "İç Saha" : "Deplasman")}`);
    setText("venueTag", isDerby ? "beIN · CANLI KARŞILAŞMA · DERBİ" : `beIN · SÜPER LİG · ${week % 2 === 1 ? "İÇ SAHA" : "DEPLASMAN"}`);
    setText("homeName", home || "Ev Sahibi");
    setText("awayName", away || "Deplasman");
    setText("homeCode", (home || "EV").slice(0, 3).toUpperCase());
    setText("awayCode", (away || "DP").slice(0, 3).toUpperCase());
    setText("homeCrestBadge", (home || "EV").slice(0, 2).toUpperCase());
    setText("awayCrestBadge", (away || "DP").slice(0, 2).toUpperCase());
    setText("score", `${sc[0]} - ${sc[1]}`);
    setText("clock", `${String(clockMin).padStart(2, "0")}' · ${clockMin < 45 ? "İY" : "2Y"}`);
    setText("beinTicker", isDerby ? liveMatch.lastEvent : "YEREL YAYIN HAZIR");
    setText("momHomeLabel", `${home || "Ev"} Baskı`);
    setText("momTxt", `${mom}% - ${100 - mom}%`);
    if (byId("bar")) byId("bar").style.width = `${(clockMin / 90) * 100}%`;
    if (byId("momHome")) byId("momHome").style.width = `${mom}%`;
    if (byId("momAway")) byId("momAway").style.width = `${100 - mom}%`;
    byId("playBtn").textContent = isDerby ? (liveMatch.running ? "Derbiyi Duraklat" : "Derbiyi Başlat") : (localRunning ? "Duraklat" : "Başlat");
    byId("finishBtn").disabled = isDerby;
  }

  function renderSquad() {
    byId("squadBox").innerHTML = squad.map((name) => `<div class="p-card"><strong>${name}</strong></div>`).join("");
  }

  function renderLeague() {
    byId("leagueBox").innerHTML = [...table].sort((a, b) => b.pts - a.pts || b.w - a.w)
      .map((r) => `<tr><td>${r.t === userTeam ? "★ " + r.t : r.t}</td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td><strong>${r.pts}</strong></td></tr>`).join("");
  }

  function renderMarket() {
    const p = market.find((x) => x.id === activeId);
    byId("negoDesk").innerHTML = p ? `
      <div class="row"><strong>${p.name} (${p.club})</strong><span class="muted">Teklif: ${p.highestTeam || "Yok"} (${fmt(p.highestBid || p.clubOffer)})</span></div>
      <div class="btns">
        <input type="number" id="bidInp" value="${Math.max(p.clubOffer, Math.round((p.highestBid || p.clubOffer) * 1.05))}" step="250000">
        <button type="button" id="sendBidBtn">Teklif Gönder</button>
        <button type="button" class="on" id="signBtn">İmzala</button>
      </div>
    ` : `<div class="muted">Bir oyuncuda <strong>Masaya Otur</strong> seç.</div>`;

    byId("sendBidBtn")?.addEventListener("click", () => ws?.send(JSON.stringify({ type: "submit_bid", playerId: p.id, bid: Number(byId("bidInp").value) })));
    byId("signBtn")?.addEventListener("click", () => ws?.send(JSON.stringify({ type: "complete_signing", playerId: p.id })));
    byId("marketBox").innerHTML = market.map((m) => `
      <div class="ev row">
        <div><strong>${m.name}</strong> <span class="muted">(${m.club} · OVR ${m.ovr})</span><div class="muted">${m.soldTo ? `Satıldı: ${m.soldTo}` : `Teklif: ${fmt(m.highestBid || m.clubOffer)} · Masa: ${m.lockedBy || "Boş"}`}</div></div>
        <button type="button" ${m.soldTo ? "disabled" : ""} data-lock="${m.id}">${m.soldTo ? "Satıldı" : "Masaya Otur"}</button>
      </div>
    `).join("");
    byId("marketBox").querySelectorAll("[data-lock]").forEach((btn) => {
      btn.onclick = () => { activeId = Number(btn.dataset.lock); ws?.send(JSON.stringify({ type: "lock_player", playerId: activeId })); };
    });
  }

  function init() {
    renderTeamOptions(); renderSquad();
    byId("roomInput").oninput = renderTeamOptions;
    byId("teamSelect").onchange = renderTeamOptions;
    byId("startCareerBtn").onclick = () => {
      const code = byId("roomInput").value.trim().toUpperCase();
      const team = byId("teamSelect").value;
      if (!code || !team || !ws || ws.readyState !== 1) return;
      userTeam = team;
      byId("careerSetup").classList.add("hidden");
      byId("appShell").classList.remove("hidden");
      ws.send(JSON.stringify({ type: "join_room", room: code, team }));
      renderMatch();
    };
    byId("changeTeamBtn").onclick = () => { byId("appShell").classList.add("hidden"); byId("careerSetup").classList.remove("hidden"); };
    document.querySelectorAll(".nav button[data-tab]").forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll(".tab").forEach((t) => t.classList.remove("show"));
        document.querySelectorAll(".nav button").forEach((b) => b.classList.remove("tab-on"));
        byId("tab-" + btn.dataset.tab).classList.add("show");
        btn.classList.add("tab-on");
      };
    });
    document.querySelectorAll("[data-ment]").forEach((btn) => {
      btn.onclick = () => {
        if (liveMatch && liveMatch.week === week) ws?.send(JSON.stringify({ type: "derby_tactic", ment: btn.dataset.ment }));
      };
    });
    byId("pressBoostBtn").onclick = () => {
      if (liveMatch && liveMatch.week === week) ws?.send(JSON.stringify({ type: "derby_tactic", pressBoost: true }));
    };
    byId("playBtn").onclick = () => {
      if (liveMatch && liveMatch.week === week) { ws?.send(JSON.stringify({ type: "derby_toggle" })); return; }
      localRunning = !localRunning;
    };
    byId("finishBtn").onclick = () => {
      if (liveMatch && liveMatch.week === week) return;
      const home = week % 2 === 1 ? userTeam : rival();
      const away = week % 2 === 1 ? rival() : userTeam;
      localRunning = false; localMin = 90;
      budget += localScore[0] > localScore[1] ? 1500000 : 600000;
      ws?.send(JSON.stringify({ type: "solo_result", home, away, hGoals: localScore[0], aGoals: localScore[1] }));
      renderMatch();
    };
    byId("nextBtn").onclick = () => {
      localMin = 0; localScore = [0, 0]; localRunning = false;
      ws?.send(JSON.stringify({ type: "advance_week" }));
    };
    setInterval(() => {
      if (liveMatch && liveMatch.week === week) return;
      if (!localRunning || localMin >= 90) return;
      localMin++;
      if (Math.random() < 0.05) localScore[Math.random() < 0.55 ? 0 : 1]++;
      if (localMin >= 90) byId("finishBtn").click();
      else renderMatch();
    }, 350);
    connectWs();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
