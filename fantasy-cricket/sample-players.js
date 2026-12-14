/*
 * Sample match: 22 fictional players (11 per side) so the app works out of the box.
 * Replace with your real squads via "Import", the editor, or live search.
 * Fields: battingAvg, strikeRate, wicketsPerMatch, economy, catchesPerMatch,
 *         form (0-10, recent 5 matches), credits.
 */
(function (root) {
  const P = (id, name, team, role, battingAvg, strikeRate, wicketsPerMatch, economy, catchesPerMatch, form, credits) =>
    ({ id, name, team, role, battingAvg, strikeRate, wicketsPerMatch, economy, catchesPerMatch, form, credits });

  const SAMPLE_PLAYERS = [
    P('s1', 'Arjun Mehra', 'Falcons', 'BAT', 41.2, 138, 0, 0, 0.4, 8, 10),
    P('s2', 'Kabir Rao', 'Falcons', 'BAT', 33.5, 146, 0, 0, 0.3, 6, 9),
    P('s3', 'Dev Malhotra', 'Falcons', 'WK', 29.8, 151, 0, 0, 1.1, 7, 9),
    P('s4', 'Rohan Iyer', 'Falcons', 'BAT', 26.1, 128, 0, 0, 0.3, 4, 8),
    P('s5', 'Vikram Sethi', 'Falcons', 'AR', 27.4, 141, 1.1, 8.2, 0.4, 8, 9.5),
    P('s6', 'Aman Gill', 'Falcons', 'AR', 18.9, 132, 0.9, 7.6, 0.3, 5, 8.5),
    P('s7', 'Nikhil Batra', 'Falcons', 'BOWL', 6.2, 95, 1.6, 7.4, 0.2, 9, 9),
    P('s8', 'Sameer Khan', 'Falcons', 'BOWL', 5.1, 88, 1.3, 8.1, 0.3, 6, 8.5),
    P('s9', 'Yash Pandey', 'Falcons', 'BOWL', 4.4, 80, 1.2, 7.0, 0.2, 7, 8.5),
    P('s10', 'Harsh Verma', 'Falcons', 'BOWL', 3.0, 72, 1.0, 8.6, 0.2, 3, 7.5),
    P('s11', 'Ishan Kapoor', 'Falcons', 'BAT', 22.0, 124, 0, 0, 0.5, 5, 7.5),

    P('t1', 'Liam Carter', 'Tigers', 'BAT', 44.0, 132, 0, 0, 0.4, 7, 10.5),
    P('t2', 'Noah Bennett', 'Tigers', 'WK', 35.2, 143, 0, 0, 1.2, 8, 9.5),
    P('t3', 'Ethan Hughes', 'Tigers', 'BAT', 28.7, 155, 0, 0, 0.3, 6, 8.5),
    P('t4', 'Oliver Grant', 'Tigers', 'WK', 21.5, 130, 0, 0, 0.9, 4, 7.5),
    P('t5', 'Mason Clarke', 'Tigers', 'AR', 31.0, 148, 1.0, 8.9, 0.5, 9, 9.5),
    P('t6', 'Lucas Reid', 'Tigers', 'AR', 15.3, 125, 1.2, 7.3, 0.4, 6, 8.5),
    P('t7', 'Jack Turner', 'Tigers', 'BOWL', 7.5, 100, 1.7, 7.8, 0.3, 8, 9.5),
    P('t8', 'Ryan Brooks', 'Tigers', 'BOWL', 4.0, 85, 1.4, 6.9, 0.2, 7, 9),
    P('t9', 'Owen Price', 'Tigers', 'BOWL', 3.5, 78, 1.1, 8.4, 0.2, 5, 8),
    P('t10', 'Sam Fletcher', 'Tigers', 'BOWL', 2.8, 70, 0.9, 9.1, 0.1, 2, 7),
    P('t11', 'Leo Walsh', 'Tigers', 'BAT', 24.6, 136, 0, 0, 0.4, 5, 8),
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = SAMPLE_PLAYERS;
  else root.SAMPLE_PLAYERS = SAMPLE_PLAYERS;
})(typeof window !== 'undefined' ? window : globalThis);
