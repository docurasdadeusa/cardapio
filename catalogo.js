/*
  Doçuras da Deusa · catálogo da loja (versão de teste)

  Produtos, preços, horários e textos. Preços, tamanhos, modelos e regras
  vêm do cardápio atual (index-final.html e cardapio-festas.html).
  O almoço do dia continua vindo da planilha, pelo mesmo motor do site atual.
*/
window.CATALOGO = {
  config: {
    whatsapp: "5581996055239",
    whatsappTexto: "(81) 99605-5239",
    instagram: "docurasdadeusaa",
    endereco: "Rua Barão de Mamoré, 327, Várzea, Recife",
    referencia: "Retirada na Várzea, perto do Instituto Ricardo Brennand",

    // Motor do almoço (mesmo do site atual): cardápio do dia, reservas e eventos da página inicial.
    motor: "https://script.google.com/macros/s/AKfycbwU5ORPHXnLrE85dGB40V_SptBGZvZz8fPIaPBxkl7v01_YJqSs7zlAWbgoMQ9TlBsX/exec",
    // Apps Script "Cardápio" (mesmo do site atual): eventos de encomendas e festas.
    cardapio: "https://script.google.com/macros/s/AKfycbyvdp6hWmXhuwvG_M0Rq7pjRxItGswQXScrRBO5Wri7uauZ-omdeB8KO2l_0EAqdGR_/exec",

    // Modo de teste: faixa de teste, reserva de almoço simulada (não grava na planilha)
    // e eventos marcados como internos. Mude para false ao publicar de verdade.
    modoTeste: false
  },

  almoco: {
    // Foto do prato pela palavra no nome da proteína que vem da planilha.
    fotos: [
      [/strogonoff|estrogonofe/i, "img/almoco-strogonoff.webp"],
      [/xadrez/i, "img/almoco-frango-xadrez.webp"],
      [/acebolad/i, "img/almoco-frango-acebolado.webp"],
      [/lasanha/i, "img/almoco-lasanha.webp"],
      [/panqueca/i, "img/almoco-panqueca.webp"],
      [/frango assado|assado/i, "img/almoco-frango-assado.webp"],
      [/carne de panela|panela/i, "img/almoco-carne-panela.webp"]
    ],
    politica: "Cancelamento até as 11h do dia, com devolução total. Depois das 11h o prato já foi separado e não há devolução."
  },

  encomenda: {
    diasUteisMinimos: 3,
    sinal: 0.5,
    minPorSabor: 20,
    passo: 5,
    // Retirada de encomendas (0 = domingo). De 30 em 30 minutos.
    horario: { 0: [8, 12], 1: [8, 18], 2: [8, 18], 3: [8, 18], 4: [8, 18], 5: [8, 18], 6: [8, 16] },
    boloKg: { min: 1, max: 2.5, passo: 0.5 },

    kits: [
      { id: "essencial",  nome: "Essencial",  pessoas: 10, kg: 1,   sal: 60,  doc: 30, opSal: 2, opDoc: 2, preco: 169, selo: "Mais visto" },
      { id: "classico",   nome: "Clássico",   pessoas: 15, kg: 1.5, sal: 75,  doc: 45, opSal: 2, opDoc: 2, preco: 253, selo: "Recomendado" },
      { id: "celebracao", nome: "Celebração", pessoas: 20, kg: 2,   sal: 100, doc: 60, opSal: 3, opDoc: 3, preco: 338 },
      { id: "supremo",    nome: "Supremo",    pessoas: 25, kg: 2.5, sal: 125, doc: 75, opSal: 4, opDoc: 4, preco: 423 }
    ],

    bolos: [
      { id: "red_velvet", nome: "Red Velvet", desc: "Massa vermelha com recheio de Ninho e geleia de morango.", kg: 86 },
      { id: "ninho_morango", nome: "Ninho com morango", desc: "Massa de chocolate com recheio de Ninho e geleia de morango.", kg: 86 },
      { id: "ninho_nutella", nome: "Ninho com Nutella", desc: "Massa de chocolate com recheio de Ninho e Nutella.", kg: 86 },
      { id: "sensacao", nome: "Sensação de morango", desc: "Massa de chocolate com recheio de chocolate cremoso e geleia de morango.", kg: 86 },
      { id: "maracuja", nome: "Maracujá com chocolate", desc: "Massa de chocolate com recheio de maracujá e chocolate.", kg: 86 },
      { id: "limao_siciliano", nome: "Limão siciliano", desc: "Massa de baunilha com recheio de creme de limão siciliano.", kg: 86 },
      { id: "choc_branco", nome: "Chocolate branco", desc: "Massa de baunilha com recheio de chocolate branco cremoso.", kg: 75 },
      { id: "doce_leite", nome: "Doce de leite crocante", desc: "Massa de baunilha com recheio de doce de leite e crocante de amendoim.", kg: 75 },
      { id: "choc_crocante", nome: "Chocolate crocante", desc: "Massa de chocolate com recheio de chocolate e crocante de amendoim.", kg: 75 },
      { id: "alpino", nome: "Chocolate Alpino", desc: "Massa de chocolate com recheio de brigadeiro cremoso de Alpino.", kg: 75, selo: "Mais visto" },
      { id: "ninho_oreo", nome: "Ninho com Oreo", desc: "Massa de baunilha com recheio de Ninho com Oreo.", kg: 75 }
    ],

    paleta: [
      { id: "branco", nome: "branco", hex: "#FFFFFF" }, { id: "offwhite", nome: "off white", hex: "#F4EDE1" },
      { id: "rosabebe", nome: "rosa bebê", hex: "#F7C9D4" }, { id: "rosa", nome: "rosa", hex: "#EE8FAE" },
      { id: "pink", nome: "pink", hex: "#D92B68" }, { id: "vermelho", nome: "vermelho", hex: "#C62828" },
      { id: "lilas", nome: "lilás", hex: "#C3A6D8" }, { id: "azulbebe", nome: "azul bebê", hex: "#BFE3F2" },
      { id: "azul", nome: "azul", hex: "#2F8FD0" }, { id: "verdementa", nome: "verde menta", hex: "#A8DCC4" },
      { id: "verdeoliva", nome: "verde oliva", hex: "#7A8450" }, { id: "amarelo", nome: "amarelo", hex: "#F6D86B" },
      { id: "terracota", nome: "terracota", hex: "#C98663" }, { id: "chocolate", nome: "chocolate", hex: "#7B5443" },
      { id: "cinza", nome: "cinza", hex: "#BFC2C7" }, { id: "azulcinza", nome: "azul acinzentado", hex: "#9AAEBB" }
    ],

    modelos: [
      { id: "lacos", nome: "Laços", partes: [["Base", "rosa"], ["Corações", "branco"], ["Laços", "branco"]] },
      { id: "bordas", nome: "Bordas clássicas", partes: [["Base", "azulbebe"], ["Bordas", "branco"]], selo: "Mais visto" },
      { id: "texturizado", nome: "Texturizado com pérolas", partes: [["Base", "verdeoliva"], ["Pérolas", "branco"]] },
      { id: "espatulado", nome: "Espatulado", partes: [["Base", "branco"], ["Espatulado", "azul"]] },
      { id: "margaridas", nome: "Margaridas", partes: [["Base", "amarelo"], ["Flores", "branco"], ["Folhas", "verdeoliva"]] },
      { id: "pinceladas", nome: "Pinceladas", partes: [["Base", "branco"], ["Pincelada 1", "rosabebe"], ["Pincelada 2", "pink"]] },
      { id: "numero", nome: "Número pincelado", partes: [["Base", "branco"], ["Número", "terracota"]] },
      { id: "drip", nome: "Drip com rosetas", partes: [], fixo: true },
      { id: "borda", nome: "Borda dourada", partes: [["Base", "azulcinza"]] },
      { id: "granulado", nome: "Rosetas com granulado", partes: [], fixo: true },
      { id: "listrado", nome: "Listrado com recorte", partes: [["Base", "branco"], ["Recorte", "verdeoliva"]] },
      { id: "faixa", nome: "Duas cores com dourado", partes: [["Parte de cima", "branco"], ["Parte de baixo", "cinza"]] }
    ],
    notaFoto: "Você envia a foto do modelo pelo WhatsApp ao finalizar. Avaliamos se conseguimos fazer e se há custo adicional antes de confirmar o pedido.",
    notaOutra: "Cores da paleta não têm custo adicional. \"Outra cor\" passa por avaliação e pode ter custo adicional.",
    notaTopo: "Valor à parte. Envie pelo WhatsApp, ao finalizar, uma foto ou ideia do topo e o nome e a idade, se houver. O fornecedor responde em até 2 dias úteis.",

    salgados: [
      { id: "coxinha", nome: "Coxinha de frango", preco: 1.2 },
      { id: "bolinho_queijo", nome: "Bolinho de queijo", preco: 1.2 },
      { id: "pastel_carne", nome: "Pastel de carne", preco: 1.2 },
      { id: "pastel_queijo", nome: "Pastel de queijo", preco: 1.2 },
      { id: "empada", nome: "Empada de frango", preco: 1.2 },
      { id: "quiche", nome: "Quiche de queijo", preco: 1.2 }
    ],
    doces: [
      { id: "brigadeiro", nome: "Brigadeiro", preco: 1.6 },
      { id: "ninho_nutella_d", nome: "Ninho com Nutella", preco: 1.6 },
      { id: "bem_casado", nome: "Bem casado", preco: 1.6 },
      { id: "surpresa_uva", nome: "Surpresa de uva", preco: 1.6 },
      { id: "moranguinho", nome: "Moranguinho", preco: 1.6 },
      { id: "ourico", nome: "Ouriço", preco: 1.6 }
    ],

    // Empadões no cardápio normal: reaproveita o cadastro de festas.avulsos (nome, descrição, tamanhos e preços).
    empadoes: ["empadao_camarao", "empadao_frango", "empadao_bacalhau"],

    politica: "Cancelamento com até 2 dias de antecedência: devolução de até 100%, descontando itens sob medida ou exclusivos já comprados para o pedido. Com menos de 2 dias: retenção de 20% do valor total, para cobrir insumos e produção."
  },

  festas: {
    ativoAte: "2026-12-31",
    // Dias da semana conferidos no calendário de 2026.
    // Sexta 18/12 aberta em 14/12 para pedido antecipado. Dia que já passou some sozinho da tela.
    datas: [
      { iso: "2026-12-18", rotulo: "Sex, 18/12" },
      { iso: "2026-12-23", rotulo: "Qua, 23/12" },
      { iso: "2026-12-24", rotulo: "Qui, 24/12" },
      // Sábado 26/12 aberto em 21/12 a pedido. "ate" é a hora em que a loja fecha no dia: horários depois dela não aparecem.
      { iso: "2026-12-26", rotulo: "Sáb, 26/12", ate: 16 },
      { iso: "2026-12-30", rotulo: "Qua, 30/12" },
      { iso: "2026-12-31", rotulo: "Qui, 31/12" }
    ],
    janelas: ["9h às 11h", "11h às 13h", "14h às 16h", "16h às 18h"],
    pedidosPorJanela: 8,

    combos: [
      { id: "essencial", nome: "Essencial", pessoas: 5, preco: 159, desc: "Empadão de frango 1,2 kg, salpicão 700 g e arroz à grega festivo 700 g" },
      { id: "familia", nome: "Família", pessoas: 8, preco: 281, desc: "Empadão de frango 2 kg, salpicão 1,2 kg, arroz à grega festivo 1,5 kg e farofa rica 700 g" },
      { id: "familia_sob", nome: "Família com sobremesa", pessoas: 8, preco: 369, selo: "Mais completo", desc: "Empadão de frango 2 kg, salpicão 1,2 kg, arroz à grega festivo 1,5 kg, farofa rica 700 g e pavê clássico 1,2 kg" },
      { id: "premium_trad", nome: "Premium Tradicional", pessoas: 10, preco: 389, desc: "Empadão de frango 2 kg, salpicão 1,5 kg, arroz 2 kg, farofa rica 700 g e pavê clássico" },
      { id: "premium_nobre", nome: "Premium Nobre", pessoas: 10, preco: 469, desc: "Empadão nobre 2 kg, salpicão 1,5 kg, arroz 2 kg, farofa rica 700 g e pavê de pistache",
        escolha: { rotulo: "Empadão", opcoes: ["Bacalhau", "Camarão"] } }
    ],

    avulsos: [
      { secao: "Pratos principais", itens: [
        { id: "empadao_frango", nome: "Empadão de frango com cream cheese", desc: "Massa amanteigada que desmancha na boca, recheio de frango desfiado e cremoso de cream cheese.", tam: [["1,2 kg", 85, "serve 5 a 6"], ["2 kg", 139, "serve 8 a 10"]] },
        { id: "empadao_camarao", nome: "Empadão de camarão", desc: "Camarão macio num creme leve e bem temperado, dentro da massa que derrete.", tam: [["1,2 kg", 112, "serve 5 a 6"], ["2 kg", 179, "serve 8 a 10"]] },
        { id: "empadao_bacalhau", nome: "Empadão de bacalhau", desc: "Creme de bacalhau com azeite, batata e azeitonas, envolvido na nossa massa dourada.", tam: [["1,2 kg", 112, "serve 5 a 6"], ["2 kg", 179, "serve 8 a 10"]] },
        { id: "escondidinho", nome: "Escondidinho de charque", desc: "Purê de macaxeira bem cremoso cobrindo charque desfiado na manteiga, gratinado com mussarela.", tam: [["1,2 kg", 112, "serve 5 a 6"], ["2 kg", 179, "serve 8 a 10"]] }
      ]},
      { secao: "Acompanhamentos", itens: [
        { id: "salpicao", nome: "Salpicão", desc: "Frango desfiado com legumes num creme leve e bem temperado.", tam: [["700 g", 55, "serve 4 a 5"], ["1,2 kg", 79, "serve 8"], ["1,5 kg", 95, "serve 10"]] },
        { id: "maionese", nome: "Maionese de batata", desc: "Batata macia com legumes num creme leve, na mesma base do salpicão.", tam: [["700 g", 38, "serve 4 a 5"], ["1,2 kg", 55, "serve 8"], ["1,5 kg", 65, "serve 10"]] },
        { id: "arroz", nome: "Arroz à grega festivo", desc: "Arroz soltinho com bacon, legumes coloridos e uva passa.", tam: [["700 g", 35, "serve 5 a 6"], ["1,5 kg", 59, "serve 12"], ["2 kg", 75, "serve 16"]] },
        { id: "farofa", nome: "Farofa rica", desc: "Farofa amanteigada e crocante com bacon.", tam: [["700 g", 35, "serve 12 a 14"], ["1,5 kg", 65, "serve 25 a 30"], ["2 kg", 79, "serve 35 a 40"]] }
      ]},
      { secao: "Pavês de festa", itens: [
        { id: "pave_classico", nome: "Pavê clássico", desc: "Camadas de biscoito e creme bem geladinho.", tam: [["1,2 kg", 97, "serve 8 a 10"], ["2 kg", 149, "serve 16 a 18"]] },
        { id: "pave_alpino", nome: "Pavê Alpino com avelã", desc: "Creme de chocolate com avelã entre camadas macias.", tam: [["1,2 kg", 115, "serve 8 a 10"], ["2 kg", 179, "serve 16 a 18"]] },
        { id: "pave_pistache", nome: "Pavê de pistache", desc: "Camadas de creme sabor pistache.", tam: [["1,2 kg", 149, "serve 8 a 10"], ["2 kg", 229, "serve 16 a 18"]] }
      ]}
    ],

    // Bolos de festa: sabores do cardápio mais o pistache, com modelos da ceia e da virada.
    boloPistache: { id: "pistache", nome: "Pistache", desc: "Massa fofinha com creme sabor pistache.", kg: 115 },
    modelos: [
      { id: "guirlanda_verde", grupo: "Para a ceia", nome: "Guirlanda verde" },
      { id: "pinheirinhos", grupo: "Para a ceia", nome: "Pinheirinhos" },
      { id: "verde_elegante", grupo: "Para a ceia", nome: "Verde elegante" },
      { id: "lacos", grupo: "Para a virada", nome: "Laços dourados" },
      { id: "perolas", grupo: "Para a virada", nome: "Pérolas douradas" },
      { id: "borda_dourada", grupo: "Para a virada", nome: "Borda dourada" }
    ]
  }
};
