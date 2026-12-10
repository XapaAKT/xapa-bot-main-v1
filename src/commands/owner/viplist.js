import fs from "fs";
import { PREFIX } from "../../config.js";

const VIP_FILE = "./assets/vip.json";

export default {
  name: "viplist",
  description: "Lista todos os usuários VIP.",
  commands: ["viplist"],
  usage: `${PREFIX}viplist`,

  handle: async ({ sendReply }) => {
    try {
      if (!fs.existsSync(VIP_FILE)) {
        return sendReply("⚙ A lista VIP ainda não foi criada.");
      }

      const vip = JSON.parse(fs.readFileSync(VIP_FILE));

      if (!vip.length) {
        return sendReply(`

𖤐 ULQUIORRA-BOT · LISTA VIP

Não há membros VIP ativos no momento.

`);
      }

      let texto = `
𖤐 ULQUIORRA-BOT · MEMBROS VIP

`;

      vip.forEach((user, i) => {
        texto += `
[${i + 1}]
▌Usuário: ${user.id.split("@")[0]}
▌Status: ${user.infinito ? "VIP permanente" : "VIP"}
▌Dias restantes: ${user.infinito ? "∞" : user.dias}

`;
      });

      texto += `
𖤐 ULQUIORRA-BOT · acesso registrado
`;

      await sendReply(texto);

    } catch (err) {
      console.error(err);

      await sendReply(`

⚙ Não foi possível consultar a lista VIP.

`);
    }
  },
};