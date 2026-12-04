import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { prepareWAMessageMedia } from "baileys";
import sharp from "sharp";
import { PREFIX } from "../../../config.js";
import { DangerError, InvalidParameterError } from "../../../errors/index.js";
import { createAudioStickerMessage } from "../../../services/audio-sticker.js";
import { installAudioStickerPatch } from "../../../utils/audioStickerPatch.js";

installAudioStickerPatch();

const exec = promisify(execFile);
// maxBuffer alto: áudio de 5 min faz o ffmpeg cuspir muito stderr e estourava o padrão de 1 MB
const run = (cmd, args) => exec(cmd, args, { maxBuffer: 32 * 1024 * 1024 });

const TMP = path.join(process.cwd(), "database", "tmp");

const MAX_STICKER_BYTES = 900 * 1024;
const MAX_AUDIO_SECONDS = 300; // 5 minutos
const MIN_AUDIO_SECONDS = 1;
const AUDIO_BITRATE = "24k";
const CACHE_TTL_MS = 30 * 60 * 1000;

const QUOTE_WRAPPERS = [
  "ephemeralMessage",
  "viewOnceMessage",
  "viewOnceMessageV2",
  "viewOnceMessageV2Extension",
  "documentWithCaptionMessage",
];

function unwrapMessage(message) {
  let current = message;
  for (let i = 0; i < QUOTE_WRAPPERS.length && current; i += 1) {
    const wrapper = QUOTE_WRAPPERS.find((key) => current[key]?.message);
    if (!wrapper) break;
    current = current[wrapper].message;
  }
  return current;
}

export function getQuoted(webMessage) {
  const m = unwrapMessage(webMessage?.message);
  const ctx =
    m?.extendedTextMessage?.contextInfo ||
    m?.imageMessage?.contextInfo ||
    m?.videoMessage?.contextInfo ||
    m?.audioMessage?.contextInfo ||
    m?.stickerMessage?.contextInfo ||
    m?.documentMessage?.contextInfo;
  return unwrapMessage(ctx?.quotedMessage) || null;
}

function withQuotedMedia(webMessage, quoted) {
  return {
    ...webMessage,
    message: {
      extendedTextMessage: {
        contextInfo: { quotedMessage: quoted },
      },
    },
  };
}

// ":" e "@" do JID são inválidos em nome de arquivo no Windows
function cacheId(userLid) {
  return String(userLid || "anon").replace(/[^a-zA-Z0-9._-]/g, "_");
}

function waveformFalsa(segundos) {
  const len = Math.min(Math.max(Math.ceil(segundos) * 20, 60), 4000);
  const buf = Buffer.alloc(len);
  for (let i = 0; i < len; i += 1) {
    buf[i] = 40 + Math.floor(Math.random() * 200);
  }
  return buf;
}

function validarAudio(am) {
  if (!am) throw new DangerError("áudio não foi preparado.");
  if (!am.directPath || !am.mediaKey || !am.fileSha256) {
    throw new DangerError("upload do áudio voltou incompleto.");
  }
  return am;
}

function validarSticker(sm) {
  if (!sm) throw new DangerError("figurinha não foi preparada.");
  if (!sm.directPath || !sm.mediaKey || !sm.fileSha256) {
    throw new DangerError("upload da figurinha voltou incompleto.");
  }
  return sm;
}

async function prepararAudio({ audio, webMessage, downloadAudio, socket, sendReply }) {
  const entrada = await downloadAudio(webMessage, `as-in-${Date.now()}`);
  await fs.mkdir(TMP, { recursive: true });
  const saida = path.join(TMP, `as-out-${Date.now()}.ogg`);

  const segundosOrigem = Math.max(Number(audio.seconds || 0) || 0, 0);

  try {
    await run("ffmpeg", [
      "-nostdin", "-y", "-i", entrada,
      "-vn", "-map", "a:0", "-map_metadata", "-1", // sem capa/mv: capa embutida quebrava o mux do ogg
      "-t", String(MAX_AUDIO_SECONDS),
      "-af", `apad=whole_dur=${MIN_AUDIO_SECONDS}`, // sem mínimo: áudio curto é preenchido, não recusado
      "-ac", "1", "-ar", "48000",
      "-c:a", "libopus", "-b:a", AUDIO_BITRATE, "-application", "voip",
      "-f", "ogg", saida,
    ]);

    const { stdout } = await run("ffprobe", [
      "-v", "error", "-show_entries", "format=duration",
      "-of", "default=nw=1:nk=1", saida,
    ]).catch(() => ({ stdout: "0" }));

    const medido = Math.ceil(Number(String(stdout).trim()) || 0);
    const segundos = Math.min(Math.max(medido || segundosOrigem || MIN_AUDIO_SECONDS, MIN_AUDIO_SECONDS), MAX_AUDIO_SECONDS);
    const buffer = await fs.readFile(saida);
    if (!buffer.length) throw new DangerError("áudio convertido saiu vazio.");

    const p = await prepareWAMessageMedia(
      { audio: buffer, mimetype: "audio/ogg; codecs=opus", ptt: true, seconds: segundos },
      { upload: socket.waUploadToServer },
    );

    const audioMessage = validarAudio({
      ...p.audioMessage,
      mimetype: "audio/ogg; codecs=opus",
      ptt: true,
      seconds: segundos,
      waveform: p.audioMessage?.waveform?.length ? p.audioMessage.waveform : waveformFalsa(segundos),
    });

    await fs.rm(saida, { force: true });
    return audioMessage;
  } catch (err) {
    if (err instanceof DangerError && /incompleto|vazio/.test(err.message)) throw err;

    await sendReply(`⚠️ ffmpeg falhou (${String(err.message).slice(0, 80)}), vou tentar reusar o áudio original.`);

    // fallback: reaproveita o original, mas com metadados completos (antes ia sem seconds nem waveform)
    const original = await fs.readFile(entrada);
    const segundos = Math.min(Math.max(segundosOrigem || MIN_AUDIO_SECONDS, MIN_AUDIO_SECONDS), MAX_AUDIO_SECONDS);

    const p = await prepareWAMessageMedia(
      { audio: original, mimetype: audio.mimetype || "audio/ogg; codecs=opus", ptt: true, seconds: segundos },
      { upload: socket.waUploadToServer },
    );

    return validarAudio({
      ...p.audioMessage,
      mimetype: audio.mimetype || "audio/ogg; codecs=opus",
      ptt: true,
      seconds: segundos,
      waveform: p.audioMessage?.waveform?.length ? p.audioMessage.waveform : waveformFalsa(segundos),
    });
  } finally {
    await fs.rm(entrada, { force: true });
    await fs.rm(saida, { force: true });
  }
}

async function uploadSticker(socket, raw) {
  if (raw.length > MAX_STICKER_BYTES) throw new DangerError("Figurinha grande demais.");
  const up = await prepareWAMessageMedia({ sticker: raw }, { upload: socket.waUploadToServer });
  return validarSticker(up.stickerMessage);
}

async function prepararSticker({ socket, webMessage, quoted, downloadSticker, downloadImage, userLid }) {
  if (quoted?.stickerMessage) {
    const p = await downloadSticker(webMessage, `as-st-${Date.now()}`);
    if (!p) throw new DangerError("Não foi possível baixar a figurinha selecionada.");
    try {
      return await uploadSticker(socket, await fs.readFile(p));
    } finally {
      await fs.rm(p, { force: true });
    }
  }

  if (quoted?.imageMessage) {
    const p = await downloadImage(webMessage, `as-im-${Date.now()}`);
    if (!p) throw new DangerError("Não foi possível baixar a imagem selecionada.");
    try {
      const webp = await sharp(p)
        .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .webp({ quality: 82 })
        .toBuffer();
      return await uploadSticker(socket, webp);
    } finally {
      await fs.rm(p, { force: true });
    }
  }

  const cachePath = path.join(TMP, `figsom-${cacheId(userLid)}.webp`);
  let cachedInfo;
  try {
    cachedInfo = await fs.stat(cachePath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  if (!cachedInfo) return null;

  if (
    Date.now() - cachedInfo.mtimeMs >= CACHE_TTL_MS ||
    cachedInfo.size === 0 ||
    cachedInfo.size > MAX_STICKER_BYTES
  ) {
    await fs.rm(cachePath, { force: true });
    return null;
  }

  const cached = await fs.readFile(cachePath);
  const meta = await sharp(cached).metadata();
  if (meta.format !== "webp" || !meta.width) {
    await fs.rm(cachePath, { force: true });
    return null;
  }

  return uploadSticker(socket, cached);
}

export default {
  name: "figurinhasom",
  description: "Cria figurinha com som (até 5 minutos).",
  commands: ["figurinhasom", "audiosticker", "figsom"],
  usage: `${PREFIX}figurinhasom (figurinha) → depois ${PREFIX}figurinhasom (áudio)`,

  handle: async ({
    socket, remoteJid, webMessage, userLid,
    downloadAudio, downloadSticker, downloadImage,
    sendReply, sendErrorReply, sendSuccessReact, sendErrorReact,
  }) => {
    try {
      const quoted = getQuoted(webMessage);
      const quotedWebMessage = quoted ? withQuotedMedia(webMessage, quoted) : webMessage;
      const audio = quoted?.audioMessage || null;
      await fs.mkdir(TMP, { recursive: true });

      // passo 1: guardar figurinha
      if (quoted?.stickerMessage && !audio) {
        const p = await downloadSticker(quotedWebMessage, `fig-${Date.now()}`);
        if (!p) throw new DangerError("Não foi possível baixar a figurinha selecionada.");
        try {
          const raw = await fs.readFile(p);
          if (raw.length > MAX_STICKER_BYTES) throw new DangerError("Figurinha grande demais.");
          await sharp(raw).metadata(); // só guarda se for imagem válida
          await fs.writeFile(path.join(TMP, `figsom-${cacheId(userLid)}.webp`), raw);
        } finally {
          await fs.rm(p, { force: true });
        }
        await sendSuccessReact();
        await sendReply("figurinha guardada. agora responda um áudio de até 5 minutos.");
        return;
      }

      if (!audio) {
        throw new InvalidParameterError(
          "Responda primeiro a uma figurinha com o comando e depois a um áudio (até 5 min).",
        );
      }

      const original = Number(audio.seconds || 0);
      if (original > MAX_AUDIO_SECONDS) {
        await sendReply(`⚠️ ${original}s — vou cortar em ${MAX_AUDIO_SECONDS}s.`);
      }

      // áudio primeiro: se ele falhar, não sobra figurinha órfã no chat
      const audioMessage = await prepararAudio({
        audio,
        webMessage: quotedWebMessage,
        downloadAudio,
        socket,
        sendReply,
      });

      const stickerMessage = await prepararSticker({
        socket,
        webMessage: quotedWebMessage,
        quoted,
        downloadSticker,
        downloadImage,
        userLid,
      });
      if (!stickerMessage) {
        throw new InvalidParameterError(
          `Nenhuma figurinha foi selecionada. Responda à figurinha com ${PREFIX}figsom antes de enviar o áudio.`,
        );
      }

      await socket.relayMessage(
        remoteJid,
        createAudioStickerMessage(audioMessage, {
          ...stickerMessage,
          isAnimated: false,
        }),
        {},
      );

      await sendSuccessReact();
    } catch (erro) {
      await sendErrorReact();
      await sendErrorReply(`não foi possível enviar a figurinha com áudio: ${erro?.message || erro}`);
    }
  },
};