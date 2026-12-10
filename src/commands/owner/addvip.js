import fs from "fs";
import { PREFIX } from "../../config.js";

const VIP_FILE = "./assets/vip.json";

function readVip() {
  try {
    if (!fs.existsSync(VIP_FILE)) return [];
    const raw = fs.readFileSync(VIP_FILE, "utf8").trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveVip(vip) {
  fs.writeFileSync(VIP_FILE, JSON.stringify(vip, null, 2));
}

function getContextInfo(webMessage) {
  return (
    webMessage?.message?.extendedTextMessage?.contextInfo ||
    webMessage?.message?.imageMessage?.contextInfo ||
    webMessage?.message?.videoMessage?.contextInfo ||
    webMessage?.message?.documentMessage?.contextInfo ||
    webMessage?.message?.buttonsResponseMessage?.contextInfo ||
    webMessage?.message?.templateButtonReplyMessage?.contextInfo ||
    webMessage?.message?.listResponseMessage?.contextInfo ||
    null
  );
}

function extractTargetJid({ args, webMessage }) {
  const ctx = getContextInfo(webMessage);

  const mentioned = ctx?.mentionedJid?.[0];
  if (mentioned) return mentioned;

  const repliedParticipant = ctx?.participant;
  if (repliedParticipant && repliedParticipant.includes("@")) {
    return repliedParticipant;
  }

  const firstArg = args?.[0] ?? "";
  if (!firstArg) return null;

  const digits = firstArg.replace(/\D/g, "");
  if (!digits) return null;

  if (firstArg.startsWith("@")) return `${digits}@s.whatsapp.net`;
  if (firstArg.includes("@")) return firstArg;

  if (digits.length >= 8) return `${digits}@s.whatsapp.net`;

  return null;
}

function extractDays(args) {
  const numericArgs = (args || []).filter((a) => /^\d+$/.test(a));
  if (!numericArgs.length) return null;
  return Number(numericArgs[numericArgs.length - 1]);
}

export default {
  name: "addvip",
  description: "Adiciona um usuário ao sistema VIP.",
  commands: ["addvip"],
  usage: `${PREFIX}addvip @usuario 30`,

  handle: async ({ args, sendReply, webMessage }) => {
    try {
      const targetJid = extractTargetJid({ args, webMessage });
      const dias = extractDays(args);

      if (!targetJid || dias === null || Number.isNaN(dias)) {
        return sendReply(`𖤐 Formato do VIP:

${PREFIX}addvip @usuario 30
${PREFIX}addvip 5511999999999 30
${PREFIX}addvip (respondendo à mensagem) 30

Use 0 dias para acesso permanente.`);
      }

      const vip = readVip();

      const existing = vip.find((v) => v.id === targetJid);

      if (existing) {
        if (existing.infinito) {
          return sendReply(
            `⛓ @${targetJid.split("@")[0]} já tem acesso VIP permanente.`,
          );
        }

        if (dias === 0) {
          existing.dias = 0;
          existing.infinito = true;
        } else {
          existing.dias += dias;
        }

        saveVip(vip);

        return sendReply(
          `𖤐 @${targetJid.split("@")[0]} teve o acesso VIP atualizado.\n\nStatus: ${existing.infinito ? "permanente" : "ativo"}\nDias: ${existing.infinito ? "∞" : existing.dias}`,
        );
      }

      vip.push({
        id: targetJid,
        dias,
        infinito: dias === 0,
      });

      saveVip(vip);

      return sendReply(
        `𖤐 @${targetJid.split("@")[0]} agora tem acesso VIP.\n\nStatus: ${dias === 0 ? "permanente" : "ativo"}\nDias: ${dias === 0 ? "∞" : dias}`,
      );
    } catch (err) {
      console.error(err);
      return sendReply("⚙ Não foi possível atualizar o acesso VIP.");
    }
  },
};