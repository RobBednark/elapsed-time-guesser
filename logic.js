// Pure game logic, shared by the browser and the Node tests.
(function (root) {
  'use strict';

  const MAX_SECONDS = 3600;

  function parseRange(min, max) {
    const lo = Number(min);
    const hi = Number(max);
    if (!Number.isInteger(lo) || !Number.isInteger(hi)) return null;
    if (lo < 1 || hi > MAX_SECONDS || lo > hi) return null;
    return { min: lo, max: hi };
  }

  function pickTarget(range, random = Math.random) {
    return range.min + Math.floor(random() * (range.max - range.min + 1));
  }

  // value is the player's time (mode 1) or guess (mode 2); actual is the truth.
  function score(value, actual) {
    const diff = value - actual;
    return { diff, pct: (Math.abs(diff) / actual) * 100 };
  }

  const round6 = (n) => Math.round(n * 1e6) / 1e6;

  // Indexes of every entry sharing the lowest key.
  function lowest(items, key) {
    if (!items.length) return [];
    const best = Math.min(...items.map((x) => round6(key(x))));
    return items.map((x, i) => (round6(key(x)) === best ? i : -1)).filter((i) => i >= 0);
  }

  function newMatch(names, format, goal) {
    return {
      format, // 'rounds' | 'firstTo' | 'endless'
      goal,
      round: 0,
      players: names.map((name) => ({ name, points: 0, totalPct: 0, played: 0 })),
    };
  }

  // pcts[i] belongs to match.players[i]. Returns the indexes of the round winners.
  function recordRound(match, pcts) {
    const winners = lowest(pcts, (p) => p);
    match.round += 1;
    match.players.forEach((p, i) => {
      p.totalPct += pcts[i];
      p.played += 1;
      if (winners.includes(i)) p.points += 1;
    });
    return winners;
  }

  const average = (p) => (p.played ? p.totalPct / p.played : 0);

  function isOver(match) {
    if (match.format === 'rounds') return match.round >= match.goal;
    if (match.format === 'firstTo') return match.players.some((p) => p.points >= match.goal);
    return false;
  }

  // Players from best to worst.
  function standings(match) {
    return [...match.players].sort((a, b) =>
      (match.format === 'firstTo' ? b.points - a.points : 0) || average(a) - average(b));
  }

  function champions(match) {
    const ranked = standings(match);
    if (match.format === 'firstTo') return ranked.filter((p) => p.points === ranked[0].points);
    return lowest(ranked, average).map((i) => ranked[i]);
  }

  function stats(entries) {
    if (!entries.length) return null;
    const mean = (f) => entries.reduce((sum, e) => sum + f(e), 0) / entries.length;
    return {
      count: entries.length,
      avgPct: mean((e) => e.pct),
      avgDiff: mean((e) => e.diff),
      best: entries.reduce((a, b) => (b.pct < a.pct ? b : a)),
    };
  }

  const api = {
    MAX_SECONDS, parseRange, pickTarget, score, lowest, newMatch,
    recordRound, average, isOver, standings, champions, stats,
  };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Logic = api;
})(this);
