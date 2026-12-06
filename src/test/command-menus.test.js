import assert from "node:assert/strict";
import { describe, it } from "node:test";
import memberMenu from "../commands/member/mmenu.js";
import { getMenuButtons } from "../utils/setmenu/Botoes.js";

describe("member menu", () => {
  it("keeps specialized commands in their dedicated menus", async () => {
    let text = "";
    await memberMenu.handle({
      socket: {
        sendMessage: async (_remoteJid, message) => {
          text = message.text;
        },
      },
      remoteJid: "5511999999999@s.whatsapp.net",
    });

    assert.match(text, /doom/);
    assert.match(text, /ttt/);
    assert.match(text, /dinossauro/);
    assert.match(text, /familia-menu/);
    assert.match(text, /economia-menu/);
    assert.match(text, /pokemon-menu/);
    assert.match(text, /rpg-menu/);
    assert.doesNotMatch(
      text,
      /\b(cassino|corrida|diario|saldo|trabalhar|transferir|abrirpack|casar|rpgperfil)\b/,
    );
    assert.match(text, /facebook \(DESATIVADO\)/);
    assert.match(text, /gemini \(DESATIVADO\)/);
    assert.match(text, /\bping\b/);
    assert.match(text, /\bcep\b/);
    assert.match(text, /\bfake-chat\b/);
    assert.match(text, /\bmeu-lid\b/);
    assert.match(text, /\brevelar\b/);
  });

  it("adds the set, automatic, and test menus only in list mode", () => {
    const buttonsMenu = getMenuButtons("!", false);
    const listMenu = getMenuButtons("!", true);
    const newMenuIds = ["!menu-auto", "!menu-set", "!menu-testes"];

    assert.ok(newMenuIds.every((id) => !buttonsMenu.some((button) => button.id === id)));
    assert.ok(newMenuIds.every((id) => listMenu.some((button) => button.id === id)));
  });
});
