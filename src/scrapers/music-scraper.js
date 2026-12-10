/**
 * Attribution: ULQUIORRA-BOT integration by Xapa; search metadata via yt-search;
 * extraction via yt-dlp-wrap and yt-dlp. Source platform: YouTube.
 * Media rights remain with the original uploaders and rights holders.
 */
import { existsSync } from "node:fs";
import { mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import yts from "yt-search";
import YTDlpWrapModule from "yt-dlp-wrap";
import { ASSETS_DIR } from "../config.js";

const TEMP_AUDIO_DIR = path.join(ASSETS_DIR, "temp");
const YTDLP_PATH = path.resolve(
  process.cwd(),
  "node_modules",
  ".cache",
  "yt-dlp.exe",
);
const YTDlpWrap =
  YTDlpWrapModule.default?.default ||
  YTDlpWrapModule.default ||
  YTDlpWrapModule;
let ytDlpPromise;

/* ── PONTUAÇÃO DE VERSÃO ───────────────────────────────────────────────
   O YouTube está cheio de versão censurada, rádio edit e Kidz Bop.
   Estes padrões decidem o que sobe e o que afunda na lista.
   Mexa aqui se quiser inverter a preferência. */
const RE_LIBERADA =
  /\b(explicit|uncensored|sem censura|parental advisory|album version|dirty)\b/i;
const RE_CENSURADA =
  /\b(clean|censored|censurad[ao]|radio edit|kidz bop|lyrics clean|sem palavr)/i;
const RE_LIXO =
  /\b(cover|karaoke|instrumental|slowed|reverb|8d|tutorial|aula)\b/i;
const RE_OFICIAL = /\b(official (audio|video|music)|topic)\b/i;

function segundos(video) {
  if (Number.isFinite(video.seconds)) return video.seconds;
  const [m, s] = String(video.duration?.timestamp || "").split(":").reverse();
  const total = Number(m || 0) * 60 + Number(s || 0);
  return Number.isFinite(total) ? total : 0;
}

function pontuar(video, termo) {
  const titulo = `${video.title || ""} ${video.author?.name || ""}`;
  let ponto = 0;

  if (RE_LIBERADA.test(titulo)) ponto += 70;
  if (RE_CENSURADA.test(titulo)) ponto -= 70;
  if (RE_OFICIAL.test(titulo)) ponto += 25;
  if (RE_LIXO.test(titulo)) ponto -= 30;

  if (termo) {
    const palavras = termo.toLowerCase().split(/\s+/).filter(Boolean);
    const alvo = titulo.toLowerCase();
    const bateram = palavras.filter((p) => alvo.includes(p)).length;
    ponto += (bateram / Math.max(1, palavras.length)) * 40;
  }

  ponto += Math.min(25, Math.log10((video.views || 1) + 1) * 4);

  const dur = segundos(video);
  if (dur && (dur < 45 || dur > 720)) ponto -= 25;
  if (video.ago && /year/i.test(String(video.ago))) ponto += 3;

  return ponto;
}

function toVideoData(video) {
  return {
    videoId: video.videoId,
    url: video.url,
    title: video.title || "Música",
    author: video.author?.name || "Desconhecido",
    duration: video.duration?.timestamp || "Desconhecida",
    seconds: segundos(video),
    thumbnail: video.thumbnail,
    views: video.views,
    ago: video.ago,
    releaseDate: video.uploadedAt || video.publishedAt,
  };
}

/* ── BUSCA ─────────────────────────────────────────────────────────────
   `preferirLiberada` (padrão true) roda variações e junta tudo.
   Com false, a ordem inverte e a versão limpa sobe. */
export async function searchMusic(query, limit = 5, opts = {}) {
  const { preferirLiberada = true } = opts;
  const variantes = preferirLiberada
    ? [query, `${query} explicit`, `${query} uncensored`]
    : [query, `${query} clean`];

  const listas = await Promise.allSettled(variantes.map((v) => yts(v)));
  const vistos = new Set();
  const candidatos = [];

  for (const lista of listas) {
    if (lista.status !== "fulfilled") continue;
    for (const video of lista.value.videos || []) {
      if (!video?.videoId || !video?.url || vistos.has(video.videoId)) continue;
      vistos.add(video.videoId);
      candidatos.push({ ...video, ponto: pontuar(video, query) });
    }
  }

  return candidatos
    .sort((a, b) => b.ponto - a.ponto)
    .slice(0, limit)
    .map(toVideoData);
}

async function findVideo(query, opts = {}) {
  const videoId = getYoutubeVideoId(query);

  if (videoId) {
    return { ...toVideoData({ url: query, videoId }), videoId };
  }

  const [melhor] = await searchMusic(query, 1, opts);

  if (!melhor?.url) {
    throw new Error("Nenhuma música foi encontrada.");
  }

  return melhor;
}

export function getYoutubeVideoId(value) {
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();

    if (hostname === "youtu.be") {
      return url.pathname.split("/").filter(Boolean)[0] || null;
    }

    if (hostname !== "youtube.com" && !hostname.endsWith(".youtube.com")) {
      return null;
    }

    if (url.searchParams.get("v")) return url.searchParams.get("v");

    const match = url.pathname.match(/\/(?:shorts|embed|live)\/([^/?]+)/);
    return match?.[1] || null;
  } catch {
    return null;
  }
}

async function getYtDlp() {
  ytDlpPromise ??= (async () => {
    await mkdir(path.dirname(YTDLP_PATH), { recursive: true });

    if (!existsSync(YTDLP_PATH)) {
      await YTDlpWrap.downloadFromGithub(YTDLP_PATH, undefined, "win32");
    }

    return new YTDlpWrap(YTDLP_PATH);
  })();

  return ytDlpPromise;
}

export async function scrapeMusic(query, opts = {}) {
  const video = await getMusicInfo(query, opts);
  await mkdir(TEMP_AUDIO_DIR, { recursive: true });

  const filePath = path.join(
    TEMP_AUDIO_DIR,
    `play-audio-${Date.now()}-${Math.random().toString(36).slice(2)}.mp3`,
  );

  try {
    const ytDlp = await getYtDlp();
    const info = await ytDlp.getVideoInfo([
      video.url,
      "--no-playlist",
      "--js-runtimes",
      "node",
      "--format",
      "bestaudio/best",
    ]);

    await ytDlp.execPromise([
      video.url,
      "--no-playlist",
      "--js-runtimes",
      "node",
      "--format",
      "bestaudio/best",
      "--extract-audio",
      "--audio-format",
      "mp3",
      "--audio-quality",
      "0",
      "--output",
      filePath,
      "--no-warnings",
    ]);

    return {
      ...video,
      title: info.title || video.title || "Música",
      author: info.uploader || video.author || "Desconhecido",
      duration: info.duration_string || video.duration || "Desconhecida",
      thumbnail: info.thumbnail || video.thumbnail,
      views: info.view_count ?? video.views,
      releaseDate: info.release_date || video.releaseDate,
      filePath,
    };
  } catch (error) {
    await unlink(filePath).catch(() => {});
    throw new Error(`Não foi possível baixar o áudio: ${error.message}`);
  }
}

export async function getMusicInfo(query, opts = {}) {
  const video = await findVideo(query.trim(), opts);
  const ytDlp = await getYtDlp();
  const info = await ytDlp.getVideoInfo([
    video.url,
    "--no-playlist",
    "--js-runtimes",
    "node",
    "--format",
    "bestaudio/best",
  ]);

  return {
    ...video,
    title: info.title || video.title || "Música",
    author: info.uploader || video.author || "Desconhecido",
    duration: info.duration_string || video.duration || "Desconhecida",
    thumbnail: info.thumbnail || video.thumbnail,
    views: info.view_count ?? video.views,
    releaseDate: info.release_date || video.releaseDate,
  };
}

export async function scrapeVideo(query, opts = {}) {
  const video = await findVideo(query.trim(), opts);
  await mkdir(TEMP_AUDIO_DIR, { recursive: true });

  const filePath = path.join(
    TEMP_AUDIO_DIR,
    `play-video-${Date.now()}-${Math.random().toString(36).slice(2)}.mp4`,
  );

  try {
    const ytDlp = await getYtDlp();
    const info = await ytDlp.getVideoInfo([
      video.url,
      "--no-playlist",
      "--js-runtimes",
      "node",
      "--format",
      "bestvideo+bestaudio/best",
    ]);

    await ytDlp.execPromise([
      video.url,
      "--no-playlist",
      "--js-runtimes",
      "node",
      "--format",
      "bestvideo+bestaudio/best",
      "--merge-output-format",
      "mp4",
      "--output",
      filePath,
      "--no-warnings",
    ]);

    return {
      ...video,
      title: info.title || video.title || "Vídeo",
      author: info.uploader || video.author || "Desconhecido",
      duration: info.duration_string || video.duration || "Desconhecida",
      thumbnail: info.thumbnail || video.thumbnail,
      filePath,
    };
  } catch (error) {
    await unlink(filePath).catch(() => {});
    throw new Error(`Não foi possível baixar o vídeo: ${error.message}`);
  }
}

export async function removeScrapedFile(filePath) {
  await unlink(filePath).catch(() => {});
}