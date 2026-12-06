import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getLyricSearchLinks } from "../commands/member/lyrics-search.js";
import { InvalidParameterError } from "../errors/index.js";

describe("getLyricSearchLinks", () => {
  it("builds encoded searches for multiple lyric providers", () => {
    const links = getLyricSearchLinks("Luz do Sol & Artista");

    assert.deepEqual(
      links.map(({ name }) => name),
      ["Letras.mus.br", "Genius", "Musixmatch"],
    );
    assert.ok(
      links.every(({ url }) =>
        url.includes(encodeURIComponent("Luz do Sol & Artista")),
      ),
    );
  });

  it("rejects empty or oversized queries", () => {
    assert.throws(() => getLyricSearchLinks(" "), InvalidParameterError);
    assert.throws(
      () => getLyricSearchLinks("a".repeat(161)),
      InvalidParameterError,
    );
  });
});
