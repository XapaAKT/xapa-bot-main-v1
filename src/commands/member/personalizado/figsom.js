import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { prepareWAMessageMedia, proto } from "baileys";
import sharp from "sharp";
import { PREFIX } from "../../../config.js";
import { DangerError, InvalidParameterError } from "../../../errors/index.js";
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

const STICKER_RESERVA = {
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
  stickerSentTs: Date.now(),
  isAvatar: false,
  isAiSticker: false,
  isLottie: false,
};

function getQuoted(webMessage) {
  const m = webMessage?.message;
  const ctx =
    m?.extendedTextMessage?.contextInfo ||
    m?.imageMessage?.contextInfo ||
    m?.videoMessage?.contextInfo ||
    m?.audioMessage?.contextInfo ||
    m?.stickerMessage?.contextInfo ||
    m?.documentMessage?.contextInfo;
  return ctx?.quotedMessage || null;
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
  const cachePath = path.join(TMP, `figsom-${cacheId(userLid)}.webp`);

  try {
    const st = await fs.stat(cachePath);
    if (Date.now() - st.mtimeMs < CACHE_TTL_MS && st.size > 0 && st.size <= MAX_STICKER_BYTES) {
      const cached = await fs.readFile(cachePath);
      const meta = await sharp(cached).metadata(); // cache corrompido passava batido
      if (meta.format === "webp" && meta.width) {
        return await uploadSticker(socket, cached);
      }
    }
    await fs.rm(cachePath, { force: true });
  } catch { /* sem cache válido */ }

  if (quoted?.stickerMessage) {
    const p = await downloadSticker(webMessage, `as-st-${Date.now()}`);
    try {
      return await uploadSticker(socket, await fs.readFile(p));
    } finally {
      await fs.rm(p, { force: true });
    }
  }

  if (quoted?.imageMessage) {
    const p = await downloadImage(webMessage, `as-im-${Date.now()}`);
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

  return null;
}

export default {
  name: "figurinhasom",
  description: "Cria figurinha com som (até 5 minutos).",
  commands: ["figurinhasom", "audiosticker", "figsom"],
  usage: `${PREFIX}figurinhasom (figurinha) → depois ${PREFIX}figurinhasom (áudio)`,

  handle: async ({
    socket, remoteJid, webMessage, isReply, userLid,
    downloadAudio, downloadSticker, downloadImage,
    sendReply, sendErrorReply, sendSuccessReact, sendErrorReact,
  }) => {
    try {
      const quoted = getQuoted(webMessage);
      const audio = isReply && quoted?.audioMessage ? quoted.audioMessage : null;
      await fs.mkdir(TMP, { recursive: true });

      // passo 1: guardar figurinha
      if (quoted?.stickerMessage && !audio) {
        const p = await downloadSticker(webMessage, `fig-${Date.now()}`);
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

      if (!audio) throw new InvalidParameterError("Responda a um áudio (até 5 min).");

      const original = Number(audio.seconds || 0);
      if (original > MAX_AUDIO_SECONDS) {
        await sendReply(`⚠️ ${original}s — vou cortar em ${MAX_AUDIO_SECONDS}s.`);
      }

      // áudio primeiro: se ele falhar, não sobra figurinha órfã no chat
      const audioMessage = await prepararAudio({ audio, webMessage, downloadAudio, socket, sendReply });

      let stickerMessage = null;
      try {
        stickerMessage = await prepararSticker({ socket, webMessage, quoted, downloadSticker, downloadImage, userLid });
      } catch (err) {
        await sendReply(`⚠️ figurinha falhou (${err.message}), usando a reserva.`);
      }

      stickerMessage = stickerMessage
        ? { ...stickerMessage, isAnimated: false, stickerSentTs: Date.now(), contextInfo: {} }
        : { ...STICKER_RESERVA, stickerSentTs: Date.now(), contextInfo: {} };

      const midia = proto.Message.fromObject({ stickerMessage });
      midia.stickerMessage.audioMessage = audioMessage;

      await socket.relayMessage(remoteJid, {
        proto: midia,
        audioStickerMessage: { message: midia },
        messageContextInfo: { messageSecret: crypto.randomBytes(32) },
      }, {});

      await sendSuccessReact();
    } catch (erro) {
      await sendErrorReact();
      await sendErrorReply(`não foi possível enviar a figurinha com áudio: ${erro?.message || erro}`);
    }
  },
};