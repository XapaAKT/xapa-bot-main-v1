import { prepareWAMessageMedia, proto } from "baileys";
import { randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { DangerError, WarningError } from "../errors/index.js";
import { installAudioStickerPatch } from "../utils/audioStickerPatch.js";

const executeFile = promisify(execFile);
const MAX_VIDEO_SECONDS = 10;
const MAX_STICKER_BYTES = 900 * 1024;
const TEMP_ROOT = path.join(os.tmpdir(), "xapa-audio-sticker-");

installAudioStickerPatch();

const STICKER_MEDIA = {
  url: "https://mmg.whatsapp.net/v/t62.15575-24/914418802_998776306001430_6861763622615627779_n.enc?ccb=11-4&oh=01_Q5Aa6AGUK9fRcG3CtBG_FTfVDGk-sp57A8_C35_nPqvyg3tGTg&oe=6B268895&_nc_sid=5e03e0&mms3=true",
  fileSha256: Buffer.from("l8qenAIPd+CWzPtGGdCaqyrTmzRRUM7xjxxSM96/EYE=", "base64"),
  fileEncSha256: Buffer.from(
    "nSjnSv8U+3uEmDgJJBMqDgA8k+O6DptnIrvRIHkOdoM=",
    "base64",
  ),
  mediaKey: Buffer.from("nWG+qHli3scYN31FAJAgejf6w2oNHy1jWhlVZIv17B0=", "base64"),
  mimetype: "image/webp",
  height: 512,
  width: 512,
  directPath:
    "/v/t62.15575-24/914418802_998776306001430_6861763622615627779_n.enc?ccb=11-4&oh=01_Q5Aa6AGUK9fRcG3CtBG_FTfVDGk-sp57A8_C35_nPqvyg3tGTg&oe=6B268895&_nc_sid=5e03e0",
  fileLength: 48734,
  mediaKeyTimestamp: 1794962736,
  isAnimated: false,
  contextInfo: {},
  isAvatar: false,
  isAiSticker: false,
  isLottie: false,
};

export function createAudioStickerMessage(
  audioMessage,
  stickerMessage = STICKER_MEDIA,
) {
  return proto.Message.fromObject({
    audioStickerMessage: {
      message: {
        stickerMessage: {
          ...STICKER_MEDIA,
          ...stickerMessage,
          stickerSentTs: Date.now(),
          contextInfo: {},
          audioMessage,
        },
      },
    },
    messageContextInfo: { messageSecret: randomBytes(32) },
  });
}

export async function sendAudioSticker(socket, remoteJid, audioMessage) {
  const message = createAudioStickerMessage(audioMessage);
  return socket.relayMessage(remoteJid, message, {});
}

function getDirectVideoMessage(webMessage) {
  let message = webMessage?.message;

  for (let i = 0; i < 6 && message; i += 1) {
    if (message.videoMessage) return message.videoMessage;

    message =
      message.ephemeralMessage?.message ||
      message.viewOnceMessage?.message ||
      message.viewOnceMessageV2?.message ||
      message.viewOnceMessageV2Extension?.message ||
      message.documentWithCaptionMessage?.message;
  }

  return null;
}

async function getVideoDuration(videoPath) {
  const { stdout: videoStreamDuration } = await executeFile(
    "ffprobe",
    [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      videoPath,
    ],
    { windowsHide: true, maxBuffer: 1024 * 1024 },
  );
  let duration = Number.parseFloat(videoStreamDuration.trim());

  if (!Number.isFinite(duration) || duration <= 0) {
    const { stdout: formatDuration } = await executeFile(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        videoPath,
      ],
      { windowsHide: true, maxBuffer: 1024 * 1024 },
    );
    duration = Number.parseFloat(formatDuration.trim());
  }

  if (!Number.isFinite(duration) || duration <= 0) {
    throw new DangerError("Não foi possível identificar a duração do vídeo.");
  }
  if (duration > MAX_VIDEO_SECONDS) {
    throw new WarningError(
      `O vídeo tem ${duration.toFixed(1)} segundos; o limite do auto-FA é ${MAX_VIDEO_SECONDS} segundos.`,
    );
  }

  const { stdout: audioStreams } = await executeFile(
    "ffprobe",
    [
      "-v",
      "error",
      "-select_streams",
      "a:0",
      "-show_entries",
      "stream=codec_type",
      "-of",
      "csv=p=0",
      videoPath,
    ],
    { windowsHide: true, maxBuffer: 1024 * 1024 },
  );
  if (!audioStreams.trim()) {
    throw new WarningError("O vídeo enviado não contém áudio.");
  }

  return duration;
}

function waveformFor(seconds) {
  return Buffer.alloc(Math.max(60, Math.ceil(seconds) * 20), 128);
}

export async function processAutoAudioSticker({
  socket,
  remoteJid,
  webMessage,
  downloadVideo,
}) {
  if (webMessage?.key?.fromMe) return false;

  const videoMessage = getDirectVideoMessage(webMessage);
  if (!videoMessage) return false;

  const normalizedMessage = {
    ...webMessage,
    message: { videoMessage },
  };
  const videoPath = await downloadVideo(
    normalizedMessage,
    `auto-fa-${Date.now()}`,
  );
  if (!videoPath) {
    throw new DangerError("Não foi possível baixar o vídeo.");
  }

  let tempDirectory;
  try {
    const duration = await getVideoDuration(videoPath);
    tempDirectory = await mkdtemp(TEMP_ROOT);

    const stickerPath = path.join(tempDirectory, "sticker.webp");
    const audioPath = path.join(tempDirectory, "audio.ogg");
    const maxDuration = String(MAX_VIDEO_SECONDS);

    await executeFile(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",
        "-y",
        "-i",
        videoPath,
        "-t",
        maxDuration,
        "-an",
        "-vf",
        "fps=12,scale=350:350:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=350:350:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=yuva420p",
        "-c:v",
        "libwebp",
        "-loop",
        "0",
        "-quality",
        "35",
        "-compression_level",
        "6",
        "-preset",
        "picture",
        "-f",
        "webp",
        stickerPath,
      ],
      { windowsHide: true, maxBuffer: 32 * 1024 * 1024 },
    );

    await executeFile(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",
        "-y",
        "-i",
        videoPath,
        "-t",
        maxDuration,
        "-vn",
        "-map",
        "0:a:0",
        "-map_metadata",
        "-1",
        "-af",
        "apad=whole_dur=1",
        "-ac",
        "1",
        "-ar",
        "48000",
        "-c:a",
        "libopus",
        "-b:a",
        "24k",
        "-application",
        "voip",
        "-f",
        "ogg",
        audioPath,
      ],
      { windowsHide: true, maxBuffer: 32 * 1024 * 1024 },
    );

    const stickerBuffer = await readFile(stickerPath);
    if (!stickerBuffer.length || stickerBuffer.length > MAX_STICKER_BYTES) {
      throw new WarningError(
        "Não foi possível reduzir a figurinha do vídeo para o limite de envio.",
      );
    }

    const audioBuffer = await readFile(audioPath);
    if (!audioBuffer.length) {
      throw new DangerError("O áudio extraído do vídeo está vazio.");
    }

    const seconds = Math.min(
      Math.max(Math.ceil(duration), 1),
      MAX_VIDEO_SECONDS,
    );
    const waveform = waveformFor(seconds);
    const [preparedSticker, preparedAudio] = await Promise.all([
      prepareWAMessageMedia(
        { sticker: stickerBuffer },
        { upload: socket.waUploadToServer },
      ),
      prepareWAMessageMedia(
        {
          audio: audioBuffer,
          mimetype: "audio/ogg; codecs=opus",
          ptt: true,
          seconds,
          waveform,
        },
        { upload: socket.waUploadToServer },
      ),
    ]);

    if (
      !preparedSticker?.stickerMessage?.directPath ||
      !preparedAudio?.audioMessage?.directPath
    ) {
      throw new DangerError("O upload da mídia do auto-FA ficou incompleto.");
    }

    const audioMessage = {
      ...preparedAudio.audioMessage,
      mimetype: "audio/ogg; codecs=opus",
      ptt: true,
      seconds,
      waveform:
        preparedAudio.audioMessage.waveform?.length
          ? preparedAudio.audioMessage.waveform
          : waveform,
    };
    const stickerMessage = {
      ...preparedSticker.stickerMessage,
      isAnimated: true,
    };

    await socket.relayMessage(
      remoteJid,
      createAudioStickerMessage(audioMessage, stickerMessage),
      {},
    );
    return true;
  } finally {
    await rm(videoPath, { force: true });
    if (tempDirectory) {
      await rm(tempDirectory, { recursive: true, force: true });
    }
  }
}
