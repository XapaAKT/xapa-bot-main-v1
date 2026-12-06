import assert from "node:assert/strict";
import {
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
} from "node:crypto";
import { EventEmitter } from "node:events";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import sharp from "sharp";
import { proto } from "baileys";
import adminMenu from "../commands/admin/amenu.js";
import tema, { buildThemeListPage } from "../commands/owner/tema.js";
import ownerMenu from "../commands/owner/omenu.js";
import {
  formatThemeTestReport,
  runThemeTestSuite,
  THEME_SCHEMES,
} from "../commands/admin/test-tema.js";
import { InvalidParameterError, WarningError } from "../errors/index.js";
import {
  CHAT_THEME_SCHEME_IDS,
  buildPhotoThemeSettingFromBuffer,
  buildThemeMessage,
  getThemeVideoSource,
  runThemeFrameSequence,
  sendChatTheme,
} from "../utils/chatTheme.js";

const GROUP_JID = "120363000000000000@g.us";

function decodeThemeMessage(message) {
  const encoded = proto.Message.encode(message).finish();
  return proto.Message.decode(encoded);
}

function createSocket({ acknowledge = true } = {}) {
  const calls = [];
  const ws = new EventEmitter();

  return {
    calls,
    ws,
    user: { id: "5511999999999:1@s.whatsapp.net" },
    relayMessage: async (...args) => {
      calls.push(args);
      if (acknowledge) {
        queueMicrotask(() =>
          ws.emit("frame", {
            tag: "ack",
            attrs: { id: args[2].messageId },
          }),
        );
      }
    },
    waUploadToServer: async () => {},
  };
}

describe("tema command", () => {
  it("uses the media/chat_theme envelope in the installed Baileys sender", async () => {
    const source = await readFile(
      new URL(
        "../../node_modules/baileys/src/Socket/messages-send.js",
        import.meta.url,
      ),
      "utf8",
    );
    const receiveSource = await readFile(
      new URL(
        "../../node_modules/baileys/src/Socket/messages-recv.js",
        import.meta.url,
      ),
      "utf8",
    );
    const defaultsSource = await readFile(
      new URL(
        "../../node_modules/baileys/src/Defaults/index.js",
        import.meta.url,
      ),
      "utf8",
    );

    assert.match(
      source,
      /const mediaType = isChatTheme \? 'chat_theme' : getMediaType\(innerMessage\);/,
    );
    assert.match(
      source,
      /if \(message\.protocolMessage\?\.type === proto\.Message\.ProtocolMessage\.Type\.CHAT_THEME_SETTING\) \{\s*return 'media';/,
    );
    assert.match(
      defaultsSource,
      /'chat-wallpaper': '\/mms\/chat-wallpaper-image'/,
    );
    assert.match(
      receiveSource,
      /ws\.on\('CB:status', \(node\) => \{\s*sendMessageAck\(node\)\.catch\(error => onUnexpectedError\(error, 'acking status'\)\);/,
    );
  });

  it("offers all 49 recognized schemes in bounded interactive list pages", () => {
    assert.equal(CHAT_THEME_SCHEME_IDS.length, 49);
    const totalPages = Math.ceil(CHAT_THEME_SCHEME_IDS.length / 8);
    const pages = Array.from({ length: totalPages }, (_, index) =>
      buildThemeListPage(index + 1, "!"),
    );
    const rows = pages.flatMap((page) => {
      const [button] = page.buttons;
      return JSON.parse(button.buttonParamsJson).sections[0].rows;
    });
    const schemeRows = rows.filter(({ title }) =>
      CHAT_THEME_SCHEME_IDS.includes(title),
    );

    assert.deepEqual(
      schemeRows.map(({ title }) => title),
      CHAT_THEME_SCHEME_IDS,
    );
    assert.ok(
      pages.every(
        (page) =>
          JSON.parse(page.buttons[0].buttonParamsJson).sections[0].rows.length <= 10,
      ),
    );
    assert.match(rows[0].id, /^!tema /);
    assert.ok(rows.some(({ id }) => id === "!tema list 2"));
    assert.equal(buildThemeListPage(0, "!"), null);
    assert.equal(buildThemeListPage(totalPages + 1, "!"), null);
  });

  it("sends the interactive theme list when requested", async () => {
    const socket = createSocket();

    await tema.handle({
      fullArgs: "list",
      isGroup: false,
      remoteJid: "5511999999999@s.whatsapp.net",
      socket,
      webMessage: {
        key: { remoteJid: "5511999999999@s.whatsapp.net", id: "theme-list" },
        message: { conversation: "!tema list" },
      },
      sendReply: async () => {
        assert.fail("theme list should use an interactive list");
      },
    });

    assert.equal(socket.calls.length, 1);
    assert.ok(socket.calls[0][1].interactiveMessage);
  });

  it("finds a replied video, including an animated GIF sent as video", () => {
    const webMessage = {
      key: { remoteJid: GROUP_JID, id: "theme-command" },
      message: {
        extendedTextMessage: {
          text: "/tema frame",
          contextInfo: {
            stanzaId: "quoted-video",
            participant: "5511888888888@s.whatsapp.net",
            quotedMessage: {
              videoMessage: {
                fileLength: 1024,
                gifPlayback: true,
              },
            },
          },
        },
      },
    };

    const source = getThemeVideoSource(webMessage);

    assert.equal(source.data.gifPlayback, true);
    assert.equal(source.key.id, "quoted-video");
    assert.equal(source.key.remoteJid, GROUP_JID);
  });

  it("applies at most one frame per second and stops after a rejected ACK", async () => {
    const sentFrames = [];
    const intervals = [];
    let clock = 0;
    const results = await runThemeFrameSequence({
      socket: {},
      remoteJid: GROUP_JID,
      frames: [Buffer.from("one"), Buffer.from("two"), Buffer.from("three")],
      now: () => clock,
      waitBetweenFrames: async (milliseconds) => {
        intervals.push(milliseconds);
        clock += milliseconds;
      },
      prepare: async ({ imageBuffer }) => {
        clock += 100;
        return { frame: imageBuffer.toString() };
      },
      send: async (_socket, _remoteJid, setting) => {
        sentFrames.push(setting.frame);
        clock += 100;
        return {
          status: sentFrames.length === 2 ? "REJECTED" : "ACK_RECEIVED",
          attrs: { error: sentFrames.length === 2 ? "479" : undefined },
        };
      },
    });

    assert.deepEqual(sentFrames, ["one", "two"]);
    assert.deepEqual(intervals, [800]);
    assert.equal(results.length, 2);
    assert.equal(results[0].status, "ACK_RECEIVED");
    assert.equal(results[1].status, "REJECTED");
    assert.equal(results[1].frame, 2);
  });

  it("stops and reports a frame preparation error", async () => {
    let sent = 0;
    const results = await runThemeFrameSequence({
      socket: {},
      remoteJid: GROUP_JID,
      frames: [Buffer.from("one"), Buffer.from("two")],
      prepare: async () => {
        throw new Error("frame conversion failed");
      },
      send: async () => {
        sent += 1;
        return { status: "ACK_RECEIVED" };
      },
      waitBetweenFrames: async () => {},
    });

    assert.equal(sent, 0);
    assert.equal(results.length, 1);
    assert.equal(results[0].status, "ERROR");
    assert.match(results[0].message, /frame conversion failed/);
  });

  it("sends a preset theme with a valid protocol message", async () => {
    const socket = createSocket();
    const replies = [];

    await tema.handle({
      fullArgs: "  Tyrian-Purple  ",
      isGroup: true,
      remoteJid: GROUP_JID,
      socket,
      sendReply: async (message) => replies.push(message),
    });

    assert.equal(socket.calls.length, 1);
    assert.equal(socket.calls[0][0], GROUP_JID);
    const decoded = decodeThemeMessage(socket.calls[0][1]);
    assert.equal(
      decoded.protocolMessage.type,
      proto.Message.ProtocolMessage.Type.CHAT_THEME_SETTING,
    );
    assert.equal(
      decoded.protocolMessage.chatThemeSetting.colorSchemeId,
      "Tyrian-Purple",
    );
    assert.equal(decoded.messageContextInfo.messageSecret.length, 32);
    assert.match(replies[0], /Tyrian-Purple/);
    assert.match(replies[0], /ACK recebido/);
    assert.match(replies[0], /não a aplicação visual/);
  });

  it("clears the current theme for reset aliases", async () => {
    const socket = createSocket();

    await tema.handle({
      fullArgs: " resetar ",
      isGroup: true,
      remoteJid: GROUP_JID,
      socket,
      sendReply: async () => {},
    });

    const decoded = decodeThemeMessage(socket.calls[0][1]);
    assert.equal(decoded.protocolMessage.chatThemeSetting.clearTheme, true);
  });

  it("includes custom image metadata in a theme message", () => {
    const customImage = {
      directPath: "/wallpaper.enc",
      mediaKey: Buffer.alloc(32, 1),
      fileEncSha256: Buffer.alloc(32, 2),
      fileSha256: Buffer.alloc(32, 3),
    };

    const decoded = decodeThemeMessage(
      buildThemeMessage({ customImage }),
    );
    const decodedImage = decoded.protocolMessage.chatThemeSetting.customImage;

    assert.equal(decodedImage.directPath, customImage.directPath);
    assert.deepEqual(decodedImage.mediaKey, customImage.mediaKey);
    assert.deepEqual(decodedImage.fileEncSha256, customImage.fileEncSha256);
    assert.deepEqual(decodedImage.fileSha256, customImage.fileSha256);
  });

  it("uploads a custom wallpaper with its dedicated encryption and metadata", async () => {
    const imageBuffer = await sharp({
      create: {
        width: 2,
        height: 2,
        channels: 3,
        background: { r: 80, g: 120, b: 200 },
      },
    })
      .jpeg()
      .toBuffer();
    let uploadRequest;
    const prepared = await buildPhotoThemeSettingFromBuffer({
      socket: {
        waUploadToServer: async (path, options) => {
          uploadRequest = {
            path,
            options,
            encryptedBody: await readFile(path),
          };
          return { directPath: "/v/test-wallpaper.enc" };
        },
      },
      imageBuffer,
    });
    const image = prepared.customImage;

    assert.equal(image.directPath, "/v/test-wallpaper.enc");
    assert.equal(image.mediaKey.length, 32);
    assert.equal(image.fileEncSha256.length, 32);
    assert.equal(image.fileSha256.length, 32);
    assert.equal(uploadRequest.options.mediaType, "chat-wallpaper");
    assert.equal(
      uploadRequest.options.fileEncSha256B64,
      image.fileEncSha256.toString("base64"),
    );
    assert.equal(uploadRequest.options.timeoutMs, 60_000);
    await assert.rejects(readFile(uploadRequest.path), { code: "ENOENT" });

    const keyMaterial = Buffer.from(
      hkdfSync(
        "sha256",
        image.mediaKey,
        Buffer.alloc(32),
        Buffer.from("WhatsApp Chat Wallpaper Keys", "utf8"),
        112,
      ),
    );
    const encryptedBody = uploadRequest.encryptedBody;
    const ciphertext = encryptedBody.subarray(0, -10);
    const receivedMac = encryptedBody.subarray(-10);
    const expectedMac = createHmac("sha256", keyMaterial.subarray(48, 80))
      .update(Buffer.concat([keyMaterial.subarray(0, 16), ciphertext]))
      .digest()
      .subarray(0, 10);
    const decipher = createDecipheriv(
      "aes-256-cbc",
      keyMaterial.subarray(16, 48),
      keyMaterial.subarray(0, 16),
    );
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);

    assert.deepEqual(receivedMac, expectedMac);
    assert.deepEqual(decrypted, imageBuffer);
    assert.deepEqual(
      image.fileSha256,
      createHash("sha256").update(imageBuffer).digest(),
    );

    const decoded = decodeThemeMessage(
      buildThemeMessage({ customImage: image }),
    );
    assert.equal(
      decoded.protocolMessage.chatThemeSetting.customImage.directPath,
      "/v/test-wallpaper.enc",
    );
  });

  it("reports failed wallpaper uploads with host status details", async () => {
    await assert.rejects(
      buildPhotoThemeSettingFromBuffer({
        socket: {
          waUploadToServer: async () => {
            throw new Error("upload failed with HTTP 503");
          },
        },
        imageBuffer: Buffer.from("small image"),
      }),
      /upload failed with HTTP 503/,
    );
  });

  it("rejects a photo command that does not quote an image", async () => {
    await assert.rejects(
      tema.handle({
        fullArgs: "foto",
        isGroup: true,
        remoteJid: GROUP_JID,
        socket: createSocket(),
        webMessage: { key: { remoteJid: GROUP_JID, id: "command" }, message: {} },
        sendReply: async () => {},
      }),
      InvalidParameterError,
    );
  });

  it("requires a video reply for the frame effect", async () => {
    await assert.rejects(
      tema.handle({
        fullArgs: "frame",
        isGroup: true,
        remoteJid: GROUP_JID,
        socket: createSocket(),
        webMessage: { key: { remoteJid: GROUP_JID, id: "command" }, message: {} },
        sendReply: async () => {},
      }),
      InvalidParameterError,
    );
  });

  it("rejects oversized quoted images before attempting a download", async () => {
    const socket = createSocket();
    const webMessage = {
      key: { remoteJid: GROUP_JID, id: "command" },
      message: {
        extendedTextMessage: {
          text: "/tema",
          contextInfo: {
            stanzaId: "quoted-image",
            participant: "5511888888888@s.whatsapp.net",
            quotedMessage: {
              imageMessage: { fileLength: 16 * 1024 * 1024 + 1 },
            },
          },
        },
      },
    };

    await assert.rejects(
      tema.handle({
        fullArgs: "",
        isGroup: true,
        remoteJid: GROUP_JID,
        socket,
        webMessage,
        sendReply: async () => {},
      }),
      (error) =>
        error instanceof WarningError &&
        error.message.includes("16 MB"),
    );
    assert.equal(socket.calls.length, 0);
  });

  it("rejects private chats and missing theme IDs", async () => {
    const socket = createSocket();
    const props = {
      fullArgs: "",
      remoteJid: GROUP_JID,
      socket,
      sendReply: async () => {},
    };

    await assert.rejects(
      tema.handle({ ...props, isGroup: false }),
      WarningError,
    );
    await assert.rejects(
      tema.handle({ ...props, isGroup: true }),
      InvalidParameterError,
    );
    assert.equal(socket.calls.length, 0);
  });

  it("does not report success when Baileys rejects the relay", async () => {
    const socket = createSocket();
    socket.relayMessage = async () => {
      throw new Error("connection closed");
    };

    await assert.rejects(
      tema.handle({
        fullArgs: "Tyrian-Purple",
        isGroup: true,
        remoteJid: GROUP_JID,
        socket,
        sendReply: async () => {
          assert.fail("success reply must not be sent");
        },
      }),
      /connection closed/,
    );
  });

  it("reports a server rejection instead of claiming the theme changed", async () => {
    const socket = createSocket({ acknowledge: false });
    const replies = [];
    socket.relayMessage = async (...args) => {
      socket.calls.push(args);
      queueMicrotask(() =>
        socket.ws.emit("frame", {
          tag: "ack",
          attrs: { id: args[2].messageId, error: "500" },
        }),
      );
    };

    await assert.rejects(
      tema.handle({
        fullArgs: "Tyrian-Purple",
        isGroup: true,
        remoteJid: GROUP_JID,
        socket,
        sendReply: async (message) => replies.push(message),
      }),
      (error) =>
        error instanceof WarningError &&
        error.message.includes("rejeitou"),
    );
    assert.deepEqual(replies, []);
  });

  it("reports a missing ACK as unconfirmed", async () => {
    const socket = createSocket({ acknowledge: false });
    const result = await sendChatTheme(
      socket,
      GROUP_JID,
      { colorSchemeId: "Tyrian-Purple" },
      5,
    );

    assert.equal(result.status, "TIMEOUT");
    assert.equal(socket.calls.length, 1);
  });

  it("tests ten schemes at ten-second intervals and leaves the photo last", async () => {
    const settings = [];
    const intervals = [];
    let clock = Date.now();
    const photoSetting = {
      customImage: { directPath: "/v/test-wallpaper.enc" },
    };
    const results = await runThemeTestSuite({
      socket: {},
      remoteJid: GROUP_JID,
      photoSetting,
      waitBetweenTests: async (milliseconds) => intervals.push(milliseconds),
      now: () => (clock += 5),
      send: async (_socket, _remoteJid, setting) => {
        settings.push(setting);
        if (settings.length === 3) {
          throw new Error("connection closed");
        }
        if (settings.length === 4) {
          return {
            status: "REJECTED",
            attrs: { error: "400" },
            messageId: "message-4",
          };
        }
        return {
          status: "ACK_RECEIVED",
          attrs: { class: "message" },
          messageId: `message-${settings.length}`,
        };
      },
    });

    assert.equal(settings.length, 13);
    assert.deepEqual(
      settings.slice(0, THEME_SCHEMES.length).map(({ colorSchemeId }) => colorSchemeId),
      THEME_SCHEMES,
    );
    assert.deepEqual(settings[10].solidColor, {
      colorLight: "#FF6B6B",
      colorDark: "#7F1D1D",
      isDoodleEnabled: true,
    });
    const decodedSolidTheme = decodeThemeMessage(
      buildThemeMessage(settings[10]),
    ).protocolMessage.chatThemeSetting;
    assert.equal(decodedSolidTheme.solidColor.colorLight, "#FF6B6B");
    assert.equal(decodedSolidTheme.solidColor.colorDark, "#7F1D1D");
    assert.equal(settings[11].clearTheme, true);
    assert.deepEqual(settings[12], photoSetting);
    assert.equal(intervals.length, 12);
    assert.ok(intervals.every((milliseconds) => milliseconds === 10_000));
    assert.equal(results.length, 13);
    assert.equal(results[2].result.status, "ERROR");
    assert.equal(results[3].result.status, "REJECTED");

    const report = formatThemeTestReport(results);
    assert.match(report, /Envios com ACK: 11\/13 tentativas/);
    assert.match(report, /Envios falhos\/sem confirmação: 2/);
    assert.match(report, /connection closed/);
    assert.match(report, /HTTP|erro=400|REJEITADO/);
    assert.match(report, /aplicação visual não confirmada/);
  });

  it("skips the photo when absent and restores the last tested scheme", async () => {
    const settings = [];
    const results = await runThemeTestSuite({
      socket: {},
      remoteJid: GROUP_JID,
      waitBetweenTests: async () => {},
      send: async (_socket, _remoteJid, setting) => {
        settings.push(setting);
        return { status: "ACK_RECEIVED", attrs: { class: "message" } };
      },
    });

    assert.equal(settings.length, 13);
    assert.equal(settings[11].clearTheme, true);
    assert.equal(settings[12].colorSchemeId, "Dune-Mono");
    assert.ok(results.some(({ result }) => result.status === "SKIPPED"));
  });

  it("records photo preparation errors without stopping color tests", async () => {
    const settings = [];
    const results = await runThemeTestSuite({
      socket: {},
      remoteJid: GROUP_JID,
      photoError: new Error("wallpaper upload failed"),
      photoPreparationMs: 125,
      photoPreparationAt: "2025-01-02T03:04:05.000Z",
      waitBetweenTests: async () => {},
      send: async (_socket, _remoteJid, setting) => {
        settings.push(setting);
        return { status: "ACK_RECEIVED", attrs: { class: "message" } };
      },
    });

    assert.equal(settings.length, 13);
    assert.equal(results[0].label, "Preparar foto selecionada");
    assert.equal(results[0].result.status, "ERROR");
    assert.equal(results[0].durationMs, 125);
    assert.equal(results[1].label, "Esquema 1/10: WhatsApp-Green");
    assert.equal(settings.at(-1).colorSchemeId, "Dune-Mono");
    assert.match(formatThemeTestReport(results), /Erros ao preparar foto: 1/);
  });

  it("lists theme controls only in the owner menu", async () => {
    let adminText = "";
    let ownerText = "";

    await adminMenu.handle({
      socket: {
        sendMessage: async (_remoteJid, message) => {
          adminText = message.text;
        },
      },
      remoteJid: GROUP_JID,
    });

    await ownerMenu.handle({
      socket: {
        sendMessage: async (_remoteJid, message) => {
          ownerText = message.text;
        },
      },
      remoteJid: GROUP_JID,
    });

    assert.doesNotMatch(adminText, /◈ tema <ID/);
    assert.match(adminText, /test-tema all/);
    assert.match(ownerText, /tema <ID\|list\|limpar\|foto\|frame>/);
  });
});
