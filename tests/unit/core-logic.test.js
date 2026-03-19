const test = require('node:test');
const assert = require('node:assert/strict');

const {
  ERROR_MESSAGES,
  parseNames,
  dedupeNames,
  parsePositiveIntStrict,
  validateInputs,
  buildTeamsByCount,
  buildTeamsBySize,
  createTeamsFromInputs
} = require('../../app.js');

function flatten(teams) {
  return teams.flat();
}

test('parseNames supports comma separators', () => {
  assert.deepEqual(parseNames('Ana,Bob,Cai'), ['Ana', 'Bob', 'Cai']);
});

test('parseNames supports newline separators', () => {
  assert.deepEqual(parseNames('Ana\nBob\nCai'), ['Ana', 'Bob', 'Cai']);
});

test('parseNames supports mixed separators and trims whitespace', () => {
  assert.deepEqual(
    parseNames('  Ana, Bob\n\nCai\r\n  Dee  '),
    ['Ana', 'Bob', 'Cai', 'Dee']
  );
});

test('dedupeNames trims and deduplicates case-insensitively while keeping first occurrence', () => {
  assert.deepEqual(
    dedupeNames(['  Alice  ', 'ALICE', ' alice ', 'Bob', '  bOb  ', '']),
    ['  Alice  ', 'Bob']
  );
});

test('buildTeamsByCount balances uneven totals by distributing remainder to earliest teams', () => {
  const participants = ['A', 'B', 'C', 'D', 'E'];
  const teams = buildTeamsByCount(participants, '2');

  assert.equal(teams.length, 2);
  assert.deepEqual(
    teams.map((team) => team.length),
    [3, 2]
  );
  assert.deepEqual(flatten(teams), participants);
});

test('buildTeamsByCount caps requested team count to participant count', () => {
  const participants = ['A', 'B', 'C'];
  const teams = buildTeamsByCount(participants, '10');

  assert.equal(teams.length, 3);
  assert.deepEqual(
    teams.map((team) => team.length),
    [1, 1, 1]
  );
});

test('buildTeamsBySize computes team count and stays balanced for uneven totals', () => {
  const participants = ['A', 'B', 'C', 'D', 'E'];
  const teams = buildTeamsBySize(participants, '2');

  assert.equal(teams.length, 3);
  assert.deepEqual(
    teams.map((team) => team.length),
    [2, 2, 1]
  );
  assert.deepEqual(flatten(teams), participants);
});

test('buildTeamsBySize with team size above participant count creates one team', () => {
  const participants = ['A', 'B', 'C'];
  const teams = buildTeamsBySize(participants, '99');

  assert.equal(teams.length, 1);
  assert.deepEqual(teams[0], participants);
});

test('parsePositiveIntStrict rejects invalid numeric forms and accepts key boundaries', () => {
  assert.equal(parsePositiveIntStrict(''), null);
  assert.equal(parsePositiveIntStrict('1.5'), null);
  assert.equal(parsePositiveIntStrict('-3'), null);
  assert.equal(parsePositiveIntStrict('abc'), null);

  assert.equal(parsePositiveIntStrict('0'), 0);
  assert.equal(parsePositiveIntStrict('0010'), 10);
  assert.equal(parsePositiveIntStrict(' 42 '), 42);
  assert.equal(
    parsePositiveIntStrict(String(Number.MAX_SAFE_INTEGER)),
    Number.MAX_SAFE_INTEGER
  );
  assert.equal(
    parsePositiveIntStrict(String(Number.MAX_SAFE_INTEGER + 1)),
    null
  );
});

test('validateInputs flags invalid team count values and boundary minimum', () => {
  const baseState = {
    participants: ['Ana', 'Bob'],
    settings: {
      generationMode: 'team_count',
      teamCountInput: '2',
      teamSizeInput: '2'
    }
  };

  assert.deepEqual(validateInputs(baseState), { isValid: true, errors: {} });

  const invalidNumeric = {
    ...baseState,
    settings: { ...baseState.settings, teamCountInput: '2.5' }
  };
  assert.equal(
    validateInputs(invalidNumeric).errors.teamCount,
    ERROR_MESSAGES.team_count_integer
  );

  const belowMinimum = {
    ...baseState,
    settings: { ...baseState.settings, teamCountInput: '0' }
  };
  assert.equal(
    validateInputs(belowMinimum).errors.teamCount,
    ERROR_MESSAGES.team_count_min
  );
});

test('validateInputs flags invalid team size values and boundary minimum', () => {
  const baseState = {
    participants: ['Ana', 'Bob'],
    settings: {
      generationMode: 'team_size',
      teamCountInput: '2',
      teamSizeInput: '2'
    }
  };

  assert.deepEqual(validateInputs(baseState), { isValid: true, errors: {} });

  const invalidNumeric = {
    ...baseState,
    settings: { ...baseState.settings, teamSizeInput: 'xyz' }
  };
  assert.equal(
    validateInputs(invalidNumeric).errors.teamSize,
    ERROR_MESSAGES.team_size_integer
  );

  const belowMinimum = {
    ...baseState,
    settings: { ...baseState.settings, teamSizeInput: '0' }
  };
  assert.equal(
    validateInputs(belowMinimum).errors.teamSize,
    ERROR_MESSAGES.team_size_min
  );
});

test('createTeamsFromInputs uses injected shuffle function output for team_count mode', () => {
  const participants = ['A', 'B', 'C', 'D'];
  let capturedInput = null;

  const shuffleFn = (names) => {
    capturedInput = names;
    return ['D', 'C', 'B', 'A'];
  };

  const teams = createTeamsFromInputs({
    participants,
    generationMode: 'team_count',
    teamCountInput: '2',
    teamSizeInput: '99',
    shuffleFn
  });

  assert.equal(capturedInput, participants);
  assert.deepEqual(teams, [
    ['D', 'C'],
    ['B', 'A']
  ]);
  assert.deepEqual(participants, ['A', 'B', 'C', 'D']);
});

test('createTeamsFromInputs supports team_size mode with injected shuffle function', () => {
  const teams = createTeamsFromInputs({
    participants: ['A', 'B', 'C', 'D', 'E'],
    generationMode: 'team_size',
    teamCountInput: '99',
    teamSizeInput: '2',
    shuffleFn: () => ['E', 'D', 'C', 'B', 'A']
  });

  assert.deepEqual(teams, [
    ['E', 'D'],
    ['C', 'B'],
    ['A']
  ]);
});
