import { PREFIX } from "../../../config.js";
import { InvalidParameterError, WarningError } from "../../../errors/index.js";
import { onlyNumbers } from "../../../utils/index.js";

const REGIOES = [
  "DF, GO, MT, MS, TO",
  "AC, AM, AP, PA, RO, RR",
  "CE, MA, PI",
  "AL, PB, PE, RN",
  "BA, SE",
  "MG",
  "ES, RJ",
  "SP",
  "PR, SC",
  "RS",
];

function valido(cpf) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;

  for (let tamanho = 9; tamanho < 11; tamanho++) {
    let soma = 0;
    for (let i = 0; i < tamanho; i++) {
      soma += Number(cpf[i]) * (tamanho + 1 - i);
    }
    const digito = ((soma * 10) % 11) % 10;
    if (digito !== Number(cpf[tamanho])) return false;
  }

  return true;
}

function idade(data) {
  const [dia, mes, ano] = String(data).split("/").map(Number);
  if (!dia || !mes || !ano) return null;

  const hoje = new Date();
  let anos = hoje.getFullYear() - ano;
  const antes =
    hoje.getMonth() + 1 < mes ||
    (hoje.getMonth() + 1 === mes && hoje.getDate() < dia);

  if (antes) anos--;
  return anos;
}

export default {
  name: "puxcpf",
  description: "Valida um CPF e consulta os dados cadastrais.",
  commands: ["puxcpf", "cpfinfo", "puxa-cpf"],
  usage: `${PREFIX}puxcpf 12345678909`,

  handle: async ({ fullArgs, sendReply, sendWaitReact }) => {
    const cpf = onlyNumbers(fullArgs || "");

    if (cpf.length !== 11) {
      throw new InvalidParameterError(
        `Envie os 11 dígitos. Exemplo: ${PREFIX}puxcpf 12345678909`,
      );
    }

    if (!valido(cpf)) {
      throw new WarningError("CPF inválido: dígito verificador não confere.");
    }

    await sendWaitReact();

    const mascarado = `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
    const chave = process.env.CPFHUB_API_KEY;

    const linhas = [
      "⛧━━━━━༺𖤐༻━━━━━⛓️",
      `┃ 🪪 *${mascarado}*`,
      "┃ ✅ dígito verificador válido",
      `┃ 🗺 Região fiscal: ${REGIOES[Number(cpf[8])]}`,
    ];

    if (!chave) {
      linhas.push(
        "┃",
        "┃ ⚠️ Sem CPFHUB_API_KEY no .env",
        "┃ A validação acima é local e funciona offline.",
        "┃ Para nome e nascimento, crie chave grátis em cpfhub.io (50/mês).",
        "╰━━━━━━━🩸━━━━━━━╯",
        "⛧━━━━━༺𖤐༻━━━━━━━⛧",
      );
      await sendReply(linhas.join("\n"));
      return;
    }

    const resposta = await fetch(`https://api.cpfhub.io/cpf/${cpf}`, {
      headers: { "x-api-key": chave },
    });

    const corpo = await resposta.json().catch(() => null);

    if (!resposta.ok || !corpo?.success) {
      const motivo =
        typeof corpo?.error === "string"
          ? corpo.error
          : corpo?.error?.message || `HTTP ${resposta.status}`;

      linhas.push("┃", `┃ ❌ Consulta falhou: ${motivo}`);
      linhas.push("╰━━━━━━━🩸━━━━━━━╯", "⛧━━━━━༺𖤐༻━━━━━━━⛧");
      await sendReply(linhas.join("\n"));
      return;
    }

    const dados = corpo.data;
    const anos = idade(dados.birthDate);

    linhas.push(
      "┃",
      `┃ 👤 *${dados.name}*`,
      `┃ 🎂 ${dados.birthDate}${anos !== null ? ` (${anos} anos)` : ""}`,
      `┃ ⚧ ${dados.gender === "M" ? "masculino" : "feminino"}`,
      "╰━━━━━━━🩸━━━━━━━╯",
      "⛧━━━━━༺𖤐༻━━━━━━━⛧",
    );

    await sendReply(linhas.join("\n"));
  },
};