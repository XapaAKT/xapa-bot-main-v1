import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { onlyNumbers } from "../../../utils/index.js";

const FUSO = {
  AC: "America/Rio_Branco", AL: "America/Maceio", AM: "America/Manaus",
  AP: "America/Belem", BA: "America/Bahia", CE: "America/Fortaleza",
  DF: "America/Sao_Paulo", ES: "America/Sao_Paulo", GO: "America/Sao_Paulo",
  MA: "America/Fortaleza", MG: "America/Sao_Paulo", MS: "America/Campo_Grande",
  MT: "America/Cuiaba", PA: "America/Belem", PB: "America/Fortaleza",
  PE: "America/Recife", PI: "America/Fortaleza", PR: "America/Sao_Paulo",
  RJ: "America/Sao_Paulo", RN: "America/Fortaleza", RO: "America/Porto_Velho",
  RR: "America/Boa_Vista", RS: "America/Sao_Paulo", SC: "America/Sao_Paulo",
  SE: "America/Maceio", SP: "America/Sao_Paulo", TO: "America/Araguaina",
};

function normalizar(entrada) {
  let digitos = onlyNumbers(entrada || "");

  if (digitos.startsWith("0055")) digitos = digitos.slice(4);
  else if (digitos.startsWith("55") && digitos.length > 11) digitos = digitos.slice(2);

  if (digitos.length === 10 || digitos.length === 11) return digitos;
  return null;
}

export default {
  name: "puxtell",
  description: "Consulta dados públicos de um número de telefone.",
  commands: ["puxtell", "puxa-tel", "telinfo"],
  usage: `${PREFIX}puxtell 5531997138522`,

  handle: async ({ fullArgs, sendReply, sendWaitReact, socket }) => {
    const numero = normalizar(fullArgs);

    if (!numero) {
      throw new InvalidParameterError(
        `Use ${PREFIX}puxtell com DDD. Exemplo: ${PREFIX}puxtell 5531997138522`,
      );
    }

    await sendWaitReact();

    const ddd = numero.slice(0, 2);
    const assinante = numero.slice(2);
    const celular = assinante.length === 9 && assinante.startsWith("9");

    const regiao = await fetch(`https://brasilapi.com.br/api/ddd/v1/${ddd}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

    if (!regiao?.state) {
      throw new WarningError(`DDD ${ddd} não encontrado.`);
    }

    const e164 = `+55${numero}`;
    const jid = `55${numero}@s.whatsapp.net`;

    let whats = null;
    try {
      const [resultado] = (await socket.onWhatsApp(jid)) || [];
      whats = resultado || null;
    } catch {
      whats = null;
    }

    const linhas = [
      "⛧━━━━━༺𖤐༻━━━━━⛓️",
      `┃ 📞 *${e164}*`,
      "┃",
      `┃ 📍 DDD ${ddd} — ${regiao.state}`,
      `┃ 🏙 ${(regiao.cities || []).slice(0, 8).join(", ")}`,
      `┃ 🕒 ${FUSO[regiao.state] || "America/Sao_Paulo"}`,
      `┃ 📱 ${celular ? "celular" : "fixo"}`,
      "┃",
      whats?.exists
        ? `┃ ✅ *WhatsApp ativo*${whats.notify ? `\n┃ 👤 Nome no perfil: ${whats.notify}` : ""}`
        : "┃ ❌ Sem WhatsApp detectado",
      whats?.isBusiness ? "┃ 🏢 Conta comercial" : "",
      "┃",
      "┃ 🔎 Nome civil exige API paga (CPFHub/Hub do Desenvolvedor).",
      "╰━━━━━━━🩸━━━━━━━╯",
      "⛧━━━━━༺𖤐༻━━━━━⛓️",
    ];

    await sendReply(linhas.filter(Boolean).join("\n"));
  },
};