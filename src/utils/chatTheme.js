import {
  createCipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { downloadMediaMessage, proto } from "baileys";
import { WarningError } from "../errors/index.js";
import { Ffmpeg } from "../services/ffmpeg.js";

const MAX_IMAGE_BYTES = 16 * 1024 * 1024;
const MAX_VIDEO_BYTES = 32 * 1024 * 1024;
const MAX_THEME_FRAMES = 30;
const THEME_FRAME_INTERVAL_MS = 1000;
const WALLPAPER_KEY_INFO = Buffer.from(
  "WhatsApp Chat Wallpaper Keys",
  "utf8",
);
const DEFAULT_ACK_TIMEOUT_MS = 8000;
const ffmpeg = new Ffmpeg();
const BASE_THEME_SCHEME_IDS = Object.freeze([
  "Default",
  "WhatsApp-Green",
  "Pearl-Indigo",
  "Tyrian-Purple",
  "Sunset-Orange",
  "Merino-Teal",
  "Royal-Blue",
  "Dark-Cerulean",
  "Charcoal-Green",
  "Persian-Plum",
  "Dune-Mono",
  "Default-Blue",
  "Default-Mono",
  "Sky-Blue",
  "Brown",
  "Cream",
  "Emerald",
  "Lemon",
  "Lime",
  "Pink",
  "Red",
  "Sunrise-Orange",
  "Warm-Yellow",
]);
const TONAL_THEME_SCHEME_IDS = Object.freeze(
  BASE_THEME_SCHEME_IDS.filter((scheme) => scheme !== "Default").map(
    (scheme) => `${scheme}@Tonal`,
  ),
);
const MINIMAL_THEME_SCHEME_IDS = Object.freeze([
  "Default-Blue@Minimal",
  "Default-Mono@Minimal",
  "Sky-Blue@Minimal",
  "Pearl-Indigo@Minimal",
]);
export const CHAT_THEME_SCHEME_IDS = Object.freeze([
  ...BASE_THEME_SCHEME_IDS,
  ...TONAL_THEME_SCHEME_IDS,
  ...MINIMAL_THEME_SCHEME_IDS,
]);
const WRAPPERS = [
  "ephemeralMessage",
  "viewOnceMessage",
  "viewOnceMessageV2",
  "viewOnceMessageV2Extension",
  "documentWithCaptionMessage",
];

export function formatThemeSchemeList() {
  return [
    `🎨 Esquemas de cor reconhecidos (${CHAT_THEME_SCHEME_IDS.length})`,
    "",
    `Base (${BASE_THEME_SCHEME_IDS.length}):`,
    ...BASE_THEME_SCHEME_IDS.map((scheme) => `• ${scheme}`),
    "",
    `Tonal (${TONAL_THEME_SCHEME_IDS.length}):`,
    ...TONAL_THEME_SCHEME_IDS.map((scheme) => `• ${scheme}`),
    "",
    `Minimal (${MINIMAL_THEME_SCHEME_IDS.length}):`,
    ...MINIMAL_THEME_SCHEME_IDS.map((scheme) => `• ${scheme}`),
  ].join("\n");
}

function unwrapMessage(message) {
  let content = message;

  while (content) {
    const wrapper = WRAPPERS.map((name) => content[name]).find(
      (candidate) => candidate?.message,
    );

    if (!wrapper) {
      return content;
    }

    content = wrapper.message;
  }

  return {};
}

function getThemeMediaSource(webMessage, findMedia, botJids = []) {
  const sourceMessage = webMessage?.message || {};
  const message = unwrapMessage(sourceMessage);
  const directMedia = findMedia(message);

  if (directMedia) {
    return {
      data: directMedia,
      key: webMessage.key,
      sourceMessage,
    };
  }

  const contextInfo = Object.values(message).find(
    (content) => content?.contextInfo?.quotedMessage,
  )?.contextInfo;
  const quotedSourceMessage = contextInfo?.quotedMessage;
  const quotedMedia = findMedia(unwrapMessage(quotedSourceMessage));

  if (!quotedMedia || !contextInfo?.stanzaId) {
    return null;
  }

  const participants = [
    contextInfo.participant,
    contextInfo.participantAlt,
  ].filter(Boolean);
  const participant = participants[0];
  const fromMe =
    contextInfo.fromMe === true ||
    botJids.some((jid) =>
      participants.some(
        (candidate) =>
          String(jid || "").replace(/:\d+(?=@)/, "") ===
          String(candidate).replace(/:\d+(?=@)/, ""),
      ),
    );

  return {
    data: quotedMedia,
    key: {
      remoteJid: webMessage.key?.remoteJid,
      id: contextInfo.stanzaId,
      fromMe,
      ...(participant ? { participant } : {}),
    },
    sourceMessage: quotedSourceMessage,
  };
}

export function getThemeImageSource(webMessage, botJids = []) {
  return getThemeMediaSource(
    webMessage,
    (message) => message.imageMessage,
    botJids,
  );
}

export function getThemeVideoSource(webMessage, botJids = []) {
  return getThemeMediaSource(
    webMessage,
    (message) => {
      if (message.videoMessage) {
        return message.videoMessage;
      }

      const document = message.documentMessage;
      return /^(video\/|image\/gif$)/i.test(document?.mimetype || "")
        ? document
        : null;
    },
    botJids,
  );
}

export function buildThemeMessage(themeSetting) {
  return proto.Message.fromObject({
    messageContextInfo: { messageSecret: randomBytes(32) },
    protocolMessage: {
      type: proto.Message.ProtocolMessage.Type.CHAT_THEME_SETTING,
      chatThemeSetting: {
        settingTimestampMs: Date.now(),
        ...themeSetting,
      },
    },
  });
}

function watchMessageAck(socket, messageId, timeoutMs) {
  const ws = socket?.ws;
  if (!ws || typeof ws.on !== "function") {
    return {
      promise: Promise.resolve({ status: "NO_SOCKET" }),
      cancel: () => {},
    };
  }

  let finish;
  let timer;
  let settled = false;

  const removeListener = (listener) => {
    if (typeof ws.off === "function") {
      ws.off("frame", listener);
    } else if (typeof ws.removeListener === "function") {
      ws.removeListener("frame", listener);
    }
  };

  const promise = new Promise((resolve) => {
    finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      removeListener(receiveFrame);
      resolve(result);
    };

    function receiveFrame(frame) {
      if (frame?.attrs?.id !== messageId) return;
      if (frame.tag !== "ack" && frame.tag !== "error") return;

      const error = frame.attrs?.error;
      const rejected =
        frame.tag === "error" ||
        (error !== undefined &&
          error !== null &&
          error !== "" &&
          error !== 0 &&
          error !== "0");

      finish({
        status: rejected ? "REJECTED" : "ACK_RECEIVED",
        attrs: frame.attrs || {},
      });
    }

    ws.on("frame", receiveFrame);
    timer = setTimeout(
      () => finish({ status: "TIMEOUT", timeoutMs }),
      timeoutMs,
    );
  });

  return {
    promise,
    cancel: () => finish({ status: "CANCELLED" }),
  };
}

export async function sendChatTheme(
  socket,
  remoteJid,
  themeSetting,
  timeoutMs = DEFAULT_ACK_TIMEOUT_MS,
) {
  const messageId = `3EB0${randomBytes(9).toString("hex").toUpperCase()}`;
  const ack = watchMessageAck(socket, messageId, timeoutMs);

  try {
    await socket.relayMessage(remoteJid, buildThemeMessage(themeSetting), {
      messageId,
    });
  } catch (error) {
    ack.cancel();
    throw error;
  }

  return { ...(await ack.promise), messageId };
}

export function formatThemeAck(result) {
  switch (result.status) {
    case "ACK_RECEIVED":
      return "ACK recebido do WhatsApp; isso confirma recebimento, não a aplicação visual do tema.";
    case "REJECTED":
      return `WhatsApp rejeitou o pedido (erro ${result.attrs?.error || "desconhecido"}).`;
    case "TIMEOUT":
      return `Nenhum ACK do WhatsApp em ${result.timeoutMs / 1000}s; resultado não confirmado.`;
    case "NO_SOCKET":
      return "Socket WebSocket indisponível; não foi possível confirmar o recebimento.";
    case "SKIPPED":
      return result.message;
    default:
      return "Pedido sem confirmação do WhatsApp.";
  }
}

export function encryptWallpaperImage(imageBuffer) {
  if (!Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
    throw new WarningError("A foto está vazia ou não pôde ser lida.");
  }
  if (imageBuffer.length > MAX_IMAGE_BYTES) {
    throw new WarningError("A imagem do fundo deve ter até 16 MB.");
  }

  const mediaKey = randomBytes(32);
  const keyMaterial = Buffer.from(
    hkdfSync(
      "sha256",
      mediaKey,
      Buffer.alloc(32),
      WALLPAPER_KEY_INFO,
      112,
    ),
  );
  const iv = keyMaterial.subarray(0, 16);
  const cipherKey = keyMaterial.subarray(16, 48);
  const macKey = keyMaterial.subarray(48, 80);
  const cipher = createCipheriv("aes-256-cbc", cipherKey, iv);
  const ciphertext = Buffer.concat([
    cipher.update(imageBuffer),
    cipher.final(),
  ]);
  const mac = createHmac("sha256", macKey)
    .update(Buffer.concat([iv, ciphertext]))
    .digest()
    .subarray(0, 10);
  const encryptedBuffer = Buffer.concat([ciphertext, mac]);

  return {
    encryptedBuffer,
    mediaKey,
    fileSha256: createHash("sha256").update(imageBuffer).digest(),
    fileEncSha256: createHash("sha256").update(encryptedBuffer).digest(),
  };
}

export async function buildPhotoThemeSettingFromBuffer({
  socket,
  imageBuffer,
}) {
  const encrypted = encryptWallpaperImage(imageBuffer);
  if (typeof socket.waUploadToServer !== "function") {
    throw new WarningError(
      "O upload de mídia do Baileys não está disponível.",
    );
  }

  const tempDirectory = await mkdtemp(
    join(tmpdir(), "xapa-chat-wallpaper-"),
  );
  try {
    const encryptedPath = join(tempDirectory, "wallpaper.enc");
    await writeFile(encryptedPath, encrypted.encryptedBuffer);
    const uploaded = await socket.waUploadToServer(encryptedPath, {
      mediaType: "chat-wallpaper",
      fileEncSha256B64: encrypted.fileEncSha256.toString("base64"),
      timeoutMs: 60_000,
    });

    if (!uploaded?.directPath) {
      throw new WarningError(
        "O WhatsApp recebeu o upload sem retornar o caminho da foto.",
      );
    }

    return {
      customImage: {
        directPath: uploaded.directPath,
        mediaKey: encrypted.mediaKey,
        fileEncSha256: encrypted.fileEncSha256,
        fileSha256: encrypted.fileSha256,
      },
    };
  } finally {
    await rm(tempDirectory, { recursive: true, force: true });
  }
}

export async function preparePhotoThemeSetting({ socket, imageSource }) {
  const declaredSize = Number(imageSource.data.fileLength);
  if (Number.isFinite(declaredSize) && declaredSize > MAX_IMAGE_BYTES) {
    throw new WarningError("A imagem do fundo deve ter até 16 MB.");
  }

  const messageKey = imageSource.key;
  if (!messageKey?.remoteJid || !messageKey?.id) {
    throw new WarningError("Não consegui identificar a mensagem da foto.");
  }

  const quotedMessage = {
    key: messageKey,
    message: imageSource.sourceMessage,
  };
  const downloadContext =
    typeof socket.updateMediaMessage === "function"
      ? {
          logger: socket.logger,
          reuploadRequest: socket.updateMediaMessage.bind(socket),
        }
      : undefined;
  const imageBuffer = await downloadMediaMessage(
    quotedMessage,
    "buffer",
    {},
    downloadContext,
  );

  return buildPhotoThemeSettingFromBuffer({ socket, imageBuffer });
}

export async function prepareThemeVideoFrames({ socket, videoSource }) {
  const declaredSize = Number(videoSource.data.fileLength);
  if (Number.isFinite(declaredSize) && declaredSize > MAX_VIDEO_BYTES) {
    throw new WarningError("O vídeo deve ter até 32 MB.");
  }

  const messageKey = videoSource.key;
  if (!messageKey?.remoteJid || !messageKey?.id) {
    throw new WarningError("Não consegui identificar a mensagem do vídeo.");
  }

  const quotedMessage = {
    key: messageKey,
    message: videoSource.sourceMessage,
  };
  const downloadContext =
    typeof socket.updateMediaMessage === "function"
      ? {
          logger: socket.logger,
          reuploadRequest: socket.updateMediaMessage.bind(socket),
        }
      : undefined;
  const videoBuffer = await downloadMediaMessage(
    quotedMessage,
    "buffer",
    {},
    downloadContext,
  );

  if (!Buffer.isBuffer(videoBuffer) || videoBuffer.length === 0) {
    throw new WarningError("O vídeo está vazio ou não pôde ser lido.");
  }
  if (videoBuffer.length > MAX_VIDEO_BYTES) {
    throw new WarningError("O vídeo deve ter até 32 MB.");
  }

  const tempDirectory = await mkdtemp(
    join(tmpdir(), "xapa-theme-video-"),
  );
  try {
    const videoPath = join(tempDirectory, "source.mp4");
    await writeFile(videoPath, videoBuffer);
    let frames;
    try {
      frames = await ffmpeg.extractVideoFrames(videoPath, {
        durationSeconds: MAX_THEME_FRAMES,
        framesPerSecond: 1,
        maxFrames: MAX_THEME_FRAMES,
      });
    } catch (error) {
      const details =
        error?.code === "ENOENT"
          ? "FFmpeg não está instalado ou não está no PATH."
          : String(error?.stderr || error?.message || error)
              .replace(/\s+/g, " ")
              .slice(0, 240);
      throw new WarningError(`Falha ao extrair quadros: ${details}`);
    }

    if (frames.length === 0) {
      throw new WarningError(
        "Não consegui extrair quadros do vídeo. Verifique se o formato é compatível.",
      );
    }

    return frames;
  } finally {
    await rm(tempDirectory, { recursive: true, force: true });
  }
}

const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

export async function runThemeFrameSequence({
  socket,
  remoteJid,
  frames,
  prepare = buildPhotoThemeSettingFromBuffer,
  send = sendChatTheme,
  waitBetweenFrames = wait,
  now = Date.now,
}) {
  const attempts = [];
  let nextAllowedAt = now();

  for (const [index, imageBuffer] of frames.entries()) {
    const delayMs = Math.max(0, nextAllowedAt - now());
    if (delayMs > 0) {
      await waitBetweenFrames(delayMs);
    }
    const startedAt = now();

    try {
      const setting = await prepare({ socket, imageBuffer });
      const result = await send(socket, remoteJid, setting);
      attempts.push({
        frame: index + 1,
        startedAt: new Date(startedAt).toISOString(),
        status: result.status,
        result,
      });

      if (result.status !== "ACK_RECEIVED") {
        break;
      }
    } catch (error) {
      attempts.push({
        frame: index + 1,
        startedAt: new Date(startedAt).toISOString(),
        status: "ERROR",
        message: String(error?.message || error)
          .replace(/\s+/g, " ")
          .slice(0, 300),
      });
      break;
    }

    nextAllowedAt = startedAt + THEME_FRAME_INTERVAL_MS;
  }

  return attempts;
}
