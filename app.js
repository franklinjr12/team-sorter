const ERROR_MESSAGES = {
  names_required:
    "Enter at least 2 participant names. Separate names with commas or new lines.",
  team_count_integer: "Number of teams must be a whole number.",
  team_count_min: "Number of teams must be at least 1.",
  team_count_max: (participantCount) =>
    `Number of teams cannot be greater than ${participantCount} participants.`,
  team_size_integer: "Team size must be a whole number.",
  team_size_min: "Team size must be at least 1."
};

const DEFAULT_GENERATION = {
  status: "idle",
  runtimeError: null,
  isRunning: false
};

const DEFAULT_SETTINGS = {
  generationMode: "team_count",
  teamCountInput: "2",
  teamSizeInput: "2",
  sortMode: "balanced"
};

function createInitialState() {
  return {
    participants: [],
    rawNamesText: "",
    teams: [],
    generation: {
      ...DEFAULT_GENERATION
    },
    settings: {
      ...DEFAULT_SETTINGS
    },
    validation: {
      isValid: false,
      errors: {}
    }
  };
}

const state = createInitialState();

function applyStateDefaults() {
  const initialState = createInitialState();
  state.participants = initialState.participants;
  state.rawNamesText = initialState.rawNamesText;
  state.teams = initialState.teams;
  state.generation = initialState.generation;
  state.settings = initialState.settings;
  state.validation = initialState.validation;
}

function sanitizeNameToken(token) {
  if (typeof token !== "string" || token.length === 0) {
    return "";
  }

  const withoutLeadingMarkers = token.replace(/^[^A-Za-zÀ-ÿ]+/, "");
  const alphabeticAndWhitespaceOnly = withoutLeadingMarkers.replace(/[^A-Za-zÀ-ÿ\s]/g, "");

  return alphabeticAndWhitespaceOnly.trim();
}

function normalizeNamesText(rawNamesText) {
  if (typeof rawNamesText !== "string" || rawNamesText.length === 0) {
    return "";
  }

  const normalizedParts = [];
  const delimiters = rawNamesText.match(/[,\r\n]+/g) ?? [];
  const tokens = rawNamesText.split(/[,\r\n]/);

  tokens.forEach((token, index) => {
    const sanitizedToken = sanitizeNameToken(token);
    if (sanitizedToken.length > 0) {
      normalizedParts.push(sanitizedToken);

      const delimiter = delimiters[index];
      if (delimiter) {
        normalizedParts.push(delimiter);
      }
    }
  });

  return normalizedParts.join("").replace(/[ ,\r\n]+$/, "");
}

function parseNames(rawNamesText) {
  if (typeof rawNamesText !== "string" || rawNamesText.length === 0) {
    return [];
  }

  const parsed = [];
  const tokens = rawNamesText.split(/[,\r\n]/);

  for (const token of tokens) {
    const normalizedToken = sanitizeNameToken(token);
    if (normalizedToken.length > 0) {
      parsed.push(normalizedToken);
    }
  }

  return parsed;
}

function parseAndDedupeNames(rawNamesText) {
  if (typeof rawNamesText !== "string" || rawNamesText.length === 0) {
    return [];
  }

  const uniqueNames = [];
  const seen = new Set();
  const tokens = rawNamesText.split(/[,\r\n]/);

  for (const token of tokens) {
    const normalizedToken = sanitizeNameToken(token);
    if (normalizedToken.length === 0) {
      continue;
    }

    const dedupeKey = normalizedToken.toLowerCase();
    if (seen.has(dedupeKey)) {
      continue;
    }

    seen.add(dedupeKey);
    uniqueNames.push(normalizedToken);
  }

  return uniqueNames;
}

function dedupeNames(names) {
  if (!Array.isArray(names) || names.length === 0) {
    return [];
  }

  const seen = new Set();
  const deduped = [];

  for (const name of names) {
    if (typeof name !== "string") {
      continue;
    }

    const normalizedName = name.trim().toLowerCase();
    if (normalizedName.length === 0 || seen.has(normalizedName)) {
      continue;
    }

    seen.add(normalizedName);
    deduped.push(name);
  }

  return deduped;
}

function parsePositiveIntStrict(value) {
  const normalized = typeof value === "string" ? value.trim() : String(value).trim();
  if (!/^\d+$/.test(normalized)) {
    return null;
  }

  const parsed = Number.parseInt(normalized, 10);
  if (!Number.isSafeInteger(parsed)) {
    return null;
  }

  return parsed;
}

function shuffleArray(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }

  return shuffled;
}

function getModeLabel() {
  if (state.settings.generationMode === "team_size") {
    const teamSize = parsePositiveIntStrict(state.settings.teamSizeInput);
    return teamSize === null ? "team size (invalid)" : `team size ${teamSize}`;
  }

  const teamCount = parsePositiveIntStrict(state.settings.teamCountInput);
  return teamCount === null ? "team count (invalid)" : `${teamCount} teams`;
}

function isDevelopmentEnvironment() {
  if (typeof window === "undefined" || !window.location) {
    return false;
  }

  return (
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname === ""
  );
}

function resetGeneratedTeams() {
  state.teams = [];
  state.generation = {
    ...DEFAULT_GENERATION
  };
}

function getCurrentRawNamesText() {
  const namesInputEl = document.getElementById("names-input");
  if (!namesInputEl) {
    return state.rawNamesText;
  }

  return namesInputEl.value;
}

function refreshParticipantsFromInput(rawNamesText) {
  state.rawNamesText = rawNamesText;
  state.participants = parseAndDedupeNames(rawNamesText);
}

function validateInputs(appState) {
  const errors = {};
  const participantCount = appState.participants.length;

  if (participantCount < 2) {
    errors.names = ERROR_MESSAGES.names_required;
  }

  if (appState.settings.generationMode === "team_count") {
    const parsedTeamCount = parsePositiveIntStrict(appState.settings.teamCountInput);

    if (parsedTeamCount === null) {
      errors.teamCount = ERROR_MESSAGES.team_count_integer;
    } else if (parsedTeamCount < 1) {
      errors.teamCount = ERROR_MESSAGES.team_count_min;
    }
  }

  if (appState.settings.generationMode === "team_size") {
    const parsedTeamSize = parsePositiveIntStrict(appState.settings.teamSizeInput);

    if (parsedTeamSize === null) {
      errors.teamSize = ERROR_MESSAGES.team_size_integer;
    } else if (parsedTeamSize < 1) {
      errors.teamSize = ERROR_MESSAGES.team_size_min;
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors
  };
}

function updateParticipants(rawNamesText) {
  refreshParticipantsFromInput(rawNamesText);
  resetGeneratedTeams();
  syncValidationAndRender();
}

function setFieldError(inputEl, errorEl, errorText) {
  if (errorEl) {
    if (errorText) {
      errorEl.textContent = `Error: ${errorText}`;
      errorEl.hidden = false;
    } else {
      errorEl.textContent = "";
      errorEl.hidden = true;
    }
  }

  if (inputEl) {
    inputEl.classList.toggle("input-error", Boolean(errorText));
    inputEl.setAttribute("aria-invalid", errorText ? "true" : "false");
  }
}

function clearElementChildren(element) {
  if (!element) {
    return;
  }

  while (element.firstChild) {
    element.removeChild(element.firstChild);
  }
}

function renderValidationState() {
  const validationSummaryEl = document.getElementById("validation-summary");
  const namesInputEl = document.getElementById("names-input");
  const namesErrorEl = document.getElementById("names-error");
  const teamCountInputEl = document.getElementById("team-count-input");
  const teamCountErrorEl = document.getElementById("team-count-error");
  const teamSizeInputEl = document.getElementById("team-size-input");
  const teamSizeErrorEl = document.getElementById("team-size-error");
  const generateButtonEl = document.getElementById("generate-button");

  const errors = state.validation.errors;

  setFieldError(namesInputEl, namesErrorEl, errors.names);
  setFieldError(teamCountInputEl, teamCountErrorEl, errors.teamCount);
  setFieldError(teamSizeInputEl, teamSizeErrorEl, errors.teamSize);

  if (validationSummaryEl) {
    const messages = Object.values(errors);

    if (messages.length > 0) {
      clearElementChildren(validationSummaryEl);

      messages.forEach((message) => {
        const errorLineEl = document.createElement("p");
        errorLineEl.textContent = `Error: ${message}`;
        validationSummaryEl.appendChild(errorLineEl);
      });

      validationSummaryEl.hidden = false;
    } else {
      clearElementChildren(validationSummaryEl);
      validationSummaryEl.hidden = true;
    }
  }

  if (generateButtonEl) {
    const shouldDisableGenerate = state.generation.isRunning || !state.validation.isValid;
    generateButtonEl.disabled = shouldDisableGenerate;
    generateButtonEl.setAttribute(
      "aria-disabled",
      shouldDisableGenerate ? "true" : "false"
    );
  }
}

function renderParticipantSummary() {
  const summaryEl = document.getElementById("names-summary");
  const participantCount = state.participants.length;

  if (summaryEl) {
    const participantWord = participantCount === 1 ? "participant" : "participants";
    summaryEl.textContent = `Valid ${participantWord}: ${participantCount}`;
  }
}

function renderTeamCards() {
  const teamsContainerEl = document.getElementById("teams-container");

  if (!teamsContainerEl) {
    return;
  }

  clearElementChildren(teamsContainerEl);

  state.teams.forEach((team, index) => {
    const cardEl = document.createElement("article");
    cardEl.className = "team-card";

    const titleEl = document.createElement("h3");
    titleEl.textContent = `Team ${index + 1}`;

    const countEl = document.createElement("p");
    countEl.className = "team-count";
    const memberWord = team.length === 1 ? "member" : "members";
    countEl.textContent = `${team.length} ${memberWord}`;

    const membersListEl = document.createElement("ol");
    membersListEl.className = "team-members";

    team.forEach((memberName) => {
      const memberEl = document.createElement("li");
      memberEl.textContent = memberName;
      membersListEl.appendChild(memberEl);
    });

    cardEl.appendChild(titleEl);
    cardEl.appendChild(countEl);
    cardEl.appendChild(membersListEl);
    teamsContainerEl.appendChild(cardEl);
  });
}

function renderResultState() {
  const summaryEl = document.getElementById("results-summary");
  const emptyStateEl = document.getElementById("results-empty-state");
  const teamsContainerEl = document.getElementById("teams-container");

  if (!summaryEl || !emptyStateEl || !teamsContainerEl) {
    return;
  }

  const teamCount = state.teams.length;
  const participantCount = state.participants.length;

  if (state.generation.status === "error") {
    summaryEl.textContent = "No teams generated.";
    emptyStateEl.textContent =
      "Something went wrong during team generation. Please try again.";
    emptyStateEl.hidden = false;
    clearElementChildren(teamsContainerEl);
    teamsContainerEl.hidden = true;
    return;
  }

  if (state.generation.status === "success" && teamCount > 0) {
    const modeLabel = getModeLabel();
    const teamWord = teamCount === 1 ? "team" : "teams";
    const participantWord = participantCount === 1 ? "participant" : "participants";

    summaryEl.textContent =
      `Generated ${teamCount} ${teamWord} from ${participantCount} ${participantWord} (${modeLabel}).`;
    emptyStateEl.hidden = true;
    renderTeamCards();
    teamsContainerEl.hidden = false;
    return;
  }

  summaryEl.textContent = "No teams generated yet.";
  if (state.generation.status === "invalid" && !state.validation.isValid) {
    emptyStateEl.textContent = "Fix the highlighted errors and generate teams.";
  } else {
    emptyStateEl.textContent = "Add participants and generate teams to view results.";
  }
  emptyStateEl.hidden = false;
  clearElementChildren(teamsContainerEl);
  teamsContainerEl.hidden = true;
}

function renderActionButtons() {
  const shuffleAgainButtonEl = document.getElementById("shuffle-again-button");

  if (!shuffleAgainButtonEl) {
    return;
  }

  const hasSuccessfulResults =
    state.generation.status === "success" && state.teams.length > 0;
  shuffleAgainButtonEl.hidden = !hasSuccessfulResults;
  shuffleAgainButtonEl.disabled = state.generation.isRunning;
  shuffleAgainButtonEl.setAttribute(
    "aria-disabled",
    state.generation.isRunning ? "true" : "false"
  );
}

function syncValidationAndRender() {
  state.validation = validateInputs(state);
  renderGenerationControls();
  renderValidationState();
  renderParticipantSummary();
  renderResultState();
  renderActionButtons();
}

function updateGenerationMode(nextMode) {
  if (nextMode !== "team_count" && nextMode !== "team_size") {
    return;
  }

  state.settings.generationMode = nextMode;
  resetGeneratedTeams();
  syncValidationAndRender();
}

function updateTeamCount(nextValue) {
  state.settings.teamCountInput = String(nextValue ?? "");
  resetGeneratedTeams();
  syncValidationAndRender();
}

function updateTeamSize(nextValue) {
  state.settings.teamSizeInput = String(nextValue ?? "");
  resetGeneratedTeams();
  syncValidationAndRender();
}

function renderGenerationControls() {
  const teamCountModeEl = document.getElementById("mode-team-count");
  const teamSizeModeEl = document.getElementById("mode-team-size");
  const teamCountInputEl = document.getElementById("team-count-input");
  const teamSizeInputEl = document.getElementById("team-size-input");
  const teamCountGroupEl = document.getElementById("team-count-group");
  const teamSizeGroupEl = document.getElementById("team-size-group");
  const isTeamCountMode = state.settings.generationMode === "team_count";

  if (teamCountModeEl) {
    teamCountModeEl.checked = isTeamCountMode;
  }

  if (teamSizeModeEl) {
    teamSizeModeEl.checked = !isTeamCountMode;
  }

  if (teamCountInputEl) {
    teamCountInputEl.value = state.settings.teamCountInput;
    teamCountInputEl.disabled = !isTeamCountMode;
  }

  if (teamSizeInputEl) {
    teamSizeInputEl.value = state.settings.teamSizeInput;
    teamSizeInputEl.disabled = isTeamCountMode;
  }

  if (teamCountGroupEl) {
    teamCountGroupEl.hidden = !isTeamCountMode;
  }

  if (teamSizeGroupEl) {
    teamSizeGroupEl.hidden = isTeamCountMode;
  }
}

function buildTeamsByCount(names, teamCount) {
  if (!Array.isArray(names) || names.length === 0) {
    return [];
  }

  const participantCount = names.length;
  const parsedTeamCount = parsePositiveIntStrict(teamCount);
  const requestedTeamCount = Math.max(1, parsedTeamCount ?? 1);
  const effectiveTeamCount = Math.min(requestedTeamCount, participantCount);

  const baseSize = Math.floor(participantCount / effectiveTeamCount);
  const remainder = participantCount % effectiveTeamCount;
  const teams = [];

  let cursor = 0;
  for (let index = 0; index < effectiveTeamCount; index += 1) {
    const size = baseSize + (index < remainder ? 1 : 0);
    teams.push(names.slice(cursor, cursor + size));
    cursor += size;
  }

  return teams;
}

function buildTeamsBySize(names, teamSize) {
  if (!Array.isArray(names) || names.length === 0) {
    return [];
  }

  const participantCount = names.length;
  const parsedTeamSize = parsePositiveIntStrict(teamSize);
  const effectiveTeamSize = Math.max(1, parsedTeamSize ?? 1);
  const computedTeamCount = Math.ceil(participantCount / effectiveTeamSize);

  return buildTeamsByCount(names, computedTeamCount);
}

function generateTeamsFromCurrentState() {
  try {
    const rawNamesText = getCurrentRawNamesText();
    const normalizedNamesText = normalizeNamesText(rawNamesText);
    const namesInputEl = document.getElementById("names-input");

    if (namesInputEl && namesInputEl.value !== normalizedNamesText) {
      namesInputEl.value = normalizedNamesText;
    }

    refreshParticipantsFromInput(normalizedNamesText);

    state.validation = validateInputs(state);
    if (!state.validation.isValid) {
      state.teams = [];
      state.generation.status = "invalid";
      state.generation.runtimeError = null;
      renderValidationState();
      renderParticipantSummary();
      renderResultState();
      renderActionButtons();
      return;
    }

    state.teams = createTeamsFromInputs({
      participants: state.participants,
      generationMode: state.settings.generationMode,
      teamCountInput: state.settings.teamCountInput,
      teamSizeInput: state.settings.teamSizeInput
    });

    state.generation.status = "success";
    state.generation.runtimeError = null;
    renderValidationState();
    renderParticipantSummary();
    renderResultState();
    renderActionButtons();
  } catch (error) {
    state.teams = [];
    state.generation.status = "error";
    state.generation.runtimeError = error;

    if (isDevelopmentEnvironment()) {
      console.error("Team generation failed unexpectedly:", error);
    }

    renderValidationState();
    renderParticipantSummary();
    renderResultState();
    renderActionButtons();
  }
}

function reportUnexpectedGenerationError(error) {
  state.teams = [];
  state.generation.status = "error";
  state.generation.runtimeError = error;

  if (isDevelopmentEnvironment()) {
    console.error("Team generation failed unexpectedly:", error);
  }

  renderValidationState();
  renderParticipantSummary();
  renderResultState();
  renderActionButtons();
}

function runGenerationAction(actionFn) {
  if (state.generation.isRunning) {
    return;
  }

  state.generation.isRunning = true;
  renderValidationState();
  renderActionButtons();

  try {
    actionFn();
  } catch (error) {
    reportUnexpectedGenerationError(error);
  } finally {
    state.generation.isRunning = false;
    renderValidationState();
    renderActionButtons();
  }
}

function handleGenerateClick() {
  runGenerationAction(generateTeamsFromCurrentState);
}

function handleShuffleAgainClick() {
  if (state.generation.status !== "success" || state.teams.length === 0) {
    return;
  }

  runGenerationAction(generateTeamsFromCurrentState);
}

function handleClearClick() {
  applyStateDefaults();

  const namesInputEl = document.getElementById("names-input");
  if (namesInputEl) {
    namesInputEl.value = state.rawNamesText;
  }

  renderGenerationControls();
  renderValidationState();
  renderParticipantSummary();
  renderResultState();
  renderActionButtons();

  if (namesInputEl && typeof namesInputEl.focus === "function") {
    namesInputEl.focus();
  }
}

function initApp() {
  const appRoot = document.getElementById("app");
  if (!appRoot) return;

  const namesInput = document.getElementById("names-input");
  if (namesInput) {
    namesInput.addEventListener("input", (event) => {
      updateParticipants(event.target.value);
    });
  }

  const generationModeEls = document.querySelectorAll('input[name="generation-mode"]');
  generationModeEls.forEach((generationModeEl) => {
    generationModeEl.addEventListener("change", (event) => {
      if (event.target.checked) {
        updateGenerationMode(event.target.value);
      }
    });
  });

  const teamCountInput = document.getElementById("team-count-input");
  if (teamCountInput) {
    teamCountInput.addEventListener("input", (event) => {
      updateTeamCount(event.target.value);
    });
  }

  const teamSizeInput = document.getElementById("team-size-input");
  if (teamSizeInput) {
    teamSizeInput.addEventListener("input", (event) => {
      updateTeamSize(event.target.value);
    });
  }

  const generateButton = document.getElementById("generate-button");
  if (generateButton) {
    generateButton.addEventListener("click", handleGenerateClick);
  }

  const shuffleAgainButton = document.getElementById("shuffle-again-button");
  if (shuffleAgainButton) {
    shuffleAgainButton.addEventListener("click", handleShuffleAgainClick);
  }

  const clearButton = document.getElementById("clear-button");
  if (clearButton) {
    clearButton.addEventListener("click", handleClearClick);
  }

  renderGenerationControls();
  renderValidationState();
  renderParticipantSummary();
  renderResultState();
  renderActionButtons();
  appRoot.dataset.initialized = "true";
}

function createTeamsFromInputs({
  participants,
  generationMode,
  teamCountInput,
  teamSizeInput,
  shuffleFn = shuffleArray
}) {
  const shuffledParticipants = shuffleFn(participants);
  if (generationMode === "team_size") {
    return buildTeamsBySize(shuffledParticipants, teamSizeInput);
  }

  return buildTeamsByCount(shuffledParticipants, teamCountInput);
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  initApp();

  window.parseNames = parseNames;
  window.dedupeNames = dedupeNames;
  window.validateInputs = validateInputs;
  window.shuffleArray = shuffleArray;
  window.buildTeamsByCount = buildTeamsByCount;
  window.buildTeamsBySize = buildTeamsBySize;
  window.handleGenerateClick = handleGenerateClick;
  window.handleShuffleAgainClick = handleShuffleAgainClick;
  window.handleClearClick = handleClearClick;
  window.appState = state;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    ERROR_MESSAGES,
    parseNames,
    dedupeNames,
    parsePositiveIntStrict,
    validateInputs,
    shuffleArray,
    buildTeamsByCount,
    buildTeamsBySize,
    createTeamsFromInputs,
    sanitizeNameToken,
    normalizeNamesText
  };
}
