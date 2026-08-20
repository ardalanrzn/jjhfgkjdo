// ---------- Draft sequence (custom draft-pick order) ----------
// 10 bans alternating (5 per team), then 10 picks in 1-2-2-2-2-1 snake order.
const SEQUENCE = [
  { type: "ban", team: "blue" },
  { type: "ban", team: "red" },
  { type: "ban", team: "blue" },
  { type: "ban", team: "red" },
  { type: "ban", team: "blue" },
  { type: "ban", team: "red" },
  { type: "ban", team: "blue" },
  { type: "ban", team: "red" },
  { type: "ban", team: "blue" },
  { type: "ban", team: "red" },
  { type: "pick", team: "blue" },
  { type: "pick", team: "red" },
  { type: "pick", team: "red" },
  { type: "pick", team: "blue" },
  { type: "pick", team: "blue" },
  { type: "pick", team: "red" },
  { type: "pick", team: "red" },
  { type: "pick", team: "blue" },
  { type: "pick", team: "blue" },
  { type: "pick", team: "red" },
];

const ROLE_COLORS = {
  tank: "#3b82f6",
  fighter: "#ef4444",
  assassin: "#a855f7",
  mage: "#06b6d4",
  marksman: "#f59e0b",
  support: "#22c55e",
};

const ROLE_LABEL = {
  tank: "Tank",
  fighter: "Fighter",
  assassin: "Assassin",
  mage: "Mage",
  marksman: "Marksman",
  support: "Support",
};

const state = {
  step: 0,
  banned: new Set(),
  picked: { blue: [], red: [] },
  actions: [], // {step, type, team, hero}
  mySide: "blue",
  myRole: "any",
  filterRole: "all",
  filterLane: "all",
  query: "",
  timerSeconds: null,
  timerTotal: 0,
  timerHandle: null,
  banDuration: 30,
  pickDuration: 30,
};

const heroById = Object.fromEntries(HEROES.map(h => [h.name, h]));

// ---------- DOM refs ----------
const $ = sel => document.querySelector(sel);
const grid = $("#hero-grid");
const searchInput = $("#search-input");
const roleFilters = $("#role-filters");
const laneFilters = $("#lane-filters");
const turnBanner = $("#turn-banner");
const timerEl = $("#timer");
const timerRing = $("#timer-ring");
const slotsBlue = $("#slots-blue");
const slotsRed = $("#slots-red");
const suggestionList = $("#suggestion-list");
const undoBtn = $("#undo-btn");
const resetBtn = $("#reset-btn");
const sideToggle = $("#side-toggle");
const skipBtn = $("#skip-btn");

// ---------- Helpers ----------
function initials(name) {
  return name
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0])
    .join("")
    .toUpperCase();
}

function primaryRoleColor(hero) {
  return ROLE_COLORS[hero.roles[0]] || "#888";
}

function currentAction() {
  return SEQUENCE[state.step] || null;
}

function isHeroTaken(name) {
  return state.banned.has(name) || state.picked.blue.includes(name) || state.picked.red.includes(name);
}

function teamRoleCounts(team) {
  const counts = {};
  for (const n of state.picked[team]) {
    const h = heroById[n];
    if (!h) continue;
    for (const r of h.roles) counts[r] = (counts[r] || 0) + 1;
  }
  return counts;
}

// ---------- Timer ----------
function stopTimer() {
  clearInterval(state.timerHandle);
  state.timerHandle = null;
}

function startTimer() {
  stopTimer();
  const action = currentAction();
  if (!action) {
    timerEl.textContent = "--";
    setRing(0);
    return;
  }
  const total = action.type === "ban" ? state.banDuration : state.pickDuration;
  state.timerTotal = total;
  state.timerSeconds = total;
  timerEl.textContent = state.timerSeconds;
  setRing(1);
  state.timerHandle = setInterval(() => {
    state.timerSeconds -= 1;
    timerEl.textContent = Math.max(state.timerSeconds, 0);
    setRing(Math.max(state.timerSeconds, 0) / state.timerTotal);
    timerEl.classList.toggle("urgent", state.timerSeconds <= 5);
    if (state.timerSeconds <= 0) {
      stopTimer();
      // auto-skip this turn (registers no hero, just advances)
      advanceTurn(null);
    }
  }, 1000);
}

function setRing(fraction) {
  const circumference = 2 * Math.PI * 26;
  timerRing.style.strokeDashoffset = circumference * (1 - fraction);
}

// ---------- Rendering ----------
function render() {
  renderBanner();
  renderSlots();
  renderGrid();
  renderSuggestions();
  undoBtn.disabled = state.actions.length === 0;
}

function renderBanner() {
  const action = currentAction();
  if (!action) {
    turnBanner.textContent = "Draft complete";
    turnBanner.className = "turn-banner done";
    stopTimer();
    timerEl.textContent = "--";
    setRing(0);
    return;
  }
  const label = action.type === "ban" ? "BAN" : "PICK";
  const teamLabel = action.team === "blue" ? "Blue Team" : "Red Team";
  const mine = action.team === state.mySide;
  turnBanner.textContent = `${teamLabel} — ${label}${mine ? " (You)" : ""}`;
  turnBanner.className = `turn-banner ${action.team} ${action.type}`;
}

function renderSlots() {
  renderSlotRow(slotsBlue, "blue");
  renderSlotRow(slotsRed, "red");

  // ban strip: show all bans in order at top under banner (built once here)
  const banStrip = $("#ban-strip");
  banStrip.innerHTML = "";
  const bans = state.actions.filter(a => a.type === "ban");
  for (let i = 0; i < 10; i++) {
    const a = bans[i];
    const div = document.createElement("div");
    div.className = "ban-chip" + (a ? ` filled ${a.team}` : "");
    if (a && a.hero) {
      div.innerHTML = `<span class="ban-x">✕</span><span>${a.hero}</span>`;
    } else {
      div.textContent = "—";
    }
    banStrip.appendChild(div);
  }
}

function renderSlotRow(container, team) {
  container.innerHTML = "";
  for (let i = 0; i < 5; i++) {
    const heroName = state.picked[team][i];
    const div = document.createElement("div");
    div.className = "pick-slot" + (heroName ? " filled" : "");
    if (heroName) {
      const hero = heroById[heroName];
      div.style.setProperty("--role-color", primaryRoleColor(hero));
      div.innerHTML = `<div class="avatar">${initials(heroName)}</div><div class="pick-name">${heroName}</div>`;
    } else {
      div.innerHTML = `<div class="avatar empty">${i + 1}</div>`;
    }
    container.appendChild(div);
  }
}

function matchesFilters(hero) {
  if (state.filterRole !== "all" && !hero.roles.includes(state.filterRole)) return false;
  if (state.filterLane !== "all" && !hero.lane.includes(state.filterLane)) return false;
  if (state.query && !hero.name.toLowerCase().includes(state.query.toLowerCase())) return false;
  return true;
}

function renderGrid() {
  grid.innerHTML = "";
  const action = currentAction();
  const list = HEROES.filter(matchesFilters).sort((a, b) => a.name.localeCompare(b.name));

  for (const hero of list) {
    const taken = isHeroTaken(hero.name);
    const card = document.createElement("button");
    card.className = "hero-card" + (taken ? " taken" : "");
    card.style.setProperty("--role-color", primaryRoleColor(hero));
    card.disabled = taken || !action;

    let badge = "";
    if (hero.tier === "S") badge = `<span class="badge tier-s">S</span>`;
    if (hero.tag) badge += `<span class="badge tag">${hero.tag}</span>`;

    card.innerHTML = `
      <div class="avatar">${initials(hero.name)}</div>
      <div class="hero-name">${hero.name}</div>
      <div class="hero-roles">${hero.roles.map(r => ROLE_LABEL[r]).join(" / ")}</div>
      ${badge}
      ${taken ? '<div class="taken-mark">✕</div>' : ""}
    `;
    card.addEventListener("click", () => handleHeroTap(hero.name));
    grid.appendChild(card);
  }

  if (list.length === 0) {
    grid.innerHTML = `<div class="empty-state">No heroes match your search/filters.</div>`;
  }
}

function isBlindPick(action) {
  return action.type === "pick" && state.picked.blue.length === 0 && state.picked.red.length === 0;
}

function renderSuggestions() {
  suggestionList.innerHTML = "";
  const action = currentAction();
  const blindBanner = $("#blind-pick-banner");

  if (!action) {
    blindBanner.classList.remove("show");
    suggestionList.innerHTML = `<div class="empty-state">No more suggestions — draft's done. GL!</div>`;
    return;
  }

  const blind = isBlindPick(action);
  blindBanner.classList.toggle("show", blind);
  $("#suggestions-title").textContent = blind
    ? "Blind Pick — safe first picks"
    : action.type === "ban"
    ? "Suggested bans"
    : "Suggested picks";

  const suggestions = blind ? buildBlindPickSuggestions(action) : buildSuggestions(action);
  if (suggestions.length === 0) {
    suggestionList.innerHTML = `<div class="empty-state">No strong signal yet — pick on read.</div>`;
    return;
  }

  for (const s of suggestions) {
    const div = document.createElement("div");
    div.className = "suggestion-item";
    div.innerHTML = `
      <div class="avatar small" style="--role-color:${primaryRoleColor(heroById[s.name])}">${initials(s.name)}</div>
      <div class="suggestion-text">
        <div class="suggestion-name-row">
          <div class="suggestion-name">${s.name}</div>
          <div class="power-badge">PWR ${s.power}</div>
        </div>
        <div class="suggestion-reason">${s.reason}</div>
      </div>
    `;
    div.addEventListener("click", () => handleHeroTap(s.name));
    suggestionList.appendChild(div);
  }
}

function tierScore(hero) {
  if (hero.tier === "S") return 30;
  if (hero.tier === "A") return 20;
  return 10;
}

// Scores every available hero for the current turn, attaches a human-readable
// reason (counters / synergy / role-fill / meta), and returns the top 5
// sorted by power score, descending.
function buildSuggestions(action) {
  const candidates = HEROES.filter(h => !isHeroTaken(h.name));
  const enemyTeam = action.team === "blue" ? "red" : "blue";
  const enemyPicks = state.picked[enemyTeam];
  const allyPicks = state.picked[action.team];
  const counts = teamRoleCounts(action.team);
  const priority = ["tank", "support", "marksman", "mage", "fighter", "assassin"];
  const missingRoles = priority.filter(r => !counts[r]);
  const topMissingRole = missingRoles[0];

  const scored = candidates.map(hero => {
    let power = tierScore(hero);
    const reasons = [];

    if (action.type === "pick") {
      // counters vs enemy picks
      for (const enemyHero of enemyPicks) {
        if (COUNTERS[enemyHero] && COUNTERS[enemyHero].includes(hero.name)) {
          power += 18;
          reasons.push(`Counters ${enemyHero}`);
        }
      }
      // synergy with own picks
      for (const ally of allyPicks) {
        const synergizes =
          (SYNERGY[ally] && SYNERGY[ally].includes(hero.name)) ||
          (SYNERGY[hero.name] && SYNERGY[hero.name].includes(ally));
        if (synergizes) {
          power += 12;
          reasons.push(`Synergy with ${ally}`);
        }
      }
      // fills your team's biggest open role
      if (topMissingRole && hero.roles.includes(topMissingRole)) {
        power += 10;
        reasons.push(`Fills open ${ROLE_LABEL[topMissingRole]} slot`);
      }
      // matches the role you told the app you play, only on your own turn
      if (state.myRole !== "any" && action.team === state.mySide && hero.roles.includes(state.myRole)) {
        power += 14;
        reasons.push(`Matches your role (${ROLE_LABEL[state.myRole]})`);
      }
      if (hero.tier === "S") reasons.push("Top meta pick this patch (2.1.95)");
    } else {
      // ban phase: prioritize denying strong/meta heroes and hard counters
      // to whatever your own team has already committed to.
      if (hero.tier === "S") {
        power += 12;
        reasons.push("Dominant this patch — high-priority ban");
      }
      for (const ally of state.picked[state.mySide]) {
        if (COUNTERS[ally] && COUNTERS[ally].includes(hero.name)) {
          power += 14;
          reasons.push(`Hard-counters your ${ally}`);
        }
      }
      if (reasons.length === 0) reasons.push("Flexible, strong pick worth denying");
    }

    return { name: hero.name, power, reason: reasons.slice(0, 2).join(" · ") || "Solid available option" };
  });

  scored.sort((a, b) => b.power - a.power);
  return scored.slice(0, 5);
}

// Special-cased suggestion set for the very first pick of the draft, when
// no picks exist yet on either side — only the ban list is known.
function buildBlindPickSuggestions(action) {
  const candidates = HEROES.filter(h => !isHeroTaken(h.name));

  const scored = candidates.map(hero => {
    let power = tierScore(hero);
    const reasons = [];

    if (hero.tier === "S") {
      power += 15;
      reasons.push("Strong regardless of matchup this patch");
    }
    if (hero.roles.length > 1) {
      power += 8;
      reasons.push("Flexible role — safe into the unknown");
    }
    if (state.myRole !== "any" && hero.roles.includes(state.myRole)) {
      power += 14;
      reasons.push(`Matches your role (${ROLE_LABEL[state.myRole]})`);
    }
    if (reasons.length === 0) reasons.push("Safe, low-risk first pick");

    return { name: hero.name, power, reason: reasons.slice(0, 2).join(" · ") };
  });

  scored.sort((a, b) => b.power - a.power);
  return scored.slice(0, 5);
}

// ---------- Actions ----------
function handleHeroTap(name) {
  const action = currentAction();
  if (!action || isHeroTaken(name)) return;
  advanceTurn(name);
}

function advanceTurn(heroName) {
  const action = currentAction();
  if (!action) return;

  if (heroName) {
    if (action.type === "ban") {
      state.banned.add(heroName);
    } else {
      state.picked[action.team].push(heroName);
    }
  }

  state.actions.push({ step: state.step, type: action.type, team: action.team, hero: heroName });
  state.step += 1;
  render();
  if (currentAction()) startTimer(); else stopTimer();
}

function undo() {
  if (state.actions.length === 0) return;
  stopTimer();
  const last = state.actions.pop();
  if (last.hero) {
    if (last.type === "ban") state.banned.delete(last.hero);
    else state.picked[last.team].pop();
  }
  state.step = last.step;
  render();
  startTimer();
}

function resetDraft() {
  stopTimer();
  state.step = 0;
  state.banned.clear();
  state.picked = { blue: [], red: [] };
  state.actions = [];
  render();
  startTimer();
}

// ---------- Filters / search wiring ----------
function buildFilterChips(container, values, labelFn, onSelect) {
  container.innerHTML = "";
  for (const v of values) {
    const btn = document.createElement("button");
    btn.className = "chip";
    btn.textContent = labelFn(v);
    btn.dataset.value = v;
    btn.addEventListener("click", () => onSelect(v, btn));
    container.appendChild(btn);
  }
}

function setActiveChip(container, value) {
  [...container.children].forEach(c => c.classList.toggle("active", c.dataset.value === value));
}

buildFilterChips(
  roleFilters,
  ["all", "tank", "fighter", "assassin", "mage", "marksman", "support"],
  v => (v === "all" ? "All Roles" : ROLE_LABEL[v]),
  v => { state.filterRole = v; setActiveChip(roleFilters, v); renderGrid(); }
);
setActiveChip(roleFilters, "all");

buildFilterChips(
  laneFilters,
  ["all", "exp", "jungle", "mid", "gold", "roam"],
  v => (v === "all" ? "All Lanes" : v[0].toUpperCase() + v.slice(1)),
  v => { state.filterLane = v; setActiveChip(laneFilters, v); renderGrid(); }
);
setActiveChip(laneFilters, "all");

const myRoleFilters = $("#my-role-select");
buildFilterChips(
  myRoleFilters,
  ["any", "tank", "fighter", "assassin", "mage", "marksman", "support"],
  v => (v === "any" ? "Any Role" : ROLE_LABEL[v]),
  v => { state.myRole = v; setActiveChip(myRoleFilters, v); renderSuggestions(); }
);
setActiveChip(myRoleFilters, "any");

searchInput.addEventListener("input", e => {
  state.query = e.target.value;
  renderGrid();
});

undoBtn.addEventListener("click", undo);
resetBtn.addEventListener("click", () => {
  if (confirm("Reset the whole draft?")) resetDraft();
});
skipBtn.addEventListener("click", () => advanceTurn(null));
sideToggle.addEventListener("click", () => {
  state.mySide = state.mySide === "blue" ? "red" : "blue";
  sideToggle.textContent = `Playing: ${state.mySide === "blue" ? "Blue" : "Red"} Team`;
  sideToggle.className = `side-toggle ${state.mySide}`;
  render();
});

// ---------- Init ----------
sideToggle.textContent = "Playing: Blue Team";
render();
startTimer();

// ---------- Service worker ----------
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js").catch(() => {});
  });
}
