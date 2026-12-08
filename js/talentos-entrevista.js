"use strict";
// Banco de Talentos · roteiro de entrevista e base da cultura (pedido de 08/12/2026).
//
// ROTEIRO: FORM 124/02 (Roteiro de Entrevista - Diretos). CPF e telefone já
// ficam na ficha.
//
// CULTURA: valores "Ser do Bem" e princípios publicados em
// vianaemoura.com.br/sobre-nos. O que observar, as palavras e as perguntas de
// aprofundamento são uma PRIMEIRA VERSÃO, para o RH revisar.
//
// A análise procura palavras nas respostas e só SUGERE; a nota é de quem
// entrevista e nada aprova ou reprova sozinho. Família, estado civil, bebida e
// saúde ficam fora da análise de propósito (Lei 9.029/95 e dado sensível na LGPD).
window.ENTREVISTA = (() => {
  // [id, pergunta, dica para quem entrevista]
  const ROTEIRO = [
    { grupo: "Histórico com a empresa", itens: [
      ["indicacao", "Quem indicou a vaga no Grupo VM?"],
      ["ex_colaborador", "Já trabalhou no Grupo VM anteriormente (é ex-colaborador)?", "Se sim: qual UGB, quando saiu e qual o motivo do desligamento?"],
      ["outro_processo", "Já participou de algum processo seletivo no Grupo VM?", "Há quanto tempo? Em qual UGB? Para qual função? Participou de quais etapas?"],
    ] },
    { grupo: "Moradia e família", itens: [
      ["onde_mora", "Onde você mora?", "É natural de qual cidade? Já morou ou pensa em morar em outro lugar?"],
      ["trajeto", "Se você fosse chamado para trabalhar aqui, como seria o seu deslocamento? Quanto tempo gasta em média?", "Verificar se é perto e se tem transporte próprio."],
      ["estado_civil", "Qual seu estado civil?", "Solteiro, vive maritalmente, casado, separado."],
      ["com_quem_mora", "Com quem você mora? Quantas pessoas moram na sua casa?", "Se mora com cônjuge, pais ou filhos; quantos filhos tem, se moram com ele, gênero e idade."],
      ["familia", "Como descreveria o seu relacionamento com sua família?"],
      ["tempo_livre", "O que você mais gosta de fazer no seu tempo livre?"],
    ] },
    { grupo: "Hábitos", itens: [
      ["fim_de_semana", "Quando você sai aos finais de semana para tomar uma cerveja com os amigos, geralmente sua esposa ou mãe (se solteiro) se incomoda? Ou ela acompanha você?"],
      ["bebida_idade", "Quantos anos você tinha quando experimentou bebida alcoólica?"],
      ["bebida_limite", "Me conta sobre alguma vez que bebeu e acabou passando do limite. O que aconteceu?"],
      ["bebida_parou", "Caso não beba, parou faz quanto tempo e por qual motivo?"],
    ] },
    { grupo: "Estudo e autoconhecimento", itens: [
      ["estudo", "Você estudou até que série? Pensa em voltar a estudar? Tem comprovação da escolaridade?"],
      ["erro", "Todo mundo erra na vida. Me fala uma situação em que você sentiu que errou. Como reagiu após o erro?"],
      ["qualidade", "Me fala uma qualidade sua. Algo de que você se orgulha?"],
      ["melhorar", "Agora me fala um ponto que você acha que pode melhorar. Por que precisa melhorar?"],
    ] },
    { grupo: "Experiência e trabalho", itens: [
      ["trabalhos", "Me fala um pouco dos seus trabalhos anteriores.", "O que fazia, como eram as lideranças, quais atividades mais gostava e quais não gostava de fazer, e por quê."],
      ["anos_area", "Há quantos anos trabalha na área?"],
      ["metas_vantagens", "Pra você, quais são as vantagens e desvantagens de trabalhar com metas?", "Sempre perguntar o porquê."],
      ["metas_experiencia", "Já trabalhou com metas e prazos definidos? O que você acha de trabalhar dessa forma?"],
      ["grupo", "Pra você, quais são as vantagens e desvantagens de trabalhar em um grupo?", "Sempre perguntar o porquê."],
      ["lugar_bom", "Para você, uma empresa, para ser um lugar bom de se trabalhar, precisa ser ou ter o quê?"],
      ["bico", "Está trabalhando ou fazendo algum \"bico\" no momento?"],
    ] },
    { grupo: "Saúde e segurança", itens: [
      ["saude", "Já se machucou alguma vez trabalhando? Já passou por alguma cirurgia? Quando foi a última vez que passou no médico e por qual motivo? Toma alguma medicação de uso contínuo?"],
      ["epi", "Geralmente, quando você está trabalhando por conta, faz uso de algum EPI? Quais EPIs e EPCs não podem faltar?", "Reforçar que a empresa acha todos muito importantes."],
    ] },
    { grupo: "Futuro", itens: [
      ["planos", "Quais os seus planos/metas para os próximos 5 anos?"],
      ["documentacao", "Tem toda a documentação para trabalhar com carteira assinada?", "Mencionar a documentação necessária."],
      ["por_que_aqui", "Por que você gostaria de trabalhar aqui na empresa? O que você irá agregar vindo trabalhar nessa empresa?"],
    ] },
  ];
  const PERGUNTAS = ROTEIRO.flatMap((g) => g.itens.map(([id, rot]) => ({ id, rot })));
  const RESULTADOS = ["Apto", "Inapto", "Aprovado com restrição"]; // aba "Validação de dados" do FORM 124

  // bom/atencao: começo de palavra ou expressão, sem acento e em minúsculas
  const CULTURA = [
    { id: "responsabilidade", rot: "Responsabilidade pessoal", origem: "Valor", obs: "Assume o que fez, cumpre combinado e prazo, não joga a culpa nos outros.",
      perguntas: ["erro", "metas_vantagens", "metas_experiencia"],
      bom: ["assumi", "reconheci", "minha culpa", "corrigi", "refiz", "consertei", "aprendi", "responsab", "compromisso", "cumpri", "no prazo", "organiz", "pontual"],
      atencao: ["culpa dele", "culpa do", "culpa da", "nunca errei", "nunca errou", "nao errei", "nao gosto de meta", "nao gosta de meta", "muita cobranca"],
      aprofundar: "O que era responsabilidade sua nessa situação e o que você fez para resolver?" },
    { id: "integridade", rot: "Integridade", origem: "Valor", obs: "Fala a verdade mesmo quando não favorece; a história é coerente.",
      perguntas: ["erro", "ex_colaborador", "trabalhos", "qualidade"],
      bom: ["honest", "verdade", "sincer", "correto", "confianca", "confiavel", "pedi desculpa", "pediu desculpa", "avisei", "avisou", "contei"],
      atencao: ["escondi", "escondeu", "menti", "justa causa", "ninguem viu"],
      aprofundar: "Alguém ficou sabendo? Como você contou para o seu líder?" },
    { id: "coragem", rot: "Coragem", origem: "Valor", obs: "Encara dificuldade, reconhece ponto fraco, quer aprender e crescer.",
      perguntas: ["melhorar", "planos", "estudo", "erro"],
      bom: ["aprend", "crescer", "enfrent", "desafio", "estudar", "curso", "profission", "perder o medo", "pedi ajuda", "pediu ajuda", "tentei de novo"],
      atencao: ["nada a melhorar", "nao tenho defeito", "nao tem defeito", "nao preciso melhorar", "desisti", "tanto faz"],
      aprofundar: "O que você já começou a fazer para melhorar esse ponto?" },
    { id: "compaixao", rot: "Compaixão", origem: "Valor", obs: "Percebe a dificuldade do colega e trata todos com respeito.",
      perguntas: ["grupo", "lugar_bom", "qualidade"],
      bom: ["respeit", "ajud", "paciencia", "paciente", "compreen", "no lugar do outro", "humild", "acolh", "escut"],
      atencao: ["cada um por si", "nao tenho paciencia", "nao tem paciencia", "sem paciencia", "problema dele", "nao me envolvo"],
      aprofundar: "Conte de um colega que estava com dificuldade no serviço. O que você fez?" },
    { id: "servico", rot: "Serviço ao outro", origem: "Valor", obs: "Faz bem feito pensando em quem vem depois: o colega da próxima etapa e a família que vai morar.",
      perguntas: ["por_que_aqui", "grupo", "qualidade"],
      bom: ["ajud", "ensin", "contribu", "caprich", "bem feito", "qualidade", "dedica", "somar", "cliente", "servir"],
      atencao: ["so pelo salario", "so pelo dinheiro", "qualquer coisa serve", "so faco a minha parte", "so faz a parte dele", "nao e minha funcao"],
      aprofundar: "Como você deixa o serviço para a equipe que vem depois de você?" },
    { id: "amizade", rot: "Amizade", origem: "Valor", obs: "Constrói boa convivência com colegas e líderes.",
      perguntas: ["grupo", "trabalhos", "lugar_bom"],
      bom: ["amig", "amizade", "boa convivencia", "bom relacionamento", "me dava bem", "se dava bem", "uniao", "unid", "companheir", "parceri", "bom ambiente"],
      atencao: ["briguei", "brigou", "brigava", "discuti com", "discutiu com", "nao me dava bem", "nao se dava bem", "confusao com", "fofoca"],
      aprofundar: "Como você resolveu um desentendimento com um colega ou encarregado?" },
    { id: "grupo", rot: "Trabalho em grupo e cooperação", origem: "Princípio", obs: "Prefere resolver junto, divide o serviço, negocia quando discorda.",
      perguntas: ["grupo", "metas_experiencia", "trabalhos"],
      bom: ["equipe", "junto", "uniao", "ajud", "dividir", "rende mais", "mais rapido", "troca de experiencia", "coopera"],
      atencao: ["prefiro sozinho", "prefere sozinho", "trabalhar sozinho", "melhor sozinho", "nao gosto de grupo", "nao gosta de grupo", "atrapalha"],
      aprofundar: "E quando alguém do grupo não acompanha o ritmo, o que você faz?" },
    { id: "cuidado", rot: "Cuidar das pessoas (segurança)", origem: "Princípio", obs: "Usa EPI mesmo sem cobrança e cuida da segurança dos colegas.",
      perguntas: ["epi"],
      bom: ["uso sempre", "sempre uso", "usa sempre", "sempre usa", "capacete", "bota", "luva", "oculos", "cinto", "protetor", "guarda-corpo", "guarda corpo", "linha de vida"],
      atencao: ["nao uso", "nao usa", "nunca us", "as vezes", "incomoda", "nao precisa", "so quando cobra", "nao sabe", "nao conhece"],
      aprofundar: "O que você faz se vê um colega em altura sem cinto?" },
  ];
  const NOTAS = { 1: "Não demonstrou", 2: "Em parte", 3: "Demonstrou", 4: "Destaque" };
  const SINAIS = { vazio: "Sem resposta ainda", neutro: "Sem indício: avalie pela conversa", bom: "Indícios favoráveis", atencao: "Aprofundar na conversa" };

  const normal = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ");
  // Expressão em começo de palavra; com `negavel`, ignora "não ajudo", "nunca aprendi"…
  function acha(texto, termo, negavel) {
    const t = ` ${texto}`;
    for (let i = t.indexOf(termo); i >= 0; i = t.indexOf(termo, i + 1)) {
      if (/[a-z0-9]/.test(t[i - 1] ?? " ")) continue;
      if (negavel && /\b(nao|nunca|sem|nem)( [a-z]+)? $/.test(t.slice(Math.max(0, i - 25), i))) continue;
      return true;
    }
    return false;
  }
  function analisar(respostas = {}) {
    return CULTURA.map((c) => {
      const textos = c.perguntas.map((id) => normal(respostas[id])).filter((t) => t.trim());
      const bons = c.bom.filter((w) => textos.some((t) => acha(t, w, true)));
      const pontos = c.atencao.filter((w) => textos.some((t) => acha(t, w, false)));
      return { ...c, bons, pontos, sinal: !textos.length ? "vazio" : pontos.length ? "atencao" : bons.length ? "bom" : "neutro" };
    });
  }
  function resumo(ent = {}) {
    const notas = ent.notas || {}, dadas = CULTURA.filter((c) => notas[c.id]);
    const lista = (f) => dadas.filter(f).map((c) => c.rot).join(", ");
    const fortes = lista((c) => notas[c.id] >= 3), fracos = lista((c) => notas[c.id] <= 2);
    const media = dadas.reduce((s, c) => s + Number(notas[c.id]), 0) / (dadas.length || 1);
    return {
      respondidas: PERGUNTAS.filter((p) => ent.respostas?.[p.id]?.trim()).length,
      texto: !dadas.length ? "Dê as notas para montar o parecer."
        : [`${dadas.length} de ${CULTURA.length} competências avaliadas, média ${media.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} de 4.`, fortes && `Demonstrou: ${fortes}.`, fracos && `A desenvolver: ${fracos}.`].filter(Boolean).join(" "),
    };
  }
  // ---------- leitura do FORM 124 preenchido no computador (pedido de 08/12) ----------
  // Texto de cada pergunta como está no FORM 124/02, na ordem de PERGUNTAS. A
  // resposta é o que aparece entre uma pergunta e a próxima.
  const FORM = [
    "Quem indicou a vaga no Grupo VM?",
    "Já trabalhou no Grupo VM anteriormente (é ex colaborador)? Se sim, qual UGB, quando saiu e qual o motivo do desligamento?",
    "Já participou de algum processo seletivo no Grupo VM anteriormente? Há quanto tempo? Em qual UGB? Para qual função? Participou de quais etapas da seleção?",
    "Onde você mora? (é natural de qual cidade? Já morou ou pensa em morar em outro lugar)",
    "Se você fosse chamado para trabalhar aqui, como seria o seu deslocamento? Quanto tempo gasta em média?  (verificar se é perto, se tem transporte próprio)",
    "Qual seu estado civil (solteiro, vive maritalmente, casado, separado)?",
    "Com quem você mora? Quantas pessoas moram na sua casa? (Se mora com filhos, conjugê, pais, quantas pessoas moram na casa, quantos filhos tem, se moram com ele, gênero e idade dos filhos)",
    "Como descreveria o seu relacionamento com sua família?",
    "O que você mais gosta de fazer no seu tempo livre?",
    "Quando você sai aos finais de semana para tomar uma cerveja com os amigos, geralmente sua esposa ou mãe(se solteiro) se incomoda? Ou ela acompanha você?",
    "Quantos anos você tinha quando experimentou bebida alcoólica?",
    "Me conta sobre alguma vez que bebeu e acabou passando do limite? O que aconteceu?",
    "Caso não beba, parou faz quanto tempo e por qual motivo?",
    "Você estudou até que série? Pensa em voltar a estudar? Tem comprovação da escolaridade?",
    "Tudo mundo erra na vida, me fala uma situação que você sentiu que errou? Como reagiu após o erro?",
    "Me fala uma qualidade sua? Algo que você se orgulha?",
    "Agora me fala um ponto que você acha que pode melhorar? Porque precisa melhora?",
    "Me fala um pouco dos seus trabalhos anteriores (Perguntar sobre o que fazia nas antigas empresas, como eram as lideranças, quais atividades mais gostava de fazer e quais não gostava de fazer e porque)",
    "Há quantos anos trabalha na área?",
    "Pra você, quais são as vantagens e desvantagens de trabalhar com metas  (sempre perguntar o porquê)?",
    "Já trabalhou com metas e prazos definidos, o que você acha de trabalhar dessa forma?",
    "Pra você, quais são as vantagens e desvantagens de trabalhar em um grupo? (sempre perguntar o porquê)",
    "Para você, uma empresa para ser um lugar bom de se trabalhar, o que  precisa ser ou ter?",
    "Está trabalhando, fazendo algum \"bico\" no momento?",
    "Já se machucou alguma vez trabalhando? Já passou por alguma cirurgia? Quando foi a última vez que passou no médico e por qual motivo? Toma alguma medicação de uso contínuo?",
    "Geralmente quando você está trabalhando por conta, faz uso de algum EPI? Quais os EPI´s e EPC´s que não podem faltar?(Reforçar que a empresa acha muito importante todos)",
    "Quais os seus planos/ metas para os próximos 5 anos?",
    "Tem toda a documentação para trabalhar com carteira assinada? (mencionar documentação necessária)",
    "Porque você gostaria de trabalhar aqui na empresa? O que você irá agregar vindo trabalhar nessa empresa?"
  ];
  const MARCOS = [["nascimento", "Data de nascimento (para consulta)"], ["cpf", "CPF (para consulta)"], ["telefone", "Telefone"], ...FORM.map((q, i) => [PERGUNTAS[i].id, q])];
  const palavras = (t) => [...t.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ p: normal(m[0]), i: m.index, f: m.index + m[0].length }));
  function lerRespostas(texto) {
    const t = palavras(texto), achados = [];
    let cursor = 0;
    for (const [id, pergunta] of MARCOS) {
      const q = palavras(pergunta).map((x) => x.p), ini = Math.min(4, q.length);
      for (let s = cursor; s <= t.length - ini; s++) {
        if (!q.slice(0, ini).every((p, k) => t[s + k].p === p)) continue;
        // acompanha a pergunta palavra por palavra, tolerando pequenas diferenças
        let pos = s + ini, certas = ini, erros = 0;
        for (const p of q.slice(ini)) {
          const k = [0, 1, 2].find((n) => t[pos + n]?.p === p);
          if (k === undefined) { if (++erros > 3) break; } else { pos += k + 1; certas++; erros = 0; }
        }
        if (certas / q.length < 0.6) continue;
        achados.push({ id, de: t[s].i, ate: t[pos - 1].f }); cursor = pos;
        break;
      }
    }
    const fim = texto.search(/FORM\.?\s*124\s*\/\s*\d+\s*$/i), res = {};
    achados.forEach((a, n) => {
      const r = texto.slice(a.ate, achados[n + 1]?.de ?? (fim > a.ate ? fim : undefined)).replace(/^[\s:;?).,"”–-]+/, "").replace(/\s+/g, " ").trim();
      if (r) res[a.id] = r.slice(0, 1500);
    });
    return { perguntas: achados.length, res };
  }
  // .xlsx/.xlsm/.docx são zip: lê só as partes de texto, sem biblioteca
  async function abrirZip(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf), arq = {};
    let e = buf.byteLength - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error("Arquivo inválido ou protegido por senha.");
    for (let n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); n--;) {
      const tam = v.getUint16(p + 28, true), nome = new TextDecoder().decode(u.subarray(p + 46, p + 46 + tam));
      arq[nome] = { metodo: v.getUint16(p + 10, true), comp: v.getUint32(p + 20, true), pos: v.getUint32(p + 42, true) };
      p += 46 + tam + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    const xml = async (nome) => {
      const a = arq[nome];
      if (!a) return null;
      const de = a.pos + 30 + v.getUint16(a.pos + 26, true) + v.getUint16(a.pos + 28, true), dados = u.subarray(de, de + a.comp);
      const txt = a.metodo ? await new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text() : new TextDecoder().decode(dados);
      return new DOMParser().parseFromString(txt, "application/xml");
    };
    return { nomes: Object.keys(arq), xml };
  }
  const tags = (no, nome) => [...no.getElementsByTagNameNS("*", nome)];
  async function textosDoArquivo(file, lerPdf) {
    if (/\.txt$/i.test(file.name)) return [await file.text()];
    if (/\.pdf$/i.test(file.name)) return [await lerPdf(file)];
    if (/\.docx$/i.test(file.name)) {
      const doc = await (await abrirZip(await file.arrayBuffer())).xml("word/document.xml");
      if (!doc) throw new Error("Não consegui ler este Word.");
      return [tags(doc, "p").map((p) => tags(p, "t").map((x) => x.textContent).join("")).join("\n")];
    }
    if (/\.xls[xm]$/i.test(file.name)) {
      const z = await abrirZip(await file.arrayBuffer()), ss = await z.xml("xl/sharedStrings.xml");
      const fala = (no) => tags(no, "t").filter((x) => x.parentNode.localName !== "rPh").map((x) => x.textContent).join("");
      const comuns = ss ? tags(ss, "si").map(fala) : [];
      return Promise.all(z.nomes.filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).map(async (n) => tags(await z.xml(n), "row").map((l) => tags(l, "c").map((c) => {
        const val = tags(c, "v")[0]?.textContent ?? "";
        return c.getAttribute("t") === "s" ? comuns[val] ?? "" : c.getAttribute("t") === "inlineStr" ? fala(c) : val;
      }).join(" ")).join("\n")));
    }
    throw new Error("Use o FORM 124 em Excel (.xlsx ou .xlsm), Word (.docx) ou PDF digitado. Letra de mão e foto o sistema não lê.");
  }
  async function lerFormulario(file, lerPdf) {
    const lidos = (await textosDoArquivo(file, lerPdf)).map(lerRespostas).sort((a, b) => b.perguntas - a.perguntas)[0];
    if (!lidos || lidos.perguntas < 5) throw new Error("Não achei as perguntas do FORM 124 neste arquivo. Se for papel escaneado ou escrito à mão, o sistema não consegue ler.");
    const { nascimento, cpf, telefone, ...respostas } = lidos.res;
    const d = nascimento?.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/), iso = d ? `${d[3]}-${d[2].padStart(2, "0")}-${d[1].padStart(2, "0")}`
      : /^\d{4,5}$/.test(nascimento ?? "") ? new Date(Date.UTC(1899, 11, 30) + nascimento * 864e5).toISOString().slice(0, 10) : "";
    return { nascimento: iso, cpf: (cpf ?? "").replace(/\D/g, "").slice(0, 11), telefone: (telefone ?? "").slice(0, 20), respostas };
  }
  return { lerFormulario, ROTEIRO, PERGUNTAS, RESULTADOS, NOTAS, SINAIS, analisar, resumo };
})();
