/* global Fantasy, SAMPLE_PLAYERS */
(function () {
  'use strict';

  const { ROLES, DEFAULT_RULES, rankPlayers, pickBestXI, normaliseRole } = Fantasy;
  const API = 'https://api.cricapi.com/v1';
  const STORE = 'fantasy-cricket-v1';
  const ROLE_NAMES = { WK: 'Wicket-keepers', BAT: 'Batters', AR: 'All-rounders', BOWL: 'Bowlers' };
  const NUM_FIELDS = ['battingAvg', 'strikeRate', 'wicketsPerMatch', 'economy', 'catchesPerMatch', 'form', 'credits'];

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- state ----------
  const state = load() || {
    players: [],
    locked: [],
    excluded: [],
    rules: structuredClone(DEFAULT_RULES),
    apiKey: '',
    format: 't20',
    pitch: 'balanced',
  };
  let sort = { key: 'rank', asc: true };
  let lastXI = null;

  function load() {
    try {
      return JSON.parse(localStorage.getItem(STORE));
    } catch {
      return null;
    }
  }
  function save() {
    localStorage.setItem(STORE, JSON.stringify(state));
  }
  function setStatus(msg, isErr) {
    const el = $('#status');
    el.textContent = msg || '';
    el.classList.toggle('err', !!isErr);
  }
  const uid = () => 'p' + Math.random().toString(36).slice(2, 9);

  // ---------- pool table ----------
  function renderPool() {
    const q = $('#search').value.trim().toLowerCase();
    const role = $('#roleFilter').value;
    const team = $('#teamFilter').value;
    const ranked = rankPlayers(state.players, { pitch: state.pitch });
    const xiIds = new Set(lastXI && lastXI.xi ? lastXI.xi.map((p) => p.id) : []);

    let rows = ranked.filter((p) => {
      if (role && p.role !== role) return false;
      if (team && p.team !== team) return false;
      if (!q) return true;
      return [p.name, p.team, p.role, ROLE_NAMES[p.role]].join(' ').toLowerCase().includes(q);
    });

    const val = (p) => (sort.key === 'points' || sort.key === 'value' ? p.score[sort.key] : p[sort.key]);
    rows.sort((a, b) => {
      const x = val(a), y = val(b);
      const c = typeof x === 'string' ? x.localeCompare(y) : (x ?? 0) - (y ?? 0);
      return sort.asc ? c : -c;
    });

    $('#pool tbody').innerHTML =
      rows
        .map((p) => {
          const lk = state.locked.includes(p.id), ex = state.excluded.includes(p.id);
          return `<tr data-id="${p.id}" class="${lk ? 'locked' : ''} ${ex ? 'excluded' : ''} ${xiIds.has(p.id) ? 'in-xi' : ''}">
            <td>${p.rank}</td>
            <td contenteditable data-f="name">${esc(p.name)}</td>
            <td contenteditable data-f="team">${esc(p.team)}</td>
            <td><select class="role-select" data-f="role">${ROLES.map((r) => `<option ${r === p.role ? 'selected' : ''}>${r}</option>`).join('')}</select></td>
            ${NUM_FIELDS.map((f) => `<td contenteditable data-f="${f}" inputmode="decimal">${fmt(p[f])}</td>`).join('')}
            <td class="pts" title="Bat ${p.score.batting} · Bowl ${p.score.bowling} · Field ${p.score.fielding} · Form ×${p.score.formFactor}">${p.score.points}</td>
            <td>${p.score.value}</td>
            <td><button class="icon ${lk ? 'on' : ''}" data-act="lock" title="Must pick">🔒</button><button class="icon ${ex ? 'off' : ''}" data-act="exclude" title="Never pick">✕</button></td>
            <td><button class="icon" data-act="delete" title="Remove player">🗑</button></td>
          </tr>`;
        })
        .join('') ||
      `<tr><td colspan="15" style="text-align:center;color:var(--muted)">${state.players.length ? 'No players match your search.' : 'No players yet – load a match, search online, or load the sample.'}</td></tr>`;

    document.querySelectorAll('#pool th[data-sort]').forEach((th) => {
      th.classList.toggle('sorted', th.dataset.sort === sort.key);
      th.classList.toggle('asc', th.dataset.sort === sort.key && sort.asc);
    });

    const counts = ROLES.map((r) => `${state.players.filter((p) => p.role === r).length} ${r}`).join(' · ');
    $('#poolCount').textContent = `${state.players.length} players · ${counts}`;
    renderTeamFilter();
  }
  const fmt = (v) => (v === undefined || v === null || v === '' ? '' : Math.round(Number(v) * 100) / 100);

  function renderTeamFilter() {
    const sel = $('#teamFilter');
    const cur = sel.value;
    const teams = [...new Set(state.players.map((p) => p.team))].sort();
    sel.innerHTML = '<option value="">All</option>' + teams.map((t) => `<option ${t === cur ? 'selected' : ''}>${esc(t)}</option>`).join('');
  }

  function renderRules() {
    $('#creditCap').value = state.rules.creditCap;
    $('#maxPerTeam').value = state.rules.maxPerTeam;
    $('#roleRules').innerHTML = ROLES.map(
      (r) => `<fieldset><legend>${r}</legend>
        <input type="number" min="0" max="11" data-role="${r}" data-k="min" value="${state.rules.roles[r].min}" title="min" />–
        <input type="number" min="0" max="11" data-role="${r}" data-k="max" value="${state.rules.roles[r].max}" title="max" /></fieldset>`
    ).join('');
  }

  // ---------- pick XI ----------
  function pick() {
    const res = pickBestXI(state.players, state.rules, { pitch: state.pitch, locked: state.locked, excluded: state.excluded });
    lastXI = res;
    renderResult();
    renderPool();
  }

  function renderResult() {
    const el = $('#result');
    if (!lastXI) return (el.innerHTML = '');
    if (lastXI.error) return (el.innerHTML = `<p class="error">${esc(lastXI.error)}</p>`);
    const r = lastXI;
    const teams = Object.entries(r.teamCount).map(([t, c]) => `${esc(t)} ${c}`).join(' · ');
    el.innerHTML = `
      <div class="summary">
        <div class="stat"><b>${r.projected}</b><span>Projected pts (incl. C/VC)</span></div>
        <div class="stat"><b>${r.credits} / ${state.rules.creditCap}</b><span>Credits used</span></div>
        <div class="stat"><b>${ROLES.map((x) => r.roleCount[x]).join('-')}</b><span>WK-BAT-AR-BOWL</span></div>
        <div class="stat"><b>${teams}</b><span>Players per team</span></div>
        <div class="stat"><b>${esc(r.captain.name)}</b><span>Captain (2×)</span></div>
        <div class="stat"><b>${esc(r.viceCaptain.name)}</b><span>Vice-captain (1.5×)</span></div>
      </div>
      <div class="xi">
        ${ROLES.map((role) => {
          const ps = r.xi.filter((p) => p.role === role);
          if (!ps.length) return '';
          return `<div class="xi-group"><h4>${ROLE_NAMES[role]}</h4>${ps
            .map(
              (p) => `<div class="player"><div><div class="nm">${esc(p.name)}${p.id === r.captain.id ? '<span class="badge">C</span>' : ''}${p.id === r.viceCaptain.id ? '<span class="badge vc">VC</span>' : ''}</div>
              <div class="meta">${esc(p.team)} · ${p.credits} cr</div></div><div class="nm">${p.score.points}</div></div>`
            )
            .join('')}</div>`;
        }).join('')}
      </div>
      <p class="row" style="margin-top:8px"><button class="secondary" id="copyXI">Copy team as text</button></p>`;
    $('#copyXI').onclick = () => {
      const txt = r.xi
        .map((p) => `${p.name} (${p.role}, ${p.team})${p.id === r.captain.id ? ' [C]' : p.id === r.viceCaptain.id ? ' [VC]' : ''}`)
        .join('\n');
      navigator.clipboard.writeText(txt).then(() => setStatus('Team copied to clipboard.'));
    };
  }

  function invalidate() {
    lastXI = null;
    renderResult();
    save();
    renderPool();
  }

  // ---------- table editing ----------
  $('#pool').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-sort]');
    if (th) {
      const k = th.dataset.sort;
      sort = { key: k, asc: sort.key === k ? !sort.asc : ['rank', 'name', 'team', 'role', 'economy'].includes(k) };
      return renderPool();
    }
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const id = btn.closest('tr').dataset.id;
    const act = btn.dataset.act;
    const toggle = (arr, other) => {
      state[other] = state[other].filter((x) => x !== id);
      state[arr] = state[arr].includes(id) ? state[arr].filter((x) => x !== id) : [...state[arr], id];
    };
    if (act === 'lock') toggle('locked', 'excluded');
    if (act === 'exclude') toggle('excluded', 'locked');
    if (act === 'delete') {
      state.players = state.players.filter((p) => p.id !== id);
      state.locked = state.locked.filter((x) => x !== id);
      state.excluded = state.excluded.filter((x) => x !== id);
    }
    invalidate();
  });

  $('#pool').addEventListener('change', (e) => {
    if (!e.target.matches('select[data-f="role"]')) return;
    const p = state.players.find((x) => x.id === e.target.closest('tr').dataset.id);
    p.role = e.target.value;
    invalidate();
  });

  $('#pool').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('td[contenteditable]')) {
      e.preventDefault();
      e.target.blur();
    }
  });

  $('#pool').addEventListener(
    'blur',
    (e) => {
      const td = e.target;
      if (!td.matches || !td.matches('td[contenteditable]')) return;
      const p = state.players.find((x) => x.id === td.closest('tr').dataset.id);
      if (!p) return;
      const f = td.dataset.f;
      const raw = td.textContent.trim();
      if (NUM_FIELDS.includes(f)) {
        const n = Number(raw);
        if (raw !== '' && !Number.isFinite(n)) return renderPool();
        if (Number(p[f]) === n) return;
        p[f] = raw === '' ? 0 : n;
      } else {
        if (p[f] === raw || !raw) return renderPool();
        p[f] = raw;
      }
      invalidate();
    },
    true
  );

  // ---------- filters / rules ----------
  ['#search', '#roleFilter', '#teamFilter'].forEach((s) => $(s).addEventListener('input', renderPool));
  $('#pitch').addEventListener('change', (e) => {
    state.pitch = e.target.value;
    invalidate();
  });
  $('#creditCap').addEventListener('change', (e) => {
    state.rules.creditCap = Number(e.target.value) || 100;
    invalidate();
  });
  $('#maxPerTeam').addEventListener('change', (e) => {
    state.rules.maxPerTeam = Number(e.target.value) || 7;
    invalidate();
  });
  $('#roleRules').addEventListener('change', (e) => {
    const { role, k } = e.target.dataset;
    state.rules.roles[role][k] = Number(e.target.value) || 0;
    invalidate();
  });
  $('#pickBtn').addEventListener('click', pick);

  // ---------- pool management ----------
  $('#loadSample').addEventListener('click', () => {
    if (state.players.length && !confirm('Replace the current players with the sample match?')) return;
    setPlayers(structuredClone(SAMPLE_PLAYERS));
    setStatus('Loaded the sample match (fictional players).');
  });
  $('#clearBtn').addEventListener('click', () => {
    if (!confirm('Remove all players?')) return;
    setPlayers([]);
  });
  $('#addManual').addEventListener('click', () => {
    const team = $('#onlineTeam').value.trim() || $('#teamFilter').value || 'Team A';
    state.players.push(blankPlayer({ name: 'New player', team }));
    $('#search').value = '';
    invalidate();
    setStatus('Added a blank player at the bottom of the ranking – click the cells to fill in the stats.');
  });
  $('#exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state.players, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'players.json' });
    a.click();
    URL.revokeObjectURL(a.href);
  });
  $('#importBtn').addEventListener('click', () => {
    $('#importText').value = '';
    $('#importDialog').showModal();
  });
  $('#importConfirm').addEventListener('click', () => {
    try {
      const list = parseImport($('#importText').value);
      if ($('#importReplace').checked) setPlayers(list);
      else {
        state.players.push(...list);
        invalidate();
      }
      setStatus(`Imported ${list.length} players.`);
    } catch (err) {
      setStatus('Import failed: ' + err.message, true);
    }
  });

  function setPlayers(list) {
    state.players = list;
    state.locked = [];
    state.excluded = [];
    invalidate();
  }

  function blankPlayer(o) {
    return { id: uid(), name: '', team: '', role: 'BAT', battingAvg: 0, strikeRate: 0, wicketsPerMatch: 0, economy: 0, catchesPerMatch: 0.3, form: 5, credits: 8, ...o };
  }

  function parseImport(text) {
    text = text.trim();
    if (!text) throw new Error('nothing to import');
    let rows;
    if (text.startsWith('[')) rows = JSON.parse(text);
    else {
      const lines = text.split(/\r?\n/).filter(Boolean);
      const head = lines.shift().split(',').map((h) => h.trim());
      rows = lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [head[i], v.trim()])));
    }
    return rows.map((r) => {
      const p = blankPlayer({ name: r.name, team: r.team || 'Team A', role: normaliseRole(r.role) });
      if (r.id) p.id = String(r.id);
      for (const f of NUM_FIELDS) if (r[f] !== undefined && r[f] !== '') p[f] = Number(r[f]) || 0;
      if (!p.name) throw new Error('every player needs a name');
      return p;
    });
  }

  // ---------- live data: CricketData.org (api.cricapi.com) ----------
  $('#apiKey').value = state.apiKey || '';
  $('#format').value = state.format || 't20';
  $('#pitch').value = state.pitch || 'balanced';
  $('#apiKey').addEventListener('change', (e) => {
    state.apiKey = e.target.value.trim();
    save();
  });
  $('#format').addEventListener('change', (e) => {
    state.format = e.target.value;
    save();
  });

  async function api(path, params) {
    if (!state.apiKey) throw new Error('Enter your CricketData.org API key first (free at cricketdata.org).');
    const url = `${API}/${path}?` + new URLSearchParams({ apikey: state.apiKey, ...params });
    const res = await fetch(url);
    if (!res.ok) throw new Error(`API error ${res.status}`);
    const json = await res.json();
    if (json.status && json.status !== 'success') throw new Error(json.reason || json.status);
    return json.data;
  }

  // stats arrive as [{fn:'batting'|'bowling', matchtype:'t20', stat:'avg', value:' 35.2 '}]
  function statsToPlayer(info, team) {
    const fmtType = state.format;
    const get = (fn, stat) => {
      const s = (info.stats || []).find((x) => x.fn === fn && x.matchtype === fmtType && x.stat.trim() === stat);
      const n = s ? parseFloat(String(s.value).trim()) : NaN;
      return Number.isFinite(n) ? n : 0;
    };
    const bowlMatches = get('bowling', 'm') || get('batting', 'm');
    const wkts = get('bowling', 'wkts');
    return blankPlayer({
      id: 'api-' + info.id,
      apiId: info.id,
      name: info.name,
      team: team || info.country || 'Team A',
      role: normaliseRole(info.role),
      battingAvg: get('batting', 'avg'),
      strikeRate: get('batting', 'sr'),
      wicketsPerMatch: bowlMatches ? Math.round((wkts / bowlMatches) * 100) / 100 : 0,
      economy: get('bowling', 'econ'),
    });
  }

  async function addFromApi(id, team) {
    const info = await api('players_info', { id });
    const p = statsToPlayer(info, team);
    if (state.players.some((x) => x.id === p.id)) {
      setStatus(`${p.name} is already in the pool.`);
      return null;
    }
    state.players.push(p);
    return p;
  }

  // live, debounced online search
  let searchTimer, searchSeq = 0;
  $('#onlineSearch').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    const q = e.target.value.trim();
    if (q.length < 3) return ($('#onlineResults').innerHTML = '');
    searchTimer = setTimeout(async () => {
      const seq = ++searchSeq;
      setStatus('Searching…');
      try {
        const data = await api('players', { search: q, offset: 0 });
        if (seq !== searchSeq) return; // a newer search has started
        $('#onlineResults').innerHTML =
          (data || [])
            .slice(0, 25)
            .map((p) => `<li><span>${esc(p.name)} <small class="hint">${esc(p.country || '')}</small></span><button data-id="${esc(p.id)}" data-country="${esc(p.country || '')}">Add</button></li>`)
            .join('') || '<li>No players found.</li>';
        setStatus('');
      } catch (err) {
        if (seq === searchSeq) setStatus(err.message, true);
      }
    }, 350);
  });
  $('#onlineResults').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-id]');
    if (!b) return;
    b.disabled = true;
    try {
      const p = await addFromApi(b.dataset.id, $('#onlineTeam').value.trim() || b.dataset.country);
      if (p) {
        invalidate();
        setStatus(`Added ${p.name} with ${state.format.toUpperCase()} career stats. Set their form and credits in the table.`);
        b.textContent = 'Added';
      }
    } catch (err) {
      setStatus(err.message, true);
      b.disabled = false;
    }
  });

  // current matches -> squads (22 players)
  $('#loadMatches').addEventListener('click', async () => {
    setStatus('Loading current matches…');
    try {
      const data = await api('currentMatches', { offset: 0 });
      const sel = $('#matchSelect');
      sel.innerHTML = (data || []).map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('');
      sel.hidden = $('#loadSquad').hidden = !(data || []).length;
      setStatus(data && data.length ? `${data.length} matches found. Pick one and load its squads.` : 'No current matches.');
    } catch (err) {
      setStatus(err.message, true);
    }
  });
  $('#loadSquad').addEventListener('click', async () => {
    const id = $('#matchSelect').value;
    if (!id) return;
    if (state.players.length && !confirm('Replace the current players with this match’s squads?')) return;
    const btn = $('#loadSquad');
    btn.disabled = true;
    try {
      setStatus('Loading squads…');
      const squads = await api('match_squad', { id });
      const entries = (squads || []).flatMap((t) => (t.players || []).map((p) => ({ p, team: t.teamName })));
      setPlayers([]);
      let done = 0;
      for (const { p, team } of entries) {
        setStatus(`Fetching stats ${++done}/${entries.length}: ${p.name}`);
        try {
          await addFromApi(p.id, team);
        } catch {
          state.players.push(blankPlayer({ id: 'api-' + p.id, name: p.name, team, role: normaliseRole(p.role) }));
        }
        if (done % 5 === 0) renderPool();
      }
      invalidate();
      setStatus(
        `Loaded ${state.players.length} players. ` +
          (state.players.length > 22 ? 'Squads include bench players – mark those not in the playing XI with ✕. ' : '') +
          'Set form and credits, then pick your XI.'
      );
    } catch (err) {
      setStatus(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  // ---------- upload image -> read names (OCR) -> review -> add ----------
  const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/';
  const TESS_OPTS = {
    workerPath: TESS + 'worker.min.js',
    corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',
    langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int',
  };
  let tessLoading;
  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve();
    return (tessLoading ||= new Promise((ok, fail) => {
      const s = Object.assign(document.createElement('script'), { src: TESS + 'tesseract.min.js', onload: ok });
      s.onerror = () => {
        tessLoading = null;
        fail(new Error('Could not load the text reader. Check your internet connection.'));
      };
      document.head.appendChild(s);
    }));
  }

  async function readImages(files) {
    files = [...files].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return setStatus('Please choose an image file (PNG, JPG…).', true);
    let worker;
    try {
      setStatus('Loading the text reader (first time takes a few seconds)…');
      await loadTesseract();
      let fileNo = 0;
      worker = await Tesseract.createWorker('eng', 1, {
        ...TESS_OPTS,
        logger: (m) => {
          if (m.status === 'recognizing text') setStatus(`Reading image ${fileNo}/${files.length}… ${Math.round(m.progress * 100)}%`);
        },
      });
      let text = '';
      for (const f of files) {
        fileNo++;
        const { data } = await worker.recognize(f);
        text += data.text + '\n';
      }
      const found = Lineup.parseLineup(text);
      showReview(found.length ? Lineup.toReviewText(found) : text.trim());
      if (!found.length) {
        setStatus('No player names found in the image. Try a clearer or closer screenshot, or type the names in the box below as “Name | Team | Role” and click “Update players”.', true);
      } else {
        await addFromList(found);
      }
    } catch (err) {
      setStatus('Could not read the image: ' + err.message, true);
    } finally {
      if (worker) worker.terminate();
      $('#imageInput').value = '';
    }
  }

  function showReview(text) {
    $('#review').hidden = false;
    $('#reviewText').value = text;
    updateReviewCount();
  }
  function updateReviewCount() {
    const list = Lineup.fromReviewText($('#reviewText').value);
    const teams = {};
    list.forEach((p) => (teams[p.team] = (teams[p.team] || 0) + 1));
    $('#reviewCount').textContent = `${list.length} players (${Object.entries(teams).map(([t, n]) => `${t}: ${n}`).join(', ')})`;
  }
  $('#reviewText').addEventListener('input', updateReviewCount);
  $('#reviewCancel').addEventListener('click', () => ($('#review').hidden = true));

  async function addFromList(list) {
    if (!list.length) return setStatus('The list is empty.', true);
    const online = $('#ocrFetch').checked && state.apiKey;
    const btn = $('#reviewAdd');
    btn.disabled = true;
    if ($('#reviewReplace').checked) {
      state.players = [];
      state.locked = [];
      state.excluded = [];
    }
    let found = 0, noRole = 0;
    try {
      for (let i = 0; i < list.length; i++) {
        const { name, team, role } = list[i];
        let p = null;
        if (online) {
          setStatus(`Fetching stats ${i + 1}/${list.length}: ${name}`);
          try {
            const hits = await api('players', { search: name, offset: 0 });
            if (hits && hits.length) {
              const info = await api('players_info', { id: hits[0].id });
              p = statsToPlayer(info, team);
              p.name = name; // keep the name as on the team sheet
              found++;
            }
          } catch {
            /* fall back to a blank player */
          }
        }
        if (!p) {
          p = blankPlayer({ name, team });
          if (!role) noRole++;
        }
        if (role) p.role = normaliseRole(role === 'BOWL' ? 'bowl' : role === 'AR' ? 'all' : role);
        if (state.players.some((x) => x.id === p.id)) p.id = uid();
        state.players.push(p);
      }
    } finally {
      btn.disabled = false;
    }
    // clear filters so every new player is visible in the ranking
    $('#search').value = '';
    $('#roleFilter').value = '';
    $('#teamFilter').value = '';
    invalidate();
    setStatus(
      `Added ${list.length} players to the ranking` +
        (online ? ` (${found} with online stats).` : '.') +
        (online ? '' : ' Click the cells in the table to enter their stats, or add an API key to fetch them.') +
        (noRole ? ` ${noRole} had no role in the image and were set to BAT – change their Role in the table.` : '') +
        ' Set form and credits, then pick your XI.',
      noRole > 0
    );
    $('#pool').closest('.card').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('#reviewAdd').addEventListener('click', () => addFromList(Lineup.fromReviewText($('#reviewText').value)));

  $('#imageInput').addEventListener('change', (e) => readImages(e.target.files));
  const drop = $('#drop');
  ['dragenter', 'dragover'].forEach((ev) =>
    drop.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.add('over');
    })
  );
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    readImages(e.dataTransfer.files);
  });
  document.addEventListener('paste', (e) => {
    const imgs = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (imgs.length) {
      e.preventDefault();
      readImages(imgs);
    }
  });

  // ---------- boot ----------
  if (!state.players.length && !load()) state.players = structuredClone(SAMPLE_PLAYERS);
  renderRules();
  renderPool();
  save();
})();
