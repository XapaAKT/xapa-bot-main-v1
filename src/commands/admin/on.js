import { PREFIX, OWNER_LID } from "../../config.js";
import { WarningError } from "../../errors/index.js";
import {
  activateGroup,
  isGroupOwnerOnlyOn,
  setGroupOwnerOnlyOn,
} from "../../utils/database.js";

export default {
  name: "on",
  description: "Ativa o bot no grupo",
  commands: ["on"],
  usage: `${PREFIX}on`,

  /**
   * @param {CommandHandleProps} props
   */
  handle: async ({
    sendSuccessReply,
    remoteJid,
    isGroup,
    userLid,
  }) => {
    if (!isGroup) {
      throw new WarningError(
        "⚠️ Esse comando só pode ser usado dentro de um grupo."
      );
    }

    // Verifica se é o DONO DO BOT
    const normalizedUserLid = userLid?.replace(/:[0-9]+(?=@)/, "");
    const normalizedOwnerLid = OWNER_LID?.replace(/:[0-9]+(?=@)/, "");
    const isOwner = normalizedUserLid === normalizedOwnerLid;

    if (isGroupOwnerOnlyOn(remoteJid) && !isOwner) {
      throw new WarningError(
        "⚠️ O bot foi desligado pelo dono com `off all`. Apenas o dono pode ativá-lo novamente."
      );
    }

    // ATIVA O BOT
    activateGroup(remoteJid);
    setGroupOwnerOnlyOn(remoteJid, false);

    // ============================================================
    // DONO DO BOT
    // ============================================================
    if (isOwner) {
      await sendSuccessReply(
`⛧━━━━━༺𖤐༻━━━━━⛓️━━━━━༺𖤐༻━━━━━⛧
┃
┃  🩸 *ULQUIORRA-BOT ESTÁ DE VOLTA*
┃
┃  O dono autorizou o retorno.
┃  Os sistemas estão ativos. ⚙
┃
┃  ⛓️ *STATUS :: ONLINE*
┃
┃  O grupo pode voltar
┃  a usar os comandos.
┃
┃  Sem cerimônia: podem seguir.
┃
⛧━━━━━༺𖤐༻━━━━━⛓️━━━━━༺𖤐༻━━━━━⛧`
      );

      return;
    }

    // ============================================================
    // ADM
    // ============================================================
    await sendSuccessReply(
`⛧━━━━━༺𖤐༻━━━━━⛓️━━━━━༺𖤐༻━━━━━⛧
┃
┃  🤡 *COMUNICADO OFICIAL* 🤡
┃
┃  O administrador reativou
┃  o ULQUIORRA-BOT neste grupo.
┃
┃  Os comandos estão disponíveis
┃  novamente. Usem com juízo.
┃
┃  ⛓️ *BOT RELIGADO NA MARRA* ⛓️
┃
┃  Podem voltar a usar.
┃  E ADM, da próxima vez chora
┃  com áudio que é mais engraçado.
┃
⛧━━━━━༺𖤐༻━━━━━⛓️━━━━━༺𖤐༻━━━━━⛧`
    );
  },
};