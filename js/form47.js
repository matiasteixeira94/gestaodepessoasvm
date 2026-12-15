"use strict";
// FORM 47 · Ficha de Cadastro (pedido de 15/12/2026). O DP preenche essa ficha
// para mandar a Recife conferindo os documentos do candidato, o que toma muito
// tempo. Aqui ficam os campos da ficha, a célula de cada um na aba "Ficha
// Cadastral" de assets/form47-modelo.xlsx (gerado por scripts/limpar_form47.mjs)
// e o preenchimento da planilha no navegador.
// Regra da ficha (OBS.2): texto só com letras MAIÚSCULAS e sem pontuação. Campos
// de lista ficam com o texto exato da lista do formulário, senão o Excel recusa.
// `cand: true` = o candidato preenche na página de documentos (documentos.html).
window.FORM47 = (() => {
  const UF = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];
  const SIM_NAO = ["Sim", "Não"];
  const LISTAS = {
    uf: UF,
    simnao: SIM_NAO,
    civil: ["Solteiro", "Casado", "União Estável", "Desquitado", "Divorciado", "Separado", "Viúvo", "Outros"],
    genero: ["Masculino", "Feminino"],
    raca: ["Branca", "Parda", "Preta", "Indígena", "Amarela", "Não declarado", "Não informado"],
    instrucao: ["Analfabeto", "Até o 5º ano incompleto do ensino fundamental", "5º ano completo do ensino fundamental", "Do 6º ao 9º ano do ensino fundamental", "Ensino fundamental completo", "Ensino médio incompleto", "Ensino médio completo", "Educação superior incompleto", "Educação superior completo", "Pós Grad. incompleto", "Pós Grad. completo", "Mestrado incompleto", "Mestrado completo", "Doutorado incompleto", "Doutorado completo", "Pós Dout.incompleto", "Pós Dout.completo"],
    parentesco: ["Mãe", "Pai", "Irmão(a)", "Conjuge", "Filho(a)", "Avó/Avô", "Tio(a)", "Padrasto", "Madrasta"],
    militar: ["Alistado", "Dispensado", "Reservista"],
    deficiencia: ["Físico", "Auditivo", "Fala", "Visual", "Mental", "Reabilitado (BR)", "Deficiente Intelectual"],
    transporte: ["Sim, solicitar Benefício.", "Não, não será preciso."],
    alimentacao: ["Alimentação", "Refeição"],
    sim: ["Sim"],
  };
  // [id, rótulo, célula, tipo (txt|num|data|email|lista), lista, opções]
  const G = (grupo, campos) => campos.map(([id, rot, cel, tipo, lista, o = {}]) => ({ id, rot, cel, tipo, lista, grupo, ...o }));
  const CAMPOS = [
    ...G("Dados pessoais", [
      ["nome", "Nome de registro completo", "L11", "txt", null, { cand: true, obrig: true }],
      ["nome_social", "Nome social ou como gostaria de ser chamado", "L13", "txt", null, { cand: true }],
      ["nascimento", "Data de nascimento", "Z15", "data", null, { cand: true, obrig: true }],
      ["nat_cidade", "Naturalidade · cidade onde nasceu", "F15", "txt", null, { cand: true, obrig: true }],
      ["nat_uf", "Naturalidade · estado (UF)", "P15", "lista", "uf", { cand: true, obrig: true }],
      ["estado_civil", "Estado civil", "F17", "lista", "civil", { cand: true, obrig: true }],
      ["genero", "Gênero", "N17", "lista", "genero", { cand: true, obrig: true }],
      ["raca", "Raça/cor (autodeclaração)", "T17", "lista", "raca", { cand: true, obrig: true }],
      ["instrucao", "Grau de instrução", "AE17", "lista", "instrucao", { cand: true, obrig: true }],
      ["cpf", "CPF", "F19", "num", null, { cand: true, obrig: true }],
      ["fone", "Telefone", "J39", "num", null, { cand: true, obrig: true }],
      ["email", "E-mail", "X39", "email", null, { cand: true, obrig: true }],
    ]),
    ...G("Documentos", [
      ["rg", "Número do RG (identidade)", "R19", "txt", null, { cand: true }],
      ["rg_emissao", "Data de emissão do RG", "AC19", "data", null, { cand: true }],
      ["rg_orgao", "Órgão / estado do RG (ex.: SDS PE)", "AI19", "txt", null, { cand: true }],
      ["titulo", "Título de eleitor", "D21", "num", null, { cand: true }],
      ["titulo_zona", "Zona", "L21", "num", null, { cand: true }],
      ["titulo_secao", "Seção", "P21", "num", null, { cand: true }],
      ["titulo_emissao", "Data de emissão do título", "V21", "data", null, { cand: true }],
      ["titulo_uf", "Estado de emissão do título", "AI21", "lista", "uf", { cand: true }],
      ["ctps_digital", "Carteira de trabalho digital?", "D23", "lista", "simnao", { cand: true, obrig: true }],
      ["ctps_num", "Nº da carteira de trabalho (se não for digital)", "L23", "num", null, { cand: true }],
      ["ctps_serie", "Série da carteira", "P23", "num", null, { cand: true }],
      ["ctps_uf", "Estado da carteira", "V23", "lista", "uf", { cand: true }],
      ["ctps_emissao", "Data de emissão da carteira", "AG23", "data", null, { cand: true }],
      ["sus", "Número do cartão do SUS", "F33", "num", null, { cand: true }],
      ["tem_pis", "Tem PIS?", "P33", "lista", "simnao", { cand: true, obrig: true }],
      ["pis", "Número do PIS", "Z33", "num", null, { cand: true }],
    ]),
    ...G("Habilitação (CNH)", [
      ["cnh_num", "Número da CNH", "H25", "num", null, { cand: true }],
      ["cnh_tipo", "Categoria", "P25", "txt", null, { cand: true }],
      ["cnh_emissao", "Data de emissão", "V25", "data", null, { cand: true }],
      ["cnh_venc", "Data de vencimento", "AI25", "data", null, { cand: true }],
      ["cnh_orgao", "Órgão emissor", "L27", "txt", null, { cand: true }],
      ["cnh_primeira", "Data da 1ª CNH", "V27", "data", null, { cand: true }],
      ["cnh_uf", "Estado emissor", "AI27", "lista", "uf", { cand: true }],
    ]),
    ...G("Certificado militar (homens)", [
      ["reservista", "Número da reservista", "L29", "num", null, { cand: true }],
      ["mil_categoria", "Categoria militar", "T29", "txt", null, { cand: true }],
      ["mil_csm", "Circunscrição militar", "AC29", "txt", null, { cand: true }],
      ["mil_rm", "Região militar", "H31", "txt", null, { cand: true }],
      ["mil_emissao", "Data de emissão do certificado", "P31", "data", null, { cand: true }],
      ["mil_orgao", "Órgão de expedição", "Z31", "txt", null, { cand: true }],
      ["mil_situacao", "Situação militar", "AI31", "lista", "militar", { cand: true }],
    ]),
    ...G("Endereço", [
      ["end_rua", "Rua e número", "J35", "txt", null, { cand: true, obrig: true }],
      ["end_bairro", "Bairro", "F37", "txt", null, { cand: true, obrig: true }],
      ["end_cidade", "Cidade", "P37", "txt", null, { cand: true, obrig: true }],
      ["end_uf", "Estado (UF)", "X37", "lista", "uf", { cand: true, obrig: true }],
      ["cep", "CEP", "AG37", "num", null, { cand: true, obrig: true }],
      ["end_no_nome", "O comprovante de residência está no seu nome?", "AI35", "lista", "simnao", { cand: true, obrig: true }],
    ]),
    ...G("Contato de emergência", [
      ["emerg_nome", "Nome", "Z41", "txt", null, { obrig: true }],
      ["emerg_tel", "Telefone", "J41", "num", null, { obrig: true }],
      ["emerg_parentesco", "Parentesco", "R41", "lista", "parentesco", { obrig: true }],
    ]),
    ...G("Outras informações", [
      ["deficiencia", "Tem alguma deficiência (PCD)?", "L43", "lista", "simnao", { cand: true, obrig: true }],
      ["deficiencia_qual", "Se sim, qual?", "R43", "lista", "deficiencia", { cand: true }],
      ["primeiro_emprego", "É o seu primeiro emprego?", "L45", "lista", "simnao", { cand: true, obrig: true }],
      ["rescisao_mes", "Teve rescisão (saiu de outro emprego) neste mês?", "V45", "lista", "simnao", { cand: true, obrig: true }],
      ["seguro", "Está recebendo seguro-desemprego?", "AI45", "lista", "simnao", { cand: true, obrig: true }],
    ]),
    ...G("Conta bancária", [
      ["banco", "Banco", "F47", "txt", null, { cand: true, obrig: true }],
      ["agencia", "Agência", "L47", "num", null, { cand: true, obrig: true }],
      ["conta", "Número da conta", "T47", "num", null, { cand: true, obrig: true }],
      ["conta_digito", "Dígito", "AD47", "num", null, { cand: true, obrig: true }],
      ["conta_operacao", "Operação (se houver)", "AI47", "num", null, { cand: true }],
    ]),
    ...G("Filiação", [
      ["pai", "Nome do pai", "L49", "txt", null, { cand: true }],
      ["mae", "Nome da mãe", "L51", "txt", null, { cand: true, obrig: true }],
    ]),
    ...G("Cônjuge", [
      ["conj_nome", "Nome do cônjuge", "F74", "txt", null, { cand: true }],
      ["conj_nasc", "Data de nascimento", "L76", "data", null, { cand: true }],
      ["conj_cpf", "CPF do cônjuge", "V76", "num", null, { cand: true }],
      ["conj_ir", "Dependente no imposto de renda?", "AI74", "lista", "simnao"],
    ]),
    ...[1, 2, 3, 4].flatMap((n) => { const l = 78 + (n - 1) * 6; return G(`Filho(a) ${n}`, [
      [`f${n}_nome`, "Nome", `F${l}`, "txt", null, { cand: true }],
      [`f${n}_nasc`, "Data de nascimento", `L${l + 2}`, "data", null, { cand: true }],
      [`f${n}_cpf`, "CPF", `V${l + 2}`, "num", null, { cand: true }],
      [`f${n}_local`, "Local de nascimento", `L${l + 4}`, "txt", null, { cand: true }],
      [`f${n}_ir`, "Dependente no imposto de renda?", `AI${l}`, "lista", "simnao"],
    ]); }),
    ...G("Benefícios", [
      ["vt", "Transporte local (desconto de 6%)", "F104", "lista", "transporte", { obrig: true }],
      ["vt_qtd", "Se sim, quantidade de passagens por dia", "J104", "num"],
      ["alimentacao", "Tipo de benefício alimentação", "P104", "lista", "alimentacao", { obrig: true }],
      ["intermunicipal", "Transporte intermunicipal", "AE104", "lista", "simnao"],
      ["intermunicipal_valor", "Se sim, valor", "AI104", "valor"],
    ]),
    ...G("Dados de contratação (empresa)", [
      ["admissao", "Data de admissão", "F108", "data", null, { obrig: true }],
      ["salario", "Salário", "T108", "valor", null, { obrig: true }],
      ["funcao", "Função", "F110", "txt", null, { obrig: true }],
      ["prazo_det", "Contrato por prazo determinado?", "Z110", "lista", "simnao", { obrig: true }],
      ["prazo", "Prazo", "AG110", "txt"],
      ["empreendimento", "Empreendimento / empresa", "F112", "txt", null, { obrig: true }],
      ["setor", "Setor", "N112", "txt", null, { obrig: true }],
      ["horario_ini", "Horário de trabalho · início", "V112", "hora", null, { obrig: true }],
      ["horario_fim", "Horário de trabalho · fim", "Z112", "hora", null, { obrig: true }],
      ["almoco_ini", "Almoço · início", "AG112", "hora", null, { obrig: true }],
      ["almoco_fim", "Almoço · fim", "AI112", "hora", null, { obrig: true }],
      ["consulta_cpf", "Consulta de regularidade do CPF realizada?", "N114", "lista", "sim", { obrig: true }],
      ["exame_apto", "Exame admissional apto?", "V114", "lista", "sim", { obrig: true }],
      ["sap", "Nº da SAP", "AG114", "num", null, { obrig: true }],
    ]),
  ];
  const POR_ID = Object.fromEntries(CAMPOS.map((c) => [c.id, c]));
  const GRUPOS = [...new Set(CAMPOS.map((c) => c.grupo))];

  // ---------- formato da ficha ----------
  const maiusculo = (v) => String(v ?? "").toLocaleUpperCase("pt-BR").replace(/[.,;:!?"'´`“”‘’()[\]{}\\/|_*#+=<>~^-]+/g, " ").replace(/\s+/g, " ").trim();
  const soNumeros = (v) => String(v ?? "").toUpperCase().replace(/[^0-9X]/g, "");
  const dataBr = (v) => { const m = String(v ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(v ?? "").trim(); };
  function formatar(campo, v) {
    if (v == null || String(v).trim() === "") return "";
    if (campo.tipo === "data") return dataBr(v);
    if (campo.tipo === "num") return soNumeros(v);
    if (campo.tipo === "email") return String(v).trim().toLowerCase();
    if (campo.tipo === "hora") { const m = String(v).match(/(\d{1,2})\s*[:h]\s*(\d{2})?/i); return m ? `${m[1].padStart(2, "0")}:${m[2] ?? "00"}` : String(v).trim(); }
    if (campo.tipo === "valor") return String(v).trim().toUpperCase();
    if (campo.tipo === "lista") { const op = LISTAS[campo.lista].find((o) => o.toLowerCase() === String(v).trim().toLowerCase()); return op ?? ""; }
    return maiusculo(v);
  }

  // ---------- planilha ----------
  const escXml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const colNum = (s) => [...s].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0);
  // escreve texto na célula (mantém o estilo dela); a célula vazia já existe na
  // ficha, mas se faltar entra na linha na ordem das colunas
  function porCelula(xml, ref, texto) {
    const [, col, lin] = ref.match(/^([A-Z]+)(\d+)$/);
    const nova = (s) => `<c r="${ref}"${s ? ` s="${s}"` : ""} t="inlineStr"><is><t xml:space="preserve">${escXml(texto)}</t></is></c>`;
    const re = new RegExp(`<c r="${ref}"(?: s="(\\d+)")?(?: t="\\w+")?\\s*(?:/>|>[\\s\\S]*?</c>)`);
    if (re.test(xml)) return xml.replace(re, (_, s) => nova(s));
    const reLinha = new RegExp(`(<row r="${lin}"[^>]*>)([\\s\\S]*?)(</row>)`);
    if (!reLinha.test(xml)) throw new Error(`A ficha não tem a linha ${lin}.`);
    return xml.replace(reLinha, (_, ab, meio, fe) => {
      const cels = [...meio.matchAll(/<c r="([A-Z]+)\d+"[\s\S]*?(?:\/>|<\/c>)/g)];
      const depois = cels.find((m) => colNum(m[1]) > colNum(col));
      return depois ? ab + meio.slice(0, depois.index) + nova() + meio.slice(depois.index) + fe : ab + meio + nova() + fe;
    });
  }
  // código do banco (célula D47, ao lado do nome) pelos bancos mais comuns
  const BANCOS = [["001", "banco do brasil|\\bbb\\b"], ["104", "caixa|\\bcef\\b"], ["237", "bradesco"], ["341", "itau"], ["033", "santander"], ["260", "nubank|\\bnu\\b"], ["077", "\\binter\\b"], ["004", "nordeste|\\bbnb\\b"], ["336", "\\bc6\\b"], ["380", "picpay"], ["323", "mercado pago"], ["290", "pagbank|pagseguro"], ["748", "sicredi"], ["756", "sicoob"], ["212", "original"], ["070", "\\bbrb\\b"]];
  const codigoBanco = (nome) => { const n = String(nome ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); return n.match(/^\s*(\d{3})\b/)?.[1] ?? BANCOS.find(([, re]) => new RegExp(re).test(n))?.[0] ?? ""; };
  function preencherXml(xml, valores) {
    for (const c of CAMPOS) {
      const t = formatar(c, valores[c.id]);
      if (t) xml = porCelula(xml, c.cel, t);
    }
    const cod = codigoBanco(valores.banco);
    if (cod) xml = porCelula(xml, "D47", cod);
    return xml;
  }
  const carregar = (src, global) => (window[global] ? Promise.resolve() : new Promise((ok, erro) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => erro(new Error("sem internet para gerar a planilha")); document.head.append(s); }));
  async function gerarXlsx(valores) {
    await carregar("https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js", "JSZip");
    const r = await fetch("assets/form47-modelo.xlsx", { cache: "no-cache" });
    if (!r.ok) throw new Error(`modelo do FORM 47 não encontrado (HTTP ${r.status})`);
    const zip = await window.JSZip.loadAsync(await r.arrayBuffer());
    const caminho = "xl/worksheets/sheet4.xml";
    zip.file(caminho, preencherXml(await zip.file(caminho).async("string"), valores));
    // o Excel recalcula e redesenha a ficha ao abrir
    const wb = await zip.file("xl/workbook.xml").async("string");
    zip.file("xl/workbook.xml", /<calcPr[^>]*fullCalcOnLoad/.test(wb) ? wb : wb.replace(/<calcPr/, '<calcPr fullCalcOnLoad="1"'));
    return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", compression: "DEFLATE" });
  }
  const faltando = (valores) => CAMPOS.filter((c) => c.obrig && !formatar(c, valores[c.id]));

  return { CAMPOS, POR_ID, GRUPOS, LISTAS, formatar, maiusculo, preencherXml, gerarXlsx, faltando };
})();
