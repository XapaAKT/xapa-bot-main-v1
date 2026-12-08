import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const CABECALHOS = {
  "user-agent": UA,
  "x-ig-app-id": "936619743392459",
  accept: "*/*",
  "accept-language": "pt-BR,pt;q=0.9,en;q=0.8",
  referer: "https://www.instagram.com/",
};

function extrairUsuario(entrada) {
  const bruto = String(entrada || "").trim();
  if (!bruto) return null;

  const semArroba = bruto.replace(/^@/, "");

  if (!/^https?:\/\//i.test(semArroba)) {
    return /^[a-zA-Z0-9._]{1,30}$/.test(semArroba) ? semArroba : null;
  }

  try {
    const url = new URL(semArroba);
    if (!/(^|\.)instagram\.com$/i.test(url.hostname)) return null;

    const [primeiro, segundo] = url.pathname.split("/").filter(Boolean);
    const reservados = ["p", "reel", "reels", "stories", "explore", "tv"];

    if (reservados.includes(primeiro?.toLowerCase())) {
      return segundo && /^[a-zA-Z0-9._]{1,30}$/.test(segundo) ? segundo : null;
    }

    return primeiro && /^[a-zA-Z0-9._]{1,30}$/.test(primeiro) ? primeiro : null;
  } catch {
    return null;
  }
}

async function json(url) {
  const resposta = await fetch(url, { headers: CABECALHOS });
  if (!resposta.ok) return null;
  return resposta.json().catch(() => null);
}

async function perfilApi(usuario) {
  for (const base of ["https://i.instagram.com", "https://www.instagram.com"]) {
    const dados = await json(
      `${base}/api/v1/users/web_profile_info/?username=${encodeURIComponent(usuario)}`,
    );

    if (dados?.data?.user) return dados.data.user;
  }

  return null;
}

async function perfilHtml(usuario) {
  const resposta = await fetch(
    `https://www.instagram.com/${encodeURIComponent(usuario)}/`,
    { headers: CABECALHOS },
  );

  if (!resposta.ok) return null;

  const html = await resposta.text();
  const descricao =
    html.match(/<meta property="og:description" content="([^"]+)"/)?.[1] ||
    html.match(/<meta name="description" content="([^"]+)"/)?.[1];
  const imagem = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];

  if (!descricao && !imagem) return null;

  const numeros = [...String(descricao).matchAll(/([\d.,]+)\s*(seguidor|seguindo|publica)/gi)];

  return {
    full_name:
      String(descricao || "")
        .split("(")[0]
        .replace(/^.*?Instagram.*?:\s*/i, "")
        .trim() || usuario,
    biography: String(descricao || "").replace(/"/g, ""),
    edge_followed_by: { count: numeros[0]?.[1] || "?" },
    edge_follow: { count: numeros[1]?.[1] || "?" },
    edge_owner_to_timeline_media: { count: numeros[2]?.[1] || "?" },
    profile_pic_url_hd: imagem,
    is_verified: false,
    is_private: /privad/i.test(String(descricao || "")),
  };
}

function numero(valor) {
  const n = Number(String(valor ?? "").replace(/[.,]/g, ""));
  return Number.isFinite(n) ? n.toLocaleString("pt-BR") : "?";
}

export default {
  name: "instagram",
  description: "Mostra dados públicos de um perfil do Instagram.",
  commands: ["instagram", "ig", "inst", "insta"],
  usage: `${PREFIX}instagram @usuario | ${PREFIX}instagram https://instagram.com/usuario`,

  handle: async ({ fullArgs, sendReply, sendImageFromBuffer, sendWaitReact }) => {
    const usuario = extrairUsuario(fullArgs);

    if (!usuario) {
      throw new InvalidParameterError(
        `Use ${PREFIX}instagram @usuario ou o link do perfil.`,
      );
    }

    await sendWaitReact();

    let perfil = null;
    try {
      perfil = (await perfilApi(usuario)) || (await perfilHtml(usuario));
    } catch {
      perfil = null;
    }

    if (!perfil) {
      throw new WarningError(
        `Não consegui ler @${usuario}. Perfil inexistente ou o Instagram bloqueou a consulta.`,
      );
    }

    const legenda = `⛧━━━━━༺𖤐༻━━━━━⛓️
┃ 👤 *@${usuario}*${perfil.is_verified ? " ✅" : ""}
┃ 📛 ${perfil.full_name || "sem nome"}
┃
┃ 📝 ${perfil.biography || "sem bio"}
┃
┃ 👥 Seguidores: ${numero(perfil.edge_followed_by?.count)}
┃ 🔁 Seguindo: ${numero(perfil.edge_follow?.count)}
┃ 🖼 Publicações: ${numero(perfil.edge_owner_to_timeline_media?.count)}
┃ ${perfil.is_private ? "🔒 Conta privada" : "🔓 Conta aberta"}
┃ ${perfil.is_business_account ? `🏷 ${perfil.category_name || "comercial"}` : ""}
┃ 🔗 https://instagram.com/${usuario}
╰━━━━━━━🩸━━━━━━━╯
⛧━━━━━༺𖤐༻━━━━━⛓️`;

    const avatar = perfil.profile_pic_url_hd || perfil.profile_pic_url;

    if (avatar) {
      try {
        const imagem = await fetch(avatar, { headers: CABECALHOS });
        if (imagem.ok) {
          await sendImageFromBuffer(Buffer.from(await imagem.arrayBuffer()), legenda);
          return;
        }
      } catch {
        /* cai no texto */
      }
    }

    await sendReply(legenda);
  },
};