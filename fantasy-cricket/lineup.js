/*
 * Turn text read from a team-sheet image (OCR) into players.
 * Handles "one name per line" lists, comma-separated XIs, team headers
 * ("India Playing XI:", "Team B -"), role headers ("Batters", "Bowlers"),
 * and markers like (c), (vc), (wk), †, numbers and bullets.
 * Pure function: works in the browser (window.Lineup) and in Node.
 */
(function (root) {
  'use strict';

  const ROLE_HEADERS = [
    [/^(wicket[\s-]?keepers?|keepers?|wk)$/i, 'WK'],
    [/^(batters?|batsm[ae]n|batting|bat)$/i, 'BAT'],
    [/^(all[\s-]?rounders?|ar)$/i, 'AR'],
    [/^(bowlers?|bowling|bowl)$/i, 'BOWL'],
  ];
  const TEAM_HINT = /\b(playing\s*(xi|11|eleven)|squad|line[\s-]?up|team)\b/i;
  const NOISE = /^(playing\s*(xi|11)|squad|substitutes?|subs|bench|impact\s*(player|sub)s?|vs\.?|v|toss.*|credits?|points?|sel\s*by.*|players?|captain|vice\s*captain)$/i;

  function cleanName(s) {
    let role = null;
    let t = s
      .replace(/[†‡*]/g, ' (wk) ')
      .replace(/^\s*(\d+[.)]?|[-•·●▪>|]+)\s*/, '');
    if (/\(\s*(wk|w\/k|†)\s*\)|\bwk\b/i.test(t)) role = 'WK';
    const inline = t.match(/\b(BAT|BOWL|AR|ALL[\s-]?ROUNDER|BATTER|BOWLER)\b/i);
    if (inline) role = role || roleWord(inline[1]);
    t = t
      .replace(/\((c|vc|wk|w\/k|capt?|captain|c\s*&\s*wk|wk\s*&\s*c)\)/gi, ' ')
      .replace(/\b(BAT|BOWL|AR|WK|ALL[\s-]?ROUNDER|BATTER|BOWLER)\b/gi, ' ')
      .replace(/\b\d+(\.\d+)?\s*(cr|credits?|pts|points|%)?\b/gi, ' ')
      .replace(/[^A-Za-zÀ-ɏ.' -]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[-.' ]+|[-' ]+$/g, '');
    return { name: t, role };
  }

  function roleWord(w) {
    w = w.toLowerCase();
    if (w.startsWith('bowl')) return 'BOWL';
    if (w.startsWith('all') || w === 'ar') return 'AR';
    if (w === 'wk') return 'WK';
    return 'BAT';
  }

  function looksLikeName(n) {
    if (n.length < 3 || n.length > 40) return false;
    if (NOISE.test(n)) return false;
    const words = n.split(' ').filter(Boolean);
    if (words.length > 5) return false;
    const letters = n.replace(/[^A-Za-zÀ-ɏ]/g, '').length;
    return letters >= 3 && letters / n.length > 0.7;
  }

  function parseLineup(text, opts = {}) {
    const teamNames = opts.teamNames || ['Team A', 'Team B'];
    const out = [];
    let team = null;
    let role = null;
    const teamsSeen = [];

    const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (let line of lines) {
      // "India: A, B, C"  or  "India Playing XI -"  -> team header
      const head = line.match(/^([^:,]{2,40}?)\s*[:\-–—]\s*(.*)$/);
      if (head && (TEAM_HINT.test(head[1]) || head[2].includes(',') || !head[2])) {
        const h = head[1].replace(TEAM_HINT, '').replace(/\s+/g, ' ').trim();
        const asRole = ROLE_HEADERS.find(([re]) => re.test(h));
        if (asRole) role = asRole[1];
        else if (h && /[A-Za-z]{2}/.test(h)) {
          team = h;
          role = null;
          if (!teamsSeen.includes(team)) teamsSeen.push(team);
        }
        line = head[2];
        if (!line) continue;
      } else if (TEAM_HINT.test(line) && !line.includes(',')) {
        const h = line.replace(TEAM_HINT, '').replace(/[^A-Za-z .&'-]/g, ' ').replace(/\s+/g, ' ').trim();
        if (h) {
          team = h;
          role = null;
          if (!teamsSeen.includes(team)) teamsSeen.push(team);
        }
        continue;
      }
      const rh = ROLE_HEADERS.find(([re]) => re.test(line.replace(/[^A-Za-z -]/g, '').trim()));
      if (rh) {
        role = rh[1];
        continue;
      }
      for (const part of line.split(/[,;]|\s{3,}|\t/)) {
        const c = cleanName(part);
        if (!looksLikeName(c.name)) continue;
        if (out.some((p) => p.name.toLowerCase() === c.name.toLowerCase())) continue;
        out.push({ name: c.name, team, role: c.role || role || '' });
      }
    }

    // No team headers found: first half is one side, second half the other.
    if (!out.some((p) => p.team)) {
      const half = Math.ceil(out.length / 2);
      out.forEach((p, i) => (p.team = out.length > 11 ? teamNames[i < half ? 0 : 1] : teamNames[0]));
    } else {
      let last = teamNames[0];
      for (const p of out) p.team = p.team || last, (last = p.team);
    }
    return out;
  }

  // Review text format: "Name | Team | Role" per line.
  function toReviewText(players) {
    return players.map((p) => [p.name, p.team, p.role || '?'].join(' | ')).join('\n');
  }
  function fromReviewText(text) {
    return String(text)
      .split(/\r?\n/)
      .map((l) => l.split('|').map((s) => s.trim()))
      .filter((a) => a[0])
      .map(([name, team, role]) => ({ name, team: team || 'Team A', role: role && role !== '?' ? role.toUpperCase() : '' }));
  }

  const api = { parseLineup, toReviewText, fromReviewText, cleanName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Lineup = api;
})(typeof window !== 'undefined' ? window : globalThis);
