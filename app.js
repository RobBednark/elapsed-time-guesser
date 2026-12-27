(function () {
  'use strict';

  const L = window.Logic;
  const app = document.getElementById('app');
  const MODES = { stop: 'Guess when to stop', long: 'Guess how long' };
  const PRESETS = { Short: [3, 10], Medium: [10, 30], Long: [30, 90] };
  const MAX_HISTORY = 500;

  // ---------- storage (the game still works if the browser blocks it) ----------
  function load(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* not saved */ }
  }

  const settings = {
    mode: 'stop', preset: 'Short', min: 3, max: 10, multi: false,
    names: ['Player 1', 'Player 2'], format: 'rounds', rounds: 3, firstTo: 3, turns: 'shared',
    ...load('etg.settings', {}),
  };
  let history = load('etg.history', []);
  let historyPlayer = '*'; // '*' is everyone, '' is solo
  let game = null;   // the running session
  let timer = null;  // pending mode 2 wait
  let wakeLock = null;
  let audio = null;
  let chimeNodes = [];

  // ---------- DOM helpers ----------
  function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k in el) el[k] = v;
      else el.setAttribute(k, v);
    }
    el.append(...children.flat().filter((c) => c !== null && c !== false));
    return el;
  }
  const button = (label, onclick, props = {}) => h('button', { type: 'button', onclick, ...props }, label);
  const quitButton = () => button('Quit to menu', () => {
    if (game && game.match && game.match.round && !confirm('Quit this match?')) return;
    showSetup();
  }, { className: 'link' });

  function screen(...children) {
    app.replaceChildren(h('section', { className: 'card' }, ...children));
    const focus = app.querySelector('[data-focus]');
    if (focus) focus.focus();
  }

  const secs = (n) => `${n.toFixed(2)} s`;
  const pct = (n) => `${n.toFixed(1)}%`;
  function diffText(diff, mode) {
    if (Math.abs(diff) < 0.005) return 'spot on';
    const word = mode === 'stop' ? (diff > 0 ? 'late' : 'early') : (diff > 0 ? 'over' : 'under');
    return `${secs(Math.abs(diff))} ${word}`;
  }

  // ---------- sound ----------
  function initAudio() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio = audio || new Ctx();
    audio.resume();
  }
  // Scheduled on the audio clock so it stays on time in a hidden tab.
  function scheduleChime(delay) {
    if (!audio) return;
    const start = audio.currentTime + delay;
    chimeNodes = [523.25, 659.25, 783.99].map((freq, i) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const t = start + i * 0.18;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.35, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + 1.7);
      return osc;
    });
  }
  function stopChime() {
    chimeNodes.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } });
    chimeNodes = [];
  }

  // ---------- timing ----------
  // performance.now() can pause while a device sleeps; the wall clock does not.
  function stopwatch() {
    const perf = performance.now();
    const wall = Date.now();
    return () => Math.max(performance.now() - perf, Date.now() - wall) / 1000;
  }

  async function keepAwake() {
    try { wakeLock = await navigator.wakeLock.request('screen'); } catch { wakeLock = null; }
  }
  function endWait() {
    if (timer) clearTimeout(timer.id);
    timer = null;
    if (wakeLock) wakeLock.release().catch(() => {});
    wakeLock = null;
  }

  function reset() {
    endWait();
    stopChime();
    document.body.classList.remove('signal', 'waiting');
    document.title = 'Elapsed Time Guesser';
  }

  // ---------- setup ----------
  function showSetup(error = '') {
    reset();
    game = null;
    const set = (patch) => { Object.assign(settings, patch); save('etg.settings', settings); showSetup(); };
    const remember = (key) => (e) => { settings[key] = e.target.value; save('etg.settings', settings); };
    const choice = (label, key, value, patch = {}) => button(label, () => set({ [key]: value, ...patch }),
      { 'aria-pressed': String(settings[key] === value) });
    const group = (title, ...kids) => h('fieldset', {}, h('legend', {}, title), ...kids);
    const numberInput = (key, label) => h('input', {
      type: 'number', min: 1, step: 1, value: settings[key], id: key, 'aria-label': label, oninput: remember(key),
    });

    const players = settings.multi && [
      group('Players (2–6)',
        settings.names.map((name, i) => h('div', { className: 'row' },
          h('input', {
            value: name, maxLength: 20, 'aria-label': `Name of player ${i + 1}`,
            oninput: (e) => { settings.names[i] = e.target.value; save('etg.settings', settings); },
          }),
          settings.names.length > 2 && button('Remove', () => set({ names: settings.names.filter((_, j) => j !== i) })))),
        settings.names.length < 6 && button('Add player',
          () => set({ names: [...settings.names, `Player ${settings.names.length + 1}`] }))),
      group('Match',
        h('div', { className: 'row' },
          choice('Fixed rounds', 'format', 'rounds'),
          choice('First to N', 'format', 'firstTo'),
          choice('Endless', 'format', 'endless')),
        settings.format === 'rounds' && h('label', {}, 'Number of rounds ', numberInput('rounds', 'Number of rounds')),
        settings.format === 'firstTo' && h('label', {}, 'Points to win ', numberInput('firstTo', 'Points to win'))),
      settings.mode === 'long' && group('Turns',
        h('div', { className: 'row' },
          choice('Shared wait', 'turns', 'shared'),
          choice('Separate turns', 'turns', 'separate'))),
    ];

    screen(
      h('h1', {}, 'Elapsed Time Guesser'),
      group('Mode',
        h('div', { className: 'row' }, Object.entries(MODES).map(([k, v]) => choice(v, 'mode', k))),
        h('p', { className: 'muted' }, settings.mode === 'stop'
          ? 'See a time, then press End when you think it has passed.'
          : 'Wait for the signal, then guess how long it was.')),
      group('Time range (seconds)',
        h('div', { className: 'row' },
          Object.entries(PRESETS).map(([k, [min, max]]) => choice(`${k} ${min}–${max}`, 'preset', k, { min, max })),
          choice('Custom', 'preset', 'Custom')),
        settings.preset === 'Custom' && h('div', { className: 'row' },
          h('label', {}, 'Min ', numberInput('min', 'Minimum seconds')),
          h('label', {}, 'Max ', numberInput('max', 'Maximum seconds')))),
      group('Who is playing',
        h('div', { className: 'row' }, choice('Solo', 'multi', false), choice('Multiplayer', 'multi', true))),
      players,
      h('p', { className: 'error', role: 'alert' }, error),
      button('Play', startGame, { className: 'primary', 'data-focus': '' }),
    );
    app.append(historyCard());
  }

  function startGame() {
    const range = L.parseRange(settings.min, settings.max);
    if (!range) return showSetup(`Use whole seconds from 1 to ${L.MAX_SECONDS}, with min no larger than max.`);
    let match = null;
    let names = [null];
    if (settings.multi) {
      names = settings.names.map((n) => n.trim());
      if (names.some((n) => !n) || new Set(names.map((n) => n.toLowerCase())).size !== names.length) {
        return showSetup('Give every player a different name.');
      }
      const goal = Number(settings.format === 'firstTo' ? settings.firstTo : settings.rounds);
      if (settings.format !== 'endless' && !(Number.isInteger(goal) && goal >= 1)) {
        return showSetup('Enter a whole number of 1 or more for the match.');
      }
      match = L.newMatch(names, settings.format, goal);
    }
    game = { mode: settings.mode, range, names, match, shared: settings.turns === 'shared', played: 0 };
    nextRound();
  }

  // ---------- rounds ----------
  function nextRound() {
    reset();
    const n = game.names.length;
    game.target = L.pickTarget(game.range);
    // Rotate who goes first so the same player does not always lead.
    game.order = game.names.map((_, i) => (i + game.played) % n);
    game.results = new Array(n);
    game.turn = 0;
    if (game.match && game.mode === 'long' && game.shared) showReady();
    else showPass(showReady);
  }

  const player = () => game.names[game.order[game.turn]];
  const roundLabel = () => (game.match
    ? `Round ${game.match.round + 1}${game.match.format === 'rounds' ? ` of ${game.match.goal}` : ''}`
    : MODES[game.mode]);

  function showPass(then) {
    reset();
    if (!game.match) return then();
    screen(
      h('p', { className: 'muted' }, roundLabel()),
      h('h2', {}, `Pass to ${player()}`),
      button('I’m ready', then, { className: 'primary', 'data-focus': '' }),
      h('div', {}, quitButton()));
  }

  function showReady() {
    const shared = game.match && game.mode === 'long' && game.shared;
    screen(
      h('p', { className: 'muted' }, roundLabel()),
      game.match && h('h2', {}, shared ? 'Everyone watch' : `${player()}’s turn`),
      game.mode === 'stop'
        ? [h('p', {}, 'Press End after'), h('p', { className: 'huge' }, `${game.target} s`)]
        : h('p', {}, 'Press Start, then wait for the signal.'),
      button('Start', game.mode === 'stop' ? startStop : startLong, { className: 'big primary', 'data-focus': '' }),
      quitButton());
  }

  function startStop() {
    const elapsed = stopwatch();
    document.body.classList.add('waiting');
    screen(
      h('p', { className: 'muted' }, game.match ? `${player()}, stop at` : 'Stop at'),
      h('p', { className: 'huge' }, `${game.target} s`),
      button('End', () => {
        const value = elapsed();
        if (value < 0.3) return; // a double click on Start
        record(value);
        afterTurn();
      }, { className: 'big primary', 'data-focus': '' }),
      quitButton());
  }

  function startLong() {
    initAudio();
    keepAwake();
    const elapsed = stopwatch();
    document.body.classList.add('waiting');
    scheduleChime(game.target);
    const check = () => {
      const left = game.target - elapsed();
      if (left > 0.005) timer.id = setTimeout(check, Math.min(left * 1000, 500));
      else signal(-left);
    };
    timer = { check };
    timer.id = setTimeout(check, Math.min(game.target * 1000, 500));
    screen(
      h('h2', {}, 'Waiting…'),
      h('p', { className: 'muted' }, 'The screen will change and a chime will play.'),
      quitButton());
  }

  function signal(lateBy) {
    endWait();
    // If the browser suspended audio, the scheduled chime has not played.
    if (audio && audio.state !== 'running' && lateBy < 60) {
      stopChime();
      audio.resume().then(() => scheduleChime(0));
    }
    document.body.classList.remove('waiting');
    document.body.classList.add('signal');
    document.title = 'TIME! – Elapsed Time Guesser';
    screen(
      h('p', { className: 'huge', role: 'alert' }, 'TIME!'),
      button('Enter my guess', () => {
        if (game.match && game.shared) showPass(showGuess);
        else { reset(); showGuess(); }
      }, { className: 'primary', 'data-focus': '' }),
      h('div', {}, quitButton()));
  }

  function showGuess() {
    const input = h('input', {
      className: 'guess', inputMode: 'decimal', autocomplete: 'off',
      'aria-label': 'Your guess in seconds', 'data-focus': '',
    });
    const error = h('p', { className: 'error', role: 'alert' });
    screen(
      h('p', { className: 'muted' }, roundLabel()),
      h('h2', {}, game.match ? `${player()}, how long was it?` : 'How long was it?'),
      h('form', {
        onsubmit: (e) => {
          e.preventDefault();
          const value = Number(input.value.trim().replace(',', '.'));
          if (!(value > 0 && Number.isFinite(value))) {
            error.textContent = 'Type a number of seconds, such as 12.5.';
            return;
          }
          record(value);
          afterTurn();
        },
      }, h('div', { className: 'row' }, input), error,
      h('button', { type: 'submit', className: 'primary' }, 'Submit')),
      quitButton());
  }

  function record(value) {
    game.results[game.order[game.turn]] = { value, ...L.score(value, game.target) };
  }

  function afterTurn() {
    document.body.classList.remove('waiting');
    game.turn += 1;
    if (game.turn < game.names.length) {
      showPass(game.mode === 'long' && game.shared ? showGuess : showReady);
    } else {
      finishRound();
    }
  }

  function finishRound() {
    reset();
    game.played += 1;
    const when = Date.now();
    history.push(...game.results.map((r, i) => ({
      when, mode: game.mode, player: game.names[i], target: game.target, ...r,
    })));
    history = history.slice(-MAX_HISTORY);
    save('etg.history', history);
    const winners = game.match ? L.recordRound(game.match, game.results.map((r) => r.pct)) : [];
    showResults(winners);
  }

  // ---------- results ----------
  function table(headings, rows, winnerRows = []) {
    return h('div', { className: 'table' }, h('table', {},
      h('thead', {}, h('tr', {}, headings.map((t) => h('th', {}, t)))),
      h('tbody', {}, rows.map((cells, i) => h('tr', { className: winnerRows.includes(i) ? 'winner' : '' },
        cells.map((c) => h('td', {}, c)))))));
  }

  function showResults(winners) {
    const { match, mode, target, results, names } = game;
    const yours = mode === 'stop' ? 'Time' : 'Guess';
    const again = button(match ? 'Next round' : 'Play again', nextRound, { className: 'primary', 'data-focus': '' });

    if (!match) {
      const r = results[0];
      screen(
        h('p', { className: 'muted' }, mode === 'stop' ? `Target ${target} s. Your time:` : `It was ${target} s. Your guess:`),
        h('p', { className: 'huge' }, secs(r.value)),
        h('h2', {}, diffText(r.diff, mode)),
        h('p', {}, `${pct(r.pct)} off`),
        h('div', { className: 'row' }, again, button('Menu', () => showSetup())));
      return;
    }

    const over = L.isOver(match);
    const ranked = results.map((r, i) => ({ ...r, name: names[i], won: winners.includes(i) }))
      .sort((a, b) => a.pct - b.pct);
    screen(
      h('p', { className: 'muted' }, `Round ${match.round}: the time was ${target} s`),
      h('h2', {}, `${winners.map((i) => names[i]).join(' & ')} ${winners.length > 1 ? 'tie' : 'wins'} the round`),
      table(['Player', yours, 'Difference', 'Off'],
        ranked.map((r) => [r.name, secs(r.value), diffText(r.diff, mode), pct(r.pct)]),
        ranked.map((r, i) => (r.won ? i : -1))),
      over ? button('See final result', showFinal, { className: 'primary', 'data-focus': '' })
        : [standingsTable(), h('div', { className: 'row' }, again,
          match.format === 'endless' && button('End match', showFinal))],
      h('div', {}, !over && quitButton()));
  }

  function standingsTable() {
    const firstTo = game.match.format === 'firstTo';
    return table(['Standings', firstTo ? 'Points' : 'Rounds won', 'Average off'],
      L.standings(game.match).map((p) => [p.name, String(p.points), pct(L.average(p))]));
  }

  function showFinal() {
    const names = L.champions(game.match).map((p) => p.name);
    screen(
      h('p', { className: 'muted' }, `Match over after ${game.match.round} round${game.match.round === 1 ? '' : 's'}`),
      h('h1', {}, names.length > 1 ? `${names.join(' & ')} tie!` : `${names[0]} wins!`),
      standingsTable(),
      h('div', { className: 'row' },
        button('Rematch', () => startGame(), { className: 'primary', 'data-focus': '' }),
        button('Menu', () => showSetup())));
  }

  // ---------- history ----------
  // Shown with the settings on the main page, for the selected mode.
  function historyCard() {
    const { mode } = settings;
    const inMode = history.filter((e) => e.mode === mode);
    const people = [...new Set(inMode.map((e) => e.player).filter(Boolean))].sort();
    if (historyPlayer && !people.includes(historyPlayer)) historyPlayer = '*';
    const whoName = (p) => p || 'Solo';
    const details = h('div');

    function showRounds() {
      const shown = inMode.filter((e) => historyPlayer === '*' || (e.player || '') === historyPlayer);
      const s = L.stats(shown);
      details.replaceChildren(...(s ? [
        h('p', {}, `${s.count} round${s.count === 1 ? '' : 's'} · average ${pct(s.avgPct)} off`),
        h('p', {}, `Best: ${pct(s.best.pct)} off on ${s.best.target} s (${whoName(s.best.player)})`),
        h('p', {}, `Tendency: ${diffText(s.avgDiff, mode)} on average`),
        table(['Player', 'Target', mode === 'stop' ? 'Time' : 'Guess', 'Off'],
          shown.slice(-20).reverse().map((e) => [whoName(e.player), `${e.target} s`, secs(e.value), pct(e.pct)])),
      ] : [h('p', { className: 'muted' }, 'No rounds yet.')]));
    }
    showRounds();

    return h('section', { className: 'card', 'aria-label': 'History' },
      h('h2', {}, 'History'),
      h('p', { className: 'muted' }, MODES[mode]),
      inMode.length > 0 && h('select', {
        'aria-label': 'Player',
        onchange: (e) => { historyPlayer = e.target.value; showRounds(); },
      }, [['*', 'Everyone'], ['', 'Solo'], ...people.map((p) => [p, p])].map(([value, label]) =>
        h('option', { value, selected: value === historyPlayer }, label))),
      details,
      history.length > 0 && button('Clear all history', () => {
        if (!confirm('Delete all saved rounds in both modes?')) return;
        history = [];
        save('etg.history', history);
        showSetup();
      }));
  }

  // A held-down key must not press Start and then End straight away.
  document.addEventListener('keydown', (e) => {
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !timer) return;
    clearTimeout(timer.id);
    keepAwake();
    timer.check();
  });

  showSetup();
})();
