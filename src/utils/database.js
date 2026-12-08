import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { OWNER_LID, PREFIX, TOKITO_API_TOKEN } from "../config.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.join(__dirname, "../../database.json");
let botOwnersCache = null;

const defaultDatabase = () => ({
    users: {},
    groups: {},
    whatsappNames: {},
    autoresponder: [],
    settings: {
        prefix: PREFIX,
        menuType: "buttons",
        menuCarousel: false,
        menuViewOnce: true,
        youtubeSearchCarousel: false,
        seloType: 1,
    },
});

if (!fs.existsSync(dbPath)) {
    fs.writeFileSync(dbPath, JSON.stringify(defaultDatabase(), null, 2));
}

const readDB = () => {
    try {
        const data = JSON.parse(fs.readFileSync(dbPath, "utf8"));
        data.users??= {};
        data.groups??= {};
        data.whatsappNames??= {};
        data.autoresponder??= [];
        data.settings??= {};
        data.settings.prefix??= PREFIX;
        data.settings.menuType??= "buttons";
        data.settings.menuCarousel??= false;
        data.settings.menuViewOnce??= true;
        data.settings.youtubeSearchCarousel??= false;
        data.settings.seloType = data.settings.seloType === 2 ? 2 : 1;
        return data;
    } catch (error) {
        console.error("Erro ao ler database.json:", error);
        return defaultDatabase();
    }
};

const writeDB = (data) => {
    fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));
};

export function setWhatsAppNames(identifiers, name) {
    const normalizedName = String(name || "").trim();
    const normalizedIdentifiers = [...new Set(
        (Array.isArray(identifiers) ? identifiers : [])
            .filter((jid) => typeof jid === "string")
            .map((jid) => jid.replace(/:\d+(?=@)/g, "").trim())
            .filter(Boolean),
    )];
    if (!normalizedName || !normalizedIdentifiers.length) return;

    const db = readDB();
    let changed = false;
    for (const jid of normalizedIdentifiers) {
        if (db.whatsappNames[jid] !== normalizedName) {
            db.whatsappNames[jid] = normalizedName;
            changed = true;
        }
    }

    const nameEntries = Object.entries(db.whatsappNames);
    if (nameEntries.length > 10_000) {
        for (const [jid] of nameEntries.slice(0, nameEntries.length - 10_000)) {
            delete db.whatsappNames[jid];
            changed = true;
        }
    }

    if (changed) writeDB(db);
}

export function getWhatsAppName(identifiers) {
    const db = readDB();
    for (const jid of identifiers || []) {
        if (typeof jid !== "string") continue;
        const normalizedJid = jid.replace(/:\d+(?=@)/g, "").trim();
        const name = db.whatsappNames[normalizedJid];
        if (typeof name === "string" && name.trim()) return name.trim();
    }
    return "";
}

function normalizeOwnerJid(identifier) {
    return typeof identifier === "string"
        ? identifier.replace(/:\d+(?=@)/g, "").trim()
        : "";
}

function isOwnerJid(identifier) {
    return /^\d+@(lid|s\.whatsapp\.net)$/i.test(identifier);
}

export function getBotOwners() {
    if (botOwnersCache) return [...botOwnersCache];

    const storedOwners = readDB().settings?.botOwners;
    const owners = Array.isArray(storedOwners) ? storedOwners : [];
    botOwnersCache = [...new Set(
        [OWNER_LID, ...owners]
            .map(normalizeOwnerJid)
            .filter((jid) => isOwnerJid(jid)),
    )];
    return [...botOwnersCache];
}

export function addBotOwner(identifiers) {
    if (!Array.isArray(identifiers)) return false;

    const newOwners = [...new Set(
        identifiers
            .map(normalizeOwnerJid)
            .filter((jid) => isOwnerJid(jid) && jid !== normalizeOwnerJid(OWNER_LID)),
    )];
    if (!newOwners.length) return false;

    const db = readDB();
    const existingOwners = Array.isArray(db.settings.botOwners)
        ? db.settings.botOwners.map(normalizeOwnerJid).filter(isOwnerJid)
        : [];
    if (!newOwners.some((jid) => !existingOwners.includes(jid))) return false;
    const combinedOwners = [...new Set([...existingOwners, ...newOwners])];

    db.settings.botOwners = combinedOwners;
    writeDB(db);
    botOwnersCache = null;
    return true;
}

export function removeBotOwner(identifiers) {
    if (!Array.isArray(identifiers)) return false;

    const removedOwners = new Set(
        identifiers
            .map(normalizeOwnerJid)
            .filter((jid) => isOwnerJid(jid) && jid !== normalizeOwnerJid(OWNER_LID)),
    );
    const db = readDB();
    const existingOwners = Array.isArray(db.settings.botOwners)
        ? db.settings.botOwners.map(normalizeOwnerJid).filter(isOwnerJid)
        : [];
    const remainingOwners = existingOwners.filter((jid) => !removedOwners.has(jid));
    if (remainingOwners.length === existingOwners.length) return false;

    if (remainingOwners.length) {
        db.settings.botOwners = remainingOwners;
    } else {
        delete db.settings.botOwners;
    }
    writeDB(db);
    botOwnersCache = null;
    return true;
}

// USERS, AUTO-RESPONDER, ETC... (mantive igual)
export function getUser(jid) {
    const db = readDB();
    if (!db.users[jid]) {
        db.users[jid] = { xp: 0, level: 1, banned: false };
        writeDB(db);
    }
    return db.users[jid];
}
export function addXP(jid, amount) { const db = readDB(); if (!db.users[jid]) db.users[jid] = { xp: 0, level: 1, banned: false }; db.users[jid].xp += amount; writeDB(db); }
export function isBanned(jid) { const db = readDB(); return db.users[jid]?.banned || false; }
export function addAutoResponderItem(k, r) { const db = readDB(); db.autoresponder.push({ keyword: k.toLowerCase(), response: r }); writeDB(db); }
export function getAutoResponderItems() { return readDB().autoresponder; }
export function listAutoResponderItems() { return getAutoResponderItems().map((i, idx) => ({ key: idx + 1, match: i.keyword, answer: i.response })); }

function getGroup(jid) {
    const db = readDB();
    if (!db.groups[jid]) {
        db.groups[jid] = {
            active: false,
            ownerOnlyOn: false,
            prefix: PREFIX, // <- AGORA JÁ NASCE COM PREFIX
            antiAudio: false, antiSticker: false, antiLink: false,
            autoResponder: false, autoSticker: false, autoAudioSticker: false, ownerReplyAudio: false,
            exit: false, welcome: false, onlyAdmins: false, muted: [],
            rpg: false, sus: false, joinRequestNotification: false,
        };
        writeDB(db);
    }
    let changed = false;
    if (!Array.isArray(db.groups[jid].muted)) { db.groups[jid].muted = []; changed = true; }
    if (typeof db.groups[jid].rpg !== "boolean") { db.groups[jid].rpg = false; changed = true; }
    if (typeof db.groups[jid].sus !== "boolean") { db.groups[jid].sus = false; changed = true; }
    if (typeof db.groups[jid].joinRequestNotification !== "boolean") {
        db.groups[jid].joinRequestNotification = false;
        changed = true;
    }
    if (typeof db.groups[jid].prefix!== "string" ||!db.groups[jid].prefix) {
        db.groups[jid].prefix = db.settings?.prefix || PREFIX;
        changed = true;
    }
    if (changed) writeDB(db);
    return db.groups[jid];
}

export function isActiveGroupRestriction(jid, type) { return getGroup(jid)[type] || false; }
export function updateIsActiveGroupRestriction(jid, type, value) { getGroup(jid); const db = readDB(); db.groups[jid][type] = value; writeDB(db); }
export const activateAntiLinkGroup = (jid) => updateIsActiveGroupRestriction(jid, "antiLink", true);
export const deactivateAntiLinkGroup = (jid) => updateIsActiveGroupRestriction(jid, "antiLink", false);
export const isActiveAntiLinkGroup = (jid) => isActiveGroupRestriction(jid, "antiLink");
export const activateAntiAudioGroup = (jid) => updateIsActiveGroupRestriction(jid, "antiAudio", true);
export const deactivateAntiAudioGroup = (jid) => updateIsActiveGroupRestriction(jid, "antiAudio", false);
export const isActiveAntiAudioGroup = (jid) => isActiveGroupRestriction(jid, "antiAudio");
export const activateAntiStickerGroup = (jid) => updateIsActiveGroupRestriction(jid, "antiSticker", true);
export const deactivateAntiStickerGroup = (jid) => updateIsActiveGroupRestriction(jid, "antiSticker", false);
export const isActiveAntiStickerGroup = (jid) => isActiveGroupRestriction(jid, "antiSticker");
export const activateAutoResponderGroup = (jid) => updateIsActiveGroupRestriction(jid, "autoResponder", true);
export const deactivateAutoResponderGroup = (jid) => updateIsActiveGroupRestriction(jid, "autoResponder", false);
export const isActiveAutoResponderGroup = (jid) => isActiveGroupRestriction(jid, "autoResponder");
export const activateAutoStickerGroup = (jid) => updateIsActiveGroupRestriction(jid, "autoSticker", true);
export const deactivateAutoStickerGroup = (jid) => updateIsActiveGroupRestriction(jid, "autoSticker", false);
export const isActiveAutoStickerGroup = (jid) => isActiveGroupRestriction(jid, "autoSticker");
export const activateAutoAudioStickerGroup = (jid) => updateIsActiveGroupRestriction(jid, "autoAudioSticker", true);
export const deactivateAutoAudioStickerGroup = (jid) => updateIsActiveGroupRestriction(jid, "autoAudioSticker", false);
export const isActiveAutoAudioStickerGroup = (jid) => isActiveGroupRestriction(jid, "autoAudioSticker");
export const activateOwnerReplyAudio = (jid) => updateIsActiveGroupRestriction(jid, "ownerReplyAudio", true);
export const deactivateOwnerReplyAudio = (jid) => updateIsActiveGroupRestriction(jid, "ownerReplyAudio", false);
export const isActiveOwnerReplyAudio = (jid) => isActiveGroupRestriction(jid, "ownerReplyAudio");
export const activateExitGroup = (jid) => updateIsActiveGroupRestriction(jid, "exit", true);
export const deactivateExitGroup = (jid) => updateIsActiveGroupRestriction(jid, "exit", false);
export const isActiveExitGroup = (jid) => isActiveGroupRestriction(jid, "exit");
export function activateGroup(jid) { updateIsActiveGroupRestriction(jid, "active", true); }
export function deactivateGroup(jid) { updateIsActiveGroupRestriction(jid, "active", false); }
export function setGroupOwnerOnlyOn(jid, value) {
    updateIsActiveGroupRestriction(jid, "ownerOnlyOn", value);
}
export function isGroupOwnerOnlyOn(jid) {
    return isActiveGroupRestriction(jid, "ownerOnlyOn");
}
export const activateOnlyAdmins = (jid) => updateIsActiveGroupRestriction(jid, "onlyAdmins", true);
export const deactivateOnlyAdmins = (jid) => updateIsActiveGroupRestriction(jid, "onlyAdmins", false);
export const isActiveOnlyAdmins = (jid) => isActiveGroupRestriction(jid, "onlyAdmins");
export const activateWelcomeGroup = (jid) => updateIsActiveGroupRestriction(jid, "welcome", true);
export const deactivateWelcomeGroup = (jid) => updateIsActiveGroupRestriction(jid, "welcome", false);
export const isActiveWelcomeGroup = (jid) => isActiveGroupRestriction(jid, "welcome");
export const activateJoinRequestNotification = (jid) =>
    updateIsActiveGroupRestriction(jid, "joinRequestNotification", true);
export const deactivateJoinRequestNotification = (jid) =>
    updateIsActiveGroupRestriction(jid, "joinRequestNotification", false);
export const isActiveJoinRequestNotification = (jid) =>
    isActiveGroupRestriction(jid, "joinRequestNotification");

// ========================================
// PREFIXO POR GRUPO - CORRIGIDO
// ========================================
export function getPrefix(groupJid) {
    const db = readDB();
    if (!groupJid ||!groupJid.endsWith("@g.us")) {
        return db.settings?.prefix || PREFIX;
    }
    if (!db.groups[groupJid]) {
        db.groups[groupJid] = {
            active: false, prefix: PREFIX, antiAudio: false, antiSticker: false, antiLink: false,
            ownerOnlyOn: false,
            autoResponder: false, autoSticker: false, autoAudioSticker: false, exit: false, welcome: false, onlyAdmins: false, muted: []
        };
        writeDB(db);
    }
    if (!db.groups[groupJid].prefix) {
        db.groups[groupJid].prefix = db.settings?.prefix || PREFIX;
        writeDB(db);
    }
    return db.groups[groupJid].prefix;
}

export function setPrefix(groupJid, newPrefix) {
    const db = readDB();
    if (!groupJid ||!groupJid.endsWith("@g.us")) return false;
    if (!newPrefix || typeof newPrefix!== "string") return false;
    newPrefix = newPrefix.trim();
    if (!newPrefix || newPrefix.length > 3 || newPrefix.includes("@g.us")) return false;

    if (!db.groups[groupJid]) {
        db.groups[groupJid] = {
            active: false, prefix: PREFIX, antiAudio: false, antiSticker: false, antiLink: false,
            autoAudioSticker: false,
            autoResponder: false, autoSticker: false, exit: false, welcome: false, onlyAdmins: false, muted: []
        };
    }
    db.groups[groupJid].prefix = newPrefix;
    writeDB(db);
    return true;
}

export function getMenuSettings() {
    const settings = readDB().settings;
    return {
        type: settings.menuType === "list" ? "list" : "buttons",
        carousel: settings.menuCarousel === true,
        viewOnce: settings.menuViewOnce !== false,
    };
}

export function getSeloType() {
    return readDB().settings.seloType;
}

export function setSeloType(type) {
    if (type !== 1 && type !== 2) return false;
    const db = readDB();
    db.settings.seloType = type;
    writeDB(db);
    return true;
}

export function getTsaSticker() {
    const sticker = readDB().settings?.tsaSticker;
    return typeof sticker === "string" && sticker ? sticker : null;
}

export function setTsaSticker(sticker) {
    if (typeof sticker !== "string" || !sticker) {
        throw new TypeError("A figurinha do TSA deve ser uma string Base64 válida.");
    }

    const db = readDB();
    db.settings.tsaSticker = sticker;
    writeDB(db);
}

export function setMenuType(type) {
    if (type !== "buttons" && type !== "list") {
        throw new TypeError("O tipo do menu deve ser 'buttons' ou 'list'.");
    }

    const db = readDB();
    db.settings.menuType = type;
    writeDB(db);
}

export function setMenuCarousel(enabled) {
    if (typeof enabled !== "boolean") {
        throw new TypeError("O estado do carrossel deve ser booleano.");
    }

    const db = readDB();
    db.settings.menuCarousel = enabled;
    writeDB(db);
}

export function setMenuViewOnce(enabled) {
    if (typeof enabled !== "boolean") {
        throw new TypeError("O estado de visualização única do menu deve ser booleano.");
    }

    const db = readDB();
    db.settings.menuViewOnce = enabled;
    writeDB(db);
}

export function getYoutubeSearchCarousel() {
    return readDB().settings.youtubeSearchCarousel === true;
}

export function setYoutubeSearchCarousel(enabled) {
    if (typeof enabled !== "boolean") {
        throw new TypeError("O estado do carrossel da busca do YouTube deve ser booleano.");
    }

    const db = readDB();
    db.settings.youtubeSearchCarousel = enabled;
    writeDB(db);
}

export function getSpiderApiToken() { return readDB().settings?.tokitoApiToken || TOKITO_API_TOKEN; }
export function setSpiderApiToken(t) { const db = readDB(); db.settings??= {}; db.settings.tokitoApiToken = t; writeDB(db); }
export function checkIfMemberIsMuted(g, m) { return (getGroup(g).muted || []).includes(m); }
export function muteMember(g, m) { const db = readDB(); const group = getGroup(g); if (!group.muted.includes(m)) { group.muted.push(m); db.groups[g] = group; writeDB(db); } }
export function unmuteMember(g, m) { const db = readDB(); const group = getGroup(g); group.muted = group.muted.filter(id => id!== m); db.groups[g] = group; writeDB(db); }
export function readGroupRestrictions(jid) { const g = getGroup(jid); return { active: g.active?? true, ownerOnlyOn: g.ownerOnlyOn?? false, antiAudio: g.antiAudio?? false, antiSticker: g.antiSticker?? false, antiLink: g.antiLink?? false, autoResponder: g.autoResponder?? false, autoSticker: g.autoSticker?? false, autoAudioSticker: g.autoAudioSticker?? false, exit: g.exit?? false, welcome: g.welcome?? false, onlyAdmins: g.onlyAdmins?? false, muted: g.muted?? [] }; }
export function readRestrictedMessageTypes(jid) { const g = getGroup(jid); const r = []; if (g.antiAudio) r.push("audio"); if (g.antiSticker) r.push("sticker"); if (g.antiLink) r.push("link"); if (g.onlyAdmins) r.push("text"); return r; }
export function isActiveGroup(jid) { return getGroup(jid).active?? true; }
export function setActiveGroup(jid, v) { updateIsActiveGroupRestriction(jid, "active", v); }
export const isActiveRpgGroup = (jid) => isActiveGroupRestriction(jid, "rpg");
export const setRpgGroup = (jid, value) => updateIsActiveGroupRestriction(jid, "rpg", value);
export const isActiveSusGroup = (jid) => isActiveGroupRestriction(jid, "sus");
export const setSusGroup = (jid, value) => updateIsActiveGroupRestriction(jid, "sus", value);
export function getAutoResponderResponse(msg) { const db = readDB(); const low = msg.toLowerCase(); const item = db.autoresponder.find(i => low.includes(i.keyword)); return item? item.response : null; }