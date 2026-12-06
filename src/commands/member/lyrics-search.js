import { PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";

const LYRIC_PROVIDERS = [
  {
    name: "Letras.mus.br",
    url: (query) => `https://www.letras.mus.br/?q=${encodeURIComponent(query)}`,
  },
  {
    name: "Genius",
    url: (query) => `https://genius.com/search?q=${encodeURIComponent(query)}`,
  },
  {
    name: "Musixmatch",
    url: (query) =>
      `https://www.musixmatch.com/search/${encodeURIComponent(query)}`,
  },
];

export function getLyricSearchLinks(query) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery || cleanQuery.length > 160) {
    throw new InvalidParameterError(
      "Informe o nome da música e, se souber, o artista (máximo de 160 caracteres).",
    );
  }

  return LYRIC_PROVIDERS.map(({ name, url }) => ({
    name,
    url: url(cleanQuery),
  }));
}

export default {
  name: "lyrics-search",
  description: "Encontra páginas oficiais de busca por letras de músicas.",
  commands: ["letra", "lyrics-search", "letra-musica"],
  usage: `${PREFIX}letra <música e artista>`,

  handle: async ({ fullArgs, sendReply }) => {
    const links = getLyricSearchLinks(fullArgs);
    await sendReply(
      `🎼 *BUSCA DE LETRAS*\n\n` +
        `Não posso reproduzir letras completas protegidas por direitos autorais. ` +
        `Abra um dos provedores para conferir a letra e os créditos do artista:\n\n` +
        links.map(({ name, url }) => `◈ ${name}: ${url}`).join("\n"),
    );
  },
};
