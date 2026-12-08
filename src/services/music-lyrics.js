/**
 * Letras por múltiplas fontes com preferência por versão não censurada.
 * Fontes: LRCLIB (API aberta), lyrics.ovh, Genius (busca pública + HTML).
 */
import { errorLog } from "../utils/logger.js";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const TIMEOUT = 12000;

const PALAVROES = [
  "fuck", "fucking", "shit", "bitch", "damn", "nigga", "ass", "hoe",
  "caralho", "porra", "merda", "foda", "foder", "puta", "buceta", "piroca",
  "cacete", "desgraça", "viado", "krl", "poha", "carai",
];

const RE_MARCA_CLEAN = /\b(clean|censurad[ao]|sem censura|explicit)\b/i;

function normalizar(texto) {
  return String(texto || "")
    .replace(/\r/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function pontuar(letra, titulo = "") {
  const alvo = letra.toLowerCase();
  let ponto = 0;

  for (const palavra of PALAVROES) {
    const achados = alvo.split(palavra).length - 1;
    ponto += Math.min(6, achados);
  }

  if (RE_MARCA_CLEAN.test(titulo)) ponto -= 10;
  if (letra.length > 400) ponto += 5;
  if (letra.length > 2500) ponto += 5;

  return ponto;
}

async function pegar(url, init = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: { "user-agent": UA, ...(init.headers || {}) },
    });
  } finally {
    clearTimeout(timer);
  }
}

/* ── LRCLIB: letras de álbum, quase sempre a versão explícita ────────── */
async function viaLrclib(query) {
  const resposta = await pegar(
    `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`,
    { headers: { accept: "application/json" } },
  );

  if (!resposta.ok) return [];

  const lista = await resposta.json();

  return (Array.isArray(lista) ? lista : [])
    .filter((item) => item?.plainLyrics)
    .slice(0, 4)
    .map((item) => ({
      titulo: item.trackName || query,
      artista: item.artistName || "Desconhecido",
      letra: normalizar(item.plainLyrics),
      fonte: "LRCLIB",
    }));
}

/* ── lyrics.ovh: rápido, mas costuma devolver versão limpa ───────────── */
async function viaLyricsOvh(query) {
  const partes = query.split(/\s+-\s+|\s+–\s+/);
  const artista = partes.length > 1 ? partes[0] : query.split(/\s+/)[0];
  const faixa = partes.length > 1 ? partes.slice(1).join(" ") : query;

  const resposta = await pegar(
    `https://api.lyrics.ovh/v1/${encodeURIComponent(
      artista,
    )}/${encodeURIComponent(faixa)}`,
  );

  if (!resposta.ok) return [];

  const dados = await resposta.json();
  if (!dados?.lyrics) return [];

  return [
    {
      titulo: faixa,
      artista,
      letra: normalizar(dados.lyrics),
      fonte: "lyrics.ovh",
    },
  ];
}

/* ── GENIUS: busca pública, sem chave, HTML com data-lyrics-container ── */
function limparHtml(html) {
  return normalizar(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/\n?Embed\n?$/i, ""),
  );
}

async function viaGenius(query) {
  const busca = await pegar(
    `https://genius.com/api/search/multi?q=${encodeURIComponent(query)}`,
    { headers: { accept: "application/json" } },
  );

  if (!busca.ok) return [];

  const dados = await busca.json();
  const secoes = dados?.response?.sections || [];
  const musicas = secoes
    .flatMap((secao) => secao.hits || [])
    .filter((hit) => hit?.type === "song" && hit?.result?.url)
    .slice(0, 3);

  const resultados = [];

  for (const hit of musicas) {
    try {
      const pagina = await pegar(hit.result.url);
      if (!pagina.ok) continue;

      const html = (await pagina.text()).slice(0, 1_500_000);
      const blocos = [...html.matchAll(/data-lyrics-container="true"[^>]*>([\s\S]*?)<\/div>/g)];

      if (!blocos.length) continue;

      resultados.push({
        titulo: hit.result.title || query,
        artista: hit.result.primary_artist?.name || "Desconhecido",
        letra: limparHtml(blocos.map((bloco) => bloco[1]).join("\n")),
        fonte: "Genius",
      });
    } catch (erro) {
      errorLog(`[LYRICS/GENIUS] ${erro.message}`);
    }
  }

  return resultados;
}

export async function scrapeLyrics(query, opts = {}) {
  const { preferirLiberada = true } = opts;

  const listas = await Promise.allSettled([
    viaLrclib(query),
    viaLyricsOvh(query),
    viaGenius(query),
  ]);

  const candidatos = listas
    .filter((item) => item.status === "fulfilled")
    .flatMap((item) => item.value)
    .filter((item) => item.letra && item.letra.length > 80)
    .map((item) => ({ ...item, ponto: pontuar(item.letra, item.titulo) }));

  if (!candidatos.length) {
    throw new Error("Não encontrei a letra dessa faixa.");
  }

  const ordenados = candidatos.sort((a, b) =>
    preferirLiberada ? b.ponto - a.ponto : a.ponto - b.ponto,
  );

  const melhor = ordenados[0];

  return {
    title: melhor.titulo,
    artist: melhor.artista,
    lyrics: melhor.letra,
    source: melhor.fonte,
    explicit: melhor.ponto > 4,
  };
}