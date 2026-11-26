import { proto } from "baileys";

// wire tags: (campo << 3) | 2
export const TAG_AUDIO_STICKER = 1074; // Message.audioStickerMessage (134) :: FutureProofMessage
export const TAG_STICKER_AUDIO = 210;  // StickerMessage.audioMessage (26) :: AudioMessage

const M = proto.Message;
const KEY = Symbol.for("xic.audioSticker.encoder");

export function installAudioStickerPatch() {
  if (M[KEY]) return;

  for (const [type, field, wireTag, schema] of [
    [M, "audioStickerMessage", TAG_AUDIO_STICKER, M.FutureProofMessage],
    [M.StickerMessage, "audioMessage", TAG_STICKER_AUDIO, M.AudioMessage],
  ]) {
    const original = type.encode;
    type.encode = function (message, writer) {
      const out = original.call(this, message, writer);
      if (message?.[field]) {
        return schema.encode(message[field], out.uint32(wireTag).fork()).ldelim();
      }
      return out;
    };
  }

  Object.defineProperty(M, KEY, { value: true });
}