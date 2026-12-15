"use strict";
// Leitura automática dos documentos enviados pelo link (pedido de 15/12/2026).
// O texto de cada documento (lido por OCR na tela do RH) passa por estas regras
// e vira sugestões para a ficha de cadastro (FORM 47). Nada é gravado sozinho:
// as sugestões só preenchem campos vazios e o RH confere e salva.
// Foto de documento tem erro de leitura: as regras preferem deixar um campo
// vazio a inventar um valor (ex.: CPF só entra se os dígitos verificadores batem).
window.LEITURA_DOCS = (() => {
  const UF = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];
  const ESTADOS = { PERNAMBUCO: "PE", PARAIBA: "PB", ALAGOAS: "AL", BAHIA: "BA", CEARA: "CE", "RIO GRANDE DO NORTE": "RN", SERGIPE: "SE", PIAUI: "PI", MARANHAO: "MA", "SAO PAULO": "SP", "RIO DE JANEIRO": "RJ", "MINAS GERAIS": "MG" };
  const sem = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
  const dig = (s) => String(s ?? "").replace(/\D/g, "");
  // datas: 01/02/1990, 01.02.1990, 01-02-1990 -> 1990-02-01
  const RX_DATA = /\b(\d{2})\s?[/.-]\s?(\d{2})\s?[/.-]\s?((?:19|20)\d{2})\b/;
  const iso = (m) => { if (!m) return ""; const [, d, mm, a] = m; return +d >= 1 && +d <= 31 && +mm >= 1 && +mm <= 12 ? `${a}-${mm}-${d}` : ""; };
  const dataDepois = (t, rotulo) => { const i = t.search(rotulo); return i < 0 ? "" : iso(t.slice(i, i + 80).match(RX_DATA)); };
  const todasDatas = (t) => [...t.matchAll(new RegExp(RX_DATA.source, "g"))].map(iso).filter(Boolean);
  function cpfValido(c) {
    c = dig(c); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
    const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += +c[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
    return dv(9) === +c[9] && dv(10) === +c[10];
  }
  const cpfs = (t) => [...t.matchAll(/\b(\d{3})\s?[.,]?\s?(\d{3})\s?[.,]?\s?(\d{3})\s?[-–.]?\s?(\d{2})\b/g)].map((m) => m.slice(1).join("")).filter(cpfValido);
  function pisValido(p) {
    p = dig(p); if (p.length !== 11 || /^(\d)\1+$/.test(p)) return false;
    const pesos = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; let s = 0; pesos.forEach((w, i) => { s += +p[i] * w; });
    const r = 11 - (s % 11); return (r >= 10 ? 0 : r) === +p[10];
  }
  // título de eleitor: 12 dígitos, os 2 últimos verificadores
  function tituloValido(t) {
    t = dig(t); if (t.length !== 12) return false;
    const uf = +t.slice(8, 10); let s = 0; [2, 3, 4, 5, 6, 7, 8, 9].forEach((w, i) => { s += +t[i] * w; });
    let d1 = s % 11; if (d1 === 10) d1 = 0; else if (d1 === 0 && (uf === 1 || uf === 2)) d1 = 1;
    let d2 = (+t[8] * 7 + +t[9] * 8 + d1 * 9) % 11; if (d2 === 10) d2 = 0; else if (d2 === 0 && (uf === 1 || uf === 2)) d2 = 1;
    return d1 === +t[10] && d2 === +t[11];
  }
  const ufDe = (s) => { const u = sem(s).trim(); return UF.includes(u) ? u : ESTADOS[u] ?? ""; };
  // linha de nome: só letras, 2 a 8 palavras
  const nomeLimpo = (l) => sem(l).replace(/[^A-Z\s]/g, " ").replace(/\s+/g, " ").trim();
  const ehNome = (l) => { const w = nomeLimpo(l).split(" ").filter((x) => x.length > 1); return w.length >= 2 && w.length <= 8 && !/FILIACAO|NATURALIDADE|NASCIMENTO|ASSINATURA|REPUBLICA|REGISTRO|DOC|ORIGEM|CPF|VALIDA|EXPEDI|ESTADO|SECRETARIA|IDENTIDADE|CARTEIRA|NACIONAL|BRASIL|DIRETOR|INSTITUTO|POLEGAR|TITULAR|HABILITA/.test(nomeLimpo(l)); };
  const linhas = (t) => String(t).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // ---- regras por documento: devolvem { campo: valor } ----
  const REGRAS = {
    cpf(t) { const c = cpfs(t)[0]; return c ? { cpf: c } : {}; },
    rg(t) {
      const T = sem(t), o = {}, ls = linhas(t);
      const c = cpfs(t)[0]; if (c) o.cpf = c;
      const n = T.match(/REGISTRO\s*GERAL[^\d]{0,25}([\d.\s]{5,14}-?\s?[\dX]?)/) || T.match(/\bRG[^\d]{0,10}([\d.]{5,12}-?[\dX]?)\b/) || T.match(/\b(\d{1}\.?\d{3}\.?\d{3})\b/);
      if (n) { const v = n[1].replace(/[^\dX]/g, ""); if (v.length >= 5 && v.length <= 10) o.rg = v; }
      const exp = dataDepois(T, /EXPEDI[CÇ][AÃ]O|EMISS[AÃ]O/); if (exp) o.rg_emissao = exp;
      const org = T.match(/\b(SDS|SSP|SESP|SSPDS|PC|IIPE|SJS|DGPC|SESDEC|SEJUSP)\s*[-/]?\s*([A-Z]{2})\b/);
      if (org && UF.includes(org[2])) o.rg_orgao = `${org[1]} ${org[2]}`;
      const nasc = dataDepois(T, /NASCIMENTO/); if (nasc) o.nascimento = nasc;
      const nat = T.match(/NATURALIDADE[^A-Z]{0,10}([A-Z][A-Z ]{2,40}?)\s*[-/,]\s*([A-Z]{2})\b/);
      if (nat && UF.includes(nat[2])) { o.nat_cidade = nat[1].trim(); o.nat_uf = nat[2]; }
      // filiação: as linhas de nome depois de "FILIAÇÃO" (pai, depois mãe)
      const i = ls.findIndex((l) => /FILIA/.test(sem(l)));
      if (i >= 0) {
        const nomes = ls.slice(i + 1, i + 6).filter(ehNome).map(nomeLimpo).slice(0, 2);
        if (nomes.length === 2) { o.pai = nomes[0]; o.mae = nomes[1]; } else if (nomes.length === 1) o.mae = nomes[0];
      }
      return o;
    },
    cnh(t) {
      const T = sem(t), o = {}, ls = linhas(t);
      const c = cpfs(t)[0]; if (c) o.cpf = c;
      const reg = T.match(/REGISTRO[^\d]{0,30}(\d{11})\b/) || T.match(/\b(\d{11})\b(?![\s\S]{0,3}\d)/);
      if (reg && reg[1] !== c) o.cnh_num = reg[1];
      const cat = T.match(/CAT\.?\s*HAB\.?[^A-Z]{0,8}\b(A|B|C|D|E|AB|AC|AD|AE)\b/); if (cat) o.cnh_tipo = cat[1];
      const val = dataDepois(T, /VALIDADE/); if (val) o.cnh_venc = val;
      const pri = dataDepois(T, /1\s*[ªAº°]?\s*HABILITA/); if (pri) o.cnh_primeira = pri;
      const emi = dataDepois(T, /DATA\s*EMISS|EMISS[AÃ]O/); if (emi) o.cnh_emissao = emi;
      const det = T.match(/DETRAN\s*[-/]?\s*([A-Z]{2})\b/); if (det && UF.includes(det[1])) { o.cnh_orgao = "DETRAN"; o.cnh_uf = det[1]; }
      const nasc = dataDepois(T, /NASCIMENTO/); if (nasc) o.nascimento = nasc;
      const i = ls.findIndex((l) => /FILIA/.test(sem(l)));
      if (i >= 0) { const nomes = ls.slice(i + 1, i + 6).filter(ehNome).map(nomeLimpo).slice(0, 2); if (nomes.length === 2) { o.pai = nomes[0]; o.mae = nomes[1]; } else if (nomes.length === 1) o.mae = nomes[0]; }
      return o;
    },
    titulo(t) {
      const T = sem(t), o = {};
      const n = [...T.matchAll(/\b(\d{4})\s?(\d{4})\s?(\d{4})\b/g)].map((m) => m.slice(1).join("")).find(tituloValido);
      if (n) { o.titulo = n; const uf = ["", "SP", "MG", "RJ", "RS", "BA", "PR", "CE", "PE", "SC", "GO", "MA", "PB", "PA", "ES", "PI", "RN", "AL", "MT", "MS", "DF", "SE", "AM", "RO", "AC", "AP", "RR", "TO"][+n.slice(8, 10)]; if (uf) o.titulo_uf = uf; }
      const z = T.match(/ZONA[^\d]{0,8}(\d{1,4})\b/); if (z) o.titulo_zona = String(+z[1]);
      const s = T.match(/SE[CÇ][AÃ]O[^\d]{0,8}(\d{1,4})\b/); if (s) o.titulo_secao = String(+s[1]);
      const e = dataDepois(T, /EMISS[AÃ]O|EXPEDI/); if (e) o.titulo_emissao = e;
      return o;
    },
    pis(t) { const p = [...sem(t).matchAll(/\b(\d{3})\s?[.]?\s?(\d{5})\s?[.]?\s?(\d{2})\s?[-.]?\s?(\d)\b/g)].map((m) => m.slice(1).join("")).find(pisValido); return p ? { tem_pis: "Sim", pis: p } : {}; },
    ctps(t) {
      const T = sem(t), o = {};
      if (/DIGITAL|APP|APLICATIVO|GOV\.?BR/.test(T) && !/SERIE/.test(T)) o.ctps_digital = "Sim";
      const n = T.match(/N[ºO°.]?\s*(\d{5,7})\b/), s = T.match(/S[EÉ]RIE[^\d]{0,6}(\d{3,5})\b/);
      if (n && s) { o.ctps_digital = "Não"; o.ctps_num = n[1]; o.ctps_serie = s[1]; const uf = T.match(/S[EÉ]RIE[^\n]{0,20}\b([A-Z]{2})\b/); if (uf && UF.includes(uf[1])) o.ctps_uf = uf[1]; }
      const p = REGRAS.pis(t); Object.assign(o, p);
      return o;
    },
    residencia(t) {
      const T = sem(t), o = {}, ls = linhas(t).map(sem);
      const cep = T.match(/\b(\d{2})\.?(\d{3})\s?-\s?(\d{3})\b/) || T.match(/CEP[^\d]{0,6}(\d{2})\.?(\d{3})-?(\d{3})/);
      if (cep) o.cep = cep.slice(1).join("");
      const rua = ls.find((l) => /^(RUA|R\.|AV\.?|AVENIDA|TRAVESSA|TV\.?|ESTRADA|SITIO|LOTEAMENTO|CONJUNTO|VILA|ALAMEDA|PRACA)\b/.test(l) || /\b(RUA|AVENIDA|TRAVESSA|SITIO)\s+[A-Z]/.test(l));
      if (rua) o.end_rua = rua.replace(/.*?\b(RUA|R\.|AV\.?|AVENIDA|TRAVESSA|TV\.?|ESTRADA|SITIO|LOTEAMENTO|CONJUNTO|VILA|ALAMEDA|PRACA)\b/, "$1").replace(/\bCEP\b.*$/, "").replace(/[^A-Z0-9\s,.-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
      const cid = T.match(/\b([A-Z][A-Z ]{2,30}?)\s*[-/]\s*(PE|PB|AL|BA|CE|RN|SE|PI|MA|SP|RJ|MG)\b/);
      if (cid) { o.end_cidade = cid[1].trim().replace(/^.*\b(CEP|BAIRRO)\b\s*/, ""); o.end_uf = cid[2]; }
      const b = T.match(/BAIRRO[:\s]+([A-Z][A-Z ]{2,30})/); if (b) o.end_bairro = b[1].trim();
      return o;
    },
    sus(t) { const n = sem(t).match(/\b([1-9]\d{2})\s?(\d{4})\s?(\d{4})\s?(\d{4})\b/); return n ? { sus: n.slice(1).join("") } : {}; },
    reservista(t) {
      const T = sem(t), o = {};
      if (/DISPENSA/.test(T)) o.mil_situacao = "Dispensado"; else if (/RESERVISTA/.test(T)) o.mil_situacao = "Reservista"; else if (/ALISTAMENTO/.test(T)) o.mil_situacao = "Alistado";
      const ra = T.match(/\bRA[^\d]{0,6}(\d{10,12})\b/) || T.match(/N[ºO°]\s*(\d{6,12})\b/); if (ra) o.reservista = ra[1];
      const csm = T.match(/(\d{1,2})\s*[ªAº]?\s*CSM/); if (csm) o.mil_csm = `${+csm[1]} CSM`;
      const rm = T.match(/(\d{1,2})\s*[ªAº]?\s*RM\b/); if (rm) o.mil_rm = `${+rm[1]} RM`;
      const d = todasDatas(T).at(-1); if (d) o.mil_emissao = d;
      return o;
    },
    banco(t) {
      const T = sem(t), o = {};
      const bancos = [["CAIXA", /CAIXA/], ["BANCO DO BRASIL", /BANCO DO BRASIL|\bBB\b/], ["BRADESCO", /BRADESCO/], ["ITAU", /ITAU/], ["SANTANDER", /SANTANDER/], ["NUBANK", /NUBANK|NU PAGAMENTOS/], ["INTER", /BANCO INTER|\bINTER\b/], ["C6", /\bC6\b/], ["PICPAY", /PICPAY/], ["MERCADO PAGO", /MERCADO PAGO/], ["PAGBANK", /PAGBANK|PAGSEGURO/], ["SICOOB", /SICOOB/], ["NEON", /NEON/]];
      const b = bancos.find(([, rx]) => rx.test(T)); if (b) o.banco = b[0];
      const ag = T.match(/AG[EÊ]NCIA[^\d]{0,8}(\d{3,5})/) || T.match(/\bAG\.?[^\d]{0,4}(\d{3,5})/); if (ag) o.agencia = ag[1];
      const ct = T.match(/CONTA[^\d]{0,20}(\d{3,13})\s?-\s?([\dX])\b/) || T.match(/\bC\/?C[^\d]{0,6}(\d{3,13})\s?-\s?([\dX])\b/);
      if (ct) { o.conta = ct[1]; o.conta_digito = ct[2]; }
      const op = T.match(/\bOP(?:ERA[CÇ][AÃ]O)?\.?[^\d]{0,4}(\d{3,4})\b/); if (op) o.conta_operacao = op[1];
      return o;
    },
    certidao(t) { const T = sem(t); return /CASAMENTO/.test(T) ? { estado_civil: "Casado" } : {}; },
  };
  // documento -> sugestões. Também procura CPF em qualquer documento.
  function ler(doc, texto) {
    const regra = REGRAS[doc];
    if (!regra || !String(texto ?? "").trim()) return {};
    return Object.fromEntries(Object.entries(regra(texto)).filter(([, v]) => v !== "" && v != null));
  }
  const DOCS = Object.keys(REGRAS);
  return { ler, DOCS, cpfValido, pisValido, tituloValido };
})();
