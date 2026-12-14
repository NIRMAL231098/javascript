/*
 * Fantasy cricket scoring + team selection.
 * Pure functions, no DOM: works in the browser (window.Fantasy) and in Node (require).
 */
(function (root) {
  'use strict';

  const ROLES = ['WK', 'BAT', 'AR', 'BOWL'];

  // Dream11-style defaults. Every number can be changed in the UI.
  const DEFAULT_RULES = {
    teamSize: 11,
    maxPerTeam: 7,
    creditCap: 100,
    roles: {
      WK: { min: 1, max: 4 },
      BAT: { min: 3, max: 6 },
      AR: { min: 1, max: 4 },
      BOWL: { min: 3, max: 6 },
    },
  };

  // Pitch adjusts how much batting vs bowling output is worth.
  const PITCH = {
    balanced: { bat: 1, bowl: 1 },
    batting: { bat: 1.15, bowl: 0.9 },
    bowling: { bat: 0.9, bowl: 1.15 },
  };

  const num = (v, d = 0) => (Number.isFinite(Number(v)) && v !== '' && v !== null ? Number(v) : d);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  /*
   * Expected fantasy points for one match, built from the stats we have:
   *   batting  = average x strike-rate factor (+ boundary/milestone bonus baked into SR)
   *   bowling  = wickets/match x 25  + economy bonus (+/- around 8 an over)
   *   fielding = catches/match x 8
   *   form     = last-5 rating 0..10 scales the total between 0.8x and 1.2x
   */
  function scorePlayer(p, opts = {}) {
    const pitch = PITCH[opts.pitch] || PITCH.balanced;

    const avg = num(p.battingAvg);
    const sr = num(p.strikeRate);
    const srFactor = sr > 0 ? clamp(sr / 120, 0.5, 1.5) : 0;
    const batting = avg * srFactor * pitch.bat;

    const wpm = num(p.wicketsPerMatch);
    const econ = num(p.economy);
    let bowling = 0;
    if (wpm > 0 || econ > 0) {
      bowling = wpm * 25;
      if (econ > 0) bowling += clamp((8 - econ) * 4, -12, 16);
      bowling *= pitch.bowl;
    }

    const fielding = num(p.catchesPerMatch) * 8 + (p.role === 'WK' ? 4 : 0);

    const form = clamp(num(p.form, 5), 0, 10);
    const formFactor = 0.8 + form * 0.04;

    const total = (batting + bowling + fielding) * formFactor;
    const credits = num(p.credits, 8);
    return {
      batting: round(batting),
      bowling: round(bowling),
      fielding: round(fielding),
      formFactor: round(formFactor),
      points: round(total),
      value: round(credits > 0 ? total / credits : total),
    };
  }

  function round(x) {
    return Math.round(x * 10) / 10;
  }

  function rankPlayers(players, opts = {}) {
    return players
      .map((p) => ({ ...p, score: scorePlayer(p, opts) }))
      .sort((a, b) => b.score.points - a.score.points)
      .map((p, i) => ({ ...p, rank: i + 1 }));
  }

  /*
   * Exact best XI: maximises total expected points subject to
   * team size, role min/max, max players per side, credit cap,
   * must-pick ("locked") and excluded players.
   * Depth-first search over players sorted by points, pruned by an
   * upper bound (sum of the best remaining scores). 22 players -> fast.
   */
  function pickBestXI(players, rulesIn = {}, opts = {}) {
    const rules = mergeRules(rulesIn);
    const locked = new Set(opts.locked || []);
    const excluded = new Set(opts.excluded || []);

    const pool = rankPlayers(players, opts).filter((p) => !excluded.has(p.id));
    const forced = pool.filter((p) => locked.has(p.id));
    const free = pool.filter((p) => !locked.has(p.id));
    const list = forced.concat(free); // forced first: always taken
    const n = list.length;
    const size = rules.teamSize;

    if (forced.length > size) return { error: `You locked ${forced.length} players; a team has only ${size}.` };
    if (n < size) return { error: `Only ${n} selectable players; need ${size}.` };

    const teams = [...new Set(list.map((p) => p.team))];
    const pts = list.map((p) => p.score.points);
    const cr = list.map((p) => num(p.credits, 8));

    // suffix of free players' points (sorted desc) for the upper bound
    let best = null;
    let bestPts = -Infinity;
    const chosen = [];
    const roleCount = { WK: 0, BAT: 0, AR: 0, BOWL: 0 };
    const teamCount = Object.fromEntries(teams.map((t) => [t, 0]));
    // remaining role availability from index i onward, to prune impossible role mins
    const roleLeft = Array.from({ length: n + 1 }, () => ({ WK: 0, BAT: 0, AR: 0, BOWL: 0 }));
    for (let i = n - 1; i >= 0; i--) {
      roleLeft[i] = { ...roleLeft[i + 1] };
      roleLeft[i][list[i].role]++;
    }

    function upperBound(i, slots) {
      // list[forced.length..] is sorted by points desc, so the next `slots` are the best left
      let s = 0;
      for (let k = i; k < n && slots > 0; k++, slots--) s += pts[k];
      return s;
    }

    let nodes = 0;
    function dfs(i, total, credits) {
      if (++nodes > 5e6) return; // safety valve
      const picked = chosen.length;
      if (picked === size) {
        for (const r of ROLES) if (roleCount[r] < rules.roles[r].min) return;
        if (total > bestPts) {
          bestPts = total;
          best = chosen.slice();
        }
        return;
      }
      if (i >= n) return;
      const slots = size - picked;
      if (n - i < slots) return;
      // role minimums still reachable with remaining slots and players?
      let need = 0;
      for (const r of ROLES) {
        const miss = Math.max(0, rules.roles[r].min - roleCount[r]);
        if (miss > roleLeft[i][r]) return;
        need += miss;
      }
      if (need > slots) return;
      if (total + upperBound(i, slots) <= bestPts) return;

      const p = list[i];
      const mustTake = i < forced.length;
      const canTake =
        roleCount[p.role] < rules.roles[p.role].max &&
        teamCount[p.team] < rules.maxPerTeam &&
        credits + cr[i] <= rules.creditCap + 1e-9;

      if (canTake) {
        chosen.push(i);
        roleCount[p.role]++;
        teamCount[p.team]++;
        dfs(i + 1, total + pts[i], credits + cr[i]);
        chosen.pop();
        roleCount[p.role]--;
        teamCount[p.team]--;
      } else if (mustTake) {
        return; // a locked player breaks the rules on this branch
      }
      if (!mustTake) dfs(i + 1, total, credits);
    }
    dfs(0, 0, 0);

    if (!best) {
      return { error: 'No valid XI fits these rules (check role limits, credit cap, locks and exclusions).' };
    }
    const xi = best.map((k) => list[k]).sort((a, b) => b.score.points - a.score.points);
    const captain = xi[0];
    const viceCaptain = xi[1];
    const projected = xi.reduce((s, p) => s + p.score.points, 0) + captain.score.points * 1 + viceCaptain.score.points * 0.5;
    return {
      xi,
      captain,
      viceCaptain,
      credits: round(xi.reduce((s, p) => s + num(p.credits, 8), 0)),
      projected: round(projected),
      roleCount: ROLES.reduce((o, r) => ({ ...o, [r]: xi.filter((p) => p.role === r).length }), {}),
      teamCount: teams.reduce((o, t) => ({ ...o, [t]: xi.filter((p) => p.team === t).length }), {}),
    };
  }

  function mergeRules(r) {
    const roles = {};
    for (const role of ROLES) roles[role] = { ...DEFAULT_RULES.roles[role], ...((r.roles || {})[role] || {}) };
    return { ...DEFAULT_RULES, ...r, roles };
  }

  // Map the role text used by data providers to our 4 roles.
  function normaliseRole(text) {
    const t = String(text || '').toLowerCase();
    if (t.includes('wk') || t.includes('keeper')) return 'WK';
    if (t.includes('all') || t === 'ar') return 'AR';
    if (t.includes('bowl')) return 'BOWL';
    return 'BAT';
  }

  const api = { ROLES, DEFAULT_RULES, PITCH, scorePlayer, rankPlayers, pickBestXI, normaliseRole, mergeRules };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Fantasy = api;
})(typeof window !== 'undefined' ? window : globalThis);
