const loginView = document.querySelector("#login-view");
const dashboardView = document.querySelector("#dashboard-view");
const loginForm = document.querySelector("#login-form");
const loginError = document.querySelector("#login-error");
const groupSelect = document.querySelector("#group-select");
const commandGroup = document.querySelector("#command-group");
const commandSelect = document.querySelector("#command-select");
const commandFilter = document.querySelector("#command-filter");
const memberSelect = document.querySelector("#member-select");
const commandDescription = document.querySelector("#command-description");
const commandUsage = document.querySelector("#command-usage");
const commandConfirmRow = document.querySelector("#command-confirm-row");
const commandConfirmInput = document.querySelector("#confirm-command-action");
const commandConfirmText = document.querySelector("#command-confirm-text");
const groupSettings = document.querySelector("#group-settings");
const featureList = document.querySelector("#feature-list");
const leaveGroupsDialog = document.querySelector("#leave-groups-dialog");
const leaveGroupsList = document.querySelector("#leave-groups-list");
const leaveGroupsButton = document.querySelector("#leave-selected-groups");
const confirmGroupLeave = document.querySelector("#confirm-group-leave");
const sidebarToggle = document.querySelector("#sidebar-toggle");
const sidebarBackdrop = document.querySelector("#sidebar-backdrop");

const pageDetails = {
  overview: ["DASHBOARD", "Centro de operações"],
  connected: ["GRUPOS CONECTADOS", "Grupos conectados"],
  groups: ["GERENCIAMENTO", "Gerenciamento de grupos"],
  antilink: ["PROTEÇÃO", "Antilink"],
  antispam: ["PROTEÇÃO", "Antispam"],
  antiflood: ["PROTEÇÃO", "Antiflood"],
  moderation: ["MODERAÇÃO", "Moderação"],
  welcome: ["COMUNIDADE", "Boas-vindas"],
  farewells: ["COMUNIDADE", "Despedidas"],
  commands: ["COMUNIDADE", "Comandos"],
  autoresponder: ["COMUNIDADE", "Respostas automáticas"],
  warnings: ["MODERAÇÃO", "Sistema de advertências"],
  users: ["SISTEMA", "Usuários e permissões"],
  logs: ["SISTEMA", "Logs e atividades"],
  settings: ["SISTEMA", "Configurações"],
};

const featureDefinitions = [
  ["active", "Bot ativo neste grupo"],
  ["antiLink", "Proteção contra links"],
  ["antiAudio", "Bloquear mensagens de áudio"],
  ["antiSticker", "Bloquear figurinhas"],
  ["autoResponder", "Resposta automática"],
  ["autoSticker", "Figurinha automática"],
  ["autoAudioSticker", "Figurinha com áudio"],
  ["exit", "Sair automaticamente"],
  ["welcome", "Boas-vindas"],
  ["onlyAdmins", "Somente administradores"],
  ["ownerReplyAudio", "Resposta de áudio do dono"],
  ["rpg", "Modo RPG"],
  ["sus", "Modo SUS"],
  ["joinRequestNotification", "Avisos de pedidos de entrada"],
];

const singleFeatureControls = [
  {
    groupId: "antilink-group",
    containerId: "antilink-control",
    errorId: "antilink-error",
    key: "antiLink",
    title: "Antilink ativo",
    description: "Usa a proteção já configurada no fluxo de mensagens.",
  },
  {
    groupId: "welcome-group",
    containerId: "welcome-control",
    errorId: "welcome-error",
    key: "welcome",
    title: "Boas-vindas ativas",
    description: "Usa o evento de entrada e a configuração já existente do grupo.",
  },
  {
    groupId: "autoresponder-group",
    containerId: "autoresponder-control",
    errorId: "autoresponder-error",
    key: "autoResponder",
    title: "Resposta automática ativa",
    description: "Ativa ou desativa os gatilhos globais neste grupo.",
  },
];

const protectedFeatureKeys = [
  "antiLink",
  "antiAudio",
  "antiSticker",
  "onlyAdmins",
  "autoResponder",
  "welcome",
];

let groups = [];
let groupSummary = { groupCount: 0, usersReached: null };
let commands = [];
let selectedSettings = {};
let logEntries = [];
let commandsRunThisSession = 0;
const loadedAvatars = new Map();
const avatarObserver = "IntersectionObserver" in window
  ? new IntersectionObserver((entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        loadGroupAvatar(entry.target.dataset.groupJid, entry.target);
      }
    }, { rootMargin: "120px" })
  : null;

async function api(url, options = {}) {
  const headers = { "X-Panel-Request": "1", ...(options.headers || {}) };
  if (options.body) headers["Content-Type"] = "application/json";
  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "same-origin",
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && url !== "/api/login") showLogin();
  if (!response.ok) {
    throw new Error(data.error || "Não foi possível concluir a solicitação.");
  }
  return data;
}

function showLogin() {
  loginView.hidden = false;
  dashboardView.hidden = true;
  closeSidebar();
}

function showDashboard() {
  loginView.hidden = true;
  dashboardView.hidden = false;
}

function renderLogs() {
  for (const list of [
    document.querySelector("#activity-log"),
    document.querySelector("#activity-log-full"),
  ]) {
    list.replaceChildren();
    if (!logEntries.length) {
      const empty = document.createElement("li");
      empty.className = "empty-state";
      empty.textContent = "Nenhuma ação nesta sessão.";
      list.append(empty);
      continue;
    }

    for (const entry of logEntries) {
      const item = document.createElement("li");
      if (entry.isError) item.classList.add("error");
      const time = document.createElement("time");
      time.dateTime = entry.time.toISOString();
      time.textContent = entry.time.toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      });
      item.append(time, document.createTextNode(entry.message));
      list.append(item);
    }
  }
}

function addLog(message, isError = false) {
  logEntries.unshift({ message, isError, time: new Date() });
  logEntries = logEntries.slice(0, 40);
  renderLogs();
}

function showError(element, error, log = true) {
  element.textContent = error.message;
  if (log) addLog(error.message, true);
}

function setConnectionStatus(connected, state = "") {
  const label = connected
    ? "Conectado"
    : state === "close"
      ? "Desconectado"
      : state === "connecting"
        ? "Conectando"
        : "Indisponível";
  const status = document.querySelector("#connection-status");
  status.classList.toggle("connected", connected);
  status.classList.toggle("disconnected", !connected);
  status.replaceChildren();
  const dot = document.createElement("span");
  dot.className = `status-dot ${connected ? "connected" : "disconnected"}`;
  status.append(dot, document.createTextNode(label));
  document.querySelector("#sidebar-status-dot").className =
    `status-dot ${connected ? "connected" : "disconnected"}`;
  document.querySelector("#sidebar-status-text").textContent = label;
  document.querySelector("#overview-status").textContent = label;
  document.querySelector("#settings-connection").textContent =
    connected ? "Conectado à sessão do WhatsApp." : "Sem conexão ativa com o WhatsApp.";
  document.querySelector("#settings-state").textContent = state ? `Estado interno: ${state}` : "";
}

function createGroupOptions(select, selectedJid = "") {
  select.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = groups.length ? "Selecione um grupo" : "Nenhum grupo encontrado";
  select.append(placeholder);

  for (const group of groups) {
    const option = document.createElement("option");
    option.value = group.jid;
    option.textContent = group.name;
    select.append(option);
  }
  if (groups.some((group) => group.jid === selectedJid)) select.value = selectedJid;
}

function selectedGroup(jid) {
  return groups.find((group) => group.jid === jid);
}

function renderSelectedGroupSummary(group) {
  const summary = document.querySelector("#selected-group-summary");
  summary.replaceChildren();
  if (!group) return;

  const count = group.participantCount === null
    ? "Não disponível"
    : `${group.participantCount} participantes`;
  const name = document.createElement("strong");
  name.textContent = group.name;
  const details = document.createElement("p");
  details.className = "small-muted";
  details.textContent = `${count} · ${group.settings.active ? "Bot ativo" : "Bot inativo"}`;
  summary.append(name, details);
}

function renderFeatures(settings) {
  featureList.replaceChildren();
  for (const [key, label] of featureDefinitions) {
    const row = document.createElement("label");
    row.className = "feature-row";
    const text = document.createElement("span");
    text.textContent = label;
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = key;
    checkbox.checked = settings[key] === true;
    const track = document.createElement("span");
    track.className = "switch-track";
    row.append(text, checkbox, track);
    featureList.append(row);
  }
}

function selectGroup(jid) {
  const group = selectedGroup(jid);
  groupSettings.hidden = !group;
  document.querySelector("#group-id").textContent = group ? group.jid : "";
  renderSelectedGroupSummary(group);
  if (!group) return;
  selectedSettings = { ...group.settings };
  document.querySelector("#group-prefix").value = group.settings.prefix || "";
  renderFeatures(selectedSettings);
  renderSingleFeatureControls();
  updateOverview();
}

function updateOverview() {
  document.querySelector("#group-count").textContent =
    String(groupSummary.groupCount ?? groups.length);
  document.querySelector("#user-count").textContent =
    groupSummary.usersReached === null ? "N/D" : String(groupSummary.usersReached);
  document.querySelector("#command-count").textContent = String(commandsRunThisSession);
  const activeOptions = groups.reduce((count, group) =>
    count + protectedFeatureKeys.filter((key) => group.settings[key] === true).length,
  0);
  document.querySelector("#protection-count").textContent = String(activeOptions);
}

function renderGroupTags(settings) {
  const definitions = [
    ["antiLink", "Antilink"],
    ["autoResponder", "Auto-resposta"],
    ["welcome", "Boas-vindas"],
    ["antiAudio", "Áudio"],
    ["antiSticker", "Figurinhas"],
    ["onlyAdmins", "Somente admins"],
  ];
  return definitions
    .filter(([key]) => settings[key] === true)
    .map(([, label]) => label);
}

function renderConnectedGroups() {
  const list = document.querySelector("#connected-group-list");
  list.replaceChildren();
  if (!groups.length) {
    const empty = document.createElement("div");
    empty.className = "empty-panel";
    empty.textContent = "Nenhum grupo foi retornado pela conexão atual.";
    list.append(empty);
    return;
  }

  for (const group of groups) {
    const card = document.createElement("article");
    card.className = "group-card";
    const avatar = document.createElement("div");
    avatar.className = "group-avatar";
    avatar.textContent = group.name.slice(0, 2).toUpperCase();
    avatar.dataset.groupJid = group.jid;
    const info = document.createElement("div");
    info.className = "group-info";
    const title = document.createElement("h3");
    title.textContent = group.name;
    const jid = document.createElement("p");
    jid.className = "group-id";
    jid.textContent = group.jid;
    const meta = document.createElement("div");
    meta.className = "group-meta";
    const participants = document.createElement("span");
    participants.textContent = group.participantCount === null
      ? "Participantes: não disponível"
      : `Participantes: ${group.participantCount}`;
    meta.append(participants);
    const tags = document.createElement("div");
    tags.className = "group-tags";
    const activeTags = renderGroupTags(group.settings);
    if (activeTags.length) {
      for (const label of activeTags) {
        const tag = document.createElement("span");
        tag.className = "group-tag on";
        tag.textContent = label;
        tags.append(tag);
      }
    } else {
      const tag = document.createElement("span");
      tag.className = "group-tag";
      tag.textContent = "Sem proteção ativa";
      tags.append(tag);
    }

    info.append(title, jid, meta, tags);
    const footer = document.createElement("div");
    footer.className = "group-card-footer";
    const state = document.createElement("span");
    state.className = `group-state ${group.settings.active ? "on" : ""}`;
    state.textContent = group.settings.active ? "Bot ativo" : "Bot inativo";
    const open = document.createElement("button");
    open.className = "group-open";
    open.type = "button";
    open.dataset.groupOpen = group.jid;
    open.textContent = "GERENCIAR ↗";
    footer.append(state, open);
    card.append(avatar, info, footer);
    list.append(card);
    if (loadedAvatars.has(group.jid)) {
      attachGroupAvatar(avatar, loadedAvatars.get(group.jid));
    } else if (avatarObserver) {
      avatarObserver.observe(avatar);
    }
  }
}

function attachGroupAvatar(container, avatarUrl) {
  if (!avatarUrl) return;
  const image = document.createElement("img");
  image.alt = "";
  image.loading = "lazy";
  image.src = avatarUrl;
  image.addEventListener("error", () => image.remove(), { once: true });
  container.append(image);
}

async function loadGroupAvatar(groupJid, container) {
  try {
    const data = await api(`/api/groups/avatar?groupJid=${encodeURIComponent(groupJid)}`);
    loadedAvatars.set(groupJid, data.avatarUrl);
    attachGroupAvatar(container, data.avatarUrl);
  } catch {
    loadedAvatars.set(groupJid, null);
    container.title = "Imagem do grupo indisponível";
  }
}

async function loadGroups() {
  const data = await api("/api/groups");
  groups = data.groups;
  groupSummary = data.summary || { groupCount: groups.length, usersReached: null };
  const currentSelection = groupSelect.value || commandGroup.value;
  const selected = groups.some((group) => group.jid === currentSelection)
    ? currentSelection
    : "";
  for (const select of [
    groupSelect,
    commandGroup,
    document.querySelector("#antilink-group"),
    document.querySelector("#welcome-group"),
    document.querySelector("#autoresponder-group"),
  ]) {
    createGroupOptions(select, selected);
  }
  if (!selected && groups.length) {
    groupSelect.value = groups[0].jid;
    commandGroup.value = groups[0].jid;
    document.querySelector("#antilink-group").value = groups[0].jid;
    document.querySelector("#welcome-group").value = groups[0].jid;
    document.querySelector("#autoresponder-group").value = groups[0].jid;
  }
  selectGroup(groupSelect.value);
  renderConnectedGroups();
  renderLeaveGroups();
  updateOverview();
  await loadParticipants(commandGroup.value);
}

function renderSingleFeatureControls() {
  for (const definition of singleFeatureControls) {
    const container = document.querySelector(`#${definition.containerId}`);
    const select = document.querySelector(`#${definition.groupId}`);
    const group = selectedGroup(select.value);
    container.replaceChildren();
    if (!group) {
      const note = document.createElement("p");
      note.className = "feature-note";
      note.textContent = "Selecione um grupo conectado para carregar esta configuração.";
      container.append(note);
      continue;
    }

    const row = document.createElement("label");
    row.className = "feature-row";
    const copy = document.createElement("span");
    copy.className = "feature-copy";
    const title = document.createElement("span");
    title.textContent = definition.title;
    const description = document.createElement("small");
    description.textContent = definition.description;
    copy.append(title, description);
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = group.settings[definition.key] === true;
    const track = document.createElement("span");
    track.className = "switch-track";
    row.append(copy, checkbox, track);
    checkbox.addEventListener("change", async () => {
      const errorElement = document.querySelector(`#${definition.errorId}`);
      errorElement.textContent = "";
      checkbox.disabled = true;
      try {
        await saveGroupSettings(group.jid, { [definition.key]: checkbox.checked });
        addLog(`${definition.title}: ${checkbox.checked ? "ativado" : "desativado"} em ${group.name}.`);
      } catch (error) {
        checkbox.checked = !checkbox.checked;
        showError(errorElement, error);
      } finally {
        checkbox.disabled = false;
      }
    });
    container.append(row);
  }
}

async function saveGroupSettings(groupJid, settings, prefix) {
  const body = { groupJid, settings };
  if (prefix !== undefined) body.prefix = prefix;
  const data = await api("/api/groups/settings", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  const group = selectedGroup(data.group.jid);
  if (group) group.settings = data.group.settings;
  if (groupJid === groupSelect.value) selectGroup(groupJid);
  else renderSingleFeatureControls();
  renderConnectedGroups();
  return data.group;
}

function categoryName(type) {
  return { owner: "Dono", admin: "Admin", member: "Membro" }[type] || type;
}

function matchesCommand(command, query) {
  if (!query) return true;
  const searchable = [
    command.name,
    command.description,
    ...(command.aliases || []),
    categoryName(command.type),
  ].join(" ").toLocaleLowerCase("pt-BR");
  return searchable.includes(query.toLocaleLowerCase("pt-BR"));
}

function renderCommandOptions(preserveSelection = true) {
  const previous = preserveSelection ? commandSelect.value : "";
  const query = commandFilter.value.trim();
  commandSelect.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Selecione um comando";
  commandSelect.append(placeholder);

  for (const command of commands.filter((item) => matchesCommand(item, query))) {
    const option = document.createElement("option");
    option.value = command.id;
    option.textContent = `${categoryName(command.type)} · ${command.name}${command.disabledReason ? " · indisponível" : ""}`;
    option.disabled = Boolean(command.disabledReason);
    commandSelect.append(option);
  }
  if ([...commandSelect.options].some((option) => option.value === previous)) {
    commandSelect.value = previous;
  } else {
    commandSelect.value = "";
  }
  updateCommandDetails();
}

async function loadCommands() {
  const data = await api("/api/commands");
  commands = data.commands;
  renderCommandOptions(false);
  document.querySelector("#owner-command-total").textContent =
    `${commands.filter((command) => command.type === "owner").length} comandos`;
  document.querySelector("#admin-command-total").textContent =
    `${commands.filter((command) => command.type === "admin").length} comandos`;
  document.querySelector("#member-command-total").textContent =
    `${commands.filter((command) => command.type === "member").length} comandos`;
  renderActionShortcuts();
}

function findCommandByAlias(aliases) {
  const targets = aliases.map((alias) => alias.toLowerCase());
  return commands.find((command) =>
    [command.name, ...(command.aliases || [])]
      .some((alias) => targets.includes(alias.toLowerCase())),
  );
}

function renderActionShortcuts() {
  const moderation = document.querySelector("#moderation-actions");
  moderation.replaceChildren();
  const moderationActions = [
    { title: "Remover participante", aliases: ["ban", "kick"], description: "Handler administrativo de remoção." },
    { title: "Promover administrador", aliases: ["promover", "promote", "add-adm"], description: "Handler administrativo de promoção." },
    { title: "Rebaixar administrador", aliases: ["rebaixar", "demote"], description: "Handler administrativo de rebaixamento." },
    { title: "Advertir participante", aliases: ["warn", "advertir", "adverter", "advt"], description: "Registra uma advertência pelo handler existente." },
    { title: "Silenciar participante", aliases: ["mute", "mutar", "silenciar"], description: "Usa o sistema de mute já integrado ao grupo." },
    { title: "Remover silenciamento", aliases: ["unmute", "desmutar"], description: "Remove o mute pelo handler existente." },
    { title: "Limpar mensagens do grupo", aliases: ["limpar-chat", "clean-chat", "clear-chat"], description: "Ação destrutiva; exige confirmação antes de executar." },
  ];
  for (const action of moderationActions) {
    const command = findCommandByAlias(action.aliases);
    moderation.append(createActionCard(action.title, action.description, command));
  }

  const warningActions = document.querySelector("#warning-actions");
  warningActions.replaceChildren();
  const matchingCommands = commands.filter((command) =>
    /warn|advert|reativ/i.test(`${command.name} ${(command.aliases || []).join(" ")}`),
  );
  if (!matchingCommands.length) {
    const empty = document.createElement("div");
    empty.className = "empty-panel";
    empty.textContent = "Não há comandos de advertência registrados no catálogo.";
    warningActions.append(empty);
    return;
  }
  for (const command of matchingCommands) {
    warningActions.append(createActionCard(
      command.name,
      command.description || "Handler de advertência já carregado pelo bot.",
      command,
    ));
  }
}

function createActionCard(title, description, command) {
  const button = document.createElement("button");
  button.className = "action-card";
  button.type = "button";
  button.disabled = !command || Boolean(command.disabledReason);
  if (command) button.dataset.commandId = command.id;
  const copy = document.createElement("span");
  const heading = document.createElement("strong");
  heading.textContent = title;
  const detail = document.createElement("small");
  detail.textContent = command?.disabledReason || description;
  copy.append(heading, detail);
  const arrow = document.createElement("span");
  arrow.className = "action-arrow";
  arrow.textContent = command ? "↗" : "—";
  button.append(copy, arrow);
  return button;
}

function updateCommandDetails() {
  const command = commands.find((item) => item.id === commandSelect.value);
  commandDescription.textContent = command?.description || "";
  commandUsage.textContent = command?.disabledReason
    ? `Indisponível: ${command.disabledReason}`
    : command?.usage
      ? `Uso: ${command.usage}`
      : "";
  const args = document.querySelector("#command-args").value.trim();
  const confirmationRequired = command?.name === "limpar-chat" ||
    (["mute", "unmute"].includes(command?.name) && /^@?todos$/i.test(args));
  commandConfirmRow.hidden = !confirmationRequired;
  commandConfirmInput.checked = false;
  commandConfirmText.textContent = command?.name === "limpar-chat"
    ? "Confirmo que quero limpar as mensagens do grupo selecionado."
    : "Confirmo que quero aplicar esta ação a todos os membros elegíveis.";
}

async function loadParticipants(groupJid) {
  memberSelect.replaceChildren();
  const noMember = document.createElement("option");
  noMember.value = "";
  noMember.textContent = "Sem participante selecionado";
  memberSelect.append(noMember);
  if (!groupJid) return;

  try {
    const data = await api(`/api/participants?groupJid=${encodeURIComponent(groupJid)}`);
    for (const participant of data.participants) {
      const option = document.createElement("option");
      option.value = participant.jid;
      option.textContent = `${participant.name} (${participant.lid || participant.jid})${participant.admin ? " · administrador" : ""}`;
      memberSelect.append(option);
    }
  } catch (error) {
    showError(document.querySelector("#commands-error"), error, false);
  }
}

async function loadAutoResponder() {
  const data = await api("/api/auto-responder");
  const list = document.querySelector("#autoresponder-list");
  list.replaceChildren();
  document.querySelector("#autoresponder-count").textContent = `${data.items.length} ITENS`;
  if (!data.items.length) {
    const empty = document.createElement("p");
    empty.className = "small-muted";
    empty.textContent = "Nenhuma resposta automática cadastrada.";
    list.append(empty);
    return;
  }

  for (const item of data.items) {
    const row = document.createElement("div");
    row.className = "response-item";
    const match = document.createElement("strong");
    match.textContent = item.match;
    const answer = document.createElement("span");
    answer.textContent = item.answer;
    row.append(match, answer);
    list.append(row);
  }
}

function updateLeaveButton() {
  const selectedCount = leaveGroupsList.querySelectorAll("input:checked").length;
  leaveGroupsButton.disabled = selectedCount === 0 || !confirmGroupLeave.checked;
  leaveGroupsButton.textContent = selectedCount
    ? `Sair de ${selectedCount} grupo(s)`
    : "Sair dos selecionados";
}

function renderLeaveGroups() {
  leaveGroupsList.replaceChildren();
  for (const group of groups) {
    const label = document.createElement("label");
    label.className = "group-choice";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "leaveGroup";
    checkbox.value = group.jid;
    checkbox.addEventListener("change", updateLeaveButton);
    const name = document.createElement("span");
    name.textContent = group.name;
    label.append(checkbox, name);
    leaveGroupsList.append(label);
  }
  if (!groups.length) {
    const empty = document.createElement("p");
    empty.className = "empty-panel";
    empty.textContent = "Nenhum grupo disponível.";
    leaveGroupsList.append(empty);
  }
  updateLeaveButton();
}

async function refreshStatus() {
  try {
    const data = await api("/api/status");
    setConnectionStatus(data.connected, data.state);
  } catch {
    setConnectionStatus(false, "unavailable");
  }
}

async function loadPanel() {
  showDashboard();
  await refreshStatus();
  const tasks = [
    loadGroups().catch((error) =>
      showError(document.querySelector("#connected-groups-error"), error)),
    loadCommands().catch((error) =>
      showError(document.querySelector("#commands-error"), error)),
    loadAutoResponder().catch((error) =>
      showError(document.querySelector("#autoresponder-error"), error)),
  ];
  await Promise.all(tasks);
}

function showPage(pageId) {
  for (const page of document.querySelectorAll(".page")) {
    const active = page.id === `page-${pageId}`;
    page.hidden = !active;
    page.classList.toggle("active", active);
  }
  for (const item of document.querySelectorAll(".nav-item")) {
    item.classList.toggle("active", item.dataset.page === pageId);
  }
  const [section, title] = pageDetails[pageId] || pageDetails.overview;
  document.querySelector("#current-section").textContent = section;
  document.querySelector("#page-title").textContent = title;
  closeSidebar();
  if (pageId === "logs") renderLogs();
}

function openSidebar() {
  dashboardView.classList.add("nav-open");
  sidebarBackdrop.hidden = false;
  sidebarToggle.setAttribute("aria-expanded", "true");
}

function closeSidebar() {
  dashboardView.classList.remove("nav-open");
  sidebarBackdrop.hidden = true;
  sidebarToggle?.setAttribute("aria-expanded", "false");
}

function setCommandShortcut(commandId) {
  const command = commands.find((item) => item.id === commandId);
  if (!command || command.disabledReason) return;
  commandFilter.value = "";
  renderCommandOptions(false);
  commandSelect.value = command.id;
  updateCommandDetails();
  showPage("commands");
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.textContent = "";
  try {
    const password = new FormData(loginForm).get("password");
    await api("/api/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    });
    loginForm.reset();
    await loadPanel();
  } catch (error) {
    loginError.textContent = error.message;
  }
});

document.querySelector("#logout-button").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST", body: "{}" });
  } finally {
    showLogin();
  }
});

document.querySelectorAll(".nav-item").forEach((item) => {
  item.addEventListener("click", () => showPage(item.dataset.page));
});

document.querySelectorAll("[data-open-page]").forEach((button) => {
  button.addEventListener("click", () => showPage(button.dataset.openPage));
});

sidebarToggle.addEventListener("click", () => {
  if (dashboardView.classList.contains("nav-open")) closeSidebar();
  else openSidebar();
});
sidebarBackdrop.addEventListener("click", closeSidebar);

for (const select of [
  groupSelect,
  document.querySelector("#antilink-group"),
  document.querySelector("#welcome-group"),
  document.querySelector("#autoresponder-group"),
]) {
  select.addEventListener("change", () => {
    if (select === groupSelect) selectGroup(select.value);
    else renderSingleFeatureControls();
  });
}

groupSelect.addEventListener("change", () => {
  for (const select of [
    document.querySelector("#antilink-group"),
    document.querySelector("#welcome-group"),
    document.querySelector("#autoresponder-group"),
  ]) select.value = groupSelect.value;
  renderSingleFeatureControls();
});

commandGroup.addEventListener("change", () => {
  groupSelect.value = commandGroup.value;
  selectGroup(commandGroup.value);
  for (const select of [
    document.querySelector("#antilink-group"),
    document.querySelector("#welcome-group"),
    document.querySelector("#autoresponder-group"),
  ]) select.value = commandGroup.value;
  renderSingleFeatureControls();
  loadParticipants(commandGroup.value);
});

document.querySelector("#save-settings").addEventListener("click", async () => {
  const errorElement = document.querySelector("#groups-error");
  errorElement.textContent = "";
  if (!groupSelect.value) {
    showError(errorElement, new Error("Selecione um grupo conectado."));
    return;
  }
  const settings = {};
  featureList.querySelectorAll("input[type=checkbox]").forEach((input) => {
    settings[input.name] = input.checked;
  });
  const button = document.querySelector("#save-settings");
  button.disabled = true;
  try {
    await saveGroupSettings(
      groupSelect.value,
      settings,
      document.querySelector("#group-prefix").value,
    );
    addLog(`Configurações salvas em ${selectedGroup(groupSelect.value)?.name || "grupo"}.`);
  } catch (error) {
    showError(errorElement, error);
  } finally {
    button.disabled = false;
  }
});

commandFilter.addEventListener("input", () => renderCommandOptions(false));
commandSelect.addEventListener("change", updateCommandDetails);
document.querySelector("#command-args").addEventListener("input", updateCommandDetails);

document.querySelector("#run-command").addEventListener("click", async () => {
  const errorElement = document.querySelector("#commands-error");
  errorElement.textContent = "";
  if (!commandGroup.value || !commandSelect.value) {
    showError(errorElement, new Error("Escolha um grupo e um comando."));
    return;
  }
  const command = commands.find((item) => item.id === commandSelect.value);
  if (!command || command.disabledReason) {
    showError(errorElement, new Error(command?.disabledReason || "Comando indisponível."));
    return;
  }
  if (!commandConfirmRow.hidden && !commandConfirmInput.checked) {
    showError(errorElement, new Error("Confirme esta ação antes de executá-la."));
    return;
  }

  const button = document.querySelector("#run-command");
  button.disabled = true;
  button.textContent = "Executando...";
  try {
    const data = await api("/api/commands/run", {
      method: "POST",
      body: JSON.stringify({
        groupJid: commandGroup.value,
        commandId: commandSelect.value,
        args: document.querySelector("#command-args").value,
        participantJid: memberSelect.value,
        confirmed: commandConfirmInput.checked,
      }),
    });
    commandsRunThisSession += 1;
    updateOverview();
    addLog(data.message);
    for (const detail of data.details || []) addLog(detail);
  } catch (error) {
    showError(errorElement, error);
  } finally {
    button.disabled = false;
    button.innerHTML = 'Executar no grupo <span aria-hidden="true">↗</span>';
  }
});

document.querySelector("#connected-group-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-group-open]");
  if (!button) return;
  const jid = button.dataset.groupOpen;
  groupSelect.value = jid;
  commandGroup.value = jid;
  for (const select of [
    document.querySelector("#antilink-group"),
    document.querySelector("#welcome-group"),
    document.querySelector("#autoresponder-group"),
  ]) select.value = jid;
  selectGroup(jid);
  loadParticipants(jid);
  showPage("groups");
});

document.querySelector("#moderation-actions").addEventListener("click", (event) => {
  const button = event.target.closest("[data-command-id]");
  if (button) setCommandShortcut(button.dataset.commandId);
});
document.querySelector("#warning-actions").addEventListener("click", (event) => {
  const button = event.target.closest("[data-command-id]");
  if (button) setCommandShortcut(button.dataset.commandId);
});

document.querySelector("#open-leave-dialog").addEventListener("click", () => {
  document.querySelector("#leave-groups-error").textContent = "";
  confirmGroupLeave.checked = false;
  renderLeaveGroups();
  leaveGroupsDialog.showModal();
});
document.querySelector("#close-leave-dialog").addEventListener("click", () => leaveGroupsDialog.close());
document.querySelector("#cancel-leave-dialog").addEventListener("click", () => leaveGroupsDialog.close());

document.querySelector("#select-all-groups").addEventListener("click", () => {
  leaveGroupsList.querySelectorAll('input[type="checkbox"]').forEach((input) => {
    input.checked = true;
  });
  updateLeaveButton();
});
document.querySelector("#clear-group-selection").addEventListener("click", () => {
  leaveGroupsList.querySelectorAll('input[type="checkbox"]').forEach((input) => {
    input.checked = false;
  });
  updateLeaveButton();
});
confirmGroupLeave.addEventListener("change", updateLeaveButton);

leaveGroupsButton.addEventListener("click", async () => {
  const groupJids = [...leaveGroupsList.querySelectorAll("input:checked")]
    .map((input) => input.value);
  if (!groupJids.length || !confirmGroupLeave.checked) return;

  const errorElement = document.querySelector("#leave-groups-error");
  errorElement.textContent = "";
  leaveGroupsButton.disabled = true;
  leaveGroupsButton.textContent = "Saindo...";
  try {
    const data = await api("/api/groups/leave", {
      method: "POST",
      body: JSON.stringify({ groupJids, confirmed: confirmGroupLeave.checked }),
    });
    for (const jid of data.left) {
      const name = selectedGroup(jid)?.name || jid;
      addLog(`O bot saiu do grupo: ${name}`);
    }
    for (const failure of data.failed) {
      const name = selectedGroup(failure.jid)?.name || failure.jid;
      addLog(`Não foi possível sair de ${name}: ${failure.error}`, true);
    }
    leaveGroupsDialog.close();
    await loadGroups();
  } catch (error) {
    showError(errorElement, error);
    updateLeaveButton();
  }
});

document.querySelector("#clear-log").addEventListener("click", () => {
  logEntries = [];
  renderLogs();
});

document.querySelector("#hero-date").textContent = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "2-digit",
  month: "long",
}).format(new Date()).toLocaleUpperCase("pt-BR");

api("/api/status").then(loadPanel).catch(showLogin);
setInterval(() => {
  if (!dashboardView.hidden) refreshStatus();
}, 10000);
