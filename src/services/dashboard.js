import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { ONLY_GROUP_ID, OWNER_LID, TEMP_DIR } from "../config.js";
import {
  getPrefix,
  isActiveGroupRestriction,
  listAutoResponderItems,
  readGroupRestrictions,
  setPrefix,
  updateIsActiveGroupRestriction,
} from "../utils/database.js";
import { loadCommonFunctions } from "../utils/loadCommonFunctions.js";
import { getRememberedParticipantName } from "../utils/participantNames.js";
import { readCommandImports } from "../utils/index.js";
import { errorLog, infoLog, successLog, warningLog } from "../utils/logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "../dashboard");
const PASSWORD_FILE = path.join(TEMP_DIR, "dashboard-password");
const SESSION_COOKIE = "ulquiorra_dashboard_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 10;
const MAX_GROUP_LEAVE_BATCH = 500;
const GROUP_SETTINGS = new Set([
  "active",
  "antiAudio",
  "antiSticker",
  "antiLink",
  "autoResponder",
  "autoSticker",
  "autoAudioSticker",
  "exit",
  "welcome",
  "onlyAdmins",
  "ownerReplyAudio",
  "rpg",
  "sus",
  "joinRequestNotification",
]);
const EXTRA_GROUP_SETTINGS = [
  "autoAudioSticker",
  "ownerReplyAudio",
  "rpg",
  "sus",
  "joinRequestNotification",
];
const sessions = new Map();
const loginAttempts = new Map();
const contactNames = new Map();
const MAX_CONTACT_NAMES = 10_000;

let activeSocket = null;
let connectionState = "connecting";
let server = null;
let dashboardPassword = "";
let dashboardPort = 3001;

function normalizeParticipantId(identifier) {
  return typeof identifier === "string"
    ? identifier.replace(/:\d+(?=@)/g, "").trim()
    : "";
}

function isWhatsAppJid(value) {
  return /@(lid|s\.whatsapp\.net)$/i.test(value);
}

function findParticipantName(candidates, identifiers = []) {
  const knownIds = new Set(identifiers.map(normalizeParticipantId).filter(Boolean));
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const name = candidate.trim();
    if (!name || isWhatsAppJid(name) || knownIds.has(normalizeParticipantId(name))) {
      continue;
    }
    return name;
  }
  return "";
}

function rememberContactNames(contacts) {
  for (const contact of contacts || []) {
    const identifiers = [
      contact.id,
      contact.lid,
      contact.jid,
      contact.phoneNumber,
    ].map(normalizeParticipantId).filter(Boolean);
    const name = findParticipantName(
      [contact.name, contact.notify, contact.verifiedName],
      identifiers,
    );
    if (!name) continue;

    for (const identifier of identifiers) {
      contactNames.delete(identifier);
      contactNames.set(identifier, name);
    }
  }

  while (contactNames.size > MAX_CONTACT_NAMES) {
    contactNames.delete(contactNames.keys().next().value);
  }
}

function getContactName(socket, identifiers) {
  for (const identifier of identifiers) {
    const normalizedId = normalizeParticipantId(identifier);
    const cachedName = contactNames.get(normalizedId);
    if (cachedName) return cachedName;

    const contact =
      socket?.store?.contacts?.[normalizedId] ||
      socket?.contacts?.[normalizedId];
    const contactName = findParticipantName(
      [contact?.name, contact?.notify, contact?.verifiedName],
      [normalizedId, contact?.id],
    );
    if (contactName) return contactName;
  }
  return "";
}

async function getParticipantName(socket, participant, identifiers) {
  const metadataName = findParticipantName(
    [participant.name, participant.notify, participant.verifiedName],
    identifiers,
  );
  if (metadataName) return metadataName;

  const contactName = getContactName(socket, identifiers);
  if (contactName) return contactName;

  const rememberedName = findParticipantName(
    [getRememberedParticipantName(identifiers)],
    identifiers,
  );
  if (rememberedName) return rememberedName;

  const lid = identifiers
    .map(normalizeParticipantId)
    .find((identifier) => identifier.endsWith("@lid"));
  const lidMapping = socket?.signalRepository?.lidMapping;
  if (lid && typeof lidMapping?.getPNForLID === "function") {
    try {
      const phoneJid = normalizeParticipantId(
        await lidMapping.getPNForLID.call(lidMapping, lid),
      );
      if (phoneJid) {
        const resolvedIdentifiers = [...identifiers, phoneJid];
        const resolvedContactName = getContactName(socket, resolvedIdentifiers);
        if (resolvedContactName) return resolvedContactName;

        const resolvedRememberedName = findParticipantName(
          [getRememberedParticipantName(resolvedIdentifiers)],
          resolvedIdentifiers,
        );
        if (resolvedRememberedName) return resolvedRememberedName;
      }
    } catch (error) {
      warningLog(`[Painel] Não foi possível resolver o contato ${lid}: ${error.message}`);
    }
  }

  return "Nome não identificado";
}

export function isPrivateNetworkAddress(address) {
  if (!address) return false;
  const normalized = address.replace(/^::ffff:/i, "").split("%")[0].toLowerCase();

  if (normalized === "::1") return true;

  if (net.isIP(normalized) === 4) {
    const [first, second] = normalized.split(".").map(Number);
    return (
      first === 10 ||
      first === 127 ||
      (first === 100 && second >= 64 && second <= 127) ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168)
    );
  }

  if (net.isIP(normalized) === 6) {
    return normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("fe80:");
  }

  return false;
}

export function setDashboardSocket(socket) {
  activeSocket = socket;
  connectionState = "connecting";

  socket?.ev?.on("contacts.upsert", rememberContactNames);
  socket?.ev?.on("contacts.update", rememberContactNames);
  socket?.ev?.on("connection.update", (update) => {
    if (!update?.connection) return;

    const justConnected = update.connection === "open" && connectionState !== "open";
    connectionState = update.connection;
    if (justConnected) setImmediate(logDashboardAccess);
  });
}

function readStoredPassword() {
  const password = fs.readFileSync(PASSWORD_FILE, "utf8").trim();
  if (password.length < 16) {
    throw new Error("A senha local do painel está inválida. Apague o arquivo para gerar outra.");
  }
  return password;
}

function getDashboardPassword() {
  const configuredPassword = process.env.DASHBOARD_PASSWORD;
  if (configuredPassword) {
    if (configuredPassword.length < 16) {
      throw new Error("DASHBOARD_PASSWORD deve ter pelo menos 16 caracteres.");
    }
    return configuredPassword;
  }

  fs.mkdirSync(TEMP_DIR, { recursive: true });

  try {
    return readStoredPassword();
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  const password = crypto.randomBytes(24).toString("base64url");
  try {
    fs.writeFileSync(PASSWORD_FILE, `${password}\n`, { flag: "wx", mode: 0o600 });
    return password;
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    return readStoredPassword();
  }
}

function equalSecret(actual, expected) {
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);
  return actualBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}

function getCookie(request, name) {
  const cookieHeader = request.headers.cookie || "";
  const cookie = cookieHeader.split(";").map((entry) => entry.trim())
    .find((entry) => entry.startsWith(`${name}=`));
  if (!cookie) return "";
  try {
    return decodeURIComponent(cookie.slice(name.length + 1));
  } catch {
    return "";
  }
}

function isSameOrigin(request) {
  const origin = request.get("origin");
  if (!origin || !request.get("host")) return false;

  try {
    const parsedOrigin = new URL(origin);
    const expectedProtocol = request.secure ? "https:" : "http:";
    return parsedOrigin.protocol === expectedProtocol &&
      parsedOrigin.host === request.get("host");
  } catch {
    return false;
  }
}

function requireSocket(response) {
  if (connectionState === "open" && activeSocket) return activeSocket;
  response.status(503).json({ error: "O bot não está conectado ao WhatsApp." });
  return null;
}

async function getAvailableGroups(socket) {
  const participatingGroups = await socket.groupFetchAllParticipating();
  const entries = Object.entries(participatingGroups || {})
    .filter(([jid]) => jid.endsWith("@g.us"));
  const groups = entries
    .map(([jid, group]) => ({
      jid,
      name: group?.subject || jid,
      participantCount: Array.isArray(group?.participants)
        ? group.participants.length
        : null,
      settings: getGroupSettings(jid),
    }))
    .sort((left, right) => left.name.localeCompare(right.name, "pt-BR"));
  const participantLists = entries.map(([, group]) => group?.participants);
  const usersReached = participantLists.every(Array.isArray)
    ? new Set(participantLists.flat().map((participant) => participant.id).filter(Boolean)).size
    : null;

  return {
    groups,
    summary: {
      groupCount: groups.length,
      usersReached,
    },
  };
}

function getGroupSettings(jid) {
  const settings = readGroupRestrictions(jid);
  delete settings.muted;
  for (const key of EXTRA_GROUP_SETTINGS) {
    settings[key] = isActiveGroupRestriction(jid, key);
  }
  return { ...settings, prefix: getPrefix(jid) };
}

async function getDashboardCommands() {
  const imported = await readCommandImports();
  return Object.entries(imported)
    .flatMap(([type, commands]) => commands
      .filter((command) =>
        typeof command?.handle === "function" &&
        command.name,
      )
      .map((command) => {
        const aliases = Array.isArray(command.commands)
          ? command.commands.filter((alias) => typeof alias === "string" && alias.trim())
          : [];
        const restrictedCommand =
          command.name === "exec" ||
          command.name === "spam" ||
          command.name === "nuke" ||
          command.name.startsWith("trava");
        return {
          id: `${type}:${command.name}`,
          type,
          name: command.name,
          aliases: aliases.length ? aliases : [command.name],
          description: command.description || "",
          usage: command.usage || "",
          disabledReason: command.disabledReason || (
            restrictedCommand
              ? "Este comando não pode ser executado pelo painel."
              : ""
          ),
          definition: command,
        };
      }),
    )
    .sort((left, right) => left.name.localeCompare(right.name, "pt-BR"));
}

function isValidGroupJid(jid) {
  return typeof jid === "string" &&
    /^[\w.-]{5,80}@g\.us$/.test(jid);
}

function isValidParticipantJid(jid) {
  return typeof jid === "string" &&
    /^[\w:.-]{5,100}@(s\.whatsapp\.net|lid)$/.test(jid);
}

function getAuthenticatedSession(request) {
  const sessionId = getCookie(request, SESSION_COOKIE);
  const session = sessions.get(sessionId);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return { sessionId, session };
}

function logPanelError(message) {
  warningLog(`[Painel] ${message}`);
}

export function createDashboardApp({ password = getDashboardPassword() } = {}) {
  const app = express();

  app.disable("x-powered-by");
  app.use((request, response, next) => {
    if (!isPrivateNetworkAddress(request.socket.remoteAddress)) {
      response.status(403).end("Acesso permitido somente pela rede local.");
      return;
    }

    response.set({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'self'; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    });
    next();
  });
  app.use(express.json({ limit: "64kb" }));
  app.use(express.static(PUBLIC_DIR, { index: "index.html" }));

  app.use("/api", (request, response, next) => {
    if (request.method !== "GET" && !isSameOrigin(request)) {
      response.status(403).json({ error: "Origem da requisição não permitida." });
      return;
    }
    next();
  });

  app.post("/api/login", (request, response) => {
    const address = request.socket.remoteAddress || "unknown";
    const now = Date.now();
    const attempt = loginAttempts.get(address);

    if (attempt && attempt.resetAt <= now) loginAttempts.delete(address);
    const currentAttempt = loginAttempts.get(address);
    if (currentAttempt?.count >= MAX_LOGIN_ATTEMPTS) {
      response.status(429).json({ error: "Muitas tentativas. Tente novamente mais tarde." });
      return;
    }

    const providedPassword = request.body?.password;
    if (
      typeof providedPassword !== "string" ||
      !equalSecret(providedPassword, password)
    ) {
      loginAttempts.set(address, {
        count: (currentAttempt?.count || 0) + 1,
        resetAt: currentAttempt?.resetAt || now + LOGIN_WINDOW_MS,
      });
      response.status(401).json({ error: "Senha incorreta." });
      return;
    }

    loginAttempts.delete(address);
    const sessionId = crypto.randomBytes(32).toString("base64url");
    sessions.set(sessionId, { expiresAt: now + SESSION_TTL_MS });
    response.setHeader(
      "Set-Cookie",
      `${SESSION_COOKIE}=${encodeURIComponent(sessionId)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_MS / 1000}`,
    );
    response.json({ ok: true });
  });

  app.use("/api", (request, response, next) => {
    const authenticated = getAuthenticatedSession(request);
    if (!authenticated) {
      response.status(401).json({ error: "Sessão expirada. Entre novamente." });
      return;
    }
    request.dashboardSession = authenticated;
    next();
  });

  app.get("/api/status", (request, response) => {
    response.json({
      connected: connectionState === "open",
      state: connectionState,
    });
  });

  app.get("/api/groups", async (request, response) => {
    const socket = requireSocket(response);
    if (!socket) return;

    try {
      response.json(await getAvailableGroups(socket));
    } catch (error) {
      errorLog(`[Painel] Falha ao carregar grupos: ${error.message}`);
      response.status(502).json({ error: "Não foi possível carregar os grupos do WhatsApp." });
    }
  });

  app.get("/api/groups/avatar", async (request, response) => {
    const socket = requireSocket(response);
    if (!socket) return;

    const groupJid = String(request.query.groupJid || "");
    if (!isValidGroupJid(groupJid)) {
      response.status(400).json({ error: "Grupo inválido." });
      return;
    }

    try {
      const groups = await socket.groupFetchAllParticipating();
      if (!Object.hasOwn(groups || {}, groupJid)) {
        response.status(404).json({ error: "O bot não está nesse grupo." });
        return;
      }
      if (typeof socket.profilePictureUrl !== "function") {
        response.status(501).json({ error: "Esta conexão não permite carregar imagens de grupo." });
        return;
      }

      const avatarUrl = await socket.profilePictureUrl(groupJid, "image");
      if (!avatarUrl) {
        response.status(404).json({ error: "Este grupo não tem uma imagem disponível." });
        return;
      }
      response.json({ avatarUrl });
    } catch (error) {
      warningLog(`[Painel] Imagem indisponível para o grupo ${groupJid}: ${error.message}`);
      response.status(502).json({ error: "Não foi possível carregar a imagem do grupo." });
    }
  });

  app.get("/api/auto-responder", (request, response) => {
    try {
      response.json({ items: listAutoResponderItems() });
    } catch (error) {
      errorLog(`[Painel] Falha ao carregar respostas automáticas: ${error.message}`);
      response.status(500).json({ error: "Não foi possível carregar as respostas automáticas." });
    }
  });

  app.post("/api/groups/leave", async (request, response) => {
    const socket = requireSocket(response);
    if (!socket) return;

    const { groupJids, confirmed } = request.body || {};
    if (
      confirmed !== true ||
      !Array.isArray(groupJids) ||
      groupJids.length === 0 ||
      groupJids.length > MAX_GROUP_LEAVE_BATCH ||
      groupJids.some((jid) => !isValidGroupJid(jid))
    ) {
      response.status(400).json({ error: "Confirme a saída e selecione de 1 a 500 grupos válidos." });
      return;
    }
    if (typeof socket.groupLeave !== "function") {
      response.status(501).json({ error: "Esta conexão não permite sair de grupos pelo painel." });
      return;
    }

    try {
      const uniqueGroupJids = [...new Set(groupJids)];
      const groups = await socket.groupFetchAllParticipating();
      const unavailableGroups = uniqueGroupJids.filter(
        (jid) => !Object.hasOwn(groups || {}, jid),
      );
      if (unavailableGroups.length) {
        response.status(404).json({
          error: "Um ou mais grupos não estão mais disponíveis para o bot.",
          unavailableGroups,
        });
        return;
      }

      const left = [];
      const failed = [];
      for (const groupJid of uniqueGroupJids) {
        try {
          await socket.groupLeave(groupJid);
          left.push(groupJid);
        } catch (error) {
          failed.push({ jid: groupJid, error: error.message });
          errorLog(`[Painel] Não foi possível sair do grupo ${groupJid}: ${error.message}`);
        }
      }

      infoLog(`[Painel] Saída solicitada de ${left.length} grupo(s).`);
      response.status(failed.length ? 207 : 200).json({ left, failed });
    } catch (error) {
      errorLog(`[Painel] Falha ao sair dos grupos: ${error.message}`);
      response.status(502).json({ error: "Não foi possível concluir a saída dos grupos." });
    }
  });

  app.get("/api/participants", async (request, response) => {
    const socket = requireSocket(response);
    if (!socket) return;

    const groupJid = String(request.query.groupJid || "");
    if (!isValidGroupJid(groupJid)) {
      response.status(400).json({ error: "Grupo inválido." });
      return;
    }

    try {
      const groups = await socket.groupFetchAllParticipating();
      if (!Object.hasOwn(groups || {}, groupJid)) {
        response.status(404).json({ error: "O bot não está nesse grupo." });
        return;
      }

      const metadata = await socket.groupMetadata(groupJid);
      const participants = await Promise.all((metadata.participants || [])
        .filter((participant) => typeof participant.id === "string" && participant.id)
        .map(async (participant) => {
          const identifiers = [
            participant.id,
            participant.lid,
            participant.jid,
            participant.phoneNumber,
          ].filter((identifier) => typeof identifier === "string" && identifier);
          const name = await getParticipantName(socket, participant, identifiers);
          const lid =
            participant.lid ||
            (participant.id.endsWith("@lid") ? participant.id : "");
          return {
            jid: participant.id,
            name,
            lid,
            admin: participant.admin === "admin" || participant.admin === "superadmin",
          };
        }));
      response.json({ participants });
    } catch (error) {
      errorLog(`[Painel] Falha ao carregar membros: ${error.message}`);
      response.status(502).json({ error: "Não foi possível carregar os membros do grupo." });
    }
  });

  app.patch("/api/groups/settings", async (request, response) => {
    const socket = requireSocket(response);
    if (!socket) return;

    const { groupJid, settings, prefix } = request.body || {};
    if (!isValidGroupJid(groupJid) || !settings || typeof settings !== "object") {
      response.status(400).json({ error: "Grupo ou configurações inválidas." });
      return;
    }

    try {
      const groups = await socket.groupFetchAllParticipating();
      if (!Object.hasOwn(groups || {}, groupJid)) {
        response.status(404).json({ error: "O bot não está nesse grupo." });
        return;
      }

      const entries = Object.entries(settings);
      if (entries.some(([key, value]) => !GROUP_SETTINGS.has(key) || typeof value !== "boolean")) {
        response.status(400).json({ error: "Uma ou mais opções são inválidas." });
        return;
      }
      if (prefix !== undefined && (
        typeof prefix !== "string" ||
        !prefix.trim() ||
        prefix.trim().length > 3 ||
        /\s/.test(prefix)
      )) {
        response.status(400).json({ error: "O prefixo deve ter de 1 a 3 caracteres, sem espaços." });
        return;
      }

      for (const [key, value] of entries) {
        updateIsActiveGroupRestriction(groupJid, key, value);
      }
      if (prefix !== undefined && !setPrefix(groupJid, prefix.trim())) {
        response.status(400).json({ error: "Não foi possível salvar o prefixo." });
        return;
      }

      infoLog(`[Painel] Configurações do grupo atualizadas: ${groupJid}`);
      response.json({ group: { jid: groupJid, settings: getGroupSettings(groupJid) } });
    } catch (error) {
      errorLog(`[Painel] Falha ao salvar configurações: ${error.message}`);
      response.status(502).json({ error: "Não foi possível salvar as configurações." });
    }
  });

  app.get("/api/commands", async (request, response) => {
    try {
      const commands = await getDashboardCommands();
      response.json({
        commands: commands.map(({ definition, ...command }) => command),
      });
    } catch (error) {
      errorLog(`[Painel] Falha ao carregar comandos: ${error.message}`);
      response.status(500).json({ error: "Não foi possível carregar os comandos." });
    }
  });

  app.post("/api/commands/run", async (request, response) => {
    const socket = requireSocket(response);
    if (!socket) return;

    const {
      groupJid,
      commandId,
      args = "",
      participantJid = "",
      confirmed = false,
    } = request.body || {};
    if (
      !isValidGroupJid(groupJid) ||
      typeof commandId !== "string" ||
      typeof args !== "string" ||
      args.length > 1000 ||
      (participantJid && !isValidParticipantJid(participantJid))
    ) {
      response.status(400).json({ error: "Grupo ou comando inválido." });
      return;
    }
    if (ONLY_GROUP_ID && ONLY_GROUP_ID !== groupJid) {
      response.status(403).json({ error: "O bot está limitado a outro grupo." });
      return;
    }

    try {
      const groups = await socket.groupFetchAllParticipating();
      if (!Object.hasOwn(groups || {}, groupJid)) {
        response.status(404).json({ error: "O bot não está nesse grupo." });
        return;
      }

      const commands = await getDashboardCommands();
      const selected = commands.find((command) => command.id === commandId);
      if (!selected) {
        response.status(400).json({ error: "Esse comando não pode ser executado pelo painel." });
        return;
      }
      if (selected.disabledReason) {
        response.status(400).json({ error: selected.disabledReason });
        return;
      }
      const needsConfirmation = selected.name === "limpar-chat" ||
        (["mute", "unmute"].includes(selected.name) && /^@?todos$/i.test(args.trim()));
      if (needsConfirmation && confirmed !== true) {
        response.status(400).json({ error: "Confirme esta ação antes de executá-la." });
        return;
      }

      if (participantJid) {
        const metadata = await socket.groupMetadata(groupJid);
        const isParticipant = metadata.participants?.some(
          (participant) => participant.id === participantJid,
        );
        if (!isParticipant) {
          response.status(400).json({ error: "O membro selecionado não pertence a esse grupo." });
          return;
        }
      }

      const selectedMention = participantJid && !args.includes("@")
        ? `@${participantJid.split("@")[0].split(":")[0]}`
        : "";
      const commandArgs = [selectedMention, args].filter(Boolean).join(" ");
      const text = `${getPrefix(groupJid)}${selected.aliases[0]}${commandArgs ? ` ${commandArgs}` : ""}`;
      const contextInfo = participantJid
        ? {
            mentionedJid: [participantJid],
            participant: participantJid,
            quotedMessage: { conversation: "" },
          }
        : undefined;
      const webMessage = {
        key: {
          remoteJid: groupJid,
          fromMe: true,
          id: `PANEL-${crypto.randomUUID()}`,
          participant: OWNER_LID,
        },
        message: contextInfo
          ? { extendedTextMessage: { text, contextInfo } }
          : { conversation: text },
        messageTimestamp: Math.floor(Date.now() / 1000),
        pushName: "Painel",
      };
      const props = loadCommonFunctions({ socket, webMessage });
      const sendGroupText = async (message, mentions) => {
        const content = { text: String(message) };
        if (Array.isArray(mentions) && mentions.length) content.mentions = mentions;
        return socket.sendMessage(groupJid, content);
      };
      const panelOutput = [];
      props.sendReply = sendGroupText;
      props.sendText = sendGroupText;
      props.sendSuccessReply = sendGroupText;
      props.sendReact = async () => {};
      props.sendSuccessReact = async () => {};
      props.sendWaitReact = async () => {};
      props.sendWarningReact = async () => {};
      props.sendErrorReact = async () => {};
      props.sendWarningReply = async (message) => {
        panelOutput.push(String(message));
        logPanelError(`${selected.name} em ${groupJid}: ${message}`);
      };
      props.sendErrorReply = async (message) => {
        panelOutput.push(String(message));
        errorLog(`[Painel] ${selected.name} em ${groupJid}: ${message}`);
      };
      props.sendWaitReply = async (message) => {
        if (message) panelOutput.push(String(message));
      };

      await selected.definition.handle({
        ...props,
        type: selected.type,
        startProcess: Date.now(),
      });
      infoLog(`[Painel] Comando ${selected.name} executado no grupo ${groupJid}`);
      response.json({
        ok: true,
        message: `Comando ${selected.name} executado.`,
        details: panelOutput,
      });
    } catch (error) {
      errorLog(`[Painel] Falha ao executar ${commandId}: ${error.message}`);
      response.status(500).json({
        error: error.message || "Não foi possível executar o comando.",
      });
    }
  });

  app.post("/api/logout", (request, response) => {
    const { sessionId } = request.dashboardSession;
    sessions.delete(sessionId);
    response.setHeader(
      "Set-Cookie",
      `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`,
    );
    response.json({ ok: true });
  });

  app.use("/api", (request, response) => {
    response.status(404).json({ error: "Rota não encontrada." });
  });

  return app;
}

function getLanAddresses() {
  const interfaces = os.networkInterfaces();
  return Object.values(interfaces)
    .flat()
    .filter((network) => network && network.family === "IPv4" && !network.internal)
    .map((network) => network.address)
    .filter(isPrivateNetworkAddress);
}

function logDashboardAccess() {
  if (!server?.listening || !dashboardPassword) return;

  const addresses = getLanAddresses();
  const urls = addresses.length
    ? addresses.map((address) => `http://${address}:${dashboardPort}`)
    : [`http://127.0.0.1:${dashboardPort}`];

  successLog(
    `Painel de gerenciamento\nAcesse:\n${urls.join("\n")}\nSenha: ${dashboardPassword}`,
  );
}

export async function startDashboard() {
  if (server) return;

  dashboardPassword = getDashboardPassword();
  const configuredPort = Number(process.env.DASHBOARD_PORT || 3001);
  if (!Number.isInteger(configuredPort) || configuredPort < 1 || configuredPort > 65535) {
    throw new Error("DASHBOARD_PORT deve ser uma porta válida entre 1 e 65535.");
  }
  dashboardPort = configuredPort;

  const app = createDashboardApp({ password: dashboardPassword });
  await new Promise((resolve, reject) => {
    const newServer = app.listen(configuredPort, "0.0.0.0");
    const onError = (error) => {
      newServer.removeListener("listening", onListening);
      reject(error);
    };
    const onListening = () => {
      newServer.removeListener("error", onError);
      newServer.on("error", (error) => errorLog(`[Painel] Erro no servidor: ${error.message}`));
      server = newServer;
      resolve();
    };
    newServer.once("error", onError);
    newServer.once("listening", onListening);
  });

  logDashboardAccess();
}
