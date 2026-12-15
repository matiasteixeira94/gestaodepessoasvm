"use strict";
// Banco de Talentos (CA-01 · Gestão, pedido do usuário em 2026-12-03) — partes
// comuns ao formulário público do QR code (talentos.html) e à tela do RH
// (banco-talentos.html): criptografia, leitura do currículo e triagem.
//
// Criptografia (ver scripts/gerar_chave_talentos.py): cada registro é
// cifrado com uma chave AES-GCM nova, e essa chave vai cifrada com a chave
// PÚBLICA RSA-OAEP. Quem envia não consegue ler depois; só a tela do RH, com a
// senha, abre a chave PRIVADA.
//
// Triagem (decisão do usuário: "regras por palavras-chave", funções de obra):
// pontua cada função pela experiência declarada no formulário, pela função
// desejada, pelas palavras do currículo (PDF) e pelos cursos/NR e CNH.
window.TALENTOS = (() => {
  const API = "/api/talentos";
  // O envio público tem limite por IP, então vai do celular direto para a API que
  // grava (a do Gestão Industrial, que libera este endereço), sem passar pelo
  // servidor daqui: pelo repasse, todos os candidatos teriam o mesmo IP.
  const API_ENVIO = location.hostname === "gestaodepessoasvm.vercel.app" ? "https://gestaoindustrialvm.vercel.app/api/talentos" : API;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = (buf) => { const u = new Uint8Array(buf); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
  const d64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");

  async function api(params, corpo) {
    const r = corpo
      ? await fetch(corpo.acao === "enviar" ? API_ENVIO : API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) })
      : await fetch(`${API}?${new URLSearchParams(params)}`, { cache: "no-store" });
    const j = await r.json().catch(() => ({ ok: false, erro: `HTTP ${r.status}` }));
    if (!r.ok || !j.ok) { const e = new Error(j.erro || `HTTP ${r.status}`); e.status = r.status; throw e; }
    return j;
  }

  // ---------- criptografia ----------
  const RSA = { name: "RSA-OAEP", hash: "SHA-256" };
  let chaveCache = null;
  async function chave() { return (chaveCache ??= api({ o: "chave" }).then((j) => j.chave)); }
  async function publica() { return crypto.subtle.importKey("spki", d64((await chave()).publica), RSA, false, ["encrypt"]); }
  async function cifrar(obj, pub) {
    const k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const dados = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, enc.encode(JSON.stringify(obj)));
    const kc = await crypto.subtle.encrypt(RSA, pub, await crypto.subtle.exportKey("raw", k));
    return { k: b64(kc), iv: b64(iv), dados: b64(dados) };
  }
  async function decifrar(env, priv) {
    const raw = await crypto.subtle.decrypt(RSA, priv, d64(env.k));
    const k = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
    return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: d64(env.iv) }, k, d64(env.dados))));
  }
  // Nome do candidato no link de documentos: cifrado com a própria chave do link,
  // para a página mostrar de quem é sem o nome aparecer no endereço nem no servidor.
  const chaveNome = async (chave) => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", enc.encode(`nome:${chave}`)), "AES-GCM", false, ["encrypt", "decrypt"]);
  async function cifrarNome(nome, chave) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return { iv: b64(iv), dados: b64(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await chaveNome(chave), enc.encode(nome))) };
  }
  async function decifrarNome(env, chave) { return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: d64(env.iv) }, await chaveNome(chave), d64(env.dados))); }
  const pbkdf2 = async (senha, sal, iter) => {
    const base = await crypto.subtle.importKey("raw", enc.encode(senha), "PBKDF2", false, ["deriveBits"]);
    return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: d64(sal), iterations: iter }, base, 256);
  };
  // Senha -> { priv, token }. Na sessão da aba fica a chave privada (pkcs8) e o token,
  // não a senha, pra não pedir de novo a cada recarga.
  const SESSAO = "gp_talentos_sessao";
  async function abrir(senha) {
    const c = await chave();
    let pkcs8, token;
    if (senha == null) {
      const s = JSON.parse(sessionStorage.getItem(SESSAO) || "null");
      if (!s) return null;
      pkcs8 = d64(s.p); token = s.t;
    } else {
      const kb = await pbkdf2(senha, c.privada.sal, c.privada.iter);
      const k = await crypto.subtle.importKey("raw", kb, "AES-GCM", false, ["decrypt"]);
      pkcs8 = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: d64(c.privada.iv) }, k, d64(c.privada.dados))); // senha errada = erro aqui
      token = hex(await pbkdf2(senha, c.escrita.sal, c.escrita.iter));
      sessionStorage.setItem(SESSAO, JSON.stringify({ p: b64(pkcs8), t: token }));
    }
    const priv = await crypto.subtle.importKey("pkcs8", pkcs8, RSA, false, ["decrypt"]);
    return { priv, token, pub: await publica() };
  }
  const sair = () => sessionStorage.removeItem(SESSAO);

  // ---------- leitura do currículo ----------
  // O que vai para o servidor continua até ~2 MB (o corpo da função na Vercel vai
  // até 4,5 MB e o arquivo cifrado em base64 cresce 1/3). Pedido de 15/12: aceitar
  // arquivos maiores. PDF acima disso é refeito no celular: cada página vira uma
  // imagem JPEG e as imagens viram um PDF novo, bem menor (o texto é lido antes).
  const MAX_ARQUIVO = 2 * 1024 * 1024, MAX_ENTRADA = 25 * 1024 * 1024, MAX_PAGINAS = 20;
  const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs";
  async function pdfjs() {
    const p = await import(PDFJS);
    p.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
    return p;
  }
  // PDF mínimo com uma página por JPEG (a imagem entra como está, filtro DCTDecode)
  function pdfDeJpegs(paginas) {
    const partes = [], offs = [];
    let tam = 0;
    const put = (x) => { const u = typeof x === "string" ? enc.encode(x) : x; partes.push(u); tam += u.length; };
    const obj = (n, corpo, fluxo) => { offs[n] = tam; put(`${n} 0 obj\n${corpo}\n`); if (fluxo) { put("stream\n"); put(fluxo); put("\nendstream\n"); } put("endobj\n"); };
    put("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    const nPag = (i) => 3 + i * 3;
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    obj(2, `<< /Type /Pages /Count ${paginas.length} /Kids [${paginas.map((_, i) => `${nPag(i)} 0 R`).join(" ")}] >>`);
    paginas.forEach((p, i) => {
      const W = 595, H = Math.round((595 * p.h) / p.w), n = nPag(i), desenho = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
      obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`);
      obj(n + 1, `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg);
      obj(n + 2, `<< /Length ${desenho.length} >>`, enc.encode(desenho));
    });
    const total = 3 + paginas.length * 3, xref = tam;
    put(`xref\n0 ${total}\n0000000000 65535 f \n${Array.from({ length: total - 1 }, (_, i) => `${String(offs[i + 1]).padStart(10, "0")} 00000 n \n`).join("")}`);
    put(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(tam); let o = 0;
    partes.forEach((u) => { out.set(u, o); o += u.length; });
    return out;
  }
  async function encolherPdf(doc) {
    for (const [lado, q] of [[1500, 0.72], [1200, 0.62], [950, 0.5]]) {
      const paginas = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const pg = await doc.getPage(i), v0 = pg.getViewport({ scale: 1 });
        const vp = pg.getViewport({ scale: lado / Math.max(v0.width, v0.height) });
        const cv = Object.assign(document.createElement("canvas"), { width: Math.round(vp.width), height: Math.round(vp.height) });
        const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
        await pg.render({ canvasContext: g, viewport: vp }).promise;
        const blob = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", q));
        paginas.push({ w: cv.width, h: cv.height, jpeg: new Uint8Array(await blob.arrayBuffer()) });
      }
      const pdf = pdfDeJpegs(paginas);
      if (pdf.length <= MAX_ARQUIVO) return pdf;
    }
    throw new Error("Não consegui deixar esse PDF pequeno o bastante. Envie as páginas em foto.");
  }
  // PDF: texto pelo pdf.js (carregado só quando precisa). Foto: reduz pra ~1600 px em JPEG.
  async function lerArquivo(file, { semTexto = false } = {}) {
    const tipo = file.type || "";
    if (tipo === "application/pdf" || /\.pdf$/i.test(file.name)) {
      if (file.size > MAX_ENTRADA) throw new Error("PDF maior que 25 MB. Envie um arquivo menor ou fotos das páginas.");
      let buf = await file.arrayBuffer();
      const grande = buf.byteLength > MAX_ARQUIVO;
      let texto = "", doc = null;
      if (!semTexto || grande) try {
        doc = await (await pdfjs()).getDocument({ data: buf.slice(0) }).promise;
        if (!semTexto) for (let i = 1; i <= Math.min(doc.numPages, 6); i++) {
          const pg = await doc.getPage(i);
          texto += (await pg.getTextContent()).items.map((x) => x.str).join(" ") + "\n";
        }
      } catch (e) {
        if (grande) throw new Error("Não consegui abrir esse PDF. Envie as páginas em foto.");
        console.log("Banco de Talentos: não li o texto do PDF", e);
      }
      if (grande) {
        if (doc.numPages > MAX_PAGINAS) throw new Error(`PDF com ${doc.numPages} páginas: envie só as páginas do documento (até ${MAX_PAGINAS}).`);
        buf = await encolherPdf(doc);
      }
      return { arquivo: { nome: file.name, tipo: "application/pdf", b64: b64(buf) }, texto: texto.slice(0, 60000) };
    }
    if (/^image\//.test(tipo) || /\.(jpe?g|png|webp|heic)$/i.test(file.name)) {
      if (file.size > MAX_ENTRADA) throw new Error("Foto maior que 25 MB. Tire a foto de novo ou envie em PDF.");
      const img = await createImageBitmap(file).catch(() => { throw new Error("Não consegui abrir essa imagem. Tire a foto de novo ou envie em PDF."); });
      const esc = Math.min(1, 1600 / Math.max(img.width, img.height));
      const cv = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * esc), height: Math.round(img.height * esc) });
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      const blob = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.82));
      return { arquivo: { nome: file.name.replace(/\.\w+$/, "") + ".jpg", tipo: "image/jpeg", b64: b64(await blob.arrayBuffer()) }, texto: "" };
    }
    throw new Error("Envie em PDF ou foto (JPG/PNG).");
  }

  // ---------- funções de obra e triagem ----------
  const EXP = [{ k: "", rot: "Não tenho" }, { k: "0", rot: "Menos de 1 ano" }, { k: "1", rot: "1 a 2 anos" }, { k: "3", rot: "3 a 5 anos" }, { k: "5", rot: "Mais de 5 anos" }];
  const PONTOS_EXP = { 0: 15, 1: 30, 3: 40, 5: 48 };
  const CURSOS = ["NR-18 (construção civil)", "NR-35 (trabalho em altura)", "NR-10 (eletricidade)", "NR-12 (máquinas)", "NR-11 (movimentação de cargas)", "NR-06 (EPI)", "Curso técnico/SENAI na área"];
  // Funções definidas pelo usuário em 04/12 (substituem a lista de 03/12).
  // Registros antigos com função que saiu da lista mostram o nome por LEGADO.
  const FUNCOES = [
    { k: "servente", rot: "Servente", kw: ["servente", "ajudante", "auxiliar de obra", "ajudante geral", "auxiliar de pedreiro", "limpeza de obra", "carga e descarga", "massa", "betoneira"], nr: ["NR-18", "NR-35", "NR-06"] },
    { k: "servente_poli", rot: "Servente prático (com experiência) poli", kw: ["polivalente", "meio oficial", "meia colher", "alvenaria", "reboco", "assentamento", "pintura", "ceramica", "concreto", "forma", "armacao", "hidraulica"], nr: ["NR-18", "NR-35"] },
    { k: "pedreiro", rot: "Pedreiro", kw: ["pedreiro", "alvenaria", "tijolo", "bloco", "reboco", "chapisco", "emboco", "contrapiso", "fundacao", "radier", "concreto", "baldrame", "acabamento", "revestimento", "ceramica", "porcelanato", "azulejo", "rejunte", "assentamento de piso"], nr: ["NR-18", "NR-35"] },
    { k: "servicos_gerais", rot: "Auxiliar de Serviços Gerais", v: "Direto", kw: ["servicos gerais", "limpeza", "faxina", "conservacao", "zelador", "zeladoria", "copa", "copeira", "jardinagem", "portaria", "manutencao predial"], nr: ["NR-06"] },
    { k: "aux_suprimentos", rot: "Auxiliar de Suprimentos", v: "Direto", kw: ["suprimentos", "almoxarifado", "almoxarife", "estoque", "estoquista", "conferente", "recebimento de material", "nota fiscal", "inventario", "controle de estoque", "compras", "excel", "logistica"], nr: ["NR-11"] },
    { k: "pintor", rot: "Pintor", kw: ["pintor", "pintura", "massa corrida", "textura", "grafiato", "lixamento", "selador", "tinta", "emassamento"], nr: ["NR-18", "NR-35"] },
    { k: "eletricista", rot: "Eletricista", kw: ["eletricista", "eletrica", "instalacoes eletricas", "quadro de distribuicao", "fiacao", "disjuntor", "eletrotecnico", "eletrotecnica", "eletroduto", "tomada"], nr: ["NR-10", "NR-35"] },
    { k: "marceneiro", rot: "Marceneiro", kw: ["marceneiro", "marcenaria", "carpinteiro", "carpintaria", "moveis", "madeira", "mdf", "compensado", "porta", "rodape", "esquadria de madeira", "montador de moveis"], nr: ["NR-12", "NR-18"] },
    { k: "jovem_aprendiz", rot: "Jovem aprendiz", v: "Indireto", kw: ["primeiro emprego", "ensino medio", "cursando", "estudante", "informatica", "pacote office"], nr: [] },
    // Cargos oficiais da empresa (lista do RH de 15/12/2026), com o vínculo de cada um.
    // Entram para o RH escolher (função do candidato, vagas, filtros); a triagem
    // automática do currículo continua sugerindo só as funções acima.
    { k: "c_aprendiz_administrativo", rot: "Aprendiz Administrativo", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_aprendiz_assistente_de_gerenciamento_de_obras", rot: "Aprendiz Assistente de Gerenciamento de Obras", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_aprendiz_de_logistica", rot: "Aprendiz de Logística", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_apontador_de_obra", rot: "Apontador de Obra", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_assistente_administrativo_de_ugb", rot: "Assistente Administrativo de UGB", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_assistente_de_pessoal", rot: "Assistente de Pessoal", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_assistente_de_suprimentos", rot: "Assistente de Suprimentos", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_assistente_de_suprimentos_de_canteiro", rot: "Assistente de Suprimentos de Canteiro", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_assistente_de_suprimentos_de_container", rot: "Assistente de Suprimentos de Container", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_assistente_de_suprimentos_de_controle", rot: "Assistente de Suprimentos de Controle", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_auxiliar_administrativo_de_suprimentos_de_ugb", rot: "Auxiliar Administrativo de Suprimentos de UGB", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_auxiliar_administrativo_e_pessoal", rot: "Auxiliar Administrativo e Pessoal", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_auxiliar_de_gestao_de_saude_e_seguranca", rot: "Auxiliar de Gestão de Saúde e Segurança", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_auxiliar_de_kit_s_e_ferramentas", rot: "Auxiliar de Kit's e Ferramentas", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_auxiliar_de_obra", rot: "Auxiliar de Obra", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_gerente_de_gestao_de_ugb", rot: "Gerente de Gestão de UGB", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_gerente_de_infraestrutura", rot: "Gerente de Infraestrutura", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_lider_de_dispositivos_especiais_de_infraestrutura", rot: "Líder de Dispositivos Especiais de Infraestrutura", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_lider_de_infraestrutura", rot: "Líder de Infraestrutura", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_operador_de_assistencia_tecnica", rot: "Operador de Assistência Técnica", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_operador_de_betoneira", rot: "Operador de Betoneira", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_operador_de_dumper", rot: "Operador de Dumper", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_operador_de_infraestrutura", rot: "Operador de Infraestrutura", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_operador_de_mini_carregadeira", rot: "Operador de Mini Carregadeira", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_operador_de_producao", rot: "Operador de Produção", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_operador_lider_de_assistencia_tecnica", rot: "Operador Líder de Assistência Técnica", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_operador_lider_de_infraestrutura", rot: "Operador Líder de Infraestrutura", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_pedreiro_de_producao", rot: "Pedreiro de Produção", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_pedreiro_lider_de_producao", rot: "Pedreiro Líder de Produção", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_servente_de_assistencia_tecnica", rot: "Servente de Assistência Técnica", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_servente_de_betoneira", rot: "Servente de Betoneira", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_servente_de_infraestrutura", rot: "Servente de Infraestrutura", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_servente_de_producao", rot: "Servente de Produção", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_servente_de_sustentabilidade", rot: "Servente de Sustentabilidade", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_servente_polivalente_de_assistencia_tecnica", rot: "Servente Polivalente de Assistência Técnica", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_servente_polivalente_de_infraestrutura", rot: "Servente Polivalente de Infraestrutura", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_servente_polivalente_de_producao", rot: "Servente Polivalente de Produção", v: "Direto", kw: [], nr: [], triagem: false },
    { k: "c_staff_de_padronizacao_habitacao", rot: "Staff de Padronização - Habitação", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_supervisor_de_acabamento", rot: "Supervisor de Acabamento", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_supervisor_lider_de_acabamento_e_assistencia_tecnica", rot: "Supervisor Líder de Acabamento e Assistência Técnica", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_supervisor_administrativo_de_ugb", rot: "Supervisor(a) Administrativo de UGB", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_supervisor_de_assistencia_tecnica", rot: "Supervisor(a) de Assistência Técnica", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_supervisor_de_dispositivos_especiais_de_infraestrutura", rot: "Supervisor(a) de Dispositivos Especiais de Infraestrutura", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_supervisor_de_infraestrutura", rot: "Supervisor(a) de Infraestrutura", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_supervisor_de_producao", rot: "Supervisor(a) de Produção", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_supervisor_lider_de_producao", rot: "Supervisor(a) Líder de Produção", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_supervisor_de_suprimento_de_controle", rot: "Supervisor(a) de Suprimento de Controle", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_supervisor_de_suprimentos_de_canteiro", rot: "Supervisor(a) de Suprimentos de Canteiro", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_supervisor_lider_de_suprimentos_de_obra", rot: "Supervisor(a) Líder de Suprimentos de Obra", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_tecnico_lider_de_enfermagem", rot: "Técnico Líder de Enfermagem", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_tecnico_lider_de_seguranca_do_trabalho_de_obra", rot: "Técnico Líder de Segurança do Trabalho de Obra", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_tecnico_de_enfermagem", rot: "Técnico(a) de Enfermagem", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_tecnico_de_seguranca_do_trabalho", rot: "Técnico(a) de Segurança do Trabalho", v: "Indireto", kw: [], nr: [], triagem: false },
    { k: "c_tecnico_de_seguranca_do_trabalho_de_obra", rot: "Técnico(a) de Segurança do Trabalho de Obra", v: "Indireto", kw: [], nr: [], triagem: false },
  ];
  const LEGADO = { pedreiro_acab: "Pedreiro de acabamento", carpinteiro: "Carpinteiro", armador: "Armador", encanador: "Encanador (bombeiro hidráulico)", gesseiro: "Gesseiro", operador: "Operador de máquinas", serralheiro: "Serralheiro / soldador" };

  const semAcento = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const temPalavra = (texto, kw) => new RegExp(`(^|[^a-z0-9])${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(texto);
  // Pedido de 03/12: o candidato só manda o currículo e a triagem sai dele.
  // Por função: nome da função no texto (+30), anos de experiência escritos
  // perto dele (até +25), técnicas citadas (até +30), NR (até +10) e CNH
  // (operador). Experiência declarada em formulário (cadastros antigos) ainda conta.
  const TITULOS = {
    servente: ["servente", "ajudante de obra", "ajudante geral", "auxiliar de obra", "auxiliar de pedreiro", "ajudante de pedreiro", "ajudante"],
    servente_poli: ["servente pratico", "servente polivalente", "ajudante pratico", "meio oficial", "meia colher", "polivalente"],
    pedreiro: ["pedreiro", "pedreiro de acabamento", "azulejista", "assentador"],
    servicos_gerais: ["servicos gerais", "auxiliar de servicos gerais", "auxiliar de limpeza", "zelador", "faxineiro", "faxineira"],
    aux_suprimentos: ["auxiliar de suprimentos", "almoxarife", "auxiliar de almoxarifado", "estoquista", "conferente", "auxiliar de compras"],
    pintor: ["pintor"],
    eletricista: ["eletricista", "eletrotecnico"],
    marceneiro: ["marceneiro", "carpinteiro"],
    jovem_aprendiz: ["jovem aprendiz", "menor aprendiz", "aprendiz"],
  };

  const PONTOS_ANOS = (a) => (a >= 5 ? 25 : a >= 3 ? 20 : a >= 1 ? 12 : 5);
  // anos de experiência perto da palavra: "5 anos", "2 anos e 3 meses", "2018 a 2022", "03/2019 - atual"
  function anosPerto(texto, palavra) {
    let melhor = null;
    const re = new RegExp(`(^|[^a-z0-9])${palavra.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "g");
    const anoAtual = new Date().getFullYear();
    for (const m of texto.matchAll(re)) {
      const jan = texto.slice(Math.max(0, m.index - 90), m.index + palavra.length + 110);
      for (const a of jan.matchAll(/(\d{1,2})\s*(?:anos?|ano\(s\))/g)) { const v = Number(a[1]); if (v > 0 && v < 45) melhor = Math.max(melhor ?? 0, v); }
      for (const a of jan.matchAll(/(?:\d{1,2}\/)?((?:19|20)\d{2})\s*(?:a|ate|-|–|—|\/)\s*(?:\d{1,2}\/)?((?:19|20)\d{2}|atual|hoje|o momento|presente)/g)) {
        const fim = /\d/.test(a[2]) ? Number(a[2]) : anoAtual, ini = Number(a[1]);
        if (fim >= ini && fim - ini < 45) melhor = Math.max(melhor ?? 0, fim - ini || 0.5);
      }
    }
    return melhor;
  }
  // dados que dá pra tirar do texto do currículo (pra ficha e pra achar a mesma pessoa)
  function dadosDoCv(textoCv = "") {
    const t = semAcento(textoCv);
    const email = (textoCv.match(/[\w.+-]+@[\w-]+\.[\w.-]+/) || [])[0] || "";
    const cpf = (textoCv.match(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/) || [])[0] || "";
    const cnh = ((t.match(/(?:cnh|habilitacao)[^a-z0-9]{0,25}(?:categoria|cat\.?)?\s*:?\s*["'(]?\s*([a-e]{1,2})\b/) || [])[1] || "").toUpperCase();
    return { email, cpf, cnh };
  }
  function triar(cand, textoCv = "") {
    const texto = semAcento(`${textoCv} ${cand.experiencia_texto ?? ""}`).replace(/\s+/g, " ");
    const cursos = (cand.cursos || []).map((c) => c.split(" ")[0]);
    const nrsTexto = [...new Set((texto.match(/nr\s*-?\s*\d{1,2}/g) || []).map((x) => `NR-${x.replace(/\D/g, "").padStart(2, "0")}`))];
    const nrs = new Set([...cursos.filter((c) => c.startsWith("NR")), ...nrsTexto]);
    const cnh = cand.cnh || dadosDoCv(textoCv).cnh;
    const lista = FUNCOES.filter((f) => f.triagem !== false).map((f) => {
      let p = 0; const motivos = [];
      // tira termos de OUTRA função que contêm o nome desta ("ajudante de pedreiro" não é pedreiro)
      const meus = TITULOS[f.k] || [];
      const alheios = Object.entries(TITULOS).filter(([k]) => k !== f.k).flatMap(([, ws]) => ws).filter((w) => meus.some((m) => w !== m && w.includes(m)));
      const texto_ = alheios.reduce((t, w) => t.split(w).join(" "), texto);
      const anosDecl = cand.experiencias?.[f.k];
      if (anosDecl !== undefined && anosDecl !== "") { p += PONTOS_EXP[anosDecl] ?? 0; motivos.push(`experiência declarada: ${EXP.find((e) => e.k === anosDecl)?.rot.toLowerCase()}`); }
      if (cand.funcao_desejada === f.k) { p += 15; motivos.push("é a função que ele quer"); }
      const titulo = (TITULOS[f.k] || []).find((w) => temPalavra(texto_, w));
      if (titulo) {
        p += 30;
        const anos = Math.max(...TITULOS[f.k].filter((w) => temPalavra(texto_, w)).map((w) => anosPerto(texto_, w) ?? 0));
        if (anos > 0) { p += PONTOS_ANOS(anos); motivos.push(`trabalhou como ${titulo} (~${anos < 1 ? "menos de 1" : Math.round(anos)} ano${anos >= 2 ? "s" : ""})`); }
        else motivos.push(`currículo diz "${titulo}"`);
      }
      const tecnicas = f.kw.filter((kw) => !(TITULOS[f.k] || []).includes(kw) && temPalavra(texto_, kw));
      if (tecnicas.length) { p += Math.min(30, tecnicas.length * 8); motivos.push(`cita: ${tecnicas.slice(0, 4).join(", ")}`); }
      const nrOk = f.nr.filter((n) => nrs.has(n));
      if (nrOk.length) { p += Math.min(10, nrOk.length * 5); motivos.push(`tem ${nrOk.join(", ")}`); }
      if (f.cnh) {
        if (f.cnh.includes(cnh)) { p += 10; motivos.push(`CNH ${cnh}`); } else if (p > 0) motivos.push("sem CNH C/D/E no currículo");
      }
      return { k: f.k, rot: f.rot, pontos: Math.min(100, p), motivos };
    }).sort((a, b) => b.pontos - a.pontos);
    // Servente prático (poli): servente com 2+ anos ou que cita serviços de várias frentes.
    const serv = lista.find((x) => x.k === "servente"), poli = lista.find((x) => x.k === "servente_poli");
    const anosServ = Math.max(0, ...TITULOS.servente.filter((w) => temPalavra(texto, w)).map((w) => anosPerto(texto, w) ?? 0));
    if (serv && poli && anosServ >= 2) { poli.pontos = Math.min(100, Math.max(poli.pontos, serv.pontos + 5)); poli.motivos.unshift(`servente com ~${Math.round(anosServ)} anos de experiência`); }
    // Jovem aprendiz: idade de 14 a 24 anos (nascimento informado ou no currículo).
    const ap = lista.find((x) => x.k === "jovem_aprendiz"), id = idadeDe(cand.nascimento);
    if (ap && id != null) { if (id >= 14 && id <= 24) { ap.pontos = Math.min(100, ap.pontos + 25); ap.motivos.push(`${id} anos (idade de aprendiz)`); } else ap.pontos = Math.min(ap.pontos, 10); }
    lista.sort((a, b) => b.pontos - a.pontos);
    const semTexto = !texto.trim();
    // Sem experiência em nada: entra como servente (porta de entrada da obra).
    if (lista[0].pontos < 15) {
      const s = lista.find((x) => x.k === "servente");
      s.pontos = Math.max(s.pontos, 15);
      s.motivos.unshift(semTexto ? "currículo sem texto legível (foto?): use \"Ler texto da foto\" na ficha" : "sem experiência de obra no currículo: porta de entrada");
      lista.sort((a, b) => b.pontos - a.pontos);
    }
    return { em: new Date().toISOString(), sugerida: lista[0].k, ranking: lista.slice(0, 4), sem_texto: semTexto };
  }
  const rotFuncao = (k) => FUNCOES.find((f) => f.k === k)?.rot ?? LEGADO[k] ?? k ?? "—";
  function idadeDe(n) { if (!n) return null; const d = new Date(`${n}T12:00:00`), h = new Date(); if (isNaN(d)) return null; let a = h.getFullYear() - d.getFullYear(); if (h < new Date(h.getFullYear(), d.getMonth(), d.getDate())) a--; return a > 10 && a < 90 ? a : null; }

  // Setor (pedido de 08/12): quem classifica é o RH, na ficha.
  // mão de obra direta (executa a obra) ou indireta (apoio); o RH pode trocar na ficha
  const VINCULOS = ["Direto", "Indireto"];
  // vínculo de cada função (lista do RH de 15/12): sem indicação, direto
  const vinculoDaFuncao = (k) => FUNCOES.find((f) => f.k === k)?.v ?? "Direto";
  const SETORES = ["INFRA", "UDE", "PRODUÇÃO", "GESTÃO"];

  // ---------- status do processo seletivo ----------
  // triagem -> entrevista -> verificação de CPF -> teste -> documentação -> contratado
  // ("aprovado" deixou de ser etapa em 08/12: ficha que ainda está nela conta como documentação)
  // reprovado na verificação de CPF -> bloqueado por 6 meses; reprovado na entrevista -> eliminado (15/12)
  // reprovado no teste prático -> eliminado (não participa mais)
  // aprovado sem vaga agora -> "Aprovado – Banco de Talentos" (pode ser chamado depois)
  // qualquer etapa em aberto -> "Desistiu" (data, motivo, etapa, observações)
  const ETAPAS = {
    triagem: { rot: "Em triagem", cor: "#3B6FB6" },
    entrevista: { rot: "Entrevista", cor: "#D08A1E" },
    verificacao: { rot: "Verificação de CPF", cor: "#2F7F8F" },
    teste: { rot: "Teste prático", cor: "#7A4FB0" },
    aprovado: { rot: "Aprovado", cor: "#2E9E5B" },
    banco: { rot: "Aprovado – Banco de Talentos", cor: "#0E7C66" },
    documentacao: { rot: "Documentação", cor: "#B86A00" },
    contratado: { rot: "Contratado", cor: "#1F6E40" },
    desistiu: { rot: "Desistiu", cor: "#8A7A70" },
    bloqueado: { rot: "Bloqueado", cor: "#D64545" },
    liberado: { rot: "Liberado p/ nova entrevista", cor: "#3B6FB6" },
    eliminado: { rot: "Eliminado", cor: "#6B4A3A" },
  };
  // Fases (pedido de 04/12: separar candidatos por etapa de entrevista e de contratação)
  const FASES = {
    entrevista: { rot: "Fase de entrevista", etapas: ["triagem", "liberado", "entrevista", "verificacao", "teste"] },
    contratacao: { rot: "Fase de contratação", etapas: ["documentacao", "banco", "contratado"] },
  };
  const MOTIVOS_DESISTENCIA = ["Salário / benefícios", "Distância / transporte", "Aceitou outra proposta", "Não compareceu", "Sem retorno / não atende", "Motivos pessoais / familiares", "Horário / escala", "Não aceitou a função", "Outro"];

  // ---------- verificação de CPF ----------
  // Pedido de 04/12. O CPF é validado aqui (dígitos verificadores). A consulta
  // às fontes oficiais é feita pelo RH no site de cada órgão (certidões têm
  // captcha e exigem a autorização do candidato); a tela registra o resultado
  // de cada fonte e gera o parecer. Registro encontrado ou consulta
  // inconclusiva vai para ANÁLISE HUMANA: nunca reprova sozinho.
  function cpfValido(v) {
    const d = String(v ?? "").replace(/\D/g, "");
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
    return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
  }
  const formatarCpf = (v) => { const d = String(v ?? "").replace(/\D/g, ""); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : String(v ?? ""); };
  const FONTES_CPF = [
    { id: "tjpe", rot: "TJPE · certidão de distribuição (ações criminais)", url: "https://certidoesunificadas.app.tjpe.jus.br/", obrig: true, dica: "No menu: Certidões Criminais → Pessoa Física." },
    { id: "bnmp", rot: "CNJ · BNMP (mandados de prisão)", url: "https://portalbnmp.cnj.jus.br/#/pesquisa-peca", dica: "Banco Nacional de Medidas Penais e Prisões. Marque \"Não sou um robô\" para pesquisar." },
  ];
  const RESULTADOS_CPF = {
    "": { rot: "Não consultado", cor: "#A89F99" },
    nada: { rot: "Nada consta", cor: "#2E9E5B" },
    registro: { rot: "Registro encontrado", cor: "#D64545" },
    inconclusivo: { rot: "Inconclusiva / indisponível", cor: "#B86A00" },
  };
  // Situação da verificação: pendente (falta CPF válido, autorização ou a fonte
  // obrigatória), ok (tudo "nada consta") ou analise (algum registro ou
  // inconclusiva — decisão humana). Devolve também o parecer em texto.
  function situacaoCpf(v) {
    v ||= {};
    const fontes = v.fontes || {};
    const falta = [];
    if (!cpfValido(v.cpf)) falta.push(v.cpf ? "CPF inválido" : "CPF");
    if (!v.autorizado) falta.push("autorização do candidato");
    FONTES_CPF.filter((f) => f.obrig && !fontes[f.id]?.res).forEach((f) => falta.push(`consulta ${f.rot.split(" · ")[0]}`));
    const consultadas = FONTES_CPF.filter((f) => fontes[f.id]?.res);
    const reg = consultadas.filter((f) => fontes[f.id].res === "registro");
    const inc = consultadas.filter((f) => fontes[f.id].res === "inconclusivo");
    let situacao = falta.length ? "pendente" : reg.length || inc.length ? "analise" : "ok";
    const linhas = [];
    if (cpfValido(v.cpf)) linhas.push(`CPF ${formatarCpf(v.cpf)} válido.`);
    if (consultadas.length) linhas.push(`Fontes consultadas: ${consultadas.map((f) => `${f.rot.split(" · ")[0]} (${RESULTADOS_CPF[fontes[f.id].res].rot.toLowerCase()}${fontes[f.id].em ? ` em ${new Date(`${fontes[f.id].em}T12:00:00`).toLocaleDateString("pt-BR")}` : ""})`).join("; ")}.`);
    if (reg.length) linhas.push(`Foram encontrados registros em ${reg.map((f) => f.rot.split(" · ")[0]).join(", ")}${reg.some((f) => fontes[f.id].obs) ? `: ${reg.map((f) => fontes[f.id].obs).filter(Boolean).join(" / ")}` : ""}. Encaminhado para análise humana; registro não reprova automaticamente.`);
    if (inc.length) linhas.push(`Consulta inconclusiva em ${inc.map((f) => f.rot.split(" · ")[0]).join(", ")}. Encaminhado para análise humana.`);
    if (situacao === "ok") linhas.push("Nenhum registro encontrado nas fontes consultadas.");
    if (falta.length) linhas.push(`Pendente: ${falta.join(", ")}.`);
    if (v.decisao) linhas.push(`Decisão da análise humana: ${v.decisao === "liberado" ? "liberado para seguir" : "reprovado"}${v.decisao_por ? ` (${v.decisao_por})` : ""}.`);
    return { situacao, falta, registros: reg.length, inconclusivas: inc.length, parecer: linhas.join(" ") };
  }

  // Checklist de documentação para admissão — FORM 26 (Downloads\FORM 26 -
  // Checklist de documentação para admissão.08.xlsx, enviado pelo usuário em
  // 03/12). obrig = item com (*) no formulário; `cond` = só vale em certos
  // casos (o RH marca "não se aplica" quando não for o caso).
  const DOCS_CANDIDATO = [
    { id: "rg", rot: "RG (cópia)", obrig: true, obs: "Obrigatório mesmo no modelo novo, que só tem o número do CPF." },
    { id: "cpf", rot: "CPF (cópia)", obrig: true, obs: "Pode ser substituído pelo RG se ele tiver o número do CPF." },
    { id: "foto", rot: "1 foto 3x4", obrig: true },
    { id: "titulo", rot: "Título de eleitor (cópia)" },
    { id: "ctps", rot: "Carteira de trabalho", obrig: true, obs: "CTPS digital: comprovante com o CPF. Comprovação de experiências anteriores." },
    { id: "reservista", rot: "Carteira de reservista (cópia)", obrig: true, homens: true, cond: "Obrigatório para homens." },
    { id: "banco", rot: "Comprovante de conta bancária (poupança ou corrente)", obrig: true },
    { id: "pis", rot: "Comprovante do PIS (cópia)", cond: "Exceto primeiro emprego sem PIS." },
    { id: "residencia", rot: "Comprovante de residência (cópia)", obrig: true, obs: "Exceto CELPE. De preferência no nome do colaborador." },
    { id: "cnh", rot: "Habilitação", cond: "Obrigatório só para motorista e operador de dumper." },
    { id: "certidao", rot: "Certidão de nascimento / casamento (cópia)", obrig: true },
    { id: "escolaridade", rot: "Comprovante de escolaridade", obrig: true },
    { id: "rescisao", rot: "Termo de rescisão da empresa anterior", obrig: true, cond: "Só se a rescisão for do mesmo mês da contratação." },
    { id: "curriculo", rot: "Currículo" },
    { id: "cursos", rot: "Certificado de cursos (se houver)" },
    { id: "sus", rot: "Cartão do SUS" },
    { id: "vacina", rot: "Cartão de vacina pessoal atualizado", obrig: true, obs: "Obra: no mínimo as primeiras doses de Hepatite e Tétano." },
    { id: "cpf_conjuge", rot: "CPF do cônjuge (cópia)", obrig: true, cond: "Só se for casado(a)." },
    { id: "certidao_filhos", rot: "Certidão de nascimento dos filhos (cópia)", obrig: true, cond: "Só se tiver filhos." },
    { id: "vacina_filhos", rot: "Cartão de vacina dos filhos até 7 anos (cópia)", obrig: true, cond: "Só filhos com até 7 anos." },
    { id: "escola_filhos", rot: "Comprovante de escolaridade dos filhos maiores de 4 anos (cópia)", obrig: true, cond: "Só filhos maiores de 4 anos." },
    { id: "cpf_filhos", rot: "CPF dos filhos/dependentes", obrig: true, cond: "Obrigatório para quem tem filhos." },
  ];
  const DOCS_EMPRESA = [
    { id: "exame", rot: "Exame admissional", obrig: true },
    { id: "teste_pratico", rot: "Teste prático diretos (avaliador)", obrig: true },
    { id: "sap", rot: "Solicitação de alteração de pessoal — SAP (líder)", obrig: true },
    { id: "parecer", rot: "Parecer de competência (GEP / assistente de pessoal)", obrig: true },
  ];
  const DOC_STATUS = {
    pendente: { rot: "Pendente", cor: "#9C7A63" },
    entregue: { rot: "Entregue", cor: "#3B6FB6" },
    conferido: { rot: "Conferido", cor: "#2E9E5B" },
    na: { rot: "Não se aplica", cor: "#A89F99" },
  };
  // progresso: obrigatórios que se aplicam (não marcados "não se aplica") já entregues/conferidos
  // Contato de emergência (pedido de 04/12) conta como item obrigatório.
  const EMERGENCIA = { id: "emergencia", rot: "Contato de emergência (nome, telefone e parentesco)" };
  const PARENTESCOS = ["", "Mãe", "Pai", "Cônjuge / companheiro(a)", "Filho(a)", "Irmão(ã)", "Avô / avó", "Tio(a)", "Primo(a)", "Sogro(a)", "Amigo(a)", "Outro"];
  const emergenciaOk = (dados) => !!(dados?.emerg_nome?.trim() && String(dados?.emerg_tel ?? "").replace(/\D/g, "").length >= 10 && dados?.emerg_parentesco);
  function progressoDocs(docs) {
    const st = docs?.itens || {};
    const todos = [...DOCS_CANDIDATO, ...DOCS_EMPRESA];
    const obrig = todos.filter((d) => d.obrig && st[d.id] !== "na");
    const ok = obrig.filter((d) => ["entregue", "conferido"].includes(st[d.id]));
    const faltam = obrig.filter((d) => !["entregue", "conferido"].includes(st[d.id]));
    if (emergenciaOk(docs?.dados)) ok.push(EMERGENCIA); else faltam.push(EMERGENCIA);
    return { ok: ok.length, total: obrig.length + 1, faltam, completo: faltam.length === 0 };
  }
  const MESES_BLOQUEIO = 6;
  const somaMeses = (iso, n) => { const d = new Date(iso); d.setMonth(d.getMonth() + n); return d.toISOString(); };
  // Prazos de 15/12: documentos em 2 dias úteis, exame admissional em 5 dias úteis
  // e ficha (FORM 47) em Recife 3 dias antes da contratação. Dia útil = segunda a
  // sexta (feriados não entram na conta).
  const PRAZO_DOCS_UTEIS = 2, PRAZO_EXAME_UTEIS = 5, DIAS_RECIFE = 3;
  function somaDiasUteis(data, n) {
    const d = new Date(data); d.setHours(23, 59, 0, 0);
    while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) n--; }
    return d;
  }
  const isoDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const DIAS_SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
  const diaSemana = (iso) => DIAS_SEMANA[new Date(`${iso}T12:00:00`).getDay()];
  // "10h", "7h30"
  const horaCurta = (hhmm) => { const [h, m] = String(hhmm || "").split(":"); return h ? `${Number(h)}h${m && m !== "00" ? m : ""}` : ""; };
  // Etapa mostrada: bloqueio vencido vira "liberado".
  // Pedido de 15/12: reprovado na entrevista é eliminado; bloqueio (6 meses) só para quem não passa na
  // verificação de CPF. Fichas antigas bloqueadas pela entrevista passam a contar como eliminadas.
  const etapaAtual = (r) => (r.status?.etapa === "bloqueado" && r.status.motivo_bloqueio === "entrevista" ? "eliminado" : r.status?.etapa === "aprovado" ? "documentacao" : r.status?.etapa === "verificacao" && !r.status.entrevista_ok ? "entrevista" /* ordem antiga: CPF vinha antes */ : r.status?.etapa === "bloqueado" && r.status.bloqueado_ate && new Date(r.status.bloqueado_ate) <= new Date() ? "liberado" : r.status?.etapa ?? "triagem");
  // Mesma pessoa em envios diferentes: CPF, telefone (8 últimos dígitos) ou e-mail.
  const chavesPessoa = (c) => [
    c.cpf && String(c.cpf).replace(/\D/g, "").length === 11 ? `cpf:${String(c.cpf).replace(/\D/g, "")}` : null,
    c.telefone && String(c.telefone).replace(/\D/g, "").length >= 8 ? `tel:${String(c.telefone).replace(/\D/g, "").slice(-8)}` : null,
    c.email ? `mail:${semAcento(c.email).trim()}` : null,
  ].filter(Boolean);

  return { api, chave, publica, cifrar, decifrar, cifrarNome, decifrarNome, abrir, sair, lerArquivo, pdfDeJpegs, pdfjs, MAX_ARQUIVO, FUNCOES, EXP, CURSOS, triar, dadosDoCv, rotFuncao, idadeDe,
    SETORES, VINCULOS, vinculoDaFuncao, FASES, MOTIVOS_DESISTENCIA, cpfValido, formatarCpf, FONTES_CPF, RESULTADOS_CPF, situacaoCpf,
    DOCS_CANDIDATO, DOCS_EMPRESA, DOC_STATUS, progressoDocs, emergenciaOk, PARENTESCOS,
    ETAPAS, MESES_BLOQUEIO, somaMeses, PRAZO_DOCS_UTEIS, PRAZO_EXAME_UTEIS, DIAS_RECIFE, somaDiasUteis, isoDia, diaSemana, horaCurta, MAX_ENTRADA, etapaAtual, chavesPessoa, semAcento, b64, d64 };
})();
