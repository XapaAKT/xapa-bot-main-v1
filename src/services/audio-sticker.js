import { proto } from "baileys";
import { randomBytes } from "node:crypto";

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

export function createAudioStickerMessage(audioMessage) {
  return proto.Message.fromObject({
    audioStickerMessage: {
      message: {
        stickerMessage: {
          ...STICKER_MEDIA,
          stickerSentTs: Date.now(),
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
