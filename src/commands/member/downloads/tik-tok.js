import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

function extrairUsuario(entrada) {
  const bruto = String(entrada || "").trim().replace(/^@/, "");
  if (!bruto) return null;

  if (!/^https?:\/\//i.test(bruto)) {
    return /^[a-zA-Z0-9._]{1,24}$/.test(bruto) ? bruto : null;
  }

  try {
    const url = new URL(bruto);
    if (!/(^|\.)tiktok\.com$/i.test(url.hostname)) return null;
    const nome = url.pathname.match(/@([a-zA-Z0-9._]{1,24})/)?.[1];
    return nome || null;
  } catch {
    return null;
  }
}

async function api(caminho) {
  const resposta = await fetch(`https://www.tikwm.com${caminho}`, {
    headers: { "user-agent": UA, accept: "application/json" },
  });

  if (!resposta.ok) return null;

  const dados = await resposta.json().catch(() => null);
  return dados?.code === 0 ? dados.data : null;
}

function numero(valor) {
  const n = Number(valor);
  if (!Number.isFinite(n)) return "?";
  return n >= 1000000
    ? `${(n / 1000000).toFixed(1).replace(".", ",")}M`
    : n.toLocaleString("pt-BR");
}

export default {
  name: "tik-tok",
  description: "Mostra dados públicos de um perfil do TikTok.",
  commands: ["tik-tok", "ttk", "tik"],
  usage: `${PREFIX}tik-tok @usuario | ${PREFIX}tik-tok https://tiktok.com/@usuario`,

  handle: async ({ fullArgs, sendReply, sendImageFromBuffer, sendWaitReact }) => {
    const usuario = extrairUsuario(fullArgs);

    if (!usuario) {
      throw new InvalidParameterError(
        `Use ${PREFIX}tik-tok @usuario ou o link do perfil.`,
      );
    }

    await sendWaitReact();

    const dados = await api(
      `/api/user/info?unique_id=${encodeURIComponent(usuario)}`,
    ).catch(() => null);

    if (!dados?.user) {
      throw new WarningError(
        `Não consegui ler @${usuario}. Perfil inexistente ou a API recusou.`,
      );
    }

    const { user, stats } = dados;

    const legenda = `⛧━━━━━༺𖤐༻━━━━━⛓️
┃ 👤 *@${user.uniqueId}*${user.verified ? " ✅" : ""}
┃ 📛 ${user.nickname || "sem nome"}
┃
┃ 📝 ${user.signature || "sem bio"}
┃
┃ 👥 Seguidores: ${numero(stats?.followerCount)}
┃ 🔁 Seguindo: ${numero(stats?.followingCount)}
┃ ❤️ Curtidas: ${numero(stats?.heartCount)}
┃ 🎬 Vídeos: ${numero(stats?.videoCount)}
┃ ${user.privateAccount ? "🔒 Conta privada" : "🔓 Conta aberta"}
┃ 🔗 https://tiktok.com/@${user.uniqueId}
╰━━━━━━━🩸━━━━━━━╯
⛧━━━━━༺𖤐༻━━━━━⛓️`;

    const avatar = user.avatarLarger || user.avatarMedium;

    if (avatar) {
      try {
        const imagem = await fetch(avatar, { headers: { "user-agent": UA } });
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