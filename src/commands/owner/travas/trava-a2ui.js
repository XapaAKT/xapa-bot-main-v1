import { PREFIX } from "../../../config.js";
import { InvalidParameterError } from "../../../errors/index.js";
import { createNativeFlowButton } from "../../../utils/interactive.js";
import { sendA2UI } from "../../../utils/plugins/a2ui.js";

const A2UI_BASIC_CATALOG =
  "https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json";

const text = (id, value, variant = "body") => ({
  id,
  component: "Text",
  text: value,
  variant,
});

const pages = {
  inicio: {
    fallback: "Demonstração A2UI: layouts, formulários, mídia e ações.",
    components: [
      { id: "root", component: "Card", child: "content" },
      {
        id: "content",
        component: "Column",
        children: ["heading", "intro", "divider", "options", "note"],
      },
      {
        id: "heading",
        component: "Row",
        align: "center",
        children: ["icon", "title"],
      },
      { id: "icon", component: "Icon", name: "star" },
      text("title", "A2UI • mostruário", "h1"),
      text(
        "intro",
        "Explore exemplos interativos montados com componentes do catálogo básico.",
      ),
      { id: "divider", component: "Divider" },
      {
        id: "options",
        component: "List",
        listStyle: "unordered",
        children: ["layout-option", "form-option", "media-option", "action-option"],
      },
      text("layout-option", "Layout: cartões, linhas, colunas, abas e listas."),
      text("form-option", "Formulários: texto, escolhas, faixa e data/hora."),
      text("media-option", "Mídia: imagem, vídeo e áudio."),
      text("action-option", "Ações: botões com eventos e modal."),
      text(
        "note",
        "Use os botões abaixo para navegar. Os controles são exemplos; veja a ajuda para saber o que precisa de integração.",
        "caption",
      ),
    ],
    buttons: ["layout", "formulario", "midia"],
  },
  layout: {
    fallback: "A2UI: exemplos de layout, tipografia, ícones, listas e abas.",
    components: [
      { id: "root", component: "Card", child: "content" },
      {
        id: "content",
        component: "Column",
        children: [
          "heading",
          "intro",
          "divider",
          "styles-title",
          "style-h2",
          "style-body",
          "style-caption",
          "row-title",
          "sample-row",
          "list-title",
          "sample-list",
          "tabs-title",
          "sample-tabs",
          "tab-one",
          "tab-two",
        ],
      },
      {
        id: "heading",
        component: "Row",
        align: "center",
        children: ["icon", "title"],
      },
      { id: "icon", component: "Icon", name: "settings" },
      text("title", "Layouts e conteúdo", "h1"),
      text(
        "intro",
        "Combine componentes pequenos para organizar uma tela.",
      ),
      { id: "divider", component: "Divider" },
      text("styles-title", "Estilos de texto", "h2"),
      text("style-h2", "Título de seção (h2)", "h2"),
      text("style-body", "Texto normal para explicações e conteúdo.", "body"),
      text("style-caption", "Legenda ou observação curta.", "caption"),
      text("row-title", "Row + Card", "h2"),
      {
        id: "sample-row",
        component: "Row",
        align: "stretch",
        justify: "spaceBetween",
        children: ["card-one", "card-two"],
      },
      { id: "card-one", component: "Card", child: "card-one-content" },
      text("card-one-content", "Card A: agrupe conteúdo relacionado."),
      { id: "card-two", component: "Card", child: "card-two-content" },
      text("card-two-content", "Card B: organize opções lado a lado."),
      text("list-title", "List", "h2"),
      {
        id: "sample-list",
        component: "List",
        listStyle: "ordered",
        children: ["step-one", "step-two", "step-three"],
      },
      text("step-one", "Defina os componentes."),
      text("step-two", "Organize as relações por ID."),
      text("step-three", "Escolha o componente raiz."),
      text("tabs-title", "Tabs", "h2"),
      {
        id: "sample-tabs",
        component: "Tabs",
        tabs: [
          { title: "Resumo", child: "tab-one" },
          { title: "Detalhes", child: "tab-two" },
        ],
      },
      text("tab-one", "Conteúdo da aba de resumo."),
      text("tab-two", "Conteúdo da aba de detalhes."),
    ],
    buttons: ["formulario", "acoes", "inicio"],
  },
  formulario: {
    fallback: "A2UI: exemplos de campos, escolhas, slider e data/hora.",
    components: [
      { id: "root", component: "Card", child: "content" },
      {
        id: "content",
        component: "Column",
        children: [
          "heading",
          "intro",
          "name",
          "message",
          "email",
          "updates",
          "choice",
          "rating",
          "schedule",
          "note",
        ],
      },
      {
        id: "heading",
        component: "Row",
        align: "center",
        children: ["icon", "title"],
      },
      { id: "icon", component: "Icon", name: "edit" },
      text("title", "Formulários", "h1"),
      text(
        "intro",
        "O catálogo inclui entradas de texto e componentes para seleções.",
      ),
      {
        id: "name",
        component: "TextField",
        label: "Nome",
        value: "",
        variant: "shortText",
      },
      {
        id: "message",
        component: "TextField",
        label: "Mensagem",
        value: "",
        variant: "longText",
      },
      {
        id: "email",
        component: "TextField",
        label: "E-mail",
        value: "",
        variant: "shortText",
        validationRegexp: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$",
      },
      {
        id: "updates",
        component: "CheckBox",
        label: "Aceito receber novidades",
        value: false,
      },
      {
        id: "choice",
        component: "ChoicePicker",
        label: "Tema preferido",
        variant: "mutuallyExclusive",
        options: [
          { label: "Claro", value: "claro" },
          { label: "Escuro", value: "escuro" },
        ],
        value: [],
      },
      {
        id: "rating",
        component: "Slider",
        label: "Nível de detalhe",
        min: 0,
        max: 10,
        value: 6,
      },
      {
        id: "schedule",
        component: "DateTimeInput",
        label: "Data e horário",
        value: "",
        enableDate: true,
        enableTime: true,
      },
      text(
        "note",
        "Exemplo visual: validar, guardar e processar os valores exige integração com o bot.",
        "caption",
      ),
    ],
    buttons: ["layout", "acoes", "inicio"],
  },
  midia: {
    fallback: "A2UI: exemplos de imagem, vídeo e áudio.",
    components: [
      { id: "root", component: "Card", child: "content" },
      {
        id: "content",
        component: "Column",
        children: ["heading", "intro", "image-title", "image", "video", "audio", "note"],
      },
      {
        id: "heading",
        component: "Row",
        align: "center",
        children: ["icon", "title"],
      },
      { id: "icon", component: "Icon", name: "photo" },
      text("title", "Mídia", "h1"),
      text(
        "intro",
        "Os componentes de mídia recebem URLs que o cliente precisa conseguir acessar.",
      ),
      text("image-title", "Image • imagem ilustrativa", "h2"),
      {
        id: "image",
        component: "Image",
        url: "https://placehold.co/640x240/png?text=Exemplo+A2UI",
        description: "Imagem ilustrativa para a demonstração",
        fit: "cover",
        variant: "mediumFeature",
      },
      {
        id: "video",
        component: "Video",
        url: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
      },
      {
        id: "audio",
        component: "AudioPlayer",
        url: "https://interactive-examples.mdn.mozilla.net/media/cc0-audio/t-rex-roar.mp3",
        description: "Áudio de demonstração",
      },
      text(
        "note",
        "Em produção, troque os endereços de exemplo por URLs estáveis e acessíveis aos usuários.",
        "caption",
      ),
    ],
    buttons: ["layout", "formulario", "inicio"],
  },
  acoes: {
    fallback: "A2UI: exemplo de botão, evento e modal; conecte o evento ao bot.",
    components: [
      { id: "root", component: "Card", child: "content" },
      {
        id: "content",
        component: "Column",
        children: ["heading", "intro", "button", "modal", "note"],
      },
      {
        id: "heading",
        component: "Row",
        align: "center",
        children: ["icon", "title"],
      },
      { id: "icon", component: "Icon", name: "edit" },
      text("title", "Ações e modal", "h1"),
      text(
        "intro",
        "Um botão A2UI pode disparar um evento; um modal relaciona um gatilho ao conteúdo.",
      ),
      {
        id: "button",
        component: "Button",
        child: "button-label",
        variant: "primary",
        action: {
          event: {
            name: "a2ui_demo_action",
            context: { source: "showcase" },
          },
        },
      },
      text("button-label", "Exemplo de ação"),
      {
        id: "modal",
        component: "Modal",
        trigger: "button",
        content: "modal-content",
      },
      { id: "modal-content", component: "Card", child: "modal-text" },
      text("modal-text", "Conteúdo que o modal pode exibir."),
      text(
        "note",
        "Este botão envia o evento a2ui_demo_action como exemplo. O comando não trata esse evento; implemente um handler para executar uma ação real.",
        "caption",
      ),
    ],
    buttons: ["layout", "formulario", "inicio"],
  },
};

const buttonLabels = {
  inicio: "🏠 Início",
  layout: "🧱 Layout",
  formulario: "📝 Formulários",
  midia: "🖼️ Mídia",
  acoes: "⚡ Ações",
};

function createNavigationButtons(prefix, destinations) {
  return destinations.map((destination) =>
    createNativeFlowButton("quick_reply", {
      display_text: buttonLabels[destination],
      id:
        destination === "inicio"
          ? `${prefix}a2ui`
          : `${prefix}a2ui ${destination}`,
    }),
  );
}

function sendTextReply(sendReply, prefix, subcommand) {
  if (subcommand === "recursos") {
    return sendReply(
      [
        "*Exemplos do catálogo básico A2UI:*",
        "• Layout: Card, Row, Column, Divider, List e Tabs.",
        "• Conteúdo: Text com estilos, Icon e Image.",
        "• Mídia: Video e AudioPlayer.",
        "• Formulários: TextField, CheckBox, ChoicePicker, Slider e DateTimeInput.",
        "• Interação: Button com evento e Modal.",
        "• Avançado: vinculação a modelo de dados, listas dinâmicas e validações.",
        "",
        `Veja as páginas: ${prefix}a2ui layout, ${prefix}a2ui formulario, ${prefix}a2ui midia e ${prefix}a2ui acoes.`,
        "Campos e eventos precisam ser conectados ao processamento do bot; o suporte visual também depende do cliente WhatsApp.",
      ].join("\n"),
    );
  }

  if (subcommand === "ajuda") {
    return sendReply(
      [
        `Use *${prefix}a2ui* para abrir o índice.`,
        `Use *${prefix}a2ui recursos* para ver as possibilidades do catálogo.`,
        `Páginas: *${prefix}a2ui layout*, *${prefix}a2ui formulario*, *${prefix}a2ui midia* e *${prefix}a2ui acoes*.`,
        "",
        "Os botões de navegação são respostas rápidas do WhatsApp. Os controles dentro das superfícies ilustram a interface; o tratamento de campos e eventos precisa ser implementado no bot.",
      ].join("\n"),
    );
  }

  return null;
}

export default {
  name: "a2ui",
  description: "Mostra exemplos de componentes e recursos do catálogo A2UI.",
  commands: ["a2ui", "a2ui-demo"],
  usage: `${PREFIX}a2ui [recursos|ajuda|layout|formulario|midia|acoes]`,
  handle: async ({ socket, remoteJid, args, prefix, sendReply }) => {
    const activePrefix = prefix || PREFIX;
    const subcommand = args?.[0]?.toLowerCase() || "inicio";

    if (subcommand === "recursos" || subcommand === "ajuda") {
      await sendTextReply(sendReply, activePrefix, subcommand);
      return;
    }

    const page = Object.prototype.hasOwnProperty.call(pages, subcommand)
      ? pages[subcommand]
      : null;
    if (!page) {
      throw new InvalidParameterError(
        `Use ${activePrefix}a2ui, ${activePrefix}a2ui recursos ou ${activePrefix}a2ui ajuda.`,
      );
    }

    await sendA2UI(socket, remoteJid, {
      data: {
        version: "v0.9",
        createSurface: {
          root: "root",
          catalogId: A2UI_BASIC_CATALOG,
          components: page.components,
        },
      },
      text: page.fallback,
      buttons: createNavigationButtons(activePrefix, page.buttons),
    });
  },
};
