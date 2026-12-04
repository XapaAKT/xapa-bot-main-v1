import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PREFIX } from "../config.js";
import { InvalidParameterError } from "../errors/index.js";
import testPopup from "../commands/owner/test-popup.js";
import { extractDataFromMessage } from "../utils/index.js";

function createContext(action, remoteJid = "5511999999999@s.whatsapp.net") {
  const sent = [];
  return {
    sent,
    context: {
      args: action ? [action] : [],
      fullArgs: action || "",
      remoteJid,
      socket: {
        sendMessage: async (jid, message) => {
          sent.push({ jid, message });
        },
      },
    },
  };
}

describe("test-popup command", () => {
  it("sends a list that opens a modal and returns the selection as a command", async () => {
    const { context, sent } = createContext("modal");

    await testPopup.handle(context);

    assert.equal(sent.length, 1);
    assert.equal(sent[0].message.title, "ULQUIORRA");
    assert.match(sent[0].message.text, /by ULQUIORRA/);
    assert.equal(sent[0].message.buttonText, "Abrir opções");
    assert.equal(sent[0].message.sections[0].rows.length, 2);
    assert.ok(
      sent[0].message.sections[0].rows.every(
        (row) => row.rowId === `${PREFIX}test-popup selecionado`,
      ),
    );
  });

  it("sends only a regular text message for the notification test", async () => {
    const { context, sent } = createContext("alerta");

    await testPopup.handle(context);

    assert.equal(sent.length, 1);
    assert.match(sent[0].message.text, /TESTE DE BANNER/);
    assert.match(sent[0].message.text, /by ULQUIORRA/);
    assert.equal(sent[0].message.sections, undefined);
  });

  it("sends both tests in order when requested", async () => {
    const { context, sent } = createContext("ambos");

    await testPopup.handle(context);

    assert.equal(sent.length, 2);
    assert.match(sent[0].message.text, /TESTE DE BANNER/);
    assert.equal(sent[1].message.buttonText, "Abrir opções");
  });

  it("confirms a selection made in the modal", async () => {
    const { context, sent } = createContext("selecionado");

    await testPopup.handle(context);

    assert.equal(sent.length, 1);
    assert.match(sent[0].message.text, /Modal funcionando/);
  });

  it("parses a selected modal row as the confirmation command", () => {
    const parsed = extractDataFromMessage({
      key: { remoteJid: "5511999999999@s.whatsapp.net" },
      message: {
        listResponseMessage: {
          singleSelectReply: {
            selectedRowId: `${PREFIX}test-popup selecionado`,
          },
        },
      },
    });

    assert.equal(parsed.commandName, "testpopup");
    assert.deepEqual(parsed.args, ["selecionado"]);
  });

  it("allows a group test and sends the requested messages only to that group", async () => {
    const { context, sent } = createContext("ambos", "120363000000000000@g.us");

    await testPopup.handle(context);

    assert.equal(sent.length, 2);
    assert.ok(
      sent.every(({ jid }) => jid === "120363000000000000@g.us"),
    );
    assert.match(sent[0].message.text, /TESTE DE BANNER/);
    assert.equal(sent[1].message.buttonText, "Abrir opções");
  });

  it("rejects unsupported test modes", async () => {
    const { context, sent } = createContext("desconhecido");

    await assert.rejects(testPopup.handle(context), InvalidParameterError);
    assert.equal(sent.length, 0);
  });
});
