import { PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";

const SEG = { s: 1, m: 60, h: 3600, d: 86400 };
const ALIAS = { "24": 86400, "7": 604800, "90": 7776000 };
const MAX_SEGUNDOS = 7776000;
const PADRAO_SEGUNDOS = 10;

function parseTempo(token) {
  if (!token) return null;
  const t = String(token).toLowerCase();
  if (ALIAS[t]) return ALIAS[t];
  const m = /^(\d{1,4})([smhd])$/.exec(t);
  if (m) return Number(m[1]) * SEG[m[2]];
  if (/^\d{1,4}$/.test(t)) return Number(t); // número solto = segundos
  return null;
}

function agendarApagar(socket, remoteJid, key, ms) {
  if (!key?.id) return;
  const t = setTimeout(() => {
    socket
      .sendMessage(remoteJid, {
        delete: { remoteJid, fromMe: true, id: key.id },
      })
      .catch(() => {});
  }, ms);
  t.unref?.();
}

export default {
  name: "mensagem-efemera",
  description: "Mensagem que o próprio WhatsApp apaga sozinho (padrão 10s).",
  commands: ["mensagem-efemera", "msg-efemera", "msg-sumir"],
  usage: `${PREFIX}msg-efemera [5s|30s|5m|24h] <mensagem> — use -a para forçar apagamento garantido`,
  handle: async ({ args, replyText, socket, remoteJid, webMessage }) => {
    const lista = args ?? [];

    let forcarRevoke = false;
    let i = 0;
    if (["-a", "--apagar", "apagar"].includes(String(lista[0] || "").toLowerCase())) {
      forcarRevoke = true;
      i = 1;
    }

    const primeiro = lista[i];
    const lido = parseTempo(primeiro);
    const segundos = Math.min(Math.max(lido ?? PADRAO_SEGUNDOS, 1), MAX_SEGUNDOS);

    const message =
      (lido ? lista.slice(i + 1) : lista.slice(i)).join(" ").trim() ||
      replyText?.trim();

    if (!message) {
      throw new InvalidParameterError(
        `Informe a mensagem. Exemplo: ${PREFIX}msg-efemera 10s Esta mensagem vai sumir em 10s.`,
      );
    }

    const conteudo = { text: message };
    if (!forcarRevoke) conteudo.ephemeralExpiration = segundos;

    const enviada = await socket.sendMessage(remoteJid, conteudo);

    if (forcarRevoke || segundos <= 60) {
      agendarApagar(socket, remoteJid, enviada?.key, segundos * 1000);
    }

    // limpa o comando do usuário junto (precisa do bot como admin no grupo)
    if (webMessage?.key?.id) {
      const t = setTimeout(() => {
        socket
          .sendMessage(remoteJid, {
            delete: {
              remoteJid,
              fromMe: false,
              id: webMessage.key.id,
              participant: webMessage.key.participant,
            },
          })
          .catch(() => {});
      }, 1200);
      t.unref?.();
    }
  },
};