import { randomBytes } from "node:crypto";
import { prepareWAMessageMedia } from "baileys";
import { PREFIX } from "../../config.js";
import { DangerError, WarningError } from "../../errors/index.js";
import { getTsaSticker } from "../../utils/database.js";
import { isBotOwnerMessage } from "../../utils/isBotOwnerMessage.js";

const MAX = 100;
const GATILHO = "⛓️";
const QTD_REACAO = 20;
const TIPO_PADRAO = 2;
const emCurso = new Set();

const FIGURINHA = {
  url: "https://mmg.whatsapp.net/v/t62.15575-24/914418802_998776306001430_6861763622615627779_n.enc?ccb=11-4&oh=01_Q5Aa6AGUK9fRcG3CtBG_FTfVDGk-sp57A8_C35_nPqvyg3tGTg&oe=6B268895&_nc_sid=5e03e0&mms3=true",
  fileSha256: Buffer.from("l8qenAIPd+CWzPtGGdCaqyrTmzRRUM7xjxxSM96/EYE=", "base64"),
  fileEncSha256: Buffer.from("nSjnSv8U+3uEmDgJJBMqDgA8k+O6DptnIrvRIHkOdoM=", "base64"),
  mediaKey: Buffer.from("nWG+qHli3scYN31FAJAgejf6w2oNHy1jWhlVZIv17B0=", "base64"),
  mimetype: "image/webp",
  height: 512,
  width: 512,
  directPath: "/v/t62.15575-24/914418802_998776306001430_6861763622615627779_n.enc?ccb=11-4&oh=01_Q5Aa6AGUK9fRcG3CtBG_FTfVDGk-sp57A8_C35_nPqvyg3tGTg&oe=6B268895&_nc_sid=5e03e0",
  fileLength: 48734,
  mediaKeyTimestamp: 1794962736,
  isAnimated: false,
  contextInfo: {},
  isAvatar: false,
  isAiSticker: false,
  isLottie: false,
};

const TIPOS_DIRETOS = [
  "extendedTextMessage", "imageMessage", "videoMessage", "audioMessage",
  "documentMessage", "stickerMessage", "contactMessage", "locationMessage",
];

const WRAPPERS = [
  "ephemeralMessage", "viewOnceMessage", "viewOnceMessageV2",
  "viewOnceMessageV2Extension", "documentWithCaptionMessage",
];

const norm = (jid) => String(jid || "").replace(/:\d+(?=@)/, "").trim();
const log = (...a) => console.log("[tsa]", ...a);

/* remove wrappers e variation selectors */
function desembrulhar(message) {
  let m = message;
  for (let i = 0; i < 6 && m; i++) {
    const interna =
      m.ephemeralMessage?.message ??
      m.viewOnceMessage?.message ??
      m.viewOnceMessageV2?.message ??
      m.viewOnceMessageV2Extension?.message ??
      m.documentWithCaptionMessage?.message;
    if (!interna) break;
    m = interna;
  }
  return m;
}

const limparEmoji = (t) => String(t || "").replace(/\uFE0F/g, "").trim();
const GATILHOS = ["⛓️", "🦇"];

export function isTsaTrigger(text) {
  const emoji = limparEmoji(text);
  return GATILHOS.some((gatilho) => limparEmoji(gatilho) === emoji);
}

const acharContexto = (message) => {
  if (!message || typeof message !== "object") return null;

  for (const tipo of TIPOS_DIRETOS) {
    const ctx = message[tipo]?.contextInfo;
    if (ctx?.stanzaId) return ctx;
  }

  for (const wrapper of WRAPPERS) {
    const interna = message[wrapper]?.message;
    if (!interna) continue;
    const ctx = acharContexto(interna);
    if (ctx) return ctx;
  }

  for (const valor of Object.values(message)) {
    if (valor && typeof valor === "object" && valor.contextInfo?.stanzaId) {
      return valor.contextInfo;
    }
  }

  return null;
};

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

const aguardarAck = (socket, id, tempo = 8000) => {
  const ws = socket?.ws;

  if (!ws || typeof ws.on !== "function") {
    return { promessa: Promise.resolve({ status: "NO_WS" }), cancelar: () => {} };
  }

  let finalizar;
  let encerrado = false;
  let timer;

  const limpar = () => {
    clearTimeout(timer);
    if (typeof ws.off === "function") ws.off("frame", receber);
    else if (typeof ws.removeListener === "function") ws.removeListener("frame", receber);
  };

  const concluir = (resultado) => {
    if (encerrado) return;
    encerrado = true;
    limpar();
    finalizar(resultado);
  };

  function receber(frame) {
    if (!frame || frame?.attrs?.id !== id) return;
    const erro = Boolean(frame?.attrs?.error) || frame.tag === "error";
    concluir({ status: erro ? "ERROR" : "ACK_RECEIVED", attrs: frame.attrs || {} });
  }

  const promessa = new Promise((resolve) => {
    finalizar = resolve;
    timer = setTimeout(() => concluir({ status: "TIMEOUT" }), tempo);
    ws.on("frame", receber);
  });

  return { promessa, cancelar: () => concluir({ status: "CANCELLED" }) };
};

const CAMINHOS_PROTO = [
  "baileys/WAProto/index.js",
  "baileys/lib/WAProto/index.js",
  "baileys",
];

const carregar = async () => {
  let proto = null;

  for (const caminho of CAMINHOS_PROTO) {
    const mod = await import(caminho).catch(() => null);
    const root = mod?.default ?? mod;
    proto = mod?.proto ?? root?.proto ?? null;
    if (proto?.Message) break;
    proto = null;
  }

  if (!proto?.Message) throw new Error("WAProto não encontrado nesta instalação");

  const tipo = proto?.MessageAssociation?.AssociationType?.STICKER_ANNOTATION;
  if (tipo === undefined) log("STICKER_ANNOTATION ausente, usando", TIPO_PADRAO);

  return { proto, tipo: tipo ?? TIPO_PADRAO };
};

const novoId = () => `3EB0${randomBytes(9).toString("hex").toUpperCase()}`;

async function enviarAnotacoes(
  socket,
  jid,
  chave,
  proto,
  tipo,
  quantidade,
  figurinha = FIGURINHA,
) {
  let ok = 0;
  let semAck = 0;

  for (let i = 0; i < quantidade; i += 1) {
    const conteudo = proto.Message.fromObject({
      messageContextInfo: {
        messageSecret: randomBytes(32),
        messageAssociation: { associationType: tipo, parentMessageKey: chave },
      },
      associatedChildMessage: {
        message: { stickerMessage: { ...figurinha, stickerSentTs: Date.now() } },
      },
    });

    const id = novoId();
    const ack = aguardarAck(socket, id);

    try {
      await socket.relayMessage(jid, conteudo, {
        messageId: id,
        additionalAttributes: { type: "text" },
      });
    } catch (erro) {
      ack.cancelar();
      throw new DangerError(`Envio recusado: ${erro?.message || "erro"}`);
    }

    const resultado = await ack.promessa;

    if (resultado.status === "ERROR") {
      throw new DangerError(`WhatsApp recusou: ${JSON.stringify(resultado.attrs || {})}`);
    }

    if (resultado.status === "ACK_RECEIVED") ok += 1;
    else semAck += 1;

    if (i < quantidade - 1) await esperar(250);
  }

  return { ok, semAck };
}

async function carregarFigurinha(socket) {
  const stickerBase64 = getTsaSticker();
  if (!stickerBase64) return FIGURINHA;

  const prepared = await prepareWAMessageMedia(
    { sticker: Buffer.from(stickerBase64, "base64") },
    { upload: socket.waUploadToServer },
  );
  const stickerMessage = prepared?.stickerMessage;

  if (!stickerMessage?.directPath || !stickerMessage?.mediaKey) {
    throw new DangerError("Não foi possível preparar a figurinha configurada.");
  }

  return stickerMessage;
}

/* gatilho por reação — silencioso, chamado pelo middleware */
export async function tratarReacao({ socket, remoteJid, webMessage, isGroup }) {
  const bruto = desembrulhar(webMessage?.message);
  const reacao = bruto?.reactionMessage;

  if (!reacao) return false;
  if (!isTsaTrigger(reacao.text)) return false;

  const alvo = reacao.key;
  const jid = remoteJid || alvo?.remoteJid || webMessage?.key?.remoteJid;

  if (
    !(await isBotOwnerMessage({
      socket,
      webMessage,
      remoteJid: jid,
      isGroup,
    }))
  ) {
    return false;
  }

  if (!alvo?.id || !jid) {
    log("reação sem alvo identificável");
    return false;
  }

  if (emCurso.has(alvo.id)) {
    log("já em curso para", alvo.id);
    return false;
  }

  emCurso.add(alvo.id);
  log("gatilho", alvo.id, "chat", jid);

  try {
    const { proto, tipo } = await carregar();
    const participante = norm(alvo.participant || (isGroup ? "" : jid));

    const chave = {
      remoteJid: jid,
      id: alvo.id,
      fromMe: !!alvo.fromMe,
      ...(isGroup && participante ? { participant: participante } : {}),
    };

    const figurinha = await carregarFigurinha(socket);
    const { ok, semAck } = await enviarAnotacoes(
      socket,
      jid,
      chave,
      proto,
      tipo,
      QTD_REACAO,
      figurinha,
    );
    log(`enviadas ${ok}, sem ack ${semAck}`);
    return true;
  } catch (e) {
    log("falhou:", e?.message);
    return false;
  } finally {
    emCurso.delete(alvo.id);
  }
}

export default {
  name: "Tsa",
  description: "Reage à mensagem marcada com figurinha, N vezes. Reagir com ⛓️ (ou 🦇) dispara 20.",
  commands: ["tsa", "react"],
  usage: `${PREFIX}tsa 10 — ou reaja com ${GATILHO} à mensagem`,

  handle: async ({
    socket, remoteJid, webMessage, args, isGroup, isReply,
    deleteMessage, sendReply, sendSuccessReact, userLid,
  }) => {
    if (
      !(await isBotOwnerMessage({
        socket,
        webMessage,
        userLid,
        remoteJid,
        isGroup,
      }))
    ) {
      throw new WarningError("Apenas o dono do bot pode usar este comando.");
    }

    const bruto = args.find((a) => /^\d+$/.test(a));
    const quantidade = Number(bruto || 1);

    if (!Number.isSafeInteger(quantidade) || quantidade < 1 || quantidade > MAX) {
      throw new WarningError(`Informe uma quantidade de 1 a ${MAX}.\n\nEx: ${PREFIX}tsa 50`);
    }

    if (!isReply) throw new WarningError("Marque a mensagem de um participante primeiro.");

    const { proto, tipo } = await carregar();

    const ctx = acharContexto(webMessage?.message);
    if (!ctx?.stanzaId) throw new WarningError("Não encontrei a mensagem marcada.");

    const participante = norm(ctx.participant || ctx.participantAlt || (isGroup ? "" : remoteJid));
    if (isGroup && !participante) throw new WarningError("Não consegui identificar o autor da mensagem.");

    const meus = [socket.user?.id, socket.user?.lid].filter(Boolean).map(norm);
    if (participante && meus.includes(participante)) {
      throw new WarningError("Marque a mensagem de outra pessoa, não do bot.");
    }

    const chave = {
      remoteJid,
      id: ctx.stanzaId,
      fromMe: false,
      ...(isGroup && participante ? { participant: participante } : {}),
    };

    const apagarComando = async () => {
      if (typeof deleteMessage === "function") {
        await deleteMessage(webMessage.key).catch(() => {});
        return;
      }
      await socket.sendMessage(remoteJid, { delete: webMessage.key }).catch(() => {});
    };

    try {
      await socket.sendMessage(remoteJid, { react: { text: "⏳", key: webMessage.key } }).catch(() => {});
      const { ok, semAck } = await enviarAnotacoes(socket, remoteJid, chave, proto, tipo, quantidade);

      if (semAck > 0) throw new WarningError(`Enviadas ${ok}/${quantidade}. ${semAck} sem confirmação do servidor.`);

      await sendSuccessReact();
      await sendReply(`${ok} reação(ões) enviada(s).`);
    } finally {
      await apagarComando();
    }
  },
};