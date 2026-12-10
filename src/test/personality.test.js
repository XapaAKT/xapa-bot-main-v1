import assert from "node:assert/strict";
import { it } from "node:test";
import {
  BOT_IDENTITY,
  chooseVariant,
  formatCommandResult,
  personalityModes,
} from "../utils/personality.js";

it("uses the official ULQUIORRA-BOT identity", () => {
  assert.equal(
    BOT_IDENTITY,
    "꧁༺𖤐⃟𝆺𝅥⃝🩸𝙐𝙇𝙌𝙐𝙄𝙊𝙍𝙍𝘼-𝘽𝙊𝙏🩸⃝𝆺𝅥⃟𖤐༻꧂",
  );
});

it("does not repeat a selected variant immediately", () => {
  const variants = ["first", "second", "third"];
  let previous;

  for (let index = 0; index < 20; index += 1) {
    const current = chooseVariant("personality-test", variants);
    assert.notEqual(current, previous);
    previous = current;
  }
});

it("rephrases generic completion copy and preserves other responses", () => {
  assert.match(
    formatCommandResult("Grupo aberto com sucesso!"),
    /^Grupo aberto\. (?:Feito\.|Resolvido\.|Pronto\. Seguimos\.)$/,
  );
  assert.equal(
    formatCommandResult("CEP não encontrado."),
    "CEP não encontrado.",
  );
  assert.match(
    formatCommandResult("✅ *Registro atualizado com sucesso*"),
    /^✅ \*Registro atualizado\. (?:Feito\.|Resolvido\.|Pronto\. Seguimos\.)\*$/,
  );
});

it("keeps serious administrative copy direct", () => {
  assert.match(personalityModes.serious.permissionDenied, /autoridade suficiente/);
  assert.doesNotMatch(personalityModes.serious.permissionDenied, /caos|tente/i);
});
