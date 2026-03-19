const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP_JS_PATH = path.join(__dirname, '..', '..', 'app.js');
const STYLES_PATH = path.join(__dirname, '..', '..', 'styles.css');

class FakeClassList {
  constructor() {
    this.classes = new Set();
  }

  toggle(className, force) {
    if (force === undefined) {
      if (this.classes.has(className)) {
        this.classes.delete(className);
        return false;
      }

      this.classes.add(className);
      return true;
    }

    if (force) {
      this.classes.add(className);
      return true;
    }

    this.classes.delete(className);
    return false;
  }

  contains(className) {
    return this.classes.has(className);
  }
}

class FakeElement {
  constructor(tagName, ownerDocument, id = '') {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.id = id;
    this.children = [];
    this.parentNode = null;
    this.hidden = false;
    this.disabled = false;
    this.checked = false;
    this.value = '';
    this.dataset = {};
    this.className = '';
    this.attributes = new Map();
    this.listeners = new Map();
    this.classList = new FakeClassList();
    this._textContent = '';
  }

  get firstChild() {
    return this.children[0] || null;
  }

  get textContent() {
    if (this.children.length === 0) {
      return this._textContent;
    }

    return this.children.map((child) => child.textContent).join('');
  }

  set textContent(value) {
    this._textContent = String(value);
    this.children = [];
  }

  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    const childIndex = this.children.indexOf(child);
    if (childIndex >= 0) {
      this.children.splice(childIndex, 1);
      child.parentNode = null;
    }

    return child;
  }

  addEventListener(type, handler) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, []);
    }

    this.listeners.get(type).push(handler);
  }

  dispatchEvent(event) {
    const normalizedEvent = {
      type: event.type,
      target: event.target || this
    };

    const handlers = this.listeners.get(normalizedEvent.type) || [];
    handlers.forEach((handler) => handler(normalizedEvent));
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }

  focus() {
    this.ownerDocument.activeElement = this;
  }
}

class FakeDocument {
  constructor() {
    this.elementsById = new Map();
    this.activeElement = null;
  }

  registerElement(element) {
    if (element.id) {
      this.elementsById.set(element.id, element);
    }

    return element;
  }

  getElementById(id) {
    return this.elementsById.get(id) || null;
  }

  querySelectorAll(selector) {
    if (selector === 'input[name="generation-mode"]') {
      return [
        this.getElementById('mode-team-count'),
        this.getElementById('mode-team-size')
      ].filter(Boolean);
    }

    return [];
  }

  createElement(tagName) {
    return new FakeElement(tagName, this);
  }
}

function makeElement(document, tagName, id, options = {}) {
  const element = document.registerElement(new FakeElement(tagName, document, id));
  Object.assign(element, options);
  return element;
}

function buildDom() {
  const document = new FakeDocument();

  const app = makeElement(document, 'main', 'app');
  app.dataset = {};

  makeElement(document, 'div', 'validation-summary', { hidden: true });

  makeElement(document, 'textarea', 'names-input', { value: '' });
  makeElement(document, 'p', 'names-error', { hidden: true });
  makeElement(document, 'p', 'names-summary', { textContent: 'Valid participants: 0' });

  makeElement(document, 'input', 'mode-team-count', {
    checked: true,
    value: 'team_count'
  });
  makeElement(document, 'input', 'mode-team-size', {
    checked: false,
    value: 'team_size'
  });

  makeElement(document, 'div', 'team-count-group', { hidden: false });
  makeElement(document, 'input', 'team-count-input', {
    value: '2',
    disabled: false
  });
  makeElement(document, 'p', 'team-count-error', { hidden: true });

  makeElement(document, 'div', 'team-size-group', { hidden: true });
  makeElement(document, 'input', 'team-size-input', {
    value: '2',
    disabled: true
  });
  makeElement(document, 'p', 'team-size-error', { hidden: true });

  makeElement(document, 'button', 'generate-button', { disabled: false });
  makeElement(document, 'button', 'shuffle-again-button', { hidden: true });
  makeElement(document, 'button', 'clear-button');

  makeElement(document, 'p', 'results-summary', { textContent: 'No teams generated yet.' });
  makeElement(document, 'p', 'results-empty-state', {
    textContent: 'Add participants and generate teams to view results.'
  });
  makeElement(document, 'div', 'teams-container', { hidden: true });

  return document;
}

function bootApp({ randomValues = [], randomImpl = null } = {}) {
  const document = buildDom();
  let randomIndex = 0;
  const mathObject = Object.create(Math);
  mathObject.random = randomImpl
    ? () => randomImpl(randomIndex++)
    : () => {
        const fallbackValue = 0.5;
        const value = randomValues[randomIndex] ?? fallbackValue;
        randomIndex += 1;
        return value;
      };

  const context = vm.createContext({
    document,
    window: {
      document,
      location: { hostname: 'example.com' }
    },
    console,
    Math: mathObject,
    setTimeout,
    clearTimeout
  });

  const source = fs.readFileSync(APP_JS_PATH, 'utf8');
  vm.runInContext(source, context, { filename: APP_JS_PATH });

  return {
    document,
    window: context.window
  };
}

function inputText(element, value) {
  element.value = value;
  element.dispatchEvent({ type: 'input' });
}

function click(element) {
  element.dispatchEvent({ type: 'click' });
}

function collectRenderedTeams(teamsContainer) {
  return teamsContainer.children.map((teamCard) => {
    const membersList = teamCard.children.find((child) => child.tagName === 'OL');
    if (!membersList) {
      return [];
    }

    return membersList.children.map((member) => member.textContent);
  });
}

function flattenTeams(teams) {
  return teams.reduce((allParticipants, team) => allParticipants.concat(team), []);
}

function assertParticipantCoverageAndUniqueness(teams, expectedParticipants) {
  const flattened = flattenTeams(teams);
  const renderedSet = new Set(flattened);
  const expectedSet = new Set(expectedParticipants);

  assert.equal(flattened.length, expectedParticipants.length);
  assert.equal(renderedSet.size, expectedParticipants.length);
  assert.equal(expectedSet.size, expectedParticipants.length);

  expectedParticipants.forEach((participant) => {
    assert.equal(renderedSet.has(participant), true);
  });
}

test('integration: paste-to-generate flow renders teams and summary', () => {
  const { document } = bootApp({ randomValues: [0.99, 0.99, 0.99] });

  const namesInput = document.getElementById('names-input');
  const generateButton = document.getElementById('generate-button');
  const resultsSummary = document.getElementById('results-summary');
  const emptyState = document.getElementById('results-empty-state');
  const teamsContainer = document.getElementById('teams-container');
  const shuffleAgainButton = document.getElementById('shuffle-again-button');
  const namesSummary = document.getElementById('names-summary');

  inputText(namesInput, 'Alex, Jordan\nTaylor\nMorgan');

  assert.equal(namesSummary.textContent, 'Valid participants: 4');
  assert.equal(generateButton.disabled, false);

  click(generateButton);

  assert.equal(
    resultsSummary.textContent,
    'Generated 2 teams from 4 participants (2 teams).'
  );
  assert.equal(emptyState.hidden, true);
  assert.equal(teamsContainer.hidden, false);
  assert.equal(teamsContainer.children.length, 2);
  assert.equal(shuffleAgainButton.hidden, false);
});

test('integration: shuffle again changes team assignment and clear resets state', () => {
  const { document, window } = bootApp({
    randomValues: [0.99, 0.99, 0.99, 0, 0, 0]
  });

  const namesInput = document.getElementById('names-input');
  const generateButton = document.getElementById('generate-button');
  const shuffleAgainButton = document.getElementById('shuffle-again-button');
  const clearButton = document.getElementById('clear-button');
  const teamsContainer = document.getElementById('teams-container');
  const resultsSummary = document.getElementById('results-summary');
  const namesSummary = document.getElementById('names-summary');

  inputText(namesInput, 'Alex, Jordan, Taylor, Morgan');
  click(generateButton);

  const firstTeams = collectRenderedTeams(teamsContainer);

  click(shuffleAgainButton);

  const secondTeams = collectRenderedTeams(teamsContainer);
  assert.notDeepEqual(secondTeams, firstTeams);

  click(clearButton);

  assert.equal(namesInput.value, '');
  assert.equal(window.appState.participants.length, 0);
  assert.equal(window.appState.teams.length, 0);
  assert.equal(resultsSummary.textContent, 'No teams generated yet.');
  assert.equal(namesSummary.textContent, 'Valid participants: 0');
  assert.equal(teamsContainer.hidden, true);
  assert.equal(teamsContainer.children.length, 0);
  assert.equal(shuffleAgainButton.hidden, true);
  assert.equal(generateButton.disabled, true);
  assert.equal(document.activeElement, namesInput);
});

test('integration: validation messages render and clear after correcting inputs', () => {
  const { document } = bootApp();

  const namesInput = document.getElementById('names-input');
  const teamCountInput = document.getElementById('team-count-input');
  const generateButton = document.getElementById('generate-button');
  const validationSummary = document.getElementById('validation-summary');
  const namesError = document.getElementById('names-error');
  const teamCountError = document.getElementById('team-count-error');
  const emptyState = document.getElementById('results-empty-state');
  const resultsSummary = document.getElementById('results-summary');
  const teamsContainer = document.getElementById('teams-container');

  inputText(namesInput, 'Alex');
  assert.equal(generateButton.disabled, true);

  click(generateButton);
  assert.equal(validationSummary.hidden, false);
  assert.match(validationSummary.textContent, /Enter at least 2 participant names/);
  assert.equal(namesError.hidden, false);
  assert.equal(namesInput.getAttribute('aria-invalid'), 'true');
  assert.equal(emptyState.textContent, 'Fix the highlighted errors and generate teams.');

  inputText(namesInput, 'Alex, Bob, Casey');
  inputText(teamCountInput, '2.5');

  assert.equal(validationSummary.hidden, false);
  assert.match(validationSummary.textContent, /Number of teams must be a whole number\./);
  assert.equal(teamCountError.hidden, false);
  assert.equal(generateButton.disabled, true);

  inputText(teamCountInput, '2');
  assert.equal(generateButton.disabled, false);

  click(generateButton);

  assert.equal(validationSummary.hidden, true);
  assert.equal(namesError.hidden, true);
  assert.equal(teamCountError.hidden, true);
  assert.equal(resultsSummary.textContent, 'Generated 2 teams from 3 participants (2 teams).');
  assert.equal(teamsContainer.hidden, false);
});

test('integration: large input (500 names) remains consistent across generate and rapid shuffle', () => {
  const { document, window } = bootApp();

  const namesInput = document.getElementById('names-input');
  const teamCountInput = document.getElementById('team-count-input');
  const generateButton = document.getElementById('generate-button');
  const shuffleAgainButton = document.getElementById('shuffle-again-button');
  const teamsContainer = document.getElementById('teams-container');
  const namesSummary = document.getElementById('names-summary');
  const expectedParticipants = Array.from({ length: 500 }, (_, index) => `Person ${index + 1}`);

  inputText(namesInput, expectedParticipants.join('\n'));
  inputText(teamCountInput, '13');
  assert.equal(namesSummary.textContent, 'Valid participants: 500');

  click(generateButton);
  assert.equal(window.appState.generation.status, 'success');
  assert.equal(window.appState.teams.length, 13);
  assertParticipantCoverageAndUniqueness(window.appState.teams, expectedParticipants);
  assert.equal(teamsContainer.hidden, false);

  for (let index = 0; index < 30; index += 1) {
    click(shuffleAgainButton);
  }

  assert.equal(window.appState.generation.status, 'success');
  assert.equal(window.appState.teams.length, 13);
  assertParticipantCoverageAndUniqueness(window.appState.teams, expectedParticipants);
});

test('integration: rapid repeated generate/shuffle clicks do not corrupt state', () => {
  const { document, window } = bootApp();

  const namesInput = document.getElementById('names-input');
  const generateButton = document.getElementById('generate-button');
  const shuffleAgainButton = document.getElementById('shuffle-again-button');
  const expectedParticipants = ['Alex', 'Jordan', 'Taylor', 'Morgan', 'Casey', 'Riley'];

  inputText(namesInput, expectedParticipants.join(', '));

  for (let index = 0; index < 50; index += 1) {
    click(generateButton);
  }

  for (let index = 0; index < 50; index += 1) {
    click(shuffleAgainButton);
  }

  assert.equal(window.appState.generation.status, 'success');
  assert.equal(window.appState.participants.length, expectedParticipants.length);
  assert.equal(window.appState.teams.length, 2);
  assertParticipantCoverageAndUniqueness(window.appState.teams, expectedParticipants);
});

test('integration: unexpected shuffle failure is caught with user-safe error state', () => {
  const { document, window } = bootApp({
    randomImpl: (index) => {
      if (index >= 3) {
        throw new Error('Injected random failure');
      }

      return 0.5;
    }
  });

  const namesInput = document.getElementById('names-input');
  const generateButton = document.getElementById('generate-button');
  const shuffleAgainButton = document.getElementById('shuffle-again-button');
  const emptyState = document.getElementById('results-empty-state');
  const resultsSummary = document.getElementById('results-summary');
  const teamsContainer = document.getElementById('teams-container');

  inputText(namesInput, 'Alex, Jordan, Taylor, Morgan');
  click(generateButton);

  assert.equal(window.appState.generation.status, 'success');
  click(shuffleAgainButton);

  assert.equal(window.appState.generation.status, 'error');
  assert.equal(window.appState.teams.length, 0);
  assert.equal(resultsSummary.textContent, 'No teams generated.');
  assert.equal(
    emptyState.textContent,
    'Something went wrong during team generation. Please try again.'
  );
  assert.equal(emptyState.hidden, false);
  assert.equal(teamsContainer.hidden, true);
});

test('integration: responsive CSS includes mobile-first and desktop breakpoints', () => {
  const css = fs.readFileSync(STYLES_PATH, 'utf8');

  assert.match(css, /@media \(min-width: 680px\)/);
  assert.match(css, /@media \(min-width: 960px\)/);
  assert.match(css, /\.action-buttons\s*\{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/s);
  assert.match(css, /\.app\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\)/s);
});
