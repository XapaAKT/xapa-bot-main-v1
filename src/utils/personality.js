export const BOT_IDENTITY =
  "꧁༺𖤐⃟𝆺𝅥⃝🩸𝙐𝙇𝙌𝙐𝙄𝙊𝙍𝙍𝘼-𝘽𝙊𝙏🩸⃝𝆺𝅥⃟𖤐༻꧂";

const previousVariants = new Map();

export const personalityModes = Object.freeze({
  normal: {
    startup: [
      "Os sistemas estão ativos. O caos pode continuar.",
      "Conexão estabelecida. Sem fanfarra; podem seguir.",
      "Operacional. O resto depende de vocês.",
    ],
    welcome: [
      "⛓ @member chegou. Leia as regras na descrição; depois, fique à vontade para se apresentar.",
      "🩸 @member, a porta se abriu. Confira as regras e encontre seu lugar por aqui.",
    ],
    exit: [
      "⛓ @member saiu do grupo. Registro atualizado.",
      "🩸 @member deixou o grupo. O espaço fica por aqui.",
    ],
    completion: ["Feito.", "Resolvido.", "Pronto. Seguimos."],
  },
  sarcastic: {
    welcome: [
      "𖤐 @member, mais uma pessoa cruzou a porta. Consulte as regras do grupo e se apresente se quiser. Comporte-se — ou tente.",
    ],
    exit: ["𖤐 @member encerrou a passagem. Uma presença a menos; seguimos."],
    unknownCommand: (prefix) =>
      `𖤐 Esse comando não consta nos meus registros. Consulte ${prefix}menu.`,
  },
  serious: {
    permissionDenied: "⛓ Você não tem autoridade suficiente para isso.",
    adminsOnly: "⚙ Este comando está restrito aos administradores do grupo.",
    ownerOnly: "⛓ Apenas o dono do bot pode usar este comando.",
    disabledCommand: (reason) =>
      `⚙ Este comando está desativado no momento.\nMotivo: ${reason}`,
    temporaryFailure:
      "⚙ A sessão teve uma falha temporária. Aguarde um instante e tente novamente.",
    sessionFailure:
      "⚙ A conexão com o WhatsApp apresentou uma falha. A sessão está sendo verificada.",
    commandFailure:
      "⚙ Não foi possível concluir este comando. O erro foi registrado para análise.",
    apiFailure: (service) =>
      `⚙ Não consegui concluir a solicitação ao serviço ${service}. Tente novamente mais tarde.`,
  },
});

export function chooseVariant(group, variants) {
  if (!variants.length) {
    throw new RangeError(`Nenhuma mensagem cadastrada para "${group}".`);
  }

  if (variants.length === 1) {
    return variants[0];
  }

  const previousIndex = previousVariants.get(group);
  let index = Math.floor(Math.random() * variants.length);

  if (index === previousIndex) {
    index = (index + 1 + Math.floor(Math.random() * (variants.length - 1))) % variants.length;
  }

  previousVariants.set(group, index);
  return variants[index];
}

export const personalityMessages = {
  startup: () => chooseVariant("startup", personalityModes.normal.startup),
  unknownCommand: (prefix) => personalityModes.sarcastic.unknownCommand(prefix),
  permissionDenied: personalityModes.serious.permissionDenied,
  adminsOnly: personalityModes.serious.adminsOnly,
  ownerOnly: personalityModes.serious.ownerOnly,
  disabledCommand: personalityModes.serious.disabledCommand,
  temporaryFailure: personalityModes.serious.temporaryFailure,
  sessionFailure: personalityModes.serious.sessionFailure,
  commandFailure: personalityModes.serious.commandFailure,
  apiFailure: personalityModes.serious.apiFailure,
  welcome: () =>
    chooseVariant("welcome", [
      ...personalityModes.normal.welcome,
      ...personalityModes.sarcastic.welcome,
    ]),
  exit: () =>
    chooseVariant("exit", [
      ...personalityModes.normal.exit,
      ...personalityModes.sarcastic.exit,
    ]),
};

export function formatCommandResult(text) {
  if (typeof text !== "string") {
    return text;
  }

  const completedAction = text.match(
    /^([\s\S]*?)(?:\s+com sucesso)[!.]?(\*)?(\s*)$/i,
  );

  if (!completedAction) {
    return text;
  }

  const action = completedAction[1].trimEnd().replace(/[.!?]+$/, "");
  const completion = chooseVariant(
    "command-completion",
    personalityModes.normal.completion,
  );

  return `${action ? `${action}. ` : ""}${completion}${
    completedAction[2] || ""
  }${completedAction[3] || ""}`;
}
