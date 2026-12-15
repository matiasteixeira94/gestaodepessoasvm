"use strict";
// Banco de Talentos (pedido do usuário em 2026-12-03). Mostra uma obra (UGB) por
// vez; bloqueio e eliminação valem para a pessoa em todas as obras.
// Currículos chegam pelo QR code (talentos.html) ou pelo RH; a tela faz a
// triagem (função de obra mais adequada, js/talentos-comum.js) e acompanha o
// processo: triagem -> entrevista -> teste prático -> aprovado/contratado.
// Regras do usuário:
//   - reprovou na ENTREVISTA: bloqueado para nova entrevista por 6 meses;
//   - reprovou no TESTE PRÁTICO: não participa mais de seleção.
// As regras valem para a PESSOA (mesmo CPF, telefone ou e-mail em outro envio).
// Tudo cifrado; o login já entrega a chave (api/_acessoTalentos.js). A tela só
// pede a senha se o servidor estiver sem TALENTOS_SENHA.
(async function () {
  // envio-documentos.html usa este mesmo arquivo, com outra lista (telaDocumentos)
  const TELA_DOCS = document.body.dataset.tela === "documentos";
  const session = GP.renderShell(TELA_DOCS ? { activeKey: "envioDocumentos", title: "Envio de Documentos", voltarPara: "banco-talentos.html" } : { activeKey: "bancoTalentos", title: "Banco de Talentos" });
  if (!session) return;
  const T = window.TALENTOS;
  const content = document.getElementById("gp-content");
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const dataBR = (iso) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");
  const dataHoraBR = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");
  const idade = (n) => { if (!n) return null; const d = new Date(`${n}T12:00:00`), h = new Date(); let a = h.getFullYear() - d.getFullYear(); if (h < new Date(h.getFullYear(), d.getMonth(), d.getDate())) a--; return a > 13 && a < 90 ? a : null; };
  const UGB = GP.getUgb().chave;
  const ugbDe = (x) => x.r.ugb || window.UGB_PADRAO;
  const daUgb = () => itens.filter((x) => !x.ilegivel && ugbDe(x) === UGB);
  // o cartaz da CA-01 já impresso usa o link sem ?ugb
  const LINK_PUBLICO = `${location.origin}/talentos.html${UGB === window.UGB_PADRAO ? "" : `?ugb=${UGB}`}`;

  let acesso = null, itens = [], aberto = null, msg = "", avisoFicha = ""; // avisoFicha: resultado da última gravação, mostrado dentro da ficha
  const passoDig = new Map(); // id -> { data, obs } digitados no "Próximo passo" e ainda não usados
  const rascunho = new Map(); // id -> docs em edição (checklist FORM 26), até clicar em Salvar
  const E = window.ENTREVISTA, RASC = "gp_talentos_entrevista_"; // roteiro de entrevista
  const entAberta = new Set(); // fichas em que o RH clicou em "Fazer entrevista"
  const rascunhoEnt = new Map(); // id -> entrevista em digitação
  let tRasc;
  const marcando = new Set(); // ids com o checklist automático gravando
  const recebidos = new Map(); // id -> arquivos que o candidato mandou pelo link
  const rascunhoAberto = new Set(); // fichas com o checklist aberto (pra não fechar ao marcar um item)
  // ícones de linha (24x24), no lugar de emojis
  const TRACOS = {
    atualizar: '<path d="M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6"/>',
    lista: '<path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
    estrela: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.200 9.500l6.100-.9Z"/>',
    qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2"/>',
    mais: '<path d="M12 5v14M5 12h14"/>',
    arquivo: '<path d="M14 3H6v18h12V7ZM14 3v4h4M9 13h6M9 17h6"/>',
    imprimir: '<path d="M7 8V3h10v5M7 17H4V8h16v9h-3M7 14h10v7H7z"/>',
    olho: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    baixar: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
    conversa: '<path d="M4 5h16v11H10l-5 4v-4H4Z"/>',
    agenda: '<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/>',
    cadeado: '<path d="M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3"/>',
  };
  const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRACOS[n]}</svg>`;
  const st = { busca: "", funcao: "", setor: "", vinculo: "", etapa: "", ordem: "recentes", fase: "", de: "", ate: "", outra: "" };
  const dinheiro = (v) => (v === "" || v == null || isNaN(Number(v)) ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
  const hojeIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  // filtro por data de envio (pedido de 04/12): vale para indicadores, painel, andamento e lista
  const noPeriodo = (x) => { const d = new Date(x.criado_em); return (!st.de || d >= new Date(`${st.de}T00:00:00`)) && (!st.ate || d <= new Date(`${st.ate}T23:59:59`)); };

  // ---------- senha ----------
  async function entrar() {
    try { acesso = await T.abrir(); } catch { T.sair(); acesso = null; }
    if (acesso) return carregar();
    // aba nova ou sessão antiga, sem a chave: entra de novo em vez de pedir a senha
    if ((await fetch("/api/login", { cache: "no-store" }).then((r) => r.json()).catch(() => ({}))).semSenha) return GP.logout();
    let semChave = false;
    try { await T.chave(); } catch { semChave = true; }
    content.innerHTML = semChave
      ? `<div class="card"><p class="footnote">O Banco de Talentos ainda não foi configurado (falta a chave de criptografia).</p></div>`
      : `<form class="card bt-senha" id="bt-senha" autocomplete="off">
          <div class="bt-senha-icone">${ic("cadeado")}</div>
          <div class="card-title">Banco de Talentos · acesso restrito</div>
          <p class="footnote">Os currículos têm dados pessoais e ficam criptografados. Digite a senha do Banco de Talentos.</p>
          <input type="password" class="select" id="bt-senha-campo" placeholder="Senha" aria-label="Senha" />
          <button type="submit" class="btn btn-primary">Entrar</button>
          <p class="footnote bt-erro" id="bt-senha-erro" hidden>Senha incorreta.</p>
        </form>`;
    if (semChave) return;
    const campo = document.getElementById("bt-senha-campo");
    campo.focus();
    document.getElementById("bt-senha").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector("button"); btn.disabled = true; btn.textContent = "Abrindo…";
      try { acesso = await T.abrir(campo.value); carregar(); }
      catch { document.getElementById("bt-senha-erro").hidden = false; campo.select(); btn.disabled = false; btn.textContent = "Entrar"; }
    });
  }

  async function carregar() {
    content.innerHTML = `<p class="footnote">Abrindo os currículos…</p>`;
    try {
      // lista em páginas (api/talentos.js): a resposta da Vercel vai só até 4,5 MB
      const brutos = [];
      let apos = "";
      do {
        const p = await T.api({ o: "lista", apos });
        brutos.push(...p.itens); apos = p.proximo;
        if (apos) content.innerHTML = `<p class="footnote">Abrindo os currículos… ${brutos.length} de ${p.total}</p>`;
      } while (apos);
      itens = await Promise.all(brutos.map(async (b) => {
        try {
          const r = await T.decifrar(b, acesso.priv);
          // funções trocadas em 04/12: triagem antiga (ou sem triagem) é refeita na memória com a lista nova
          if (!r.triagem || !T.FUNCOES.some((f) => f.k === r.triagem.sugerida)) r.triagem = T.triar(r.cand, r.texto_cv || "");
          return { id: b.id, sha: b.sha, criado_em: b.criado_em, tem_cv: b.tem_cv, r };
        }
        catch { return { id: b.id, sha: b.sha, criado_em: b.criado_em, ilegivel: true }; }
      }));
      await recuperarRascunhos();
      await carregarVagas();
      const temDocs = await buscarRecebidos();
      render();
      if (temDocs) marcarRecebidos();
    } catch (e) {
      content.innerHTML = `<div class="card"><p class="footnote">Não consegui carregar os currículos (${esc(e.message)}). <button class="btn" id="bt-tentar">Tentar de novo</button></p></div>`;
      document.getElementById("bt-tentar").onclick = carregar;
    }
  }

  // ---------- regras por pessoa ----------
  // Junta envios da mesma pessoa e devolve a restrição mais forte entre eles.
  function restricao(item) {
    const ch = new Set(T.chavesPessoa(item.r.cand));
    const mesmos = itens.filter((x) => !x.ilegivel && T.chavesPessoa(x.r.cand).some((k) => ch.has(k)));
    const elim = mesmos.find((x) => T.etapaAtual(x.r) === "eliminado");
    if (elim) return { tipo: "eliminado", texto: `${elim.r.status.motivo_eliminacao ?? (elim.r.status.motivo_bloqueio === "entrevista" ? "Reprovado na entrevista" : "Reprovado no teste prático")} em ${dataBR(elim.r.status.historico.at(-1)?.em)}: não participa mais de seleção.`, outros: mesmos.length - 1 };
    const bloq = mesmos.filter((x) => T.etapaAtual(x.r) === "bloqueado").sort((a, b) => new Date(b.r.status.bloqueado_ate) - new Date(a.r.status.bloqueado_ate))[0];
    if (bloq) return { tipo: "bloqueado", ate: bloq.r.status.bloqueado_ate, texto: `Reprovado ${bloq.r.status.motivo_bloqueio === "cpf" ? "na verificação de CPF" : "na entrevista"}: só pode participar de nova seleção a partir de ${dataBR(bloq.r.status.bloqueado_ate)}.`, outros: mesmos.length - 1 };
    return { tipo: null, outros: mesmos.length - 1 };
  }
  // Mesma pessoa em processo em outra obra da mesma região (pedido de 09/12: obras agrupadas por região)
  const regiaoDe = (ugb) => window.UGBS.find((u) => u.chave === ugb)?.regiao;
  const cidadeDe = (ugb) => { const o = window.UGBS.find((u) => u.chave === ugb); return o?.cidade ?? ugb; };
  // escopo "cidade": só UGBs da mesma cidade (ex.: CA-01 e CA-02 em Caruaru), para não haver choque na contratação
  function outrasObras(item, escopo = "regiao") {
    const ch = new Set(T.chavesPessoa(item.r.cand)), u = ugbDe(item), reg = regiaoDe(u), cid = cidadeDe(u);
    return itens.filter((x) => x !== item && !x.ilegivel && ugbDe(x) !== u && (escopo === "cidade" ? cidadeDe(ugbDe(x)) === cid : regiaoDe(ugbDe(x)) === reg) && ATIVAS.includes(T.etapaAtual(x.r)) && T.chavesPessoa(x.r.cand).some((k) => ch.has(k)))
      .map((x) => ({ ugb: ugbDe(x), etapa: T.etapaAtual(x.r) }));
  }
  const textoOutras = (oo) => oo.map((o) => `${o.ugb} (${T.ETAPAS[o.etapa]?.rot ?? o.etapa})`).join(", ");
  const etapaVista = (item) => {
    const e = T.etapaAtual(item.r), rs = restricao(item);
    if (rs.tipo === "eliminado" && e !== "eliminado" && e !== "contratado") return "eliminado";
    if (rs.tipo === "bloqueado" && ["triagem", "liberado"].includes(e)) return "bloqueado";
    return e;
  };
  const funcaoDe = (r) => r.funcao_definida || r.triagem?.sugerida;
  const vinculoDe = (r) => r.vinculo || T.vinculoDaFuncao(funcaoDe(r));
  // flag Direto / Indireto da função (pedido de 15/12)
  const flagFuncao = (k) => { const v = T.vinculoDaFuncao(k); return `<span class="bt-setor bt-vinc-${v.toLowerCase()}" title="Mão de obra ${v.toLowerCase()}">${v.toUpperCase()}</span>`; };
  const chipVinculo = (r) => `<span class="bt-setor bt-vinc-${vinculoDe(r).toLowerCase()}">${vinculoDe(r).toUpperCase()}</span> `;
  const aderencia = (r) => r.triagem?.ranking?.find((x) => x.k === funcaoDe(r))?.pontos ?? 0;
  const chipEtapa = (e, sub = "") => `<span class="bt-chip" style="--cor:${T.ETAPAS[e]?.cor ?? "#888"}">${esc(T.ETAPAS[e]?.rot ?? e)}</span>${sub ? `<small class="bt-chip-sub">${sub}</small>` : ""}`;
  const subEtapa = (item) => {
    const r = item.r, e = etapaVista(item);
    if (e === "bloqueado") return `até ${dataBR(r.status?.etapa === "bloqueado" ? r.status.bloqueado_ate : restricao(item).ate)}`;
    if (e === "entrevista" && r.status.entrevista_em) return dataHoraBR(r.status.entrevista_em);
    if (e === "teste" && r.status.teste_em) return dataHoraBR(r.status.teste_em);
    if (e === "documentacao") { const pr = T.progressoDocs(r.docs), ex = prazoExame(r), rc = prazoRecife(r.docs); return `${r.docs_pedido ? "" : "⚠ solicitar documentos · "}${pr.ok}/${pr.total} documentos${prazoDocs(r)?.vencido && !pr.completo ? " · prazo vencido" : ""}${ex?.vencido ? " · exame atrasado" : ""}${rc?.vencido ? " · FORM 47 atrasado" : ""}`; }
    if (e === "verificacao") { const sc = T.situacaoCpf(r.verificacao); return sc.situacao === "ok" ? "nada consta" : sc.situacao === "analise" ? (r.verificacao?.decisao ? "análise concluída" : "⚠ análise humana") : "pendente"; }
    if (e === "desistiu") return [r.desistencia?.motivo, r.desistencia?.em ? dataBR(`${r.desistencia.em}T12:00:00`) : ""].filter(Boolean).join(" · ");
    if (e === "banco") { const h = r.status?.historico?.findLast?.((x) => x.etapa === "banco"); return h ? `desde ${dataBR(h.em)}` : ""; }
    return "";
  };

  // ---------- prazos (pedido de 15/12) ----------
  // documentos: data limite da ficha, ou 2 dias úteis depois do pedido
  function prazoDocs(r, docs = r?.docs) {
    const dd = docs?.dados || {};
    const lim = dd.prazo_docs ? new Date(`${dd.prazo_docs}T23:59:00`) : r?.docs_pedido?.em ? T.somaDiasUteis(r.docs_pedido.em, T.PRAZO_DOCS_UTEIS) : null;
    return lim && !isNaN(lim) ? { limite: lim, vencido: lim < new Date() } : null;
  }
  const prazoPadrao = (n) => { n.docs ??= { itens: {}, dados: {} }; n.docs.dados ??= {}; if (!n.docs.dados.prazo_docs || n.docs.dados.prazo_docs < T.isoDia(new Date())) n.docs.dados.prazo_docs = T.isoDia(T.somaDiasUteis(new Date(), T.PRAZO_DOCS_UTEIS)); };
  // exame admissional: 5 dias úteis depois que a pessoa entrou na documentação
  const inicioDocumentacao = (r) => { const h = r.status?.historico || []; let ini = null; h.forEach((x, i) => { if (x.etapa === "documentacao" && h[i - 1]?.etapa !== "documentacao") ini = x.em; }); return ini; };
  function prazoExame(r, docs = r?.docs) {
    const ini = inicioDocumentacao(r);
    if (!ini) return null;
    const lim = T.somaDiasUteis(ini, T.PRAZO_EXAME_UTEIS), feito = ["entregue", "conferido"].includes(docs?.itens?.exame);
    return { limite: lim, feito, vencido: !feito && lim < new Date() };
  }
  // ficha de cadastro (FORM 47) em Recife: 3 dias antes da contratação
  function prazoRecife(docs) {
    const adm = docs?.dados?.admissao;
    if (!adm) return null;
    const lim = new Date(`${adm}T23:59:00`); lim.setDate(lim.getDate() - T.DIAS_RECIFE);
    const enviado = docs?.dados?.recife_em;
    return { limite: lim, enviado, vencido: !enviado && lim < new Date() };
  }

  // ---------- andamento: quem está em cada etapa e o que mudou ----------
  const COLUNAS = ["triagem", "entrevista", "verificacao", "teste", "documentacao", "contratado"];
  function andamentoHtml(legiveis) {
    const iniciais = (n) => n.split(" ").filter((p) => p.length > 2).slice(0, 2).map((p) => p[0]).join("");
    const cols = COLUNAS.map((k) => {
      const gente = legiveis.filter((x) => etapaVista(x) === k)
        .sort((a, b) => new Date(b.r.status?.historico?.at(-1)?.em ?? b.criado_em) - new Date(a.r.status?.historico?.at(-1)?.em ?? a.criado_em));
      const mostra = gente.slice(0, 6);
      return `<div class="bt-col" style="--cor:${T.ETAPAS[k].cor}">
        <div class="bt-col-cab"><span>${T.ETAPAS[k].rot}</span><b>${gente.length}</b></div>
        ${mostra.map((x) => `<button type="button" class="bt-pessoa" data-id="${x.id}" title="Abrir ficha">
            <span class="bt-avatar bt-avatar-p">${esc(iniciais(x.r.cand.nome))}</span>
            <span class="bt-pessoa-txt"><b>${esc(x.r.cand.nome.split(" ").slice(0, 2).join(" "))}</b><small>${esc(T.rotFuncao(funcaoDe(x.r)))}${subEtapa(x) ? ` · ${esc(subEtapa(x))}` : ""}</small></span>
          </button>`).join("") || `<p class="bt-col-vazia">ninguém</p>`}
        ${gente.length > mostra.length ? `<button type="button" class="bt-col-mais" data-etapa="${k}">+ ${gente.length - mostra.length} — ver todos</button>` : ""}
      </div>`;
    }).join(`<span class="bt-seta" aria-hidden="true">›</span>`);
    // mudanças de etapa nos últimos 30 dias
    const movs = [];
    legiveis.forEach((x) => {
      const h = x.r.status?.historico || [];
      h.forEach((ev, i) => {
        const ant = i ? h[i - 1].etapa : null;
        if (!ant || ant === ev.etapa || Date.now() - new Date(ev.em) > 30 * 864e5) return;
        movs.push({ x, de: ant, para: ev.etapa, em: ev.em, por: ev.por });
      });
    });
    movs.sort((a, b) => new Date(b.em) - new Date(a.em));
    return `<div class="card bt-andamento">
      <div class="section-head" style="margin-bottom:12px;"><h2>Andamento do processo</h2><span class="chip chip-neutral">quem está em cada etapa · clique no nome para abrir a ficha</span></div>
      <div class="bt-colunas">${cols}</div>
      <div class="bt-movs-tit">Movimentações recentes <small>(últimos 30 dias)</small></div>
      ${movs.length ? `<ul class="bt-movs">${movs.slice(0, 12).map((m) => `<li>
          <button type="button" class="bt-mov-nome" data-id="${m.x.id}">${esc(m.x.r.cand.nome)}</button>
          <span class="bt-mov-etapas">${chipEtapa(m.de)}<i>→</i>${chipEtapa(m.para)}</span>
          <small>${dataHoraBR(m.em)}${m.por ? ` · ${esc(m.por)}` : ""}</small></li>`).join("")}</ul>`
        : `<p class="footnote">Nenhuma mudança de etapa nos últimos 30 dias.</p>`}
    </div>`;
  }

  // ---------- painel gerencial (pedido de 04/12: itens 1, 5 e 8) ----------
  const passouEntrevista = (x) => x.r.status?.entrevista_ok || (x.r.status?.historico || []).some((h) => h.etapa === "teste" || (["bloqueado", "eliminado"].includes(h.etapa) && x.r.status?.motivo_bloqueio !== "cpf" && /entrevista/i.test(h.obs || "")));
  // contratados de um mês agrupados por setor (pedido de 09/12)
  function setoresDe(gente) {
    const g = {}; gente.forEach((x) => { const s = x.r.setor || "Sem setor"; (g[s] ??= []).push(x); });
    return `<ul class="bt-mes-setores">${Object.entries(g).sort((a, b) => b[1].length - a[1].length).map(([s, xs]) => `<li><b>${esc(s)}</b> <span class="n">${xs.length}</span><small>${xs.map((x) => `${esc(x.r.cand.nome)} · ${esc(T.rotFuncao(funcaoDe(x.r)))}`).join("; ")}</small></li>`).join("")}</ul>`;
  }
  const contratadoEm = (x) => (x.r.status?.historico || []).filter((h) => h.etapa === "contratado").at(-1)?.em;
  function painelHtml(base) {
    const n = base.length, pct = (q) => (n ? `${((q / n) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—");
    const conta = (ks) => base.filter((x) => ks.includes(etapaVista(x))).length;
    const contratados = conta(["contratado"]), desist = conta(["desistiu"]), entrevistados = base.filter(passouEntrevista).length;
    const status = [
      ["Inscritos", n, "#3B6FB6", ""],
      ["Em triagem", conta(["triagem", "liberado"]), T.ETAPAS.triagem.cor, "triagem"],
      ["Em entrevista", conta(["verificacao", "entrevista", "teste"]), T.ETAPAS.entrevista.cor, "entrevista"],
      ["Envio de documentação", conta(["documentacao"]), T.ETAPAS.documentacao.cor, "documentacao"],
      ["Contratados", contratados, T.ETAPAS.contratado.cor, "contratado"],
      ["Banco de talentos", conta(["banco"]), T.ETAPAS.banco.cor, "banco"],
      ["Desistentes", desist, T.ETAPAS.desistiu.cor, "desistiu"],
      ["Bloqueados / eliminados", conta(["bloqueado", "eliminado"]), T.ETAPAS.bloqueado.cor, "bloqueado"],
    ];
    // contratações por mês: últimos 12 meses (data em que foi marcado contratado)
    const hoje = new Date(), meses = Array.from({ length: 12 }, (_, i) => { const d = new Date(hoje.getFullYear(), hoje.getMonth() - 11 + i, 1); return { k: `${d.getFullYear()}-${d.getMonth()}`, rot: d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""), ano: d.getFullYear(), q: 0, gente: [] }; });
    base.forEach((x) => { const em = contratadoEm(x); if (!em || etapaVista(x) !== "contratado") return; const d = new Date(em), m = meses.find((mm) => mm.k === `${d.getFullYear()}-${d.getMonth()}`); if (m) { m.q++; m.gente.push(x); } });
    const maxM = Math.max(1, ...meses.map((m) => m.q));
    const motivos = {}; base.filter((x) => etapaVista(x) === "desistiu").forEach((x) => { const m = x.r.desistencia?.motivo || "Sem motivo"; motivos[m] = (motivos[m] || 0) + 1; });
    const etapasDesist = {}; base.filter((x) => etapaVista(x) === "desistiu").forEach((x) => { const e = x.r.desistencia?.etapa; if (e) etapasDesist[e] = (etapasDesist[e] || 0) + 1; });
    return `<div class="card bt-painel">
      <div class="section-head" style="margin-bottom:12px;"><h2>Painel gerencial</h2><span class="chip chip-neutral">${st.de || st.ate ? `enviados ${st.de ? `de ${dataBR(`${st.de}T12:00:00`)}` : ""} ${st.ate ? `até ${dataBR(`${st.ate}T12:00:00`)}` : ""}` : "todo o período"}</span></div>
      <div class="bt-kpis">
        <div><span>Inscritos</span><b>${n}</b><small>currículos no período</small></div>
        <div><span>Entrevistados</span><b>${entrevistados}</b><small>${pct(entrevistados)} dos inscritos</small></div>
        <div><span>Contratados</span><b>${contratados}</b><small>${pct(contratados)} dos inscritos</small></div>
        <div><span>Desistentes</span><b>${desist}</b><small>${pct(desist)} de desistência</small></div>
      </div>
      <div class="bt-painel-grade">
        <div>
          <div class="bt-painel-tit">Candidatos por status <small>(quantidade e % dos inscritos)</small></div>
          <table class="bt-status-tab"><tbody>${status.map(([rot, q, cor, et]) => `<tr${et ? ` class="bt-st-linha" data-etapa-painel="${et}" title="Filtrar a lista"` : ""}>
            <td><span class="bt-st-dot" style="background:${cor}"></span>${rot}</td><td class="n">${q}</td>
            <td class="bt-st-barra"><i style="width:${n ? (q / n) * 100 : 0}%; background:${cor}"></i></td><td class="n">${pct(q)}</td></tr>`).join("")}</tbody></table>
        </div>
        <div>
          <div class="bt-painel-tit">Contratações por mês <small>(últimos 12 meses)</small></div>
          <div class="bt-meses">${meses.map((m, i) => `<button type="button" class="bt-mes"${m.q ? ` data-mes="${i}" aria-expanded="false"` : " disabled"} title="${m.rot}/${m.ano}: ${m.q} contratação(ões)${m.q ? " · clique para ver os setores" : ""}"><b>${m.q || ""}</b><i style="height:${(m.q / maxM) * 100}%"></i><span>${m.rot}</span></button>`).join("")}</div>
          ${meses.map((m, i) => m.q ? `<div class="bt-mes-det" data-mes-det="${i}" hidden><div class="bt-mes-det-tit">${m.rot}/${m.ano}: ${m.q} contratação(ões) por setor</div>${setoresDe(m.gente)}</div>` : "").join("")}
          <div class="bt-painel-tit" style="margin-top:14px;">Desistências <small>${desist} no total · ${pct(desist)} dos inscritos</small></div>
          ${desist ? `<div class="bt-desist-motivos">${Object.entries(motivos).sort((a, b) => b[1] - a[1]).map(([m, q]) => `<span><b>${q}</b> ${esc(m)}</span>`).join("")}</div>
            <p class="footnote" style="margin:6px 0 0;">Etapa em que desistiram: ${Object.entries(etapasDesist).sort((a, b) => b[1] - a[1]).map(([e, q]) => `${esc(T.ETAPAS[e]?.rot ?? e)} (${q})`).join(" · ") || "—"}</p>`
            : `<p class="footnote">Nenhuma desistência registrada no período.</p>`}
        </div>
      </div>
    </div>`;
  }

  // ---------- tela ----------
  function render() {
    if (TELA_DOCS) return telaDocumentos();
    const todosLegiveis = daUgb();
    const legiveis = todosLegiveis.filter(noPeriodo);
    const cont = Object.fromEntries(Object.keys(T.ETAPAS).map((k) => [k, 0]));
    legiveis.forEach((x) => cont[etapaVista(x)]++);
    const q = T.semAcento(st.busca);
    const fase = T.FASES[st.fase];
    let lista = legiveis.filter((x) => (!st.etapa || etapaVista(x) === st.etapa) && (!fase || fase.etapas.includes(etapaVista(x))) && (!st.funcao || funcaoDe(x.r) === st.funcao) && (!st.setor || (x.r.setor || "-") === st.setor) && (!st.vinculo || vinculoDe(x.r) === st.vinculo) && (!st.outra || outrasObras(x, st.outra === "cidade" ? "cidade" : "regiao").length > 0) &&
      (!q || T.semAcento(`${x.r.cand.nome} ${x.r.cand.cidade ?? ""} ${x.r.deslocamento?.cidade ?? ""} ${x.r.cand.telefone} ${T.rotFuncao(funcaoDe(x.r))} ${x.r.indicacao ?? ""}`).includes(q)));
    lista.sort(st.ordem === "aderencia" ? (a, b) => aderencia(b.r) - aderencia(a.r) : st.ordem === "nome" ? (a, b) => a.r.cand.nome.localeCompare(b.r.cand.nome, "pt-BR") : (a, b) => new Date(b.criado_em) - new Date(a.criado_em));
    const funil = ["triagem", "entrevista", "verificacao", "teste", "documentacao", "contratado", "banco", "desistiu", "bloqueado", "liberado", "eliminado"];
    const porFuncao = T.FUNCOES.map((f) => ({ f, q: legiveis.filter((x) => funcaoDe(x.r) === f.k && !["eliminado", "contratado", "desistiu"].includes(etapaVista(x))).length })).filter((x) => x.q).sort((a, b) => b.q - a.q);
    const atalhos = [["30", "Últimos 30 dias"], ["90", "Últimos 90 dias"], ["ano", "Este ano"], ["", "Tudo"]];

    content.innerHTML = `
      ${msg ? `<div class="card bt-msg">${msg}</div>` : ""}
      ${setoresVagaHtml()}
      <div class="card bt-periodo">
        <b>Data de envio</b>
        <label>de <input type="date" class="select" id="bt-de" value="${esc(st.de)}" /></label>
        <label>até <input type="date" class="select" id="bt-ate" value="${esc(st.ate)}" /></label>
        <span class="bt-periodo-atalhos">${atalhos.map(([k, r]) => `<button type="button" class="bt-atalho" data-periodo="${k}">${r}</button>`).join("")}</span>
        <span class="footnote" style="margin-left:auto;">${legiveis.length} de ${todosLegiveis.length} currículo(s) no período</span>
      </div>
      <div class="bt-topo">
        <div class="vg-card vg-hero bt-hero">
          <div class="vg-eyebrow"><span class="vg-pulso"></span>Banco de Talentos · ${UGB}</div>
          <div class="bt-hero-num"><b>${legiveis.length}</b><span>inscrito${legiveis.length === 1 ? "" : "s"}${st.de || st.ate ? " no período" : ""}</span></div>
          <div class="vg-meta">
            <div>Contratados<strong>${cont.contratado}</strong>${cont.documentacao ? `${cont.documentacao} em documentação` : "no período"}</div>
            <div>Desistentes<strong>${cont.desistiu}</strong>${legiveis.length ? `${((cont.desistiu / legiveis.length) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% dos inscritos` : "—"}</div>
          </div>
          <div class="bt-hero-acoes">
            <button type="button" class="bt-btn-claro" id="bt-qr">${ic("qr")} QR code para candidatos</button>
            <a class="bt-btn-claro" href="talentos.html?rh=1&ugb=${UGB}" target="_blank" rel="noopener">${ic("mais")} Cadastrar currículo</a>
            <button type="button" class="bt-btn-claro bt-btn-destaque" id="bt-checklist">${ic("lista")} Checklist de documentação</button>
            <button type="button" class="bt-btn-claro" id="bt-importar" title="Currículos entregues em papel: em triagem ou já reprovados">${ic("arquivo")} Cadastrar currículos de papel</button>
            <button type="button" class="bt-btn-claro" id="bt-banco">${ic("estrela")} Banco de talentos (${cont.banco})</button>
            <button type="button" class="bt-btn-claro" id="bt-recarregar">${ic("atualizar")} Atualizar</button>
          </div>
        </div>
        <div class="vg-card bt-funcoes">
          <div class="vg-eyebrow" style="color:var(--accent);">Candidatos por função (ativos)</div>
          ${porFuncao.length ? porFuncao.map(({ f, q: n }) => `<button type="button" class="bt-funcao${st.funcao === f.k ? " on" : ""}" data-funcao="${f.k}"><span>${esc(f.rot)} ${flagFuncao(f.k)}</span><i style="width:${(n / porFuncao[0].q) * 100}%"></i><b>${n}</b></button>`).join("") : `<p class="footnote">Nenhum candidato ativo no período. Divulgue o QR code.</p>`}
        </div>
      </div>
      <div class="bt-funil">${funil.map((k) => `
        <button type="button" class="bt-etapa${st.etapa === k ? " on" : ""}" data-etapa="${k}" style="--cor:${T.ETAPAS[k].cor}">
          <span>${T.ETAPAS[k].rot}</span><b>${cont[k]}</b><small>${legiveis.length ? `${Math.round((cont[k] / legiveis.length) * 100)}%` : ""}</small></button>`).join("")}</div>
      ${vagasHtml()}
      ${painelHtml(legiveis)}
      ${andamentoHtml(legiveis)}
      <div class="card" id="bt-lista">
        <div class="bt-barra">
          <input type="search" class="select" id="bt-busca" placeholder="Buscar nome, telefone, cidade, função, indicação…" value="${esc(st.busca)}" />
          <span class="bt-fases" role="group" aria-label="Fase">${[["", "Todas as fases"], ...Object.entries(T.FASES).map(([k, f]) => [k, f.rot])].map(([k, r]) => `<button type="button" data-fase="${k}" aria-pressed="${st.fase === k}">${esc(r)}</button>`).join("")}</span>
          <select class="select" id="bt-funcao"><option value="">Todas as funções</option>${opcoesFuncao(st.funcao)}</select>
          <select class="select" id="bt-vinculo" aria-label="Direto ou indireto"><option value="">Direto e indireto</option>${T.VINCULOS.map((v) => `<option value="${v}"${st.vinculo === v ? " selected" : ""}>${v} (${legiveis.filter((x) => vinculoDe(x.r) === v).length})</option>`).join("")}</select>
          <select class="select" id="bt-setor" aria-label="Setor"><option value="">Todos os setores</option>${[...T.SETORES, "-"].map((s) => `<option value="${s}"${st.setor === s ? " selected" : ""}>${s === "-" ? "Sem setor" : s} (${legiveis.filter((x) => (x.r.setor || "-") === s).length})</option>`).join("")}</select>
          <select class="select" id="bt-ordem">${[["recentes", "Mais recentes"], ["aderencia", "Maior aderência"], ["nome", "Nome"]].map(([k, r]) => `<option value="${k}"${st.ordem === k ? " selected" : ""}>${r}</option>`).join("")}</select>
          <select class="select" id="bt-outra" aria-label="Em processo em outra UGB"><option value="">Em outra UGB: todos</option>${(() => { const c = cidadeDe(UGB), mesmas = window.UGBS.filter((u) => u.chave !== UGB && cidadeDe(u.chave) === c).map((u) => u.chave); return mesmas.length ? `<option value="cidade"${st.outra === "cidade" ? " selected" : ""}>Em triagem ou processo em outra UGB de ${esc(c)} (${esc(mesmas.join(", "))}): ${legiveis.filter((x) => outrasObras(x, "cidade").length).length}</option>` : ""; })()}<option value="sim"${st.outra === "sim" ? " selected" : ""}>Em triagem ou processo em outra obra da região: ${legiveis.filter((x) => outrasObras(x).length).length}</option></select>
          ${st.etapa || st.funcao || st.setor || st.vinculo || st.busca || st.fase || st.outra ? `<button type="button" class="btn" id="bt-limpar">Limpar filtros</button>` : ""}
          <span class="footnote" style="margin-left:auto;">${lista.length} candidato(s)${st.etapa ? ` · ${esc(T.ETAPAS[st.etapa].rot)}` : ""}</span>
        </div>
        ${lista.length ? `<div class="table-wrap"><table class="data bt-tab"><thead><tr><th>Candidato</th><th>Função (triagem)</th><th>Contato</th><th>Enviado</th><th>Status</th></tr></thead><tbody>
          ${lista.map((x) => { const r = x.r, rs = restricao(x), a = aderencia(r), id_ = idade(r.cand.nascimento), dl = r.deslocamento; return `
          <tr class="bt-linha" data-id="${x.id}" tabindex="0">
            <td><span class="bt-avatar">${esc(r.cand.nome.split(" ").filter((p) => p.length > 2).slice(0, 2).map((p) => p[0]).join(""))}</span><div class="bt-nome"><b>${esc(r.cand.nome)}</b>${rs.outros > 0 ? ` <span class="bt-dup" title="Mesma pessoa em outro envio">⚠ ${rs.outros + 1} envios</span>` : ""}${(() => { const oo = outrasObras(x), oc = outrasObras(x, "cidade"); return oo.length ? ` <span class="bt-outra" title="${oc.length ? `Mesma pessoa em triagem ou processo em outra UGB de ${esc(cidadeDe(ugbDe(x)))}: combine antes de contratar` : "Mesma pessoa em processo em outra obra da região"}">${oc.length ? "⚠ mesma cidade: " : ""}também em ${esc(textoOutras(oo))}</span>` : ""; })()}${dl?.outra_cidade ? ` <span class="bt-inter" title="Intermunicipal">${esc(dl.cidade || "outra cidade")}${dl.valor ? ` · ${dinheiro(passagemMes(dl))}/mês` : ""}</span>` : ""}<small>${[r.cand.cidade, id_ ? `${id_} anos` : "", r.cand.cnh ? `CNH ${r.cand.cnh}` : "", r.arquivo?.tipo === "application/pdf" ? "currículo em PDF" : r.arquivo ? "currículo em foto" : ""].filter(Boolean).map(esc).join(" · ")}</small></div></td>
            <td>${chipVinculo(r)}${r.setor ? `<span class="bt-setor">${esc(r.setor)}</span> ` : ""}<b>${esc(T.rotFuncao(funcaoDe(r)))}</b>${r.funcao_definida ? ` <small class="bt-tag">definida pelo RH</small>` : ""}<div class="bt-ader"><i style="width:${a}%; background:${a >= 60 ? "#2E9E5B" : a >= 35 ? "#E8B33A" : "#D64545"}"></i></div><small>${r.triagem?.sem_texto ? "foto: ler o texto na ficha" : `${a}% de aderência`}${r.cand.funcao_desejada && r.cand.funcao_desejada !== funcaoDe(r) ? ` · quer ${esc(T.rotFuncao(r.cand.funcao_desejada).toLowerCase())}` : ""}</small></td>
            <td>${esc(r.cand.telefone)}<small>${esc(r.origem)}</small></td>
            <td>${dataBR(x.criado_em)}</td>
            <td>${chipEtapa(etapaVista(x), subEtapa(x))}</td>
          </tr>`; }).join("")}</tbody></table></div>`
          : `<p class="footnote" style="padding:12px 0;">${legiveis.length ? "Nenhum candidato neste filtro." : todosLegiveis.length ? "Nenhum currículo enviado neste período." : "Ainda não chegou nenhum currículo. Use o botão QR code para divulgar o link."}</p>`}
        ${itens.some((x) => x.ilegivel) ? `<p class="footnote">${itens.filter((x) => x.ilegivel).length} registro(s) não puderam ser abertos com esta chave.</p>` : ""}
      </div>
      <p class="footnote">Regras: depois da entrevista e antes do teste prático, o CPF passa pela verificação (registro encontrado vai para análise humana, nunca reprova sozinho). Reprovado na verificação de CPF fica bloqueado por ${T.MESES_BLOQUEIO} meses; reprovado na entrevista ou no teste prático é eliminado e não participa mais. Valem para a mesma pessoa em qualquer envio e em qualquer obra (CPF, telefone ou e-mail iguais). Currículos guardados criptografados.</p>
      <div id="bt-modal"></div>`;
    msg = "";
    ligar();
    if (aberto) abrirFicha(aberto);
  }

  function ligar() {
    let tBusca;
    document.getElementById("bt-busca").addEventListener("input", (e) => { clearTimeout(tBusca); tBusca = setTimeout(() => { st.busca = e.target.value; render(); const b = document.getElementById("bt-busca"); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }, 250); });
    document.getElementById("bt-funcao").addEventListener("change", (e) => { st.funcao = e.target.value; render(); });
    document.getElementById("bt-vinculo").addEventListener("change", (e) => { st.vinculo = e.target.value; render(); });
    document.getElementById("bt-outra").addEventListener("change", (e) => { st.outra = e.target.value; render(); });
    document.getElementById("bt-setor").addEventListener("change", (e) => { st.setor = e.target.value; render(); });
    document.getElementById("bt-ordem").addEventListener("change", (e) => { st.ordem = e.target.value; render(); });
    document.getElementById("bt-limpar")?.addEventListener("click", () => { Object.assign(st, { busca: "", funcao: "", setor: "", vinculo: "", etapa: "", fase: "", outra: "" }); render(); });
    const periodo = () => { if (["bt-de", "bt-ate"].some((i) => { const v = document.getElementById(i).value; return v && v < "2000"; })) return; st.de = document.getElementById("bt-de").value; st.ate = document.getElementById("bt-ate").value; render(); };
    document.getElementById("bt-de").addEventListener("change", periodo);
    document.getElementById("bt-ate").addEventListener("change", periodo);
    content.querySelectorAll("[data-periodo]").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.periodo, d = new Date();
      st.ate = ""; st.de = k === "ano" ? `${d.getFullYear()}-01-01` : k ? (d.setDate(d.getDate() - Number(k)), d.toISOString().slice(0, 10)) : "";
      render();
    }));
    content.querySelectorAll("[data-fase]").forEach((b) => b.addEventListener("click", () => { st.fase = b.dataset.fase; st.etapa = ""; render(); }));
    content.querySelectorAll("[data-mes]").forEach((b) => b.addEventListener("click", () => {
      const abrir = b.getAttribute("aria-expanded") !== "true";
      content.querySelectorAll("[data-mes]").forEach((o) => o.setAttribute("aria-expanded", "false"));
      content.querySelectorAll("[data-mes-det]").forEach((d) => { d.hidden = !abrir || d.dataset.mesDet !== b.dataset.mes; });
      if (abrir) b.setAttribute("aria-expanded", "true");
    }));
    content.querySelectorAll("[data-etapa-painel]").forEach((tr) => tr.addEventListener("click", () => { st.etapa = tr.dataset.etapaPainel; st.fase = ""; render(); document.getElementById("bt-lista")?.scrollIntoView({ behavior: "smooth" }); }));
    document.getElementById("bt-banco").addEventListener("click", () => { st.etapa = st.etapa === "banco" ? "" : "banco"; st.fase = ""; render(); if (st.etapa) document.getElementById("bt-lista")?.scrollIntoView({ behavior: "smooth" }); });
    document.getElementById("bt-recarregar").addEventListener("click", () => { recebidos.clear(); vagaEdit = null; carregar(); });
    document.getElementById("bt-qr").addEventListener("click", mostrarQr);
    document.getElementById("bt-checklist").addEventListener("click", mostrarChecklist);
    document.getElementById("bt-importar").addEventListener("click", importarEliminados);
    ligarVagas();
    content.querySelectorAll("[data-setor-vaga]").forEach((b) => b.addEventListener("click", () => { const k = b.dataset.setorVaga; setorVagaAberto = setorVagaAberto === k ? null : k; render(); }));
    content.querySelectorAll("[data-setor-funcao]").forEach((b) => b.addEventListener("click", () => { st.funcao = b.dataset.setorFuncao; st.etapa = ""; st.fase = ""; render(); document.getElementById("bt-lista")?.scrollIntoView({ behavior: "smooth" }); }));
    content.querySelectorAll("[data-etapa]").forEach((b) => b.addEventListener("click", () => { st.etapa = st.etapa === b.dataset.etapa ? "" : b.dataset.etapa; st.fase = ""; render(); }));
    content.querySelectorAll("[data-funcao]").forEach((b) => b.addEventListener("click", () => { st.funcao = st.funcao === b.dataset.funcao ? "" : b.dataset.funcao; render(); }));
    content.querySelectorAll(".bt-pessoa, .bt-mov-nome, .bt-sv-pessoa").forEach((b) => b.addEventListener("click", () => abrirFicha(b.dataset.id)));
    content.querySelectorAll(".bt-linha").forEach((tr) => {
      tr.addEventListener("click", () => abrirFicha(tr.dataset.id));
      tr.addEventListener("keydown", (e) => { if (e.key === "Enter") abrirFicha(tr.dataset.id); });
    });
  }

  // vagas a preencher (pedido de 11/12): { lista: [{ id, ugb, funcao, qtd, aberta_em, obs, encerrada_em }] }, cifradas em vagas.json
  let vagas = { lista: [] }, vagasSha = null, vagasErro = "", vagaEdit = null; // vagaEdit: null, "nova" ou o id em edição
  // ---------- vagas a preencher (pedido de 11/12) ----------
  // O RH abre a vaga (obra, função, quantidade, data). Contratada = candidato da
  // mesma obra e função marcado como contratado a partir da data de abertura; com
  // mais de uma vaga da mesma função, as contratações preenchem a mais antiga primeiro.
  async function carregarVagas() {
    try {
      const j = await T.api({ o: "vagas" });
      vagas = j.vagas ? await T.decifrar(j.vagas, acesso.priv) : { lista: [] };
      vagas.lista ??= []; vagasSha = j.sha; vagasErro = "";
    } catch (e) { vagasErro = e.message; }
  }
  async function salvarVagas(mudar, texto) {
    const novo = structuredClone(vagas);
    mudar(novo);
    novo.atualizado_em = new Date().toISOString(); novo.por = session.nome;
    try {
      const { sha } = await T.api(null, { acao: "vagas", sha: vagasSha, token: acesso.token, registro: await T.cifrar(novo, acesso.pub) });
      vagas = novo; vagasSha = sha; vagaEdit = null; msg = texto;
    } catch (e) {
      msg = `⚠ Não salvei as vagas: ${esc(e.message)}`;
      if (e.status === 403) { T.sair(); acesso = null; return entrar(); }
    }
    render();
    document.getElementById("bt-vagas")?.scrollIntoView({ block: "nearest" });
  }
  const diaLocal = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const EM_PROCESSO = ["entrevista", "verificacao", "teste", "documentacao"];
  // por função da obra: vagas abertas (com quantas cada uma já preencheu) e quem está em cada fase
  function contaVagas() {
    const abertas = vagas.lista.filter((v) => (v.ugb || window.UGB_PADRAO) === UGB && !v.encerrada_em).sort((a, b) => a.aberta_em.localeCompare(b.aberta_em) || a.id.localeCompare(b.id));
    const gente = daUgb();
    const porFuncao = new Map();
    abertas.forEach((v) => { if (!porFuncao.has(v.funcao)) porFuncao.set(v.funcao, { funcao: v.funcao, reqs: [] }); porFuncao.get(v.funcao).reqs.push({ ...v, feitas: [] }); });
    porFuncao.forEach((g) => {
      const daFuncao = gente.filter((x) => funcaoDe(x.r) === g.funcao);
      daFuncao.filter((x) => etapaVista(x) === "contratado" && contratadoEm(x)).map((x) => ({ x, dia: diaLocal(contratadoEm(x)) })).sort((a, b) => a.dia.localeCompare(b.dia))
        .forEach(({ x, dia }) => { const v = g.reqs.find((q) => q.aberta_em <= dia && q.feitas.length < q.qtd); if (v) v.feitas.push(x); });
      g.qtd = g.reqs.reduce((s, q) => s + q.qtd, 0);
      g.contratados = g.reqs.flatMap((q) => q.feitas);
      g.faltam = Math.max(0, g.qtd - g.contratados.length);
      g.processo = daFuncao.filter((x) => EM_PROCESSO.includes(etapaVista(x)));
      g.banco = daFuncao.filter((x) => etapaVista(x) === "banco");
      g.triagem = daFuncao.filter((x) => ["triagem", "liberado"].includes(etapaVista(x)));
    });
    return [...porFuncao.values()].sort((a, b) => b.faltam - a.faltam || T.rotFuncao(a.funcao).localeCompare(T.rotFuncao(b.funcao), "pt-BR"));
  }
  function vagasHtml() {
    if (vagasErro) return `<div class="card bt-vagas" id="bt-vagas"><div class="section-head"><h2>Vagas a preencher · ${UGB}</h2></div><p class="footnote">Não consegui abrir as vagas agora (${esc(vagasErro)}). Clique em Atualizar.</p></div>`;
    const grupos = contaVagas(), tot = grupos.reduce((s, g) => s + g.qtd, 0), feitas = grupos.reduce((s, g) => s + g.contratados.length, 0);
    const nomes = (l) => l.map((x) => x.r.cand.nome.split(" ").slice(0, 2).join(" ")).join(", ");
    const ed = vagaEdit && vagaEdit !== "nova" ? vagas.lista.find((v) => v.id === vagaEdit) : null;
    const form = vagaEdit ? `<form class="bt-vaga-form" id="bt-vaga-form" autocomplete="off">
        <label class="bt-campo"><span>Função</span><select class="select" name="funcao" required>${opcoesFuncao(ed?.funcao ?? st.funcao)}</select></label>
        <label class="bt-campo"><span>Setor que solicitou</span><select class="select" name="setor" required><option value="">Escolha…</option>${T.SETORES.map((x) => `<option${(ed?.setor ?? st.setor) === x ? " selected" : ""}>${x}</option>`).join("")}</select></label>
        <label class="bt-campo"><span>Quantas pessoas</span><input type="number" class="select" name="qtd" min="1" max="500" step="1" inputmode="numeric" required value="${esc(ed?.qtd ?? "")}" /></label>
        <label class="bt-campo"><span>Aberta em <small>(conta quem for contratado a partir desta data)</small></span><input type="date" class="select" name="aberta_em" min="2020-01-01" max="2099-12-31" required value="${esc(ed?.aberta_em ?? hojeIso())}" /></label>
        <label class="bt-campo bt-vaga-obs"><span>Observação (opcional)</span><input class="select" name="obs" maxlength="160" placeholder="Ex.: reforço para o acabamento de Videiras" value="${esc(ed?.obs ?? "")}" /></label>
        <div class="bt-docs-acoes"><button type="submit" class="btn btn-primary">${ed ? "Salvar alteração" : "Abrir vaga"}</button><button type="button" class="btn" id="bt-vaga-cancelar">Cancelar</button></div>
      </form>` : "";
    return `<div class="card bt-vagas" id="bt-vagas">
      <div class="section-head" style="margin-bottom:10px;"><h2>Vagas a preencher · ${UGB}</h2>
        ${tot ? `<span class="chip chip-neutral">${tot} vaga(s) · ${feitas} contratada(s) · faltam ${tot - feitas}</span>` : ""}
        ${vagaEdit ? "" : `<button type="button" class="btn btn-primary" id="bt-vaga-nova" style="margin-left:auto;">${ic("mais")}Abrir vaga</button>`}</div>
      ${form}
      ${grupos.length ? `<div class="table-wrap"><table class="data bt-vagas-tab"><thead><tr><th>Função</th><th class="n">Vagas</th><th class="n">Contratados</th><th class="n">Faltam</th><th>Andamento</th><th class="n" title="Entrevista, verificação de CPF, teste prático ou documentação">Em processo</th><th class="n" title="Aprovados guardados no Banco de Talentos, prontos para chamar">Banco</th><th class="n">Em triagem</th></tr></thead><tbody>
        ${grupos.map((g) => `<tr class="bt-vaga-linha${g.faltam ? "" : " completa"}" data-vaga-funcao="${g.funcao}" title="Clique para ver os candidatos desta função">
          <td><b>${esc(T.rotFuncao(g.funcao))}</b> ${flagFuncao(g.funcao)}${g.faltam ? "" : ` <span class="bt-vaga-ok">✓ preenchida</span>`}</td>
          <td class="n">${g.qtd}</td>
          <td class="n" title="${esc(nomes(g.contratados))}">${g.contratados.length}</td>
          <td class="n"><b class="bt-vaga-faltam">${g.faltam}</b></td>
          <td><div class="bt-ader bt-vaga-barra"><i style="width:${g.qtd ? Math.min(100, (g.contratados.length / g.qtd) * 100) : 0}%"></i></div></td>
          <td class="n" title="${esc(nomes(g.processo))}">${g.processo.length}${g.faltam && g.processo.length < g.faltam ? ` <small class="bt-vaga-pouco" title="Menos gente em processo do que vagas faltando">⚠</small>` : ""}</td>
          <td class="n" title="${esc(nomes(g.banco))}">${g.banco.length}</td>
          <td class="n">${g.triagem.length}</td></tr>
          <tr class="bt-vaga-reqs"><td colspan="8">${g.reqs.map((q) => `<span class="bt-vaga-req">${q.setor ? `<span class="bt-setor">${esc(q.setor)}</span>` : ""}Aberta em ${dataBR(`${q.aberta_em}T12:00:00`)} · ${q.feitas.length}/${q.qtd}${q.obs ? ` · ${esc(q.obs)}` : ""}
            <button type="button" class="bt-atalho" data-vaga-editar="${q.id}">Editar</button><button type="button" class="bt-atalho" data-vaga-encerrar="${q.id}" title="Tira da conta (vaga cancelada ou já resolvida)">Encerrar</button></span>`).join("")}</td></tr>`).join("")}
        </tbody></table></div>
        <p class="footnote" style="margin:8px 0 0;">Contratados: quem foi marcado como contratado nesta obra e nesta função a partir da abertura da vaga. A função é a da ficha do candidato (a da triagem, ou a definida pelo RH).</p>`
        : vagaEdit ? "" : `<p class="footnote" style="margin:0;">Nenhuma vaga aberta nesta obra. Clique em <b>Abrir vaga</b> e informe quantas pessoas a obra precisa por função: a plataforma conta sozinha quem já foi contratado e quantas faltam.</p>`}
    </div>`;
  }
  function ligarVagas() {
    document.getElementById("bt-vaga-nova")?.addEventListener("click", () => { vagaEdit = "nova"; render(); document.getElementById("bt-vagas")?.scrollIntoView({ block: "nearest" }); });
    document.getElementById("bt-vaga-cancelar")?.addEventListener("click", () => { vagaEdit = null; render(); });
    content.querySelectorAll("[data-vaga-editar]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); vagaEdit = b.dataset.vagaEditar; render(); document.getElementById("bt-vagas")?.scrollIntoView({ block: "nearest" }); }));
    content.querySelectorAll("[data-vaga-encerrar]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!b.classList.contains("confirmar")) { b.classList.add("confirmar"); b.textContent = "Confirmar encerramento"; return; }
      const v = vagas.lista.find((x) => x.id === b.dataset.vagaEncerrar);
      salvarVagas((n) => { const x = n.lista.find((y) => y.id === v.id); x.encerrada_em = new Date().toISOString(); x.encerrada_por = session.nome; }, `Vaga de ${esc(T.rotFuncao(v.funcao))} (${v.qtd}, aberta em ${dataBR(`${v.aberta_em}T12:00:00`)}) encerrada.`);
    }));
    content.querySelectorAll("[data-vaga-funcao]").forEach((tr) => tr.addEventListener("click", () => { st.funcao = tr.dataset.vagaFuncao; st.etapa = ""; st.fase = ""; render(); document.getElementById("bt-lista")?.scrollIntoView({ behavior: "smooth" }); }));
    const f = document.getElementById("bt-vaga-form");
    f?.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const qtd = Math.round(Number(f.qtd.value));
      if (!f.setor.value) { f.setor.reportValidity(); return; }
      if (!(qtd >= 1) || !f.aberta_em.validity.valid || !f.aberta_em.value) { (qtd >= 1 ? f.aberta_em : f.qtd).reportValidity(); return; }
      const dados = { funcao: f.funcao.value, setor: f.setor.value, qtd, aberta_em: f.aberta_em.value, obs: f.obs.value.trim() };
      const editando = vagaEdit !== "nova" ? vagaEdit : null;
      f.querySelector("[type=submit]").disabled = true;
      salvarVagas((n) => {
        if (editando) Object.assign(n.lista.find((x) => x.id === editando), dados, { alterada_em: new Date().toISOString(), alterada_por: session.nome });
        else n.lista.push({ id: `${Date.now().toString(36)}-${crypto.getRandomValues(new Uint32Array(1))[0].toString(36)}`, ugb: UGB, ...dados, criada_em: new Date().toISOString(), criada_por: session.nome });
      }, `✓ Vaga de ${esc(T.rotFuncao(dados.funcao))} ${editando ? "alterada" : `aberta: ${qtd} pessoa(s)`}.`);
    });
  }
  // opções de função: as da triagem do currículo e os cargos oficiais (lista do RH de 15/12), em ordem alfabética
  function opcoesFuncao(sel, sugerida) {
    const op = (f) => `<option value="${f.k}"${sel === f.k ? " selected" : ""}>${esc(f.rot)} (${T.vinculoDaFuncao(f.k)})${f.k === sugerida ? " · sugerida" : ""}</option>`;
    const ord = (l) => [...l].sort((a, b) => a.rot.localeCompare(b.rot, "pt-BR"));
    return `<optgroup label="Funções da triagem">${T.FUNCOES.filter((f) => f.triagem !== false).map(op).join("")}</optgroup><optgroup label="Cargos (lista oficial)">${ord(T.FUNCOES.filter((f) => f.triagem === false)).map(op).join("")}</optgroup>`;
  }
  // ---------- solicitações de vaga por setor (pedido de 15/12) ----------
  // Cartão no topo: quantas pessoas cada setor pediu (vagas abertas da obra); clicar no
  // número mostra as funções pedidas, com contratados e quantas faltam.
  let setorVagaAberto = null;
  function setoresVagaHtml() {
    if (vagasErro) return "";
    const reqs = contaVagas().flatMap((g) => g.reqs);
    const setores = [...T.SETORES, ...(reqs.some((q) => !q.setor) ? ["Sem setor"] : [])];
    const de = (k) => reqs.filter((q) => (q.setor || "Sem setor") === k);
    const total = reqs.reduce((s, q) => s + q.qtd, 0);
    const blocos = setores.map((k) => {
      const l = de(k), pessoas = l.reduce((s, q) => s + q.qtd, 0), feitas = l.reduce((s, q) => s + q.feitas.length, 0);
      return `<div class="bt-sv${setorVagaAberto === k ? " on" : ""}${pessoas ? "" : " vazio"}"><span>${esc(k)}</span>
        <button type="button" class="bt-sv-num" data-setor-vaga="${esc(k)}" aria-expanded="${setorVagaAberto === k}"${pessoas ? "" : " disabled"} title="Ver as funções solicitadas e quem foi contratado">${pessoas}</button>
        <small>${l.length ? `${l.length} solicitação(ões) · ${pessoas - feitas ? `faltam ${pessoas - feitas}` : "todas preenchidas"}` : "nenhuma solicitação"}</small></div>`;
    }).join("");
    let detalhe = "";
    if (setorVagaAberto && de(setorVagaAberto).length) {
      const porF = new Map();
      de(setorVagaAberto).forEach((q) => { const g = porF.get(q.funcao) ?? { qtd: 0, feitas: 0, n: 0, gente: [] }; g.qtd += q.qtd; g.feitas += q.feitas.length; g.gente.push(...q.feitas); g.n++; porF.set(q.funcao, g); });
      // quem foi contratado para as vagas deste setor (pedido de 15/12): para distribuir as pessoas nos setores
      const contratados = [...porF.values()].flatMap((g) => g.gente).sort((a, b) => String(contratadoEm(a)).localeCompare(String(contratadoEm(b))));
      const pessoaHtml = (x) => `<button type="button" class="bt-sv-pessoa" data-id="${x.id}" title="Abrir ficha"><b>${esc(x.r.cand.nome)}</b><small>${esc(T.rotFuncao(funcaoDe(x.r)))} · contratado em ${dataBR(contratadoEm(x))}${x.r.cand.telefone ? ` · ${esc(x.r.cand.telefone)}` : ""}</small></button>`;
      detalhe = `<div class="bt-sv-det"><div class="bt-docs-grupo">Funções solicitadas · ${esc(setorVagaAberto)}</div><ul>${[...porF].sort((a, b) => b[1].qtd - a[1].qtd).map(([f, g]) => `<li><button type="button" class="bt-atalho" data-setor-funcao="${f}" title="Ver os candidatos desta função">${esc(T.rotFuncao(f))}</button> ${flagFuncao(f)} <b>${g.qtd}</b> pessoa(s) · ${g.feitas} contratada(s) · <b class="bt-vaga-faltam">faltam ${Math.max(0, g.qtd - g.feitas)}</b></li>`).join("")}</ul>
        <div class="bt-docs-grupo" style="margin-top:12px;">Contratados para estas vagas · ${contratados.length}</div>
        ${contratados.length ? `<div class="bt-sv-gente">${contratados.map(pessoaHtml).join("")}</div>` : `<p class="footnote" style="margin:4px 0 0;">Ninguém contratado ainda para as vagas deste setor.</p>`}</div>`;
    }
    return `<div class="card bt-setores-vaga"><div class="section-head" style="margin-bottom:10px;"><h2>Solicitações de vaga por setor · ${UGB}</h2><span class="chip chip-neutral">${total} pessoa(s) solicitada(s)</span></div>
      <div class="bt-sv-grade">${blocos}</div>${detalhe}
      ${reqs.length ? "" : `<p class="footnote" style="margin:8px 0 0;">Nenhuma vaga aberta. Abra em <b>Vagas a preencher</b>, mais abaixo, informando o setor que pediu.</p>`}</div>`;
  }
  // linha da ficha: como está a vaga da função deste candidato
  function vagaDaFicha(item) {
    if (vagasErro || ugbDe(item) !== UGB) return "";
    const g = contaVagas().find((x) => x.funcao === funcaoDe(item.r)), rot = esc(T.rotFuncao(funcaoDe(item.r)));
    if (!g) return `<p class="bt-vaga-ficha">Nenhuma vaga aberta de ${rot} nesta obra.</p>`;
    return `<p class="bt-vaga-ficha${g.faltam ? "" : " completa"}">Vagas de ${rot}: <b>${g.contratados.length} de ${g.qtd}</b> preenchidas · ${g.faltam ? `<b>faltam ${g.faltam}</b>` : "todas preenchidas"} · ${g.processo.length} em processo</p>`;
  }

  // ---------- currículos de papel (pedido de 15/12) ----------
  // Lista colada (uma linha por pessoa: Nome; WhatsApp; Nascimento; Função; Indicação;
  // Observação) ou pacote .json com o currículo escaneado de cada pessoa e o texto
  // lido dele. Cada pessoa entra na situação escolhida: em triagem, reprovada na
  // entrevista (eliminada) ou eliminada por outro motivo. Quem já está no banco (mesmo telefone
  // ou CPF) não é duplicado: só muda de situação se for reprovação.
  const SITUACOES_PAPEL = {
    triagem: { rot: "Em triagem", hist: "Currículo em papel cadastrado pelo RH" },
    entrevista: { rot: "Reprovado na entrevista (eliminado)", hist: "Reprovado na entrevista (currículo em papel)" },
    eliminado: { rot: "Eliminado (não participa mais)", hist: "Reprovado em seleção anterior (currículo em papel)" },
  };
  // PDF escaneado (pedido de 15/12): cada página vira uma pessoa; nome, WhatsApp e nascimento
  // saem do texto lido (OCR) e o RH confere na lista antes de cadastrar
  const NAO_NOME = /curr[ií]cul|vitae|dados|pessoa|objetiv|experi|endere|brasileir|solteir|casad|forma[cç]|escolar|telefone|celular|e-?mail|nascimento|bairro|rua\b|av\.|cidade|perfil|profissional|qualifica|refer|idade|estado civil|cursos?\b|informa|habilidade|resumo|contato|empresa|cargo|per[ií]odo|ensino|completo|disponib|caruaru|pernambuco|\bpe\b|indica[cç]|servi[cç]o|gerais|engenharia|constru|ltda|sexo|masculino|feminino|auxiliar|carga|descarga|estoquista|local\b|viana|moura|mestre|obras?\b|trabalho|aut[oô]nomo|profiss|prestadora|ajudante|geral\b|nordeste|pedreiro|servente|t[eé]cnic|administra|operador|motorista|pintor|eletricista|marceneiro|carpinteiro|armador|soldador|vendedor|atendente|repositor|porteiro|vigilante|zelador|gar[cç]om|cozinh|limpeza|recomenda|data\b|portas|plast|senior|dedica/i;
  function dadosDaPagina(texto) {
    const CONECT = /^(da|de|do|das|dos|e)$/i;
    const limpa = (l) => { const w = l.replace(/[^\p{L}\s'-]/gu, " ").replace(/\s+/g, " ").trim().split(" ");
      while (w.length && ((w[0].length <= 2 && !CONECT.test(w[0])) || /^\p{Ll}/u.test(w[0]))) w.shift();
      while (w.length && ((w.at(-1).length <= 2 && !CONECT.test(w.at(-1))) || (/^\p{Ll}/u.test(w.at(-1)) && !CONECT.test(w.at(-1))))) w.pop();
      return w.join(" "); };
    const eNome = (l) => { const w = l.split(" "), grandes = w.filter((x) => !CONECT.test(x));
      return w.length >= 2 && w.length <= 7 && grandes.length >= 2 && !NAO_NOME.test(l) && grandes.every((x) => /^\p{Lu}/u.test(x) && x.length >= 2); };
    const nome = texto.split(/\n/).filter((l) => !/@|\.com|gmail|hotmail/i.test(l)).map(limpa).filter(Boolean).slice(0, 30).find(eNome) ?? "";
    const tel = (texto.match(/\(?\b([1-9][1-9])\)?[\s.]*9?[\s.]*\d{4}[\s.-]?\d{4}\b/) || texto.match(/\b9[\s.]?\d{4}[\s.-]?\d{4}\b/) || [""])[0];
    const dig = tel.replace(/\D/g, ""), fone = dig.length === 11 ? `(${dig.slice(0, 2)}) ${dig.slice(2, 7)}-${dig.slice(7)}` : dig.length === 10 ? `(${dig.slice(0, 2)}) ${dig.slice(2, 6)}-${dig.slice(6)}` : dig.length === 9 ? `(81) ${dig.slice(0, 5)}-${dig.slice(5)}` : tel;
    // nascimento: só ano entre 1940 e 2010 (as outras datas do currículo são de empregos e cursos)
    const nasc = [...texto.matchAll(/\b\d{2}\/\d{2}\/(\d{4})\b/g)].find((d) => d[1] >= "1940" && d[1] <= "2010")?.[0] ?? "";
    return { nome: nome.toUpperCase(), tel: fone, nasc };
  }
  function lerLinhasImport(texto) {
    return texto.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^nome\s*[;\t]/i.test(l)).map((l) => {
      // "pág 3: NOME; ..." liga a linha à página 3 do PDF; "pág 11+19:" junta duas páginas
      const mk = l.match(/^p[áa]g(?:ina)?\.?\s*([\d+\s,e]+?)\s*[:|]\s*/i), pags = mk ? [...mk[1].matchAll(/\d+/g)].map((n) => +n[0]) : null;
      if (mk) l = l.slice(mk[0].length);
      const [nome = "", tel = "", nasc = "", funcao = "", indicacao = "", obs = ""] = l.split(/\s*[;\t]\s*/);
      const d = nasc.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/), fn = T.semAcento(funcao);
      const fk = !fn ? "" : /pratico|poli/.test(fn) ? "servente_poli" : T.FUNCOES.find((f) => f.k && fn.includes(T.semAcento(f.rot)))?.k ?? "";
      const cand = { nome: nome.replace(/\s+/g, " ").trim(), telefone: tel.trim(), nascimento: d ? `${d[3]}-${d[2].padStart(2, "0")}-${d[1].padStart(2, "0")}` : "" };
      const ch = new Set(T.chavesPessoa(cand));
      const existe = ch.size ? itens.find((x) => !x.ilegivel && T.chavesPessoa(x.r.cand).some((k) => ch.has(k))) : null;
      return { cand, funcao, fk, indicacao: indicacao.trim(), obs: obs.trim(), existe, pags, erro: cand.nome.split(" ").length < 2 ? "nome incompleto" : String(tel).replace(/\D/g, "").length < 10 ? "WhatsApp sem DDD" : "" };
    });
  }
  function importarEliminados() {
    const modal = document.getElementById("bt-modal");
    modal.innerHTML = `<div class="bt-fundo" id="bt-fundo"></div><div class="bt-qr-box bt-import-box" role="dialog" aria-label="Cadastrar currículos de papel">
      <button type="button" class="bt-fechar" id="bt-i-fechar" aria-label="Fechar">✕</button>
      <div class="card-title">Cadastrar currículos de papel · ${UGB}</div>
      <label class="bt-campo"><span>Currículos escaneados: PDF (uma pessoa por página) ou pacote .json</span><input type="file" class="select" id="bt-i-pacote" accept=".pdf,application/pdf,.json,application/json" multiple /></label>
      <p class="footnote" style="margin:0;">Ou cole a lista, uma pessoa por linha: <b>Nome; WhatsApp; Nascimento; Função; Quem indicou; Observação</b>. Só nome e WhatsApp são obrigatórios.</p>
      <label class="bt-campo"><span>Lista</span><textarea class="select" id="bt-i-txt" rows="8" placeholder="JOSÉ DA SILVA; (81) 99999-0000; 01/02/1990; Servente; Edson (Infra); Belo Jardim"></textarea></label>
      <label class="bt-campo"><span>Situação de quem está na lista colada</span><select class="select" id="bt-i-sit">${Object.entries(SITUACOES_PAPEL).map(([k, s]) => `<option value="${k}"${k === "triagem" ? " selected" : ""}>${esc(s.rot)}</option>`).join("")}</select></label>
      <div id="bt-i-previa"></div>
      <div class="bt-docs-acoes"><button type="button" class="btn btn-primary" id="bt-i-ok" disabled>Cadastrar</button><span class="footnote" id="bt-i-msg" role="status"></span></div></div>`;
    let fila = [], pacote = null, paginas = null, rodando = false;
    const fechar = () => { if (!rodando) modal.innerHTML = ""; };
    document.getElementById("bt-fundo").onclick = fechar;
    document.getElementById("bt-i-fechar").onclick = fechar;
    const txt = document.getElementById("bt-i-txt"), sit = document.getElementById("bt-i-sit"), ok = document.getElementById("bt-i-ok"), m = document.getElementById("bt-i-msg");
    const atualizar = () => {
      fila = lerLinhasImport(txt.value);
      // pacote: cada linha traz a própria situação, o currículo e o texto lido
      fila.forEach((x, i) => { const p = pacote?.[i]; x.sit = p && p.linha.split(";")[0].trim() === x.cand.nome ? p.situacao : sit.value; x.cv = p?.cv; x.texto = p?.texto ?? ""; });
      // PDF: a linha diz de quais páginas é o currículo
      if (paginas) fila.forEach((x) => {
        const pgs = (x.pags ?? []).map((n) => paginas[n - 1]).filter(Boolean);
        if (!pgs.length) { x.erro ||= "sem página (comece a linha com pág N:)"; return; }
        x.texto = pgs.map((g) => g.texto).join("\n");
        x.cv = pgs.length === 1 ? { nome: `curriculo-pag${x.pags[0]}.jpg`, tipo: "image/jpeg", b64: T.b64(pgs[0].jpeg) }
          : { nome: `curriculo-pag${x.pags.join("-")}.pdf`, tipo: "application/pdf", b64: T.b64(T.pdfDeJpegs(pgs)) };
      });
      const bons = fila.filter((x) => !x.erro);
      const sitDe = (x) => (!x.existe ? `novo · <b>${esc(SITUACOES_PAPEL[x.sit].rot)}</b>` : x.sit === "triagem" ? `já está no banco (${esc(T.ETAPAS[etapaVista(x.existe)]?.rot ?? "")}): não muda` : `já no banco (${esc(T.ETAPAS[etapaVista(x.existe)]?.rot ?? "")}) → <b>${esc(SITUACOES_PAPEL[x.sit].rot)}</b>`);
      document.getElementById("bt-i-previa").innerHTML = fila.length ? `<div class="table-wrap" style="max-height:300px;"><table class="data"><thead><tr><th>Nome</th><th>WhatsApp</th><th>Função</th><th>Indicação</th><th>Currículo</th><th>Situação</th></tr></thead><tbody>
        ${fila.map((x) => `<tr><td>${esc(x.cand.nome)}</td><td>${esc(x.cand.telefone)}</td><td>${esc(x.fk ? T.rotFuncao(x.fk) : x.funcao || "—")}</td><td>${esc(x.indicacao || "—")}</td><td>${x.cv ? "✓" : "—"}</td><td>${x.erro ? `<b class="bt-docs-vencido">⚠ ${x.erro}</b>` : sitDe(x)}</td></tr>`).join("")}</tbody></table></div>` : "";
      ok.disabled = !bons.length;
      const conta = (k) => bons.filter((x) => x.sit === k).length;
      m.textContent = fila.length ? `${bons.length} de ${fila.length} prontas: ${Object.keys(SITUACOES_PAPEL).map((k) => conta(k) ? `${conta(k)} ${SITUACOES_PAPEL[k].rot.split(" (")[0].toLowerCase()}` : "").filter(Boolean).join(", ")}.` : "";
    };
    txt.addEventListener("input", () => { pacote = null; if (paginas && !/^\s*p[áa]g/im.test(txt.value)) paginas = null; atualizar(); });
    sit.addEventListener("change", atualizar);
    document.getElementById("bt-i-pacote").addEventListener("change", async (ev) => {
      const fs = [...ev.target.files]; if (!fs.length) return;
      const f = fs[0];
      if (fs.some((x) => x.type === "application/pdf" || /\.pdf$/i.test(x.name))) { await lerPdfs(fs.filter((x) => x.type === "application/pdf" || /\.pdf$/i.test(x.name))); return; }
      try {
        const j = JSON.parse(await f.text());
        if (!Array.isArray(j.pessoas)) throw new Error("não é um pacote de currículos");
        pacote = j.pessoas.filter((p) => typeof p.linha === "string" && SITUACOES_PAPEL[p.situacao]);
        txt.value = pacote.map((p) => p.linha).join("\n");
        atualizar();
      } catch (e) { m.textContent = `⚠ Não consegui ler o pacote: ${e.message}`; }
    });
    async function lerPdfs(arqs) {
      const inp = document.getElementById("bt-i-pacote");
      rodando = true; ok.disabled = true; inp.disabled = true; pacote = null;
      try {
        m.textContent = "Abrindo o PDF…";
        if (!window.Tesseract) await new Promise((res, erro) => { const sc = document.createElement("script"); sc.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js"; sc.onload = res; sc.onerror = erro; document.head.append(sc); });
        const lib = await T.pdfjs(), docs = [];
        for (const a of arqs) docs.push(await lib.getDocument({ data: new Uint8Array(await a.arrayBuffer()) }).promise);
        const total = docs.reduce((n, d) => n + d.numPages, 0), w = await window.Tesseract.createWorker("por");
        paginas = [];
        try {
          for (const d of docs) for (let i = 1; i <= d.numPages; i++) {
            m.textContent = `Lendo a página ${paginas.length + 1} de ${total}… (cada uma leva alguns segundos; não feche a janela)`;
            const pg = await d.getPage(i), v0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: 1700 / Math.max(v0.width, v0.height) });
            const c = Object.assign(document.createElement("canvas"), { width: Math.round(vp.width), height: Math.round(vp.height) });
            const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
            await pg.render({ canvasContext: g, viewport: vp }).promise;
            const texto = (await w.recognize(c)).data.text;
            const jpeg = new Uint8Array(await (await new Promise((res) => c.toBlob(res, "image/jpeg", 0.7))).arrayBuffer());
            paginas.push({ texto, jpeg, w: c.width, h: c.height });
          }
        } finally { await w.terminate(); }
        txt.value = paginas.map((g, i) => { const d = dadosDaPagina(g.texto); return `pág ${i + 1}: ${d.nome}; ${d.tel}; ${d.nasc}`; }).join("\n");
        atualizar();
        m.textContent += " Confira os nomes e WhatsApps na lista acima (a leitura do papel pode errar). Se um currículo tem 2 páginas, junte numa linha só: pág 11+19: NOME; WhatsApp; e apague a outra linha.";
      } catch (e) { paginas = null; m.textContent = `⚠ Não consegui ler o PDF: ${e.message}`; }
      finally { rodando = false; inp.disabled = false; }
    }
    ok.onclick = async () => {
      const bons = fila.filter((x) => !x.erro && !(x.existe && (x.sit === "triagem" || etapaVista(x.existe) === x.sit || (x.sit === "entrevista" && etapaVista(x.existe) === "eliminado"))));
      if (!bons.length) { m.textContent = "Nada a cadastrar: todos já estão no banco nessa situação."; return; }
      rodando = true; ok.disabled = true; txt.disabled = true; sit.disabled = true;
      let feitos = 0; const falhas = [];
      for (const x of bons) {
        m.textContent = `Cadastrando ${feitos + 1} de ${bons.length}…`;
        const agora = new Date().toISOString(), extra = [x.funcao && !x.fk ? `função: ${x.funcao}` : "", x.obs].filter(Boolean).join(" · ");
        const etapa = x.sit === "entrevista" ? "eliminado" : x.sit;
        const reprova = (s) => {
          s.etapa = etapa;
          if (x.sit !== "triagem") { s.motivo_eliminacao = x.sit === "entrevista" ? "Reprovado na entrevista" : SITUACOES_PAPEL.eliminado.hist; delete s.motivo_bloqueio; delete s.bloqueado_ate; }
          s.historico.push({ em: agora, etapa, por: session.nome, obs: `${SITUACOES_PAPEL[x.sit].hist}${extra ? ` · ${extra}` : ""}` });
        };
        try {
          if (x.existe) {
            const n = structuredClone(x.existe.r);
            n.status ??= { etapa: "triagem", historico: [] };
            reprova(n.status);
            if (x.indicacao && !n.indicacao) n.indicacao = x.indicacao;
            const { sha } = await T.api(null, { acao: "atualizar", id: x.existe.id, sha: x.existe.sha, token: acesso.token, registro: await T.cifrar(n, acesso.pub) });
            x.existe.r = n; x.existe.sha = sha;
          } else {
            const cand = Object.fromEntries(Object.entries(x.cand).filter(([, v]) => v));
            const triagem = T.triar(cand, x.texto);
            const status = { etapa: "triagem", historico: [{ em: agora, etapa: "triagem", por: session.nome, obs: SITUACOES_PAPEL.triagem.hist + (x.sit === "triagem" && extra ? ` · ${extra}` : "") }] };
            if (x.sit !== "triagem") reprova(status);
            const registro = {
              cand, ugb: UGB, origem: "Papel (RH)", enviado_em: agora, triagem, texto_cv: x.texto || undefined,
              arquivo: x.cv ? { nome: x.cv.nome, tipo: x.cv.tipo } : undefined,
              funcao_definida: x.fk && x.fk !== triagem.sugerida ? x.fk : null, indicacao: x.indicacao, status,
            };
            await T.api(null, { acao: "enviar", registro: await T.cifrar(registro, acesso.pub), cv: x.cv ? await T.cifrar(x.cv, acesso.pub) : undefined, token: acesso.token });
          }
          feitos++;
        } catch (e) {
          falhas.push(`${x.cand.nome} (${e.message})`);
          if (e.status === 429) { falhas.push("O servidor limitou os envios. Espere 1 hora e cadastre de novo: quem já entrou não é duplicado."); break; }
        }
      }
      rodando = false;
      m.innerHTML = `✓ ${feitos} cadastrado(s).${falhas.length ? ` <b class="bt-docs-vencido">Falharam: ${esc(falhas.join("; "))}</b>` : ""}`;
      if (feitos) { msg = `${feitos} currículo(s) de papel cadastrados.`; setTimeout(() => { modal.innerHTML = ""; carregar(); }, falhas.length ? 8000 : 1200); }
    };
  }

  // ---------- ficha do candidato ----------
  const ATIVAS = ["triagem", "liberado", "entrevista", "verificacao", "teste", "banco", "documentacao"];
  // CPF verificado há menos de 90 dias não precisa passar de novo (fichas da ordem antiga)
  const cpfEmDia = (r) => { const v = r.verificacao, s = T.situacaoCpf(v).situacao; return !!v && (s === "ok" || (s === "analise" && v.decisao === "liberado")) && Date.now() - new Date(v.atualizado_em || 0) < 90 * 864e5; };
  // ---------- convite da entrevista pelo WhatsApp (pedido de 08/12) ----------
  // Local: o desta ficha, senão o último usado na mesma obra, senão o padrão de Caruaru.
  const localDe = (item, tipo = "entrevista") => (tipo === "teste" ? item.r.status?.teste_local : null) ?? item.r.status?.entrevista_local
    ?? itens.filter((x) => x.r?.status?.entrevista_local && ugbDe(x) === ugbDe(item)).sort((a, b) => String(b.r.status.convite_em ?? "").localeCompare(String(a.r.status.convite_em ?? "")))[0]?.r.status.entrevista_local
    ?? (/^CA-/.test(ugbDe(item)) ? "Canteiro de Obras da Viana e Moura – Caruaru/PE" : "");
  const isoLocal = (iso) => { if (!iso) return ""; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
  // textos de 15/12 (padrão enviado pelo RH)
  function mensagemConvite(item, data, local, tipo = "entrevista") {
    const cidade = local.match(/([^–—,-]+\/\s*[A-Z]{2})\.?\s*$/i)?.[1].trim(), [dia, hora] = data ? data.split("T") : [];
    const quando = dia ? dia.split("-").reverse().join("/") : "__/__/____", hs = hora ? T.horaCurta(hora) : "____";
    const vaga = `${T.rotFuncao(funcaoDe(item.r)).toUpperCase()}${cidade ? ` – ${cidade.toUpperCase()}` : ""}`;
    if (tipo === "teste") {
      const ent = String(item.r.status?.entrevista_local ?? "").trim(), mesmo = !local || (ent && ent === local.trim());
      return [
        "Informamos que você foi aprovado(a) para a próxima etapa do nosso processo seletivo! 🎉",
        `📍 A segunda etapa será um teste prático, que será realizado ${quando}, às ${hs}, ${mesmo ? "no mesmo local da entrevista" : `no seguinte local: ${local.trim().replace(/\.$/, "")}`}!`,
        "⚠️ Orientações importantes:",
        "👟 Recomendamos o uso de calçado fechado.\n🦺 Os demais Equipamentos de Proteção Individual (EPIs) serão disponibilizados por nossa equipe no local.\n📲 Pedimos, por gentileza, que confirme sua presença.",
      ].join("\n\n");
    }
    return [
      `📢 OPORTUNIDADE | ${vaga}`,
      "A Viana e Moura Construções convida você para participar do nosso processo seletivo para a oportunidade de:",
      ` *${vaga}*`,
      `📅 Data: ${quando}\n⏰ Horário: ${hs}\n📍 Local: ${local ? local.replace(/\.?\s*$/, ".") : "____"}`,
      "📌 ORIENTAÇÕES IMPORTANTES:",
      "✅ Confirme sua participação através do WhatsApp.",
      "👟 Compareça utilizando sapato fechado.",
      "⚠️ ATENÇÃO! Nosso processo seletivo é composto por etapas eliminatórias. Por isso, é importante comparecer preparado(a) e disponível para participar de todas as etapas previstas.",
      "\n*Viana e Moura Construções*",
    ].join("\n\n");
  }
  function conviteHtml(item, tipo = "entrevista") {
    const dig = passoDig.get(item.id) ?? {}, data = dig.data ?? isoLocal(item.r.status?.[`${tipo}_em`]), local = dig.local ?? localDe(item, tipo);
    const zap = String(item.r.cand.telefone ?? "").replace(/\D/g, "").length >= 10;
    return `<div class="bt-docs-dados"><label class="bt-campo"><span>Data e horário ${tipo === "teste" ? "do teste prático" : "da entrevista"}</span><input type="datetime-local" class="select" id="bt-data" max="2099-12-31T23:59" value="${esc(data)}" /></label>
      <label class="bt-campo"><span>Local da obra</span><input class="select" id="bt-local" maxlength="160" placeholder="Canteiro de Obras da Viana e Moura – Cidade/PE" value="${esc(local)}" /></label></div>
      <label class="bt-campo"><span>Mensagem (pode editar)</span><textarea class="select" id="bt-conv" rows="9" data-tipo="${tipo}">${esc(dig.conv ?? mensagemConvite(item, data, local, tipo))}</textarea></label>
      <div class="bt-docs-acoes" style="margin-bottom:10px;">${zap ? `<button type="button" class="btn btn-primary" id="bt-conv-zap">Chamar pelo WhatsApp</button>` : `<span class="footnote">Sem telefone válido para o WhatsApp.</span>`}<button type="button" class="btn" id="bt-conv-copiar">Copiar mensagem</button></div>`;
  }
  function ligarConvite(item) {
    const txt = document.getElementById("bt-conv");
    if (!txt) return;
    const data = document.getElementById("bt-data"), local = document.getElementById("bt-local"), tipo = txt.dataset.tipo;
    const guarda = (o) => passoDig.set(item.id, { ...passoDig.get(item.id), ...o });
    [data, local].forEach((el) => el.addEventListener("input", () => { guarda({ data: data.value, local: local.value }); if (passoDig.get(item.id).conv === undefined) txt.value = mensagemConvite(item, data.value, local.value.trim(), tipo); }));
    txt.addEventListener("input", () => guarda({ conv: txt.value }));
    const pronto = () => {
      const falta = !data.value ? [data, "Informe o dia e o horário completos."] : !local.value.trim() ? [local, "Informe o local da obra."] : null;
      if (!falta) return true;
      falta[0].setCustomValidity(falta[1]); falta[0].reportValidity(); falta[0].setCustomValidity("");
      return false;
    };
    const registrar = (como) => {
      if (tipo === "teste") {
        const e = T.etapaAtual(item.r);
        // CPF nada consta: o convite já marca o teste. Em análise humana, a decisão continua nos botões.
        if (e === "verificacao") { if (T.situacaoCpf(item.r.verificacao).situacao === "ok") return acao(item, "cpf_ok", como); guarda({ data: data.value, local: local.value }); return; }
        const em = new Date(data.value).toISOString(), onde = local.value.trim();
        return salvar(item, (n) => { n.status.teste_em = em; n.status.teste_local = onde; n.status.teste_convite_em = new Date().toISOString(); }, `${como} · teste prático em ${dataHoraBR(em)} · ${onde}`, () => { passoDig.delete(item.id); msg = "✓ Data e local do teste prático salvos."; });
      }
      if (T.etapaAtual(item.r) !== "entrevista") return acao(item, "entrevista", como);
      const em = new Date(data.value).toISOString(), onde = local.value.trim();
      return salvar(item, (n) => { n.status.entrevista_em = em; n.status.entrevista_local = onde; n.status.convite_em = new Date().toISOString(); }, `${como} · entrevista em ${dataHoraBR(em)} · ${onde}`, () => { passoDig.delete(item.id); msg = "✓ Data e local da entrevista salvos."; });
    };
    document.getElementById("bt-conv-zap")?.addEventListener("click", () => {
      if (!pronto()) return;
      const zap = String(item.r.cand.telefone).replace(/\D/g, "");
      window.open(`https://wa.me/${zap.length > 11 ? zap : `55${zap}`}?text=${encodeURIComponent(txt.value)}`, "_blank", "noopener");
      registrar("Convite aberto no WhatsApp");
    });
    document.getElementById("bt-conv-copiar").addEventListener("click", async () => {
      if (!pronto()) return;
      try { await navigator.clipboard.writeText(txt.value); } catch { txt.select(); return; }
      registrar("Convite copiado");
    });
  }
  const conviteTeste = (item) => `<details class="bt-conv-det"${passoDig.get(item.id)?.data !== undefined || (T.etapaAtual(item.r) === "teste" && !item.r.status.teste_em) ? " open" : ""}><summary>${ic("agenda")}${item.r.status.teste_em ? `Teste prático em ${dataHoraBR(item.r.status.teste_em)} · ver ou reenviar convite` : "Marcar data do teste prático e mandar convite no WhatsApp"}</summary>${conviteHtml(item, "teste")}</details>`;
  const botoesEntrevista = (item) => [["aprova_entrevista", cpfEmDia(item.r) ? "✓ Aprovado na entrevista: ir para o teste prático (CPF já verificado)" : "✓ Aprovado na entrevista: ir para a verificação de CPF", "bom"], ["reprova_entrevista", "✕ Reprovado na entrevista (eliminado: não participa mais)", "ruim"]];
  function acoesDe(item) {
    const e = T.etapaAtual(item.r), rs = restricao(item);
    if (rs.tipo === "eliminado" && e !== "contratado") return { bloqueio: rs.texto, botoes: [] };
    if (e === "triagem" || e === "liberado") {
      if (rs.tipo === "bloqueado") return { bloqueio: rs.texto, botoes: [] };
      if (rascunhoEnt.has(item.id) || entAberta.has(item.id) || (e === "triagem" && item.r.entrevista)) return { botoes: botoesEntrevista(item) };
      return { extra: conviteHtml(item), botoes: [["entrevista", "Avançar sem mandar mensagem", "neutro"]] };
    }
    if (e === "verificacao") {
      const sc = T.situacaoCpf(item.r.verificacao);
      if (sc.situacao === "pendente") return { aviso: `O teste prático só pode ser marcado depois da verificação de CPF. Falta: ${sc.falta.join(", ")}.`, botoes: [] };
      if (sc.situacao === "ok") return { extra: conviteTeste(item), botoes: [["cpf_ok", "✓ Verificação concluída (nada consta): marcar teste prático", "bom"]] };
      return { aviso: "Registro encontrado ou consulta inconclusiva: a decisão é da análise humana (RH/gestor). Leia o parecer antes de decidir.", extra: conviteTeste(item),
        botoes: [["libera_cpf", "Análise humana: liberado, marcar teste prático", "bom"], ["reprova_cpf", `Análise humana: reprovado (bloqueia ${T.MESES_BLOQUEIO} meses)`, "ruim"]] };
    }
    if (e === "entrevista") return { extra: `<details class="bt-conv-det"${passoDig.has(item.id) && passoDig.get(item.id).data !== undefined ? " open" : ""}><summary>${ic("agenda")}${item.r.status.entrevista_em ? `Entrevista em ${dataHoraBR(item.r.status.entrevista_em)} · ver ou reenviar convite` : "Marcar data e mandar convite no WhatsApp"}</summary>${conviteHtml(item)}</details>`, botoes: botoesEntrevista(item) };
    if (e === "teste") return { extra: conviteTeste(item), botoes: [["aprova_teste", "✓ Aprovado no teste prático: ir para a documentação", "bom"], ["banco", "Aprovado, sem vaga agora: guardar no Banco de Talentos", "neutro"], ["reprova_teste", "✕ Reprovado no teste prático (sai da seleção)", "ruim"]] };
    if (e === "banco") return { aviso: "Aprovado na seleção e guardado para futuras vagas.", botoes: [["documentacao", "Chamar para a vaga: iniciar documentação (FORM 26)", "primario"]] };
    if (e === "documentacao") {
      const pr = T.progressoDocs(rascunho.get(item.id) ?? item.r.docs);
      if (!exameOk(item)) return { aviso: "Exame admissional pendente: a contratação fica bloqueada até o exame ser marcado como Entregue ou Conferido no checklist (FORM 26).", botoes: [["banco", "Vaga não abriu: voltar para o Banco de Talentos", "neutro"]] };
      return { botoes: [pr.completo ? ["contratado", "✓ Documentação completa: marcar como contratado", "bom"] : ["contratado_pend", `Marcar como contratado mesmo com ${pr.faltam.length} pendência(s)`, "ruim"], ["banco", "Vaga não abriu: voltar para o Banco de Talentos", "neutro"]] };
    }
    if (e === "desistiu") return { botoes: [["reativar", `Retomar o processo (volta para ${T.ETAPAS[item.r.desistencia?.etapa]?.rot ?? "a triagem"})`, "primario"]] };
    if (e === "bloqueado") return { bloqueio: `Reprovado ${item.r.status.motivo_bloqueio === "cpf" ? "na verificação de CPF" : "na entrevista"}: bloqueado até ${dataBR(item.r.status.bloqueado_ate)}.`, botoes: [] };
    return { botoes: [] };
  }

  // ---------- verificação de CPF (pedido de 04/12) ----------
  function verificacaoHtml(item, ac) {
    const v = item.r.verificacao || {}, fontes = v.fontes || {}, sc = T.situacaoCpf(v), e = T.etapaAtual(item.r);
    const aberta = e === "verificacao";
    return `<section class="bt-cpf"><details class="bt-cpf-det"${aberta ? " open" : ""}>
      <summary><h4>Verificação de CPF</h4><span class="bt-cpf-sit bt-cpf-${sc.situacao}">${sc.situacao === "ok" ? "Nada consta" : sc.situacao === "analise" ? (v.decisao ? `Análise: ${v.decisao === "liberado" ? "liberado" : "reprovado"}` : "Análise humana") : "Pendente"}</span></summary>
      <form id="bt-cpf-form" autocomplete="off">
        <div class="bt-docs-dados">
          <label class="bt-campo"><span>CPF do candidato</span><input class="select" name="cpf" inputmode="numeric" maxlength="14" placeholder="000.000.000-00" value="${esc(T.formatarCpf(v.cpf || item.r.cand.cpf || ""))}" /><small class="bt-cpf-val" id="bt-cpf-val"></small></label>
          <label class="bt-campo bt-cpf-aut"><span>Autorização</span><span class="bt-check"><input type="checkbox" name="autorizado"${v.autorizado ? " checked" : ""} /> O candidato autorizou a consulta</span></label>
        </div>
        <div class="bt-docs-grupo">Fontes oficiais <small>(consulte no site do órgão e registre o resultado · * obrigatória)</small></div>
        ${T.FONTES_CPF.map((f) => { const fo = fontes[f.id] || {}; return `<div class="bt-fonte bt-fonte-${fo.res || "nao"}">
          <div class="bt-doc-txt"><b>${esc(f.rot)}${f.obrig ? ` <span class="bt-obrig">*</span>` : ""}</b><small>${esc(f.dica)} <a href="${f.url}" target="_blank" rel="noopener noreferrer">abrir site ↗</a></small></div>
          <div class="bt-fonte-campos">
            <select class="select" name="res_${f.id}">${Object.entries(T.RESULTADOS_CPF).map(([k, r]) => `<option value="${k}"${(fo.res || "") === k ? " selected" : ""}>${r.rot}</option>`).join("")}</select>
            <input type="date" class="select" name="em_${f.id}" value="${esc(fo.em || "")}" title="Data da consulta" />
            <input class="select" name="obs_${f.id}" placeholder="O que foi encontrado (nº do processo, situação…)" value="${esc(fo.obs || "")}" />
          </div></div>`; }).join("")}
        <div class="bt-parecer"><b>Parecer</b><p id="bt-parecer">${esc(sc.parecer || "Preencha o CPF e registre as consultas.")}</p></div>
        <div class="bt-docs-acoes"><button type="submit" class="btn btn-primary">Salvar verificação</button><span class="footnote">Registro encontrado não reprova sozinho: vai para análise humana.</span></div>
        ${botoesHtml(ac)}
      </form>
    </details></section>`;
  }
  const lerVerificacao = (form, antes = {}) => {
    const fd = new FormData(form), fontes = {};
    T.FONTES_CPF.forEach((f) => { const res = fd.get(`res_${f.id}`) || ""; if (res || fd.get(`obs_${f.id}`)) fontes[f.id] = { res, em: fd.get(`em_${f.id}`) || (res ? hojeIso() : ""), obs: String(fd.get(`obs_${f.id}`) || "").trim() }; });
    return { ...antes, cpf: String(fd.get("cpf") || "").replace(/\D/g, ""), autorizado: fd.get("autorizado") === "on", fontes };
  };
  function ligarVerificacao(item) {
    const form = document.getElementById("bt-cpf-form");
    if (!form) return;
    const atualiza = () => {
      const v = lerVerificacao(form, item.r.verificacao), val = document.getElementById("bt-cpf-val");
      val.textContent = !v.cpf ? "" : T.cpfValido(v.cpf) ? "✓ CPF válido" : "✕ CPF inválido (confira os dígitos)";
      val.className = `bt-cpf-val ${T.cpfValido(v.cpf) ? "ok" : "ruim"}`;
      document.getElementById("bt-parecer").textContent = T.situacaoCpf(v).parecer || "Preencha o CPF e registre as consultas.";
    };
    form.addEventListener("input", atualiza); form.addEventListener("change", atualiza); atualiza();
    form.cpf.addEventListener("blur", () => { form.cpf.value = T.formatarCpf(form.cpf.value); });
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const v = lerVerificacao(form, item.r.verificacao), sc = T.situacaoCpf(v);
      v.parecer = sc.parecer; v.atualizado_em = new Date().toISOString(); v.por = session.nome;
      if (sc.situacao !== "analise") { delete v.decisao; delete v.decisao_por; }
      salvar(item, (n) => { n.verificacao = v; if (T.cpfValido(v.cpf)) n.cand.cpf = T.formatarCpf(v.cpf); }, `Verificação de CPF: ${sc.situacao === "ok" ? "nada consta" : sc.situacao === "analise" ? "encaminhada para análise humana" : "pendente"}`);
    });
  }

  // ---------- intermunicipal (pedido de 04/12) ----------
  // valor mensal da passagem (pedido de 09/12); registros antigos guardavam o valor por dia
  const passagemMes = (d) => (d?.valor === "" || d?.valor == null ? "" : d.mensal ? Number(d.valor) : Math.round(Number(d.valor) * 22 * 100) / 100);
  function deslocamentoHtml(item) {
    const d = item.r.deslocamento || {}, vm = passagemMes(d);
    return `<section><h4>Deslocamento intermunicipal</h4>
      <form id="bt-desl-form" class="bt-desl">
        <label class="bt-check"><input type="checkbox" name="outra_cidade"${d.outra_cidade ? " checked" : ""} /> Mora em outra cidade</label>
        <label class="bt-campo"><span>Cidade de origem</span><input class="select" name="cidade" maxlength="60" value="${esc(d.cidade || "")}" placeholder="Ex.: Bezerros" /></label>
        <label class="bt-campo"><span>Valor da passagem (R$, ida e volta por mês)</span><input class="select" name="valor" inputmode="decimal" value="${esc(vm === "" ? "" : String(vm).replace(".", ","))}" placeholder="0,00" /></label>
        <button type="submit" class="btn">Salvar</button>
        ${d.outra_cidade && vm && !d.mensal ? `<small class="footnote">Valor convertido do antigo valor por dia (× 22 dias úteis). Confira e salve.</small>` : ""}
      </form></section>`;
  }
  function ligarDeslocamento(item) {
    const f = document.getElementById("bt-desl-form");
    f?.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const valor = String(f.valor.value).replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, "");
      const d = { outra_cidade: f.outra_cidade.checked, cidade: f.cidade.value.trim(), valor: valor === "" ? "" : Number(valor), mensal: true };
      salvar(item, (n) => { n.deslocamento = d; }, d.outra_cidade ? `Intermunicipal: ${d.cidade || "outra cidade"}${d.valor !== "" ? ` · passagem ${dinheiro(d.valor)}/mês` : ""}` : "Deslocamento: mora na cidade");
    });
  }

  // ---------- desistência (pedido de 04/12) ----------
  function desistenciaHtml(item) {
    const e = T.etapaAtual(item.r);
    if (!ATIVAS.includes(e)) return "";
    return `<details class="bt-desist"><summary>Registrar desistência do candidato</summary>
      <form id="bt-desist-form">
        <div class="bt-docs-dados">
          <label class="bt-campo"><span>Data da desistência</span><input type="date" class="select" name="em" value="${hojeIso()}" required /></label>
          <label class="bt-campo"><span>Etapa em que ocorreu</span><select class="select" name="etapa">${ATIVAS.filter((k) => k !== "liberado").map((k) => `<option value="${k}"${k === (e === "liberado" ? "triagem" : e) ? " selected" : ""}>${esc(T.ETAPAS[k].rot)}</option>`).join("")}</select></label>
        </div>
        <label class="bt-campo"><span>Motivo</span><select class="select" name="motivo" required><option value="">Escolha…</option>${T.MOTIVOS_DESISTENCIA.map((m) => `<option>${esc(m)}</option>`).join("")}</select></label>
        <label class="bt-campo"><span>Observações</span><textarea class="select" name="obs" rows="2"></textarea></label>
        <button type="submit" class="bt-acao bt-ruim">Confirmar desistência</button>
      </form></details>`;
  }
  function ligarDesistencia(item) {
    const f = document.getElementById("bt-desist-form");
    f?.addEventListener("submit", (ev) => {
      ev.preventDefault();
      if (!f.motivo.value) { f.motivo.focus(); return; }
      const d = { em: f.em.value || hojeIso(), etapa: f.etapa.value, motivo: f.motivo.value, obs: f.obs.value.trim(), registrado_em: new Date().toISOString(), por: session.nome };
      salvar(item, (n) => {
        n.status ??= { etapa: "triagem", historico: [] };
        n.desistencia = d; n.status.etapa = "desistiu";
        n.status.historico.push({ em: new Date().toISOString(), etapa: "desistiu", por: session.nome, obs: [`Desistiu na etapa ${T.ETAPAS[d.etapa]?.rot ?? d.etapa}`, d.motivo, d.obs].filter(Boolean).join(" · ") });
      });
    });
  }

  // ---------- roteiro de entrevista e competências (pedido de 08/12) ----------
  // O que está sendo digitado fica em rascunhoEnt e, CIFRADO, na sessão da aba:
  // volta se a página recarregar ou se o login cair no meio da entrevista.
  function guardarRascunho(item, ent) {
    rascunhoEnt.set(item.id, ent);
    clearTimeout(tRasc);
    tRasc = setTimeout(async () => {
      const env = await T.cifrar(ent, acesso.pub);
      if (rascunhoEnt.get(item.id) === ent) sessionStorage.setItem(RASC + item.id, JSON.stringify(env));
    }, 600);
  }
  function limparRascunho(item) { rascunhoEnt.delete(item.id); sessionStorage.removeItem(RASC + item.id); }
  async function recuperarRascunhos() {
    for (const k of Object.keys(sessionStorage).filter((x) => x.startsWith(RASC))) {
      const id = k.slice(RASC.length);
      if (rascunhoEnt.has(id)) continue;
      try { rascunhoEnt.set(id, await T.decifrar(JSON.parse(sessionStorage.getItem(k)), acesso.priv)); } catch { sessionStorage.removeItem(k); }
    }
  }
  const entDe = (item) => rascunhoEnt.get(item.id) ?? item.r.entrevista ?? {};
  const contEnt = (ent) => `${E.resumo(ent).respondidas}/${E.PERGUNTAS.length} respostas${ent.resultado ? ` · ${ent.resultado}` : ""}`;
  const aspas = (l) => l.slice(0, 6).map((w) => `"${esc(w)}"`).join(", ");
  const competenciasHtml = (ent) => E.analisar(ent.respostas).map((c) => `<div class="bt-comp bt-comp-${c.sinal}">
      <div class="bt-comp-cab"><b>${esc(c.rot)}</b><small>${esc(c.origem)}</small><span>${esc(E.SINAIS[c.sinal])}</span></div>
      <p>${esc(c.obs)}</p>
      ${c.bons.length ? `<small>Favorável nas respostas: ${aspas(c.bons)}</small>` : ""}
      ${c.pontos.length ? `<small>Atenção: ${aspas(c.pontos)}</small>` : ""}
      ${c.sinal !== "bom" ? `<small><b>Pergunte:</b> ${esc(c.aprofundar)}</small>` : ""}
      <div class="bt-notas" role="group" aria-label="Nota de ${esc(c.rot)}">${Object.entries(E.NOTAS).map(([n, rot]) => `<button type="button" data-comp="${c.id}" data-nota="${n}" aria-pressed="${String(ent.notas?.[c.id] ?? "") === n}">${n} · ${rot}</button>`).join("")}</div>
    </div>`).join("");
  const entrevistando = (item) => T.etapaAtual(item.r) === "entrevista" || rascunhoEnt.has(item.id) || entAberta.has(item.id);
  const botoesHtml = (ac) => (ac?.botoes.length ? `<div class="bt-botoes bt-botoes-fim">${ac.botoes.map(([k, rot, tom]) => `<button type="button" class="bt-acao bt-${tom}" data-acao="${k}">${esc(rot)}</button>`).join("")}</div>` : "");
  // aba Entrevista: o roteiro, aberto quando a entrevista está em andamento
  function entrevistaHtml(item, ac) {
    const topo = entrevistando(item);
    if (!topo && !item.r.entrevista) return etapaVista(item) === "eliminado" ? "" : `<button type="button" class="btn" id="bt-ent-fazer">${ic("conversa")}Fazer entrevista (FORM 124)</button>`;
    const ent = entDe(item);
    return `<section class="bt-ent"><details class="bt-cpf-det"${topo ? " open" : ""}>
      <summary><h4>Roteiro de entrevista · FORM 124</h4><span class="bt-docs-resumo" id="bt-ent-cont">${esc(contEnt(ent))}</span></summary>
      <form id="bt-ent-form" autocomplete="off">
        <p class="footnote" style="margin:0 0 10px;">Mesmas perguntas e mesma ordem do FORM 124. Nenhum campo é obrigatório: preencha o que precisar e salve.</p>
        <div class="bt-ent-arq"><label class="btn"><input type="file" id="bt-ent-arq" accept=".xlsx,.xlsm,.docx,.pdf,.txt,image/*" hidden />${ic("arquivo")}Subir FORM 124 preenchido</label><span class="footnote" id="bt-ent-arq-msg" role="status">Excel, Word, PDF ou foto/escaneado do formulário em papel: as respostas entram nos campos. Letra de mão pode sair com erros: confira.</span></div>
        <div class="bt-docs-dados">
          <label class="bt-campo"><span>Data de nascimento (para consulta)</span><input type="date" class="select" name="nascimento" max="2099-12-31" value="${esc(ent.nascimento ?? item.r.cand.nascimento ?? "")}" /></label>
          <label class="bt-campo"><span>CPF (para consulta)</span><input class="select" name="cpf" inputmode="numeric" maxlength="14" placeholder="000.000.000-00" value="${esc(item.r.verificacao?.cpf ? T.formatarCpf(item.r.verificacao.cpf) : ent.cpf ?? T.formatarCpf(item.r.cand.cpf || ""))}"${item.r.verificacao?.cpf ? ` readonly title="Já informado na verificação de CPF"` : ""} /></label>
          <label class="bt-campo"><span>Telefone</span><input type="tel" class="select" name="telefone" maxlength="20" value="${esc(ent.telefone ?? item.r.cand.telefone ?? "")}" /></label>
        </div>
        ${E.ROTEIRO.map((g) => `<div class="bt-docs-grupo">${esc(g.grupo)}</div>${g.itens.map(([id, rot, dica]) => `<label class="bt-campo bt-perg"><span>${esc(rot)}${dica ? `<small>${esc(dica)}</small>` : ""}</span><textarea class="select" name="p_${id}" rows="2" maxlength="1500">${esc(ent.respostas?.[id] ?? "")}</textarea></label>`).join("")}`).join("")}
        <label class="bt-campo bt-perg"><span>Outras observações sobre o candidato</span><textarea class="select" name="obs" rows="3" maxlength="3000">${esc(ent.obs ?? "")}</textarea></label>
        <div class="bt-docs-grupo">Análise de competências (AC) <small>· cultura Viana &amp; Moura</small></div>
        <p class="footnote" style="margin:0 0 8px;">O sistema procura indícios nas respostas e sugere o que aprofundar. A nota é sua. Família, bebida e saúde não entram na análise.</p>
        <div id="bt-comps">${competenciasHtml(ent)}</div>
        <div class="bt-parecer"><b>Parecer de competências</b><p id="bt-ent-parecer">${esc(E.resumo(ent).texto)}</p></div>
        <label class="bt-campo" style="margin-top:10px;"><span>Resultado final</span><select class="select" name="resultado"><option value="">Escolha…</option>${E.RESULTADOS.map((x) => `<option${ent.resultado === x ? " selected" : ""}>${x}</option>`).join("")}</select></label>
        ${ac && ["entrevista", "triagem", "liberado"].includes(T.etapaAtual(item.r)) ? botoesHtml(ac) : ""}
        <div class="bt-docs-acoes bt-ent-salvar"><button type="submit" class="btn btn-primary">Salvar entrevista</button><span class="bt-docs-aviso" id="bt-ent-aviso"${rascunhoEnt.has(item.id) ? "" : " hidden"}>• alterações não salvas</span></div>
      </form></details></section>`;
  }
  function ligarEntrevista(item) {
    const form = document.getElementById("bt-ent-form");
    if (!form) return;
    const comps = document.getElementById("bt-comps");
    const mudou = (notas = entDe(item).notas) => {
      const ent = { ...entDe(item), nascimento: form.nascimento.value, cpf: form.cpf.value.trim(), telefone: form.telefone.value.trim(), obs: form.obs.value, resultado: form.resultado.value, notas: { ...notas },
        respostas: Object.fromEntries(E.PERGUNTAS.map((p) => [p.id, form[`p_${p.id}`].value]).filter(([, v]) => v.trim())) };
      guardarRascunho(item, ent);
      comps.innerHTML = competenciasHtml(ent);
      document.getElementById("bt-ent-parecer").textContent = E.resumo(ent).texto;
      document.getElementById("bt-ent-cont").textContent = contEnt(ent);
      document.getElementById("bt-ent-aviso").hidden = false;
      return ent;
    };
    form.addEventListener("input", (ev) => { if (ev.target.type !== "file") mudou(); });
    document.getElementById("bt-ent-arq").addEventListener("change", async (ev) => {
      const file = ev.target.files[0], aviso = document.getElementById("bt-ent-arq-msg");
      if (!file) return;
      aviso.textContent = "Lendo…";
      try {
        // foto ou PDF escaneado (pedido de 15/12): lê o texto da imagem (OCR) e procura as perguntas nele
        let porFoto = false;
        const ocr = async (f) => {
          porFoto = true;
          aviso.textContent = "Lendo a foto do formulário… (a 1ª vez demora ~30 s)";
          if (!window.Tesseract) await new Promise((ok, erro) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js"; s.onload = ok; s.onerror = erro; document.head.append(s); });
          const w = await window.Tesseract.createWorker("por"), textos = [];
          try {
            if (f.type.startsWith("image/")) textos.push((await w.recognize(f)).data.text);
            else {
              const doc = await (await T.pdfjs()).getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
              for (let i = 1; i <= Math.min(doc.numPages, 10); i++) {
                aviso.textContent = `Lendo a página ${i} de ${Math.min(doc.numPages, 10)}…`;
                const pg = await doc.getPage(i), v0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: 2000 / Math.max(v0.width, v0.height) });
                const c = Object.assign(document.createElement("canvas"), { width: Math.round(vp.width), height: Math.round(vp.height) });
                const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
                await pg.render({ canvasContext: g, viewport: vp }).promise;
                textos.push((await w.recognize(c)).data.text);
              }
            }
          } finally { await w.terminate(); }
          return textos.join("\n");
        };
        const arq = file.type.startsWith("image/") ? new File([await ocr(file)], "form124.txt", { type: "text/plain" }) : file;
        const lido = await E.lerFormulario(arq, async (f) => { const t = (await T.lerArquivo(f)).texto; return t.replace(/\s/g, "").length > 200 ? t : ocr(f); });
        if (!form.isConnected) return;
        let postas = 0, mantidas = 0;
        // não apaga o que já foi digitado
        const por = (el, v) => { if (!v || el.readOnly) return; if (el.value.trim()) { if (el.value.trim() !== v) mantidas++; return; } el.value = v; postas++; };
        Object.entries(lido.respostas).forEach(([k, v]) => por(form[`p_${k}`], v));
        por(form.nascimento, lido.nascimento); por(form.cpf, T.cpfValido(lido.cpf) ? T.formatarCpf(lido.cpf) : ""); por(form.telefone, lido.telefone);
        if (postas) mudou();
        aviso.textContent = postas ? `✓ ${postas} campo(s) preenchido(s)${mantidas ? `; ${mantidas} já tinha(m) texto e ficou como estava` : ""}.${porFoto ? " Lido da foto: confira cada resposta (letra de mão pode sair com erros)." : ""} Confira e salve.` : mantidas ? "Os campos já tinham texto, não mudei nada." : "O formulário está sem respostas.";
      } catch (e) { aviso.textContent = `⚠ ${e.message}`; }
      ev.target.value = "";
    });
    comps.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-nota]");
      if (!b) return;
      const notas = { ...entDe(item).notas };
      if (String(notas[b.dataset.comp] ?? "") === b.dataset.nota) delete notas[b.dataset.comp]; else notas[b.dataset.comp] = Number(b.dataset.nota);
      mudou(notas);
    });
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const ent = mudou();
      salvar(item, (n) => porEntrevista(n, ent), `Entrevista registrada: ${contEnt(ent)}`, () => { limparRascunho(item); entAberta.delete(item.id); msg = `✓ Entrevista de ${esc(item.r.cand.nome)} salva.${["triagem", "entrevista"].includes(T.etapaAtual(item.r)) ? " Para passar de fase, clique em <b>Aprovado na entrevista</b>." : ""}`; });
    });
  }
  function porEntrevista(n, ent) {
    n.entrevista = { ...ent, parecer: E.resumo(ent).texto, atualizado_em: new Date().toISOString(), por: session.nome };
    if (ent.nascimento) n.cand.nascimento = ent.nascimento;
    if (T.cpfValido(ent.cpf) && !n.verificacao?.cpf) n.cand.cpf = T.formatarCpf(ent.cpf);
    if (String(ent.telefone ?? "").replace(/\D/g, "").length >= 10) n.cand.telefone = ent.telefone;
  }

  // ---------- pedido de documentos depois do teste prático (pedido de 08/12) ----------
  // Cada candidato tem um link próprio (documentos.html, api/_documentos.js), que
  // vale 30 dias. A chave do link fica cifrada na ficha; o servidor só guarda o hash.
  const DIAS_LINK = 30;
  const linkDe = (item) => { const l = item.r.docs_link; return l && new Date(l.expira) > new Date() ? `${location.origin}/documentos.html#c=${item.id}&k=${l.chave}` : ""; };
  // pedido de 15/12: todos os documentos, com * nos obrigatórios, e o prazo (2 dias úteis)
  function mensagemDocs(item, link) {
    const d = docsDe(item), p0 = prazoDocs(item.r, d), pz = p0 && !p0.vencido ? p0 : { limite: T.somaDiasUteis(new Date(), T.PRAZO_DOCS_UTEIS) }; // prazo vencido: a mensagem nova dá outro prazo
    const lista = T.DOCS_CANDIDATO.filter((x) => x.id !== "curriculo" && !["entregue", "conferido", "na"].includes(d.itens?.[x.id]));
    return [
      `Olá, ${item.r.cand.nome.split(" ")[0]}! Aqui é da Viana & Moura. Parabéns pela aprovação no teste prático!`,
      `Para seguir com a sua admissão, precisamos destes documentos (os marcados com * são obrigatórios):\n${lista.map((x) => `• ${x.rot}${x.obrig ? " *" : ""}${x.cond ? ` (${x.cond.replace(/\.$/, "").replace(/^./, (l) => l.toLowerCase())})` : ""}`).join("\n")}`,
      "Precisamos também do nome, telefone e parentesco de um contato de emergência. *",
      link ? `Envie tudo por este link, que é só seu (não repasse): ${link}\nNo mesmo link você preenche os seus dados para a ficha de cadastro.` : "Envie as fotos ou os PDFs por esta conversa.",
      `⏰ Prazo para envio: *${pz.limite.toLocaleDateString("pt-BR")}* (${T.PRAZO_DOCS_UTEIS} dias úteis).`,
    ].join("\n\n");
  }
  function pedidoDocsHtml(item) {
    const p = item.r.docs_pedido, link = linkDe(item), zap = String(item.r.cand.telefone).replace(/\D/g, "").length >= 10;
    const pedir = ["aprovado", "documentacao"].includes(etapaVista(item));
    if (!pedir && !item.r.docs_link) return "";
    return `<section class="bt-pedido">${pedir ? `<h4>Solicitar documentos obrigatórios</h4>
      ${p ? `<p class="bt-docs-ok">✓ Solicitado em ${dataHoraBR(p.em)}${p.por ? ` por ${esc(p.por)}` : ""}.</p>` : `<p class="bt-aviso">Aprovado no teste prático: falta pedir os documentos ao candidato.</p>`}
      ${link ? `<label class="bt-campo"><span>Link deste candidato para enviar os documentos (vale até ${dataBR(item.r.docs_link.expira)})</span><input class="select" id="bt-pd-link" value="${esc(link)}" readonly /></label>`
        : `<p class="bt-aviso" id="bt-pd-lembrete">⚠ ${item.r.docs_link ? "O link venceu. Gere outro" : "Lembre do link: gere o link"} antes de mandar a mensagem.</p><button type="button" class="btn btn-primary" id="bt-pd-gerar" style="margin-bottom:10px;">${ic("link")}Gerar link para envio dos documentos</button>`}
      <label class="bt-campo"><span>Mensagem (pode editar)</span><textarea class="select" id="bt-pd-msg" rows="9">${esc(mensagemDocs(item, link))}</textarea></label>
      <div class="bt-docs-acoes">${zap ? `<button type="button" class="btn${link ? " btn-primary" : ""}" id="bt-pd-zap">Abrir no WhatsApp</button>` : ""}<button type="button" class="btn" id="bt-pd-qr">${ic("qr")}QR code</button><button type="button" class="btn" id="bt-pd-copiar">Copiar mensagem</button></div>
      <p class="footnote" style="margin:6px 0 0;">Ao abrir no WhatsApp ou copiar, o pedido fica registrado na ficha. Quem envia é você.</p>` : ""}
      ${item.r.docs_link ? `<div class="bt-docs-grupo">Documentos recebidos pelo link <button type="button" class="bt-atalho" id="bt-rec-atualizar">${ic("atualizar")}Atualizar</button></div><div id="bt-recebidos">${recebidos.has(item.id) ? listaRecebidosHtml(recebidos.get(item.id)) : `<p class="footnote">Verificando…</p>`}</div>` : ""}</section>`;
  }
  async function gerarLink(item, pedido = false) {
    const hex = (u) => [...u].map((x) => x.toString(16).padStart(2, "0")).join("");
    const ch = crypto.getRandomValues(new Uint8Array(32)), expira = new Date(Date.now() + DIAS_LINK * 864e5).toISOString();
    await T.api(null, { acao: "link_docs", id: item.id, token: acesso.token, expira, nome: await T.cifrarNome(item.r.cand.nome, hex(ch)), hash: hex(new Uint8Array(await crypto.subtle.digest("SHA-256", ch))) });
    if (!recebidos.has(item.id)) recebidos.set(item.id, []);
    await salvar(item, (n) => { n.docs_link = { chave: hex(ch), expira }; if (pedido) { n.docs_pedido ??= { em: new Date().toISOString(), por: session.nome }; prazoPadrao(n); } }, `Link para envio de documentos gerado${pedido ? " (QR code)" : ""}`);
  }
  // QR code do link do candidato (pedido de 08/12): ele aponta a câmera na hora, ou
  // o RH manda a imagem. É um por pessoa; um QR geral não diria de quem é o documento.
  async function mostrarQrDocs(item) {
    const voltar = aberto, modal = () => document.getElementById("bt-modal");
    aberto = null;
    const fechar = () => { modal().innerHTML = ""; if (voltar) abrirFicha(voltar); else render(); };
    const caixa = (html) => {
      modal().innerHTML = `<div class="bt-fundo" id="bt-fundo"></div><div class="bt-qr-box" role="dialog" aria-label="QR code do candidato"><button type="button" class="bt-fechar" id="bt-qr-fechar" aria-label="Fechar">✕</button>${html}</div>`;
      document.getElementById("bt-fundo").onclick = document.getElementById("bt-qr-fechar").onclick = fechar;
    };
    caixa(`<p class="footnote">Gerando…</p>`);
    try {
      if (!window.qrcode) await new Promise((ok, erro) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js"; s.onload = ok; s.onerror = erro; document.head.append(s); });
      if (!linkDe(item)) await gerarLink(item, true);
      else if (!item.r.docs_pedido) await salvar(item, (n) => { n.docs_pedido = { em: new Date().toISOString(), por: session.nome }; prazoPadrao(n); }, "Documentos obrigatórios solicitados por QR code");
      const link = linkDe(item);
      if (!link) throw new Error("a ficha não foi salva. Atualize a tela e tente de novo.");
      const qr = window.qrcode(0, "M"); qr.addData(link); qr.make();
      const W = 720, H = 960, cv = Object.assign(document.createElement("canvas"), { width: W, height: H }), g = cv.getContext("2d");
      const n = qr.getModuleCount(), m = Math.floor(540 / n), x0 = Math.round((W - m * n) / 2), y0 = 240;
      g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.fillStyle = "#7E2C2F"; g.fillRect(0, 0, W, 130);
      g.textAlign = "center"; g.fillStyle = "#FFF7EC"; textoCabe(g, "Envie seus documentos", W / 2, 82, W - 80, 48, "700", "Arial, sans-serif");
      g.fillStyle = "#2B1414"; textoCabe(g, item.r.cand.nome, W / 2, 195, W - 80, 38, "700", "Arial, sans-serif");
      for (let l = 0; l < n; l++) for (let c = 0; c < n; c++) if (qr.isDark(l, c)) g.fillRect(x0 + c * m, y0 + l * m, m, m);
      textoCabe(g, "Aponte a câmera do celular", W / 2, 845, W - 80, 32, "700", "Arial, sans-serif");
      textoCabe(g, `Este código é só seu. Vale até ${dataBR(item.r.docs_link.expira)}.`, W / 2, 890, W - 80, 25, "400", "Arial, sans-serif");
      textoCabe(g, "Viana & Moura Construções", W / 2, 928, W - 80, 22, "400", "Arial, sans-serif");
      const png = cv.toDataURL("image/png");
      caixa(`<div class="card-title">QR code de ${esc(item.r.cand.nome)}</div>
        <p class="footnote">Mostre para o candidato apontar a câmera, ou baixe e mande a imagem no WhatsApp. O que ele enviar cai na ficha dele.</p>
        <img src="${png}" alt="QR code para ${esc(item.r.cand.nome)} enviar os documentos" class="bt-qr-img" />
        <div class="bt-qr-botoes"><a class="btn btn-primary" href="${png}" download="qrcode-documentos-${esc(T.semAcento(item.r.cand.nome).replace(/[^a-z0-9]+/g, "-"))}.png">${ic("baixar")}Baixar QR code</a><button type="button" class="btn" id="bt-qd-copiar">Copiar link</button></div>`);
      document.getElementById("bt-qd-copiar").onclick = async (e) => { try { await navigator.clipboard.writeText(link); e.target.textContent = "Copiado ✓"; } catch { e.target.textContent = "Não consegui copiar"; } };
    } catch (e) { caixa(`<p>Não consegui gerar o QR code: ${esc(e?.message || "sem internet. Tente de novo.")}</p>`); }
  }
  // botão fixo da tela Envio de Documentos: escolhe de quem é o QR code
  function escolherQr(gente, antes) {
    const modal = document.getElementById("bt-modal");
    const lista = (l, attr) => l.map((x) => `<button type="button" class="btn bt-esc" ${attr}="${x.id}"><b>${esc(x.r.cand.nome)}</b><small>${esc(T.ETAPAS[etapaVista(x)].rot)}</small></button>`).join("");
    modal.innerHTML = `<div class="bt-fundo" id="bt-fundo"></div><div class="bt-qr-box" role="dialog" aria-label="Escolher candidato"><button type="button" class="bt-fechar" id="bt-qr-fechar" aria-label="Fechar">✕</button>
      <div class="card-title">QR code de qual candidato?</div>
      ${gente.length ? lista(gente, "data-esc") : `<p class="footnote" style="margin:0;">Ninguém foi aprovado no teste prático nesta obra ainda. O QR code libera assim que você aprovar.</p>`}
      ${antes.length ? `<p class="footnote" style="margin:6px 0 0;"><b>Ainda em etapas anteriores.</b> Clique para abrir a ficha e avançar:</p>${lista(antes, "data-ficha")}` : ""}</div>`;
    document.getElementById("bt-fundo").onclick = document.getElementById("bt-qr-fechar").onclick = () => { modal.innerHTML = ""; };
    modal.querySelectorAll("[data-esc]").forEach((b) => { b.onclick = () => mostrarQrDocs(itens.find((x) => x.id === b.dataset.esc)); });
    modal.querySelectorAll("[data-ficha]").forEach((b) => { b.onclick = () => abrirFicha(b.dataset.ficha); });
  }
  function ligarPedidoDocs(item) {
    if (item.r.docs_link && document.getElementById("bt-recebidos")) {
      mostrarRecebidos(item);
      document.getElementById("bt-rec-atualizar").onclick = () => { recebidos.delete(item.id); mostrarRecebidos(item); };
    }
    const txt = document.getElementById("bt-pd-msg");
    if (!txt) return;
    document.getElementById("bt-pd-link")?.addEventListener("focus", (e) => e.target.select());
    document.getElementById("bt-pd-gerar")?.addEventListener("click", async (ev) => {
      const b = ev.target; b.disabled = true; b.textContent = "Gerando…";
      try { await gerarLink(item); } catch (e) { b.disabled = false; b.textContent = `Não gerei o link: ${e.message} Tentar de novo`; }
    });
    document.getElementById("bt-pd-qr").addEventListener("click", () => mostrarQrDocs(item));
    const registrar = () => salvar(item, (n) => { n.docs_pedido = { em: new Date().toISOString(), por: session.nome }; prazoPadrao(n); }, `Documentos obrigatórios solicitados${linkDe(item) ? " com o link de envio" : ""}`);
    document.getElementById("bt-pd-zap")?.addEventListener("click", () => {
      const zap = String(item.r.cand.telefone).replace(/\D/g, "");
      window.open(`https://wa.me/${zap.length > 11 ? zap : `55${zap}`}?text=${encodeURIComponent(txt.value)}`, "_blank", "noopener");
      registrar();
    });
    document.getElementById("bt-pd-copiar").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(txt.value); } catch { txt.select(); return; }
      registrar();
    });
  }
  // ---------- tela Envio de Documentos (pedido de 08/12) ----------
  // Quem passou no teste prático: link gerado, pedido feito e o que já chegou.
  function telaDocumentos() {
    const ordem = { documentacao: 0, aprovado: 1, contratado: 2 };
    const gente = daUgb().filter((x) => ["aprovado", "documentacao"].includes(etapaVista(x)) || (etapaVista(x) === "contratado" && !T.progressoDocs(x.r.docs).completo))
      .sort((a, b) => ordem[etapaVista(a)] - ordem[etapaVista(b)] || a.r.cand.nome.localeCompare(b.r.cand.nome, "pt-BR"));
    const antes = daUgb().filter((x) => ["teste", "verificacao", "entrevista", "triagem", "liberado"].includes(etapaVista(x)));
    const kpi = (id, rot, n, sub) => `<div><span>${rot}</span><b id="${id}">${n}</b><small>${sub}</small></div>`;
    content.innerHTML = `
      ${msg ? `<div class="card bt-msg">${msg}</div>` : ""}
      <div class="card">
        <div class="section-head" style="margin-bottom:8px;"><h2>Documentos de admissão · ${UGB}</h2><span class="chip chip-neutral">${gente.length} candidato(s)</span></div>
        <div class="bt-kpis">${kpi("bt-k1", "Falta pedir", gente.filter((x) => !x.r.docs_pedido).length, "aprovados sem pedido")}${kpi("bt-k2", "Aguardando", "…", "pedido feito, nada chegou")}${kpi("bt-k3", "Para conferir", "…", "entregues, falta o RH olhar")}${kpi("bt-k4", "Completos", gente.filter((x) => T.progressoDocs(x.r.docs).completo).length, "todos os obrigatórios")}</div>
        <p class="footnote" style="margin:12px 0;">Cada link é de um candidato só: o que chega por ele cai sozinho na linha e na ficha dessa pessoa. Clique em <b>Gerar QR code</b> para ele enviar na hora, ou no nome para mandar o link no WhatsApp e abrir os documentos.</p>
        <div class="bt-docs-acoes"><button type="button" class="btn btn-primary" id="bt-ed-qr">${ic("qr")}Gerar QR code para o candidato</button><a class="btn" href="documentos.html#previa" target="_blank" rel="noopener">${ic("olho")}Testar a página do candidato (não grava)</a><button type="button" class="btn" id="bt-ed-form">${ic("imprimir")}Imprimir FORM 26 em branco</button><button type="button" class="btn" id="bt-ed-atualizar">${ic("atualizar")}Atualizar</button></div>
      </div>
      <div class="card">${gente.length ? `<div class="table-wrap"><table class="data bt-tab"><thead><tr><th>Candidato</th><th>Pedido</th><th>Recebidos pelo link</th><th>Checklist (FORM 26)</th><th>QR code</th></tr></thead><tbody>
        ${gente.map((x) => { const r = x.r, pr = T.progressoDocs(r.docs), pz = prazoDocs(r), l = r.docs_link; return `<tr class="bt-linha" data-id="${x.id}" tabindex="0">
          <td><div class="bt-nome"><b>${esc(r.cand.nome)}</b><small>${esc(T.rotFuncao(funcaoDe(r)))} · ${esc(T.ETAPAS[etapaVista(x)].rot)}</small></div></td>
          <td>${r.docs_pedido ? `✓ ${dataBR(r.docs_pedido.em)}` : "⚠ Falta pedir"}<small>${!l ? "link ainda não gerado" : linkDe(x) ? `link vale até ${dataBR(l.expira)}` : "link vencido"}</small>${linkDe(x) ? `<a class="bt-pag" href="${esc(linkDe(x))}" target="_blank" rel="noopener">abrir a página dele ↗</a>` : ""}</td>
          <td data-rec="${x.id}">${l ? "Verificando…" : "—"}</td>
          <td>${pr.ok}/${pr.total} obrigatórios<div class="bt-ader"><i style="width:${(pr.ok / pr.total) * 100}%; background:${pr.completo ? "#2E9E5B" : "#B86A00"}"></i></div>${pz ? `<small>prazo ${pz.limite.toLocaleDateString("pt-BR")}${pz.vencido && !pr.completo ? " · VENCIDO" : ""}</small>` : ""}</td>
          <td><button type="button" class="btn btn-primary" data-qr="${x.id}">${ic("qr")}Gerar QR code</button></td></tr>`; }).join("")}</tbody></table></div>`
        : `<p class="footnote" style="padding:12px 0;">Nenhum candidato aprovado no teste prático nesta obra ainda.</p>`}</div>
      ${antes.length ? `<div class="card"><div class="section-head" style="margin-bottom:8px;"><h2>Próximos</h2><span class="chip chip-neutral">${antes.length} em etapas anteriores</span></div>
        <p class="footnote" style="margin:0 0 10px;">Os documentos são pedidos depois da aprovação no teste prático. Quando isso acontecer, o candidato sobe para a lista acima.</p>
        <div class="table-wrap"><table class="data bt-tab"><tbody>${antes.map((x) => `<tr class="bt-linha" data-id="${x.id}" tabindex="0"><td><div class="bt-nome"><b>${esc(x.r.cand.nome)}</b><small>${esc(T.rotFuncao(funcaoDe(x.r)))}</small></div></td><td>${chipEtapa(etapaVista(x), subEtapa(x))}</td></tr>`).join("")}</tbody></table></div></div>` : ""}
      <div id="bt-modal"></div>`;
    msg = "";
    const abre = (id) => { abrirFicha(id); document.querySelector(".bt-pedido")?.scrollIntoView(); };
    content.querySelectorAll("[data-qr]").forEach((b) => b.addEventListener("click", () => mostrarQrDocs(itens.find((x) => x.id === b.dataset.qr))));
    document.getElementById("bt-ed-qr").onclick = () => escolherQr(gente, antes);
    document.getElementById("bt-ed-form").onclick = () => imprimirForm26(null);
    document.getElementById("bt-ed-atualizar").onclick = () => { recebidos.clear(); carregar(); };
    content.querySelectorAll(".bt-linha").forEach((tr) => {
      tr.addEventListener("click", (e) => { if (!e.target.closest("a, button")) abre(tr.dataset.id); });
      tr.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === tr) abre(tr.dataset.id); });
    });
    const nomeDoc = (k) => (k === "emergencia" ? "Contato de emergência" : (T.DOCS_CANDIDATO.find((d) => d.id === k)?.rot ?? k).replace(/ \(.*\)/, ""));
    gente.filter((x) => x.r.docs_link).forEach((x) => {
      const lista = recebidos.get(x.id), n = paraConferir(x).length;
      content.querySelector(`[data-rec="${x.id}"]`).innerHTML = !lista ? "Não consegui verificar" : lista.length ? `<b>${lista.length} arquivo(s)</b><small>${esc([...new Set(lista.map((a) => nomeDoc(a.doc)))].join(", "))}</small><small>${n ? `✓ no checklist · ${n} para conferir` : "✓ no checklist"}</small>` : "Nada ainda";
    });
    document.getElementById("bt-k2").textContent = gente.filter((x) => x.r.docs_pedido && !recebidos.get(x.id)?.length && !T.progressoDocs(x.r.docs).completo).length;
    document.getElementById("bt-k3").textContent = gente.filter((x) => paraConferir(x).length).length;
    if (aberto) abrirFicha(aberto);
  }
  // ---------- checklist automático (pedido de 08/12) ----------
  // O que chega pelo link vira "Entregue" sozinho. A ficha é cifrada e o servidor
  // não consegue alterá-la, então quem marca é a tela do RH: ao abrir e a cada 2
  // minutos. docs.auto guarda o último arquivo já contado de cada documento; se o
  // RH voltar o item para "Pendente" (foto ruim), só um arquivo NOVO marca de novo.
  const paraConferir = (x) => Object.keys(x.r.docs?.auto || {}).filter((k) => x.r.docs.itens?.[k] === "entregue");
  const abrirDoc = async (id, nome) => T.decifrar(await T.api(null, { acao: "abrir_doc", id, nome, token: acesso.token }), acesso.priv);
  async function buscarRecebidos() {
    const com = itens.filter((x) => x.r?.docs_link);
    if (!com.length) return false;
    try {
      const { todos } = await T.api(null, { acao: "docs_recebidos", todos: true, id: com[0].id, token: acesso.token });
      com.forEach((x) => recebidos.set(x.id, todos[x.id] || []));
      return true;
    } catch (e) { console.warn("documentos recebidos:", e.message); return false; }
  }
  // marca um candidato; devolve true se mudou. Com o checklist em edição, espera.
  async function marcarItem(item) {
    const ultimo = {};
    (recebidos.get(item.id) || []).forEach((a) => { ultimo[a.doc] = a.nome; });
    const novos = Object.keys(ultimo).filter((k) => item.r.docs?.auto?.[k] !== ultimo[k] && (k === "emergencia" || k === "cadastro" || T.DOCS_CANDIDATO.some((d) => d.id === k)));
    if (!novos.length || rascunho.has(item.id) || marcando.has(item.id)) return false;
    marcando.add(item.id);
    try {
      const contato = novos.includes("emergencia") && !T.emergenciaOk(item.r.docs?.dados) ? await abrirDoc(item.id, ultimo.emergencia) : null;
      const cad = novos.includes("cadastro") ? (await abrirDoc(item.id, ultimo.cadastro))?.cadastro : null;
      const base = item.r, n = structuredClone(base);
      if (cad && typeof cad === "object") n.cadastro_cand = Object.fromEntries(Object.entries(cad).filter(([k, v]) => window.FORM47.POR_ID[k]?.cand && typeof v === "string" && v.trim()).map(([k, v]) => [k, v.trim().slice(0, 120)]));
      n.docs = { ...n.docs, itens: { ...n.docs?.itens }, dados: { ...n.docs?.dados }, auto: { ...n.docs?.auto } };
      novos.forEach((k) => { n.docs.auto[k] = ultimo[k]; if (!["emergencia", "cadastro"].includes(k) && n.docs.itens[k] !== "conferido") n.docs.itens[k] = "entregue"; });
      if (contato) ["emerg_nome", "emerg_tel", "emerg_parentesco"].forEach((k) => { n.docs.dados[k] = String(contato[k] ?? "").slice(0, 80); });
      n.status ??= { etapa: "triagem", historico: [] };
      n.status.historico.push({ em: new Date().toISOString(), etapa: n.status.etapa, por: "automático", obs: `Recebido pelo link: ${novos.map((k) => rotRecebido(k).replace(/^C/, "c").replace(/^D/, "d")).join(", ")}` });
      const registro = await T.cifrar(n, acesso.pub);
      if (item.r !== base || rascunho.has(item.id)) return false; // o RH mexeu na ficha nesse meio-tempo: fica para a próxima
      const { sha } = await T.api(null, { acao: "atualizar", id: item.id, sha: item.sha, token: acesso.token, registro });
      item.r = n; item.sha = sha;
      return true;
    } finally { marcando.delete(item.id); }
  }
  async function marcarRecebidos(periodico = false) {
    let mudou = false, velho = false;
    for (const item of itens.filter((x) => x.r?.docs_link && x.id !== aberto)) {
      try { mudou = (await marcarItem(item)) || mudou; }
      catch (e) { if (e.status === 409) velho = true; else console.warn("checklist automático:", e.message); }
    }
    // não redesenha com ficha aberta nem com alguém digitando na busca
    if (aberto || document.getElementById("bt-modal")?.children.length || /INPUT|SELECT/.test(document.activeElement?.tagName)) return;
    if (velho && periodico) return carregar(); // outra pessoa já salvou: pega a versão nova
    if (mudou) render();
  }
  setInterval(async () => { if (acesso && !document.hidden && itens.length && (await buscarRecebidos())) marcarRecebidos(true); }, 120_000);

  // Arquivos que chegaram pelo link: abrir (decifra só na memória da aba).
  const rotRecebido = (k) => (k === "emergencia" ? "Contato de emergência" : k === "cadastro" ? "Dados para a ficha de cadastro (FORM 47)" : T.DOCS_CANDIDATO.find((d) => d.id === k)?.rot ?? k);
  function listaRecebidosHtml(lista) {
    if (!lista?.length) return `<p class="footnote">O candidato ainda não enviou nada.</p>`;
    return `<ul class="bt-recebidos">${lista.map((x) => `<li><span><b>${esc(rotRecebido(x.doc))}</b><small>${dataHoraBR(x.em)}</small></span><button type="button" class="btn" data-arq="${esc(x.nome)}">Abrir</button></li>`).join("")}</ul>
      <p class="footnote" style="margin:0;">✓ Já marcados como Entregue no checklist, e os dados da ficha de cadastro já foram para o FORM 47. Depois de olhar, mude para Conferido; se a foto estiver ruim, volte para Pendente e peça outra.</p>`;
  }
  async function mostrarRecebidos(item) {
    const alvo = () => (aberto === item.id ? document.getElementById("bt-recebidos") : null);
    try {
      if (!recebidos.has(item.id)) recebidos.set(item.id, (await T.api(null, { acao: "docs_recebidos", id: item.id, token: acesso.token })).arquivos);
    } catch (e) { const a = alvo(); if (a) a.innerHTML = `<p class="footnote">Não consegui verificar agora (${esc(e.message)}).</p>`; return; }
    if (aberto === item.id && (await marcarItem(item).catch((e) => console.warn("checklist automático:", e.message))) && !rascunho.has(item.id)) return aberto === item.id ? abrirFicha(item.id) : undefined;
    const lista = recebidos.get(item.id), caixa = alvo();
    if (!caixa) return;
    // só troca o conteúdo se mudou: redesenhar à toa fazia a ficha pular (bug de 15/12)
    const html = listaRecebidosHtml(lista);
    if (caixa.dataset.html !== html) { const alt = caixa.offsetHeight; caixa.innerHTML = html; caixa.dataset.html = html; const f = caixa.closest(".bt-ficha"); if (f && caixa.getBoundingClientRect().top < f.getBoundingClientRect().top) f.scrollTop += caixa.offsetHeight - alt; }
    caixa.querySelectorAll("[data-arq]").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true; b.textContent = "Abrindo…";
      try {
        const arq = await abrirDoc(item.id, b.dataset.arq), li = b.closest("li");
        if (arq.emerg_nome) { b.outerHTML = `<span>${esc(`${arq.emerg_nome} · ${arq.emerg_tel} · ${arq.emerg_parentesco}`)}</span>`; return; }
        if (arq.cadastro) { const n = Object.values(arq.cadastro).filter((v) => String(v ?? "").trim()).length; b.outerHTML = `<span>${n} campo(s) preenchido(s): veja na ficha de cadastro (FORM 47)</span>`; return; }
        // o arquivo vem de fora: só PDF ou JPEG, nunca HTML
        const pdf = arq.tipo === "application/pdf", url = URL.createObjectURL(new Blob([T.d64(arq.b64)], { type: pdf ? "application/pdf" : "image/jpeg" }));
        b.remove();
        li.insertAdjacentHTML("beforeend", `<div class="bt-cv">${pdf ? `<iframe src="${url}" title="Documento" class="bt-cv-quadro"></iframe>` : `<img src="${url}" alt="Documento" class="bt-cv-img" />`}
          <div class="bt-cv-links"><a class="btn" href="${url}" target="_blank" rel="noopener">Abrir em outra aba</a><a class="btn" href="${url}" download="${esc(`${rotRecebido(li.dataset.doc || b.dataset.arq.split(".")[0])} - ${item.r.cand.nome}`.replace(/[\\/:*?"<>|]/g, " "))}.${pdf ? "pdf" : "jpg"}">Baixar</a></div></div>`);
      } catch (e) { b.disabled = false; b.textContent = `Erro: ${e.message}`; }
    }));
  }

  // histórico de entrevistas e testes (para consultar em futuras seleções)
  function entrevistasHtml(r) {
    const h = (r.status?.historico || []).filter((x) => ["entrevista", "teste", "aprovado", "banco"].includes(x.etapa) || /entrevista|teste prático/i.test(x.obs || ""));
    if (!h.length) return "";
    return `<div class="bt-entrevistas"><div class="bt-docs-grupo">Histórico de entrevistas e testes</div>
      <ul>${h.map((x) => `<li><b>${dataBR(x.em)}</b> · ${esc(x.obs || T.ETAPAS[x.etapa]?.rot || x.etapa)}${x.por ? ` <small>(${esc(x.por)})</small>` : ""}</li>`).join("")}</ul></div>`;
  }

  // ---------- ficha em abas, uma por etapa (pedido de 15/12) ----------
  // Cada etapa é um módulo: a ficha abre na aba da etapa atual, com o próximo
  // passo no topo, e as outras abas guardam o que já foi feito ou pode ser adiantado.
  const ABAS = [["triagem", "Triagem"], ["entrevista", "Entrevista"], ["aprovacao", "Aprovação"], ["contratacao", "Contratação"], ["historico", "Histórico"]];
  const abaFicha = new Map(); // id -> aba que o RH abriu
  function abaDoPasso(item) {
    const e = etapaVista(item);
    if (["triagem", "liberado"].includes(e)) return rascunhoEnt.has(item.id) || entAberta.has(item.id) || (e === "triagem" && item.r.entrevista) ? "entrevista" : "triagem";
    if (e === "entrevista") return "entrevista";
    if (["verificacao", "teste"].includes(e)) return "aprovacao";
    if (["documentacao", "banco", "contratado", "aprovado"].includes(e)) return "contratacao";
    return "historico"; // desistiu, eliminado, bloqueado
  }

  // ---------- indicação (pedido de 15/12) ----------
  function indicacaoHtml(item) {
    return `<section><h4>Indicação</h4>
      <form id="bt-ind-form" class="bt-linha-acao" autocomplete="off">
        <label class="bt-campo" style="flex:1;"><span>Nome de quem indicou o candidato</span><input class="select" name="indicacao" maxlength="80" placeholder="Ex.: Edson (Infra)" value="${esc(item.r.indicacao ?? "")}" /></label>
        <button type="submit" class="btn">Salvar</button>
      </form></section>`;
  }
  function ligarIndicacao(item) {
    const f = document.getElementById("bt-ind-form");
    f?.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const v = f.indicacao.value.trim().replace(/\s+/g, " ");
      if (v === (item.r.indicacao ?? "")) return;
      salvar(item, (n) => { n.indicacao = v; }, v ? `Indicação: ${v}` : "Indicação removida");
    });
  }

  // ---------- ficha de cadastro · FORM 47 (pedido de 15/12) ----------
  // Valores: o que o sistema já sabe < o que o candidato mandou pelo link <
  // o que o RH corrigiu (r.cadastro guarda só o que difere) < o que está digitado.
  const F47 = window.FORM47;
  const rascunho47 = new Map(), aberto47 = new Set();
  // leitura automática dos documentos enviados (pedido de 15/12): id -> { campo: documento de onde veio }
  const lidos47 = new Map(), aviso47 = new Map(), LD = window.LEITURA_DOCS;
  async function workerOcr() {
    if (!window.Tesseract) await new Promise((ok, erro) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js"; s.onload = ok; s.onerror = erro; document.head.append(s); });
    return window.Tesseract.createWorker("por");
  }
  // texto de um arquivo enviado: PDF com texto pelo pdf.js; foto ou PDF escaneado por OCR
  async function textoDoArquivo(arq, worker) {
    if (arq.tipo === "application/pdf") {
      const doc = await (await T.pdfjs()).getDocument({ data: T.d64(arq.b64) }).promise, n = Math.min(doc.numPages, 3);
      let txt = "";
      for (let i = 1; i <= n; i++) txt += (await (await doc.getPage(i)).getTextContent()).items.map((x) => x.str + (x.hasEOL ? "\n" : " ")).join("") + "\n";
      if (txt.replace(/\s/g, "").length > 40) return txt;
      const w = await worker(); txt = "";
      for (let i = 1; i <= n; i++) {
        const pg = await doc.getPage(i), v0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: 2000 / Math.max(v0.width, v0.height) });
        const c = Object.assign(document.createElement("canvas"), { width: Math.round(vp.width), height: Math.round(vp.height) });
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: g, viewport: vp }).promise;
        txt += (await w.recognize(c)).data.text + "\n";
      }
      return txt;
    }
    return (await (await worker()).recognize(new Blob([T.d64(arq.b64)], { type: "image/jpeg" }))).data.text;
  }
  const PARENTESCO_47 = { "Mãe": "Mãe", "Pai": "Pai", "Cônjuge / companheiro(a)": "Conjuge", "Filho(a)": "Filho(a)", "Irmão(ã)": "Irmão(a)", "Avô / avó": "Avó/Avô", "Tio(a)": "Tio(a)" };
  function derivado47(item) {
    const r = item.r, c = r.cand, d = docsDe(item).dados || {}, it = docsDe(item).itens || {}, dl = r.deslocamento || {};
    const sc = T.situacaoCpf(r.verificacao).situacao;
    return {
      nome: c.nome, nascimento: c.nascimento, cpf: r.verificacao?.cpf || c.cpf, fone: c.telefone, email: c.email, end_cidade: c.cidade,
      genero: d.sexo, raca: d.cor === "Prefere não declarar" ? "Não declarado" : d.cor, seguro: d.seguro,
      emerg_nome: d.emerg_nome, emerg_tel: d.emerg_tel, emerg_parentesco: PARENTESCO_47[d.emerg_parentesco],
      vt: d.transporte === "Sim" ? "Sim, solicitar Benefício." : d.transporte === "Não" ? "Não, não será preciso." : "", vt_qtd: d.transporte === "Sim" ? d.passagens : "",
      intermunicipal: dl.outra_cidade ? "Sim" : r.deslocamento ? "Não" : "", intermunicipal_valor: dl.outra_cidade && passagemMes(dl) !== "" ? dinheiro(passagemMes(dl)) : "",
      admissao: d.admissao, funcao: T.rotFuncao(funcaoDe(r)), empreendimento: window.UGBS.find((u) => u.chave === ugbDe(item))?.label ?? ugbDe(item), setor: r.setor,
      consulta_cpf: sc === "ok" || r.verificacao?.decisao === "liberado" ? "Sim" : "", exame_apto: ["entregue", "conferido"].includes(it.exame) ? "Sim" : "", sap: d.sap_num,
    };
  }
  const base47 = (item) => ({ ...derivado47(item), ...Object.fromEntries(Object.entries(item.r.cadastro_cand || {}).filter(([, v]) => v !== "" && v != null)) });
  const valores47 = (item) => ({ ...base47(item), ...(item.r.cadastro || {}), ...(rascunho47.get(item.id) || {}) });
  function form47Html(item) {
    const v = valores47(item), cand = item.r.cadastro_cand || {}, falta = F47.faltando(v), rc = prazoRecife(docsDe(item)), editando = rascunho47.has(item.id);
    const total = F47.CAMPOS.filter((c) => c.obrig).length;
    const campo = (c) => {
      const val = v[c.id] ?? "", lido = lidos47.get(item.id)?.[c.id], deCand = lido && rascunho47.get(item.id)?.[c.id] === val ? ` <small class="bt-tag bt-tag-doc" title="Lido do documento enviado: confira">lido: ${esc(lido)}</small>` : cand[c.id] && !(item.r.cadastro || {})[c.id] ? ` <small class="bt-tag" title="Preenchido pelo candidato no link">candidato</small>` : "";
      const input = c.tipo === "lista" ? `<select class="select" data-f47="${c.id}"><option value=""></option>${F47.LISTAS[c.lista].map((o) => `<option${String(val).toLowerCase() === o.toLowerCase() ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`
        : c.tipo === "data" ? `<input type="date" class="select" data-f47="${c.id}" min="1900-01-01" max="2099-12-31" value="${esc(/^\d{4}-\d{2}-\d{2}$/.test(val) ? val : "")}" />`
        : `<input class="select" data-f47="${c.id}" value="${esc(val)}" maxlength="120"${c.tipo === "num" ? ' inputmode="numeric"' : c.tipo === "email" ? ' type="email"' : ""} />`;
      return `<label class="bt-campo${c.obrig && !F47.formatar(c, val) ? " bt-f47-falta" : ""}"><span>${esc(c.rot)}${c.obrig ? " *" : ""}${deCand}</span>${input}</label>`;
    };
    return `<section class="bt-f47"><details class="bt-docs-det" id="bt-f47-det"${aberto47.has(item.id) || editando ? " open" : ""}>
      <summary><h4>Ficha de cadastro · FORM 47</h4><span class="bt-docs-resumo">${total - falta.length}/${total} obrigatórios${rc ? ` · Recife ${rc.enviado ? "✓ enviada" : `até ${rc.limite.toLocaleDateString("pt-BR")}`}` : ""}</span></summary>
      <p class="footnote" style="margin:0 0 10px;">Já vem preenchida com o que o sistema sabe e com o que o candidato mandou pelo link. Confira com os documentos e baixe a planilha para mandar a Recife: na planilha tudo sai em MAIÚSCULAS e sem pontuação.</p>
      ${rc ? `<p class="${rc.vencido ? "bt-aviso" : "footnote"}" style="margin:0 0 10px;">Envio para Recife: até <b>${rc.limite.toLocaleDateString("pt-BR")}</b> (${T.DIAS_RECIFE} dias antes da admissão)${rc.vencido ? " · ATRASADO" : ""}${rc.enviado ? ` · ✓ enviada em ${dataBR(`${rc.enviado}T12:00:00`)}` : ""}</p>` : `<p class="footnote" style="margin:0 0 10px;">Informe a admissão prevista no checklist (FORM 26) para calcular o prazo de envio a Recife (${T.DIAS_RECIFE} dias antes).</p>`}
      <div class="bt-f47-ler"><button type="button" class="btn" id="bt-f47-ler">${ic("conversa")}Ler os documentos enviados e preencher</button><small class="footnote">Lê RG, CPF, CNH, título, PIS/carteira de trabalho, comprovante de residência, cartão do SUS, reservista, comprovante bancário e certidão. Só preenche campos vazios; confira cada um (marcado com "lido") e salve.</small></div>
      ${aviso47.get(item.id) ? `<p class="bt-aviso" style="margin:0 0 10px;">${aviso47.get(item.id)}</p>` : ""}
      ${F47.GRUPOS.map((g) => `<div class="bt-docs-grupo">${esc(g)}</div><div class="bt-docs-dados">${F47.CAMPOS.filter((c) => c.grupo === g).map(campo).join("")}</div>`).join("")}
      ${falta.length ? `<p class="bt-docs-falta"><b>Faltam ${falta.length} obrigatório(s):</b> ${falta.map((c) => esc(c.rot)).join(" · ")}</p>` : `<p class="bt-docs-ok">✓ Todos os campos obrigatórios preenchidos.</p>`}
      <div class="bt-docs-acoes">
        <button type="button" class="btn btn-primary" id="bt-f47-salvar"${editando ? "" : " disabled"}>${editando ? "Salvar ficha" : "Ficha salva"}</button>
        <button type="button" class="btn" id="bt-f47-baixar">${ic("baixar")}Baixar FORM 47 preenchido (Excel)</button>
        <label class="bt-campo bt-f47-recife"><span>Enviada para Recife em</span><input type="date" class="select" id="bt-f47-recife" max="2099-12-31" value="${esc(docsDe(item).dados?.recife_em ?? "")}" /></label>
        <span class="bt-docs-aviso" id="bt-f47-aviso"${editando ? "" : " hidden"}>• alterações não salvas</span>
      </div>
      <p class="footnote" id="bt-f47-msg" role="status" style="margin:6px 0 0;"></p>
    </details></section>`;
  }
  function ligarForm47(item) {
    const det = document.getElementById("bt-f47-det");
    if (!det) return;
    det.addEventListener("toggle", () => { if (det.open) aberto47.add(item.id); else aberto47.delete(item.id); });
    det.querySelectorAll("[data-f47]").forEach((el) => el.addEventListener("input", () => {
      rascunho47.set(item.id, { ...rascunho47.get(item.id), [el.dataset.f47]: el.value });
      const b = document.getElementById("bt-f47-salvar"); b.disabled = false; b.textContent = "Salvar ficha";
      document.getElementById("bt-f47-aviso").hidden = false;
    }));
    const msg47 = (t) => { document.getElementById("bt-f47-msg").textContent = t; };
    document.getElementById("bt-f47-salvar").addEventListener("click", () => {
      const base = base47(item), todos = { ...(item.r.cadastro || {}), ...(rascunho47.get(item.id) || {}) };
      const dif = Object.fromEntries(Object.entries(todos).filter(([k, v]) => String(v ?? "").trim() !== String(base[k] ?? "").trim()));
      salvar(item, (n) => { n.cadastro = dif; }, "Ficha de cadastro (FORM 47) atualizada", () => { rascunho47.delete(item.id); lidos47.delete(item.id); aviso47.delete(item.id); });
    });
    document.getElementById("bt-f47-ler").addEventListener("click", async (ev) => {
      const b = ev.currentTarget; b.disabled = true;
      let w = null;
      try {
        if (!recebidos.has(item.id)) recebidos.set(item.id, (await T.api(null, { acao: "docs_recebidos", id: item.id, token: acesso.token })).arquivos || []);
        const porDoc = {};
        (recebidos.get(item.id) || []).forEach((a) => { if (LD.DOCS.includes(a.doc)) (porDoc[a.doc] ??= []).push(a.nome); });
        const docs = Object.keys(porDoc);
        if (!docs.length) { msg47("O candidato ainda não enviou documentos pelo link (RG, CPF, comprovante de residência…)."); b.disabled = false; return; }
        const atual = valores47(item), sug = {}, origem = {}, difs = [];
        const norm = (k, x) => (k === "cpf" ? String(x).replace(/\D/g, "") : T.semAcento(String(x)).toUpperCase().replace(/[^A-Z0-9]/g, ""));
        try {
          for (const [i, d] of docs.entries()) {
            msg47(`Lendo ${rotRecebido(d)} (${i + 1} de ${docs.length})… a primeira leitura demora uns 30 segundos.`);
            let texto = "";
            for (const nome of porDoc[d].slice(-3)) { // frente e verso: até os 3 últimos arquivos
              const arq = await abrirDoc(item.id, nome);
              if (arq?.b64) texto += "\n" + (await textoDoArquivo(arq, async () => (w ??= await workerOcr())));
            }
            for (const [k, val] of Object.entries(LD.ler(d, texto))) {
              if (!F47.POR_ID[k]) continue;
              const tem = String(atual[k] ?? "").trim(), rot = rotRecebido(d).replace(/ \(.*\)$/, "");
              if (!tem) { if (!(k in sug)) { sug[k] = val; origem[k] = rot; } }
              else if (["cpf", "nascimento", "mae", "pai"].includes(k) && norm(k, tem) !== norm(k, val)) difs.push(`${F47.POR_ID[k].rot}: no ${rot} está ${k === "nascimento" ? dataBR(`${val}T12:00:00`) : val}, na ficha está ${k === "nascimento" && /^\d{4}-/.test(tem) ? dataBR(`${tem}T12:00:00`) : tem}`);
            }
          }
        } finally { if (w) await w.terminate(); }
        const n = Object.keys(sug).length;
        if (n) { rascunho47.set(item.id, { ...rascunho47.get(item.id), ...sug }); lidos47.set(item.id, { ...lidos47.get(item.id), ...origem }); }
        aviso47.set(item.id, `${n ? `✓ ${n} campo(s) preenchido(s) pelos documentos (marcados com "lido"). Confira cada um com o documento e clique em Salvar ficha.` : "Os documentos não trouxeram nenhum campo novo: o que deu para ler já estava preenchido."}${difs.length ? ` <b>⚠ Diferente do que está na ficha, confira:</b> ${difs.map(esc).join(" · ")}` : ""}`);
        aberto47.add(item.id);
        abrirFicha(item.id, "#bt-f47-det");
      } catch (e) { if (w) await w.terminate().catch(() => {}); msg47(`⚠ Não consegui ler os documentos: ${e.message}`); b.disabled = false; }
    });
    document.getElementById("bt-f47-baixar").addEventListener("click", async (ev) => {
      const b = ev.currentTarget; b.disabled = true; msg47("Gerando a planilha…");
      try {
        const blob = await F47.gerarXlsx(valores47(item));
        const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `FORM 47 - Ficha de Cadastro - ${F47.maiusculo(item.r.cand.nome)}.xlsx` });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
        const falta = F47.faltando(valores47(item)).length;
        msg47(`✓ Planilha baixada.${falta ? ` Ainda faltam ${falta} campo(s) obrigatório(s): complete no Excel ou aqui.` : ""}${rascunho47.has(item.id) ? " Lembre de salvar a ficha." : ""}`);
      } catch (e) { msg47(`⚠ Não consegui gerar a planilha: ${e.message}`); }
      b.disabled = false;
    });
    document.getElementById("bt-f47-recife").addEventListener("change", (ev) => {
      const v = ev.target.value;
      if (v && !ev.target.validity.valid) return;
      salvar(item, (n) => { n.docs ??= { itens: {}, dados: {} }; n.docs.dados ??= {}; if (v) n.docs.dados.recife_em = v; else delete n.docs.dados.recife_em; }, v ? `FORM 47 enviado para Recife em ${dataBR(`${v}T12:00:00`)}` : "Envio do FORM 47 para Recife desmarcado");
    });
  }

  // ---------- mensagens do exame admissional e da integração (pedido de 15/12) ----------
  const msgDig = new Map(); // `${id}:${tipo}` -> campos digitados
  const saudacao = () => { const h = new Date().getHours(); return h < 12 ? "Bom dia!" : h < 18 ? "Boa tarde!" : "Boa noite!"; };
  // último valor usado na mesma obra, senão o padrão de Caruaru
  const ultimoNaObra = (item, tipo, campo) => itens.filter((x) => x.r?.mensagens?.[tipo]?.[campo] && ugbDe(x) === ugbDe(item)).sort((a, b) => String(b.r.mensagens[tipo].em ?? "").localeCompare(String(a.r.mensagens[tipo].em ?? "")))[0]?.r.mensagens[tipo][campo];
  const PADRAO_EXAME = { horario: "das 7h às 9h30", local: "Clínica 3 Marias", endereco: "Rua Tropical, nº 144, bairro Maurício de Nassau.", referencia: "Em frente ao portão lateral do Colégio Municipal, próximo ao Hospital Santa Efigênia." };
  function camposMsg(item, tipo) {
    const salvo = item.r.mensagens?.[tipo] || {}, dig = msgDig.get(`${item.id}:${tipo}`) || {}, d = docsDe(item).dados || {}, ca = /^CA-/.test(ugbDe(item));
    const pad = (k, def = "") => dig[k] ?? salvo[k] ?? ultimoNaObra(item, tipo, k) ?? (ca ? def : "");
    return tipo === "exame"
      ? { data: dig.data ?? salvo.data ?? d.exame_em ?? "", horario: pad("horario", PADRAO_EXAME.horario), local: pad("local", PADRAO_EXAME.local), endereco: pad("endereco", PADRAO_EXAME.endereco), referencia: pad("referencia", PADRAO_EXAME.referencia), texto: dig.texto }
      : { data: dig.data ?? salvo.data ?? d.admissao ?? "", hora: dig.hora ?? salvo.hora ?? "07:00", cafe: dig.cafe ?? salvo.cafe ?? "06:30", texto: dig.texto };
  }
  function mensagemExame(item, f) {
    const funcao = T.rotFuncao(funcaoDe(item.r)), dia = f.data ? `${f.data.slice(8, 10)}/${f.data.slice(5, 7)}` : "__/__";
    return [
      saudacao(),
      `Informamos que seu exame admissional para a função de *${funcao}* está agendado para o dia *${dia}*${f.data ? ` (${T.diaSemana(f.data)})` : ""}, ${f.horario || "____"}, com atendimento por ordem de chegada.`,
      `📍 Local: ${f.local || "____"}\n📌 Endereço: ${f.endereco || "____"}`,
      f.referencia ? `📍 Ponto de referência: ${f.referencia}` : "",
      "⚠️ Importante: É necessário levar o RG (documento de identidade).",
      "Pedimos que compareça dentro do horário informado.",
      "Em caso de dúvidas, estamos à disposição!",
    ].filter(Boolean).join("\n\n");
  }
  function mensagemIntegracao(item, f) {
    const dias = f.data ? Math.round((new Date(`${f.data}T12:00:00`) - new Date(`${hojeIso()}T12:00:00`)) / 864e5) : null, sem = f.data ? T.diaSemana(f.data) : "____";
    const quando = dias === 0 ? "Hoje" : dias === 1 ? `Amanhã, ${sem}` : `Na próxima ${sem}`, data = f.data ? f.data.split("-").reverse().join("/") : "__/__/____";
    return [
      saudacao(),
      "Finalmente chegou o grande dia! 🎉",
      `${quando}, *${data}*, será o seu primeiro dia na Viana e Moura Construções. Estamos muito felizes em receber você! Seguem algumas orientações importantes:`,
      `📌 Horário de início: às ${T.horaCurta(f.hora) || "7h"} da manhã, com a integração, que acontecerá durante todo o dia. Pela manhã, teremos integração com o Departamento Pessoal (DP) e, à tarde, com a equipe de Saúde e Segurança do Trabalho (SST).`,
      "👟 Vestuário: como sugestão, recomendamos o uso de sapato fechado.",
      "🍽️ Almoço: se preferir, você pode trazer sua refeição. Temos freezer para armazenar os alimentos e micro-ondas para aquecê-los.",
      `☕ Café da manhã: a empresa disponibiliza café da manhã para todos os funcionários. Caso queira tomar café conosco, recomendamos chegar por volta das ${T.horaCurta(f.cafe) || "6h30"}. O café é por nossa conta! Pedimos apenas que traga seus próprios talheres e sua xícara.`,
      "🎉 Seja muito bem-vindo(a) à Viana e Moura Construções! É um prazer ter você conosco, e desejamos muito sucesso nessa nova etapa!",
      dias === 0 ? "Até já!" : dias === 1 ? "Até amanhã!" : `Até ${sem}!`,
    ].join("\n\n");
  }
  function mensagensHtml(item) {
    const zap = String(item.r.cand.telefone ?? "").replace(/\D/g, "").length >= 10;
    const bloco = (tipo, tit, campos, texto) => {
      const s = item.r.mensagens?.[tipo];
      return `<details class="bt-conv-det" data-msg-det="${tipo}"${msgDig.has(`${item.id}:${tipo}`) ? " open" : ""}><summary>${ic("conversa")}${tit}${s?.enviada_em ? ` · enviada em ${dataBR(s.enviada_em)}` : ""}</summary>
        <div class="bt-docs-dados">${campos}</div>
        <label class="bt-campo"><span>Mensagem (pode editar)</span><textarea class="select" rows="10" data-msg-txt="${tipo}">${esc(texto)}</textarea></label>
        <div class="bt-docs-acoes" style="margin-bottom:10px;">${zap ? `<button type="button" class="btn btn-primary" data-msg-zap="${tipo}">Abrir no WhatsApp</button>` : `<span class="footnote">Sem telefone válido para o WhatsApp.</span>`}<button type="button" class="btn" data-msg-copiar="${tipo}">Copiar mensagem</button></div></details>`;
    };
    const ex = camposMsg(item, "exame"), it = camposMsg(item, "integracao");
    const inp = (tipo, k, rot, tipoInp = "text", extra = "") => `<label class="bt-campo"><span>${rot}</span><input type="${tipoInp}" class="select" data-msg="${tipo}" data-k="${k}" value="${esc((tipo === "exame" ? ex : it)[k] ?? "")}"${extra} /></label>`;
    return `<section class="bt-msgs"><h4>Mensagens para o candidato</h4>
      ${bloco("exame", "Exame admissional: data, horário e local", inp("exame", "data", "Data do exame", "date", ' max="2099-12-31"') + inp("exame", "horario", "Horário", "text", ' placeholder="das 7h às 9h30"') + inp("exame", "local", "Local (clínica)") + inp("exame", "endereco", "Endereço") + inp("exame", "referencia", "Ponto de referência"), ex.texto ?? mensagemExame(item, ex))}
      ${bloco("integracao", "Dia da integração (primeiro dia)", inp("integracao", "data", "Data do primeiro dia", "date", ' max="2099-12-31"') + inp("integracao", "hora", "Início da integração", "time") + inp("integracao", "cafe", "Café da manhã a partir de", "time"), it.texto ?? mensagemIntegracao(item, it))}
    </section>`;
  }
  function ligarMensagens(item) {
    const caixa = document.querySelector(".bt-msgs");
    if (!caixa) return;
    const chave = (tipo) => `${item.id}:${tipo}`, guarda = (tipo, o) => msgDig.set(chave(tipo), { ...msgDig.get(chave(tipo)), ...o });
    const gerar = (tipo) => (tipo === "exame" ? mensagemExame : mensagemIntegracao)(item, camposMsg(item, tipo));
    caixa.querySelectorAll("[data-msg]").forEach((el) => el.addEventListener("input", () => {
      const tipo = el.dataset.msg; guarda(tipo, { [el.dataset.k]: el.value });
      if (msgDig.get(chave(tipo)).texto === undefined) caixa.querySelector(`[data-msg-txt="${tipo}"]`).value = gerar(tipo);
    }));
    caixa.querySelectorAll("[data-msg-txt]").forEach((el) => el.addEventListener("input", () => guarda(el.dataset.msgTxt, { texto: el.value })));
    const registrar = (tipo, como) => {
      const f = camposMsg(item, tipo); delete f.texto;
      salvar(item, (n) => {
        n.mensagens = { ...n.mensagens, [tipo]: { ...f, em: new Date().toISOString(), enviada_em: new Date().toISOString() } };
        if (tipo === "exame" && f.data) { n.docs ??= { itens: {}, dados: {} }; n.docs.dados = { ...n.docs.dados, exame_em: f.data }; }
      }, `${como}: ${tipo === "exame" ? `exame admissional${f.data ? ` em ${dataBR(`${f.data}T12:00:00`)}` : ""}` : `integração${f.data ? ` em ${dataBR(`${f.data}T12:00:00`)}` : ""}`}`, () => msgDig.delete(chave(tipo)));
    };
    const texto = (tipo) => caixa.querySelector(`[data-msg-txt="${tipo}"]`).value;
    const falta = (tipo) => { const el = caixa.querySelector(`[data-msg="${tipo}"][data-k="data"]`); if (el.value) return false; el.setCustomValidity("Informe a data."); el.reportValidity(); el.setCustomValidity(""); return true; };
    caixa.querySelectorAll("[data-msg-zap]").forEach((b) => b.addEventListener("click", () => {
      const tipo = b.dataset.msgZap; if (falta(tipo)) return;
      const zap = String(item.r.cand.telefone).replace(/\D/g, "");
      window.open(`https://wa.me/${zap.length > 11 ? zap : `55${zap}`}?text=${encodeURIComponent(texto(tipo))}`, "_blank", "noopener");
      registrar(tipo, "Mensagem aberta no WhatsApp");
    }));
    caixa.querySelectorAll("[data-msg-copiar]").forEach((b) => b.addEventListener("click", async () => {
      const tipo = b.dataset.msgCopiar; if (falta(tipo)) return;
      try { await navigator.clipboard.writeText(texto(tipo)); } catch { caixa.querySelector(`[data-msg-txt="${tipo}"]`).select(); return; }
      registrar(tipo, "Mensagem copiada");
    }));
  }

  function abrirFicha(id, ancora) {
    const item = itens.find((x) => x.id === id);
    if (!item || item.ilegivel) { aberto = null; return; }
    aberto = id;
    const r = item.r, c = r.cand, ac = acoesDe(item), rs = restricao(item), f = funcaoDe(r), e = etapaVista(item);
    const zap = String(c.telefone).replace(/\D/g, "");
    const modal = document.getElementById("bt-modal");
    const antes = modal.querySelector(".bt-ficha"), rolagem = antes?.scrollTop ?? 0;
    const alvoAntes = ancora ? modal.querySelector(ancora)?.getBoundingClientRect().top : null;
    const passo = abaDoPasso(item), aba = abaFicha.get(id) ?? passo;
    const passoHtml = `<section class="bt-acoes bt-passo" style="--cor:${T.ETAPAS[e]?.cor}"><h4>Próximo passo · ${esc(T.ETAPAS[e]?.rot)}</h4>
          ${["triagem", "aprovacao", "contratacao"].includes(passo) ? vagaDaFicha(item) : ""}
          ${ac.aviso ? `<p class="bt-aviso">${esc(ac.aviso)}</p>` : ""}
          ${ac.botoes.length ? `${ac.extra ?? ""}<label class="bt-campo"><span>Observação (opcional)</span><textarea class="select" id="bt-obs" rows="2"></textarea></label>
            <div class="bt-botoes">${ac.botoes.map(([k, rot, tom]) => `<button type="button" class="bt-acao bt-${tom}" data-acao="${k}">${esc(rot)}</button>`).join("")}</div>` : `<p class="footnote">${e === "contratado" ? "Candidato contratado." : ac.aviso ? "" : "Nenhuma ação disponível nesta etapa."}</p>`}
          ${passo === "triagem" && ["triagem", "liberado"].includes(e) && rs.tipo !== "bloqueado" ? `<button type="button" class="btn" id="bt-ent-fazer" style="margin-top:10px;">${ic("conversa")}Fazer a entrevista agora (FORM 124)</button>` : ""}
        </section>`;
    const noPasso = (k) => (k === passo ? passoHtml : "");
    const antesDaEtapa = (k, txt) => (ABAS.findIndex(([x]) => x === k) > ABAS.findIndex(([x]) => x === passo) && passo !== "historico" ? `<p class="footnote bt-aba-nota">${txt}</p>` : "");
    const corpo = {
      triagem: () => `${noPasso("triagem")}
        <section><h4>Contato</h4>
          <div class="bt-grade">
            <span>WhatsApp</span><b>${esc(c.telefone)} ${zap.length >= 10 ? `<a href="https://wa.me/55${zap.replace(/^55/, "")}" target="_blank" rel="noopener">abrir conversa</a>` : ""}</b>
            ${c.email ? `<span>E-mail</span><b>${esc(c.email)}</b>` : ""}
            ${c.cidade ? `<span>Cidade</span><b>${esc(c.cidade)}</b>` : ""}
            ${c.nascimento ? `<span>Nascimento</span><b>${dataBR(`${c.nascimento}T12:00:00`)}${idade(c.nascimento) ? ` (${idade(c.nascimento)} anos)` : ""}</b>` : ""}
            <span>CPF</span><b>${esc(T.formatarCpf(r.verificacao?.cpf || c.cpf) || "Não consta")}</b>
            ${c.disponibilidade ? `<span>Disponibilidade</span><b>${esc(c.disponibilidade)}</b>` : ""}
            ${c.ja_trabalhou != null ? `<span>Já trabalhou aqui</span><b>${c.ja_trabalhou ? "Sim" : "Não"}</b>` : ""}
            <span>Enviado</span><b>${dataHoraBR(item.criado_em)} · ${esc(r.origem)}</b>
          </div>
        </section>
        ${indicacaoHtml(item)}
        <section><h4>Triagem</h4>
          <div class="bt-triagem">${(r.triagem?.ranking || []).map((x, i) => `
            <div class="bt-tri${x.k === f ? " on" : ""}"><div class="bt-tri-cab"><b>${i + 1}. ${esc(x.rot)}</b><span>${x.pontos}%</span></div>
              <div class="bt-ader"><i style="width:${x.pontos}%; background:${x.pontos >= 60 ? "#2E9E5B" : x.pontos >= 35 ? "#E8B33A" : "#D64545"}"></i></div>
              <small>${esc(x.motivos.join(" · ") || "sem indícios no currículo")}</small></div>`).join("")}</div>
          <div class="bt-linha-acao">
            <label class="bt-campo" style="flex:1;"><span>Função para este candidato</span><select class="select" id="bt-funcao-def">${opcoesFuncao(f, r.triagem?.sugerida)}</select></label>
            <button type="button" class="btn" id="bt-refazer" title="Recalcula com as regras atuais">Refazer triagem</button>
          </div>
        </section>
        <section><h4>Setor e obra</h4>
          <div class="bt-setores" role="group" aria-label="Direto ou indireto" style="margin-bottom:8px;">${T.VINCULOS.map((v) => `<button type="button" data-vinculo="${v}" aria-pressed="${vinculoDe(r) === v}">${v}</button>`).join("")}</div>
          <div class="bt-setores" role="group" aria-label="Setor">${T.SETORES.map((s) => `<button type="button" data-setor="${s}" aria-pressed="${r.setor === s}">${s}</button>`).join("")}</div>
          ${r.setor ? "" : `<p class="footnote" style="margin:6px 0 0;">Escolha o setor deste candidato.</p>`}
          <label class="bt-campo" style="margin:12px 0 0;"><span>Obra (UGB)</span><select class="select" id="bt-ugb">${window.UGBS.map((u) => `<option value="${u.chave}"${u.chave === ugbDe(item) ? " selected" : ""}>${u.chave}</option>`).join("")}</select></label>
        </section>
        <section><h4>Currículo</h4>
          ${Object.keys(c.experiencias || {}).length ? `<ul class="bt-exp">${Object.entries(c.experiencias).map(([k, v]) => `<li><b>${esc(T.rotFuncao(k))}</b> · ${esc(T.EXP.find((x) => x.k === v)?.rot ?? "")}</li>`).join("")}</ul>` : ""}
          ${r.texto_cv?.trim() ? `<details class="bt-cvtexto"><summary>Texto lido do currículo (base da triagem)</summary><p class="bt-texto">${esc(r.texto_cv.trim().slice(0, 4000))}</p></details>` : `<p class="footnote">${r.arquivo?.tipo?.startsWith("image/") ? "Currículo em foto: a triagem ainda não leu o texto." : "Sem texto legível no currículo."}</p>`}
          ${item.tem_cv && r.arquivo?.tipo?.startsWith("image/") ? `<button type="button" class="btn${r.texto_cv?.trim() ? "" : " btn-primary"}" id="bt-ocr" style="margin-bottom:8px;">${r.texto_cv?.trim() ? "Ler a foto de novo" : "Ler texto da foto e refazer a triagem"}</button>` : ""}
          ${c.experiencia_texto ? `<p class="bt-texto">${esc(c.experiencia_texto)}</p>` : ""}
          ${c.cursos?.length ? `<div class="bt-cursos">${c.cursos.map((x) => `<span>${esc(x)}</span>`).join("")}</div>` : ""}
          ${item.tem_cv ? `<button type="button" class="btn" id="bt-cv">${ic("arquivo")}Abrir currículo (${esc(r.arquivo?.tipo === "application/pdf" ? "PDF" : "foto")})</button>` : `<p class="footnote">Sem arquivo de currículo.</p>`}
        </section>
        ${deslocamentoHtml(item)}`,
      entrevista: () => `${noPasso("entrevista")}${antesDaEtapa("entrevista", "O candidato ainda está na triagem. A entrevista abre aqui quando você mandar o convite ou clicar em Fazer entrevista.")}${entrevistaHtml(item, passo === "entrevista" ? ac : null)}`,
      aprovacao: () => `${noPasso("aprovacao")}${antesDaEtapa("aprovacao", "Depois da aprovação na entrevista, o CPF passa pela verificação e o candidato é chamado para o teste prático.")}
        ${verificacaoHtml(item, e === "verificacao" ? ac : null)}
        ${r.status?.teste_em && passo !== "aprovacao" ? `<section><h4>Teste prático</h4><p class="footnote" style="margin:0;">Marcado para ${dataHoraBR(r.status.teste_em)}${r.status.teste_local ? ` · ${esc(r.status.teste_local)}` : ""}.</p></section>` : ""}`,
      contratacao: () => `${noPasso("contratacao")}${antesDaEtapa("contratacao", "O candidato ainda não chegou na contratação, mas você já pode adiantar documentos e a ficha de cadastro.")}
        ${pedidoDocsHtml(item)}${docsHtml(item)}${form47Html(item)}${mensagensHtml(item)}`,
      historico: () => `${noPasso("historico")}
        <section class="bt-acoes"><h4>Histórico do processo</h4>
          ${r.desistencia && T.etapaAtual(r) === "desistiu" ? `<div class="bt-desist-info"><b>Desistiu em ${dataBR(`${r.desistencia.em}T12:00:00`)}</b> · etapa ${esc(T.ETAPAS[r.desistencia.etapa]?.rot ?? r.desistencia.etapa)}<br>Motivo: ${esc(r.desistencia.motivo)}${r.desistencia.obs ? `<small>${esc(r.desistencia.obs)}</small>` : ""}</div>` : ""}
          ${desistenciaHtml(item)}
          ${entrevistasHtml(r)}
          <ol class="bt-hist">${[...(r.status?.historico || [])].reverse().map((h) => `<li><span class="bt-hist-dot" style="background:${T.ETAPAS[h.etapa]?.cor ?? "#999"}"></span><div><b>${esc(T.ETAPAS[h.etapa]?.rot ?? h.etapa)}</b> · ${dataHoraBR(h.em)}${h.por ? ` · ${esc(h.por)}` : ""}${h.obs ? `<small>${esc(h.obs)}</small>` : ""}</div></li>`).join("")}</ol>
        </section>
        <section><button type="button" class="bt-excluir" id="bt-excluir">Excluir candidato e currículo (LGPD)</button></section>`,
    };
    modal.innerHTML = `
      <div class="bt-fundo" id="bt-fundo"></div>
      <aside class="bt-ficha" role="dialog" aria-modal="true" aria-label="Ficha de ${esc(c.nome)}">
        <div class="bt-ficha-topo">
          <span class="bt-avatar bt-avatar-g">${esc(c.nome.split(" ").filter((p) => p.length > 2).slice(0, 2).map((p) => p[0]).join(""))}</span>
          <div style="min-width:0; flex:1;"><h3>${esc(c.nome)}</h3><div>${chipVinculo(r)}${chipEtapa(e, subEtapa(item))}</div>
            <small class="bt-ficha-sub">${[esc(T.rotFuncao(f)), zap.length >= 10 ? `<a href="https://wa.me/55${zap.replace(/^55/, "")}" target="_blank" rel="noopener">${esc(c.telefone)}</a>` : esc(c.telefone), r.indicacao ? `indicado por <b>${esc(r.indicacao)}</b>` : ""].filter(Boolean).join(" · ")}</small></div>
          <button type="button" class="bt-fechar" id="bt-fechar" aria-label="Fechar">✕</button>
        </div>
        ${(() => { const oo = outrasObras(item); return oo.length ? `<div class="bt-aviso-ficha ruim" role="status">⚠ Esta pessoa também está em processo em outra ${outrasObras(item, "cidade").length ? `UGB da mesma cidade (${esc(cidadeDe(ugbDe(item)))})` : "obra da região"}: ${esc(textoOutras(oo))}. Combine com a outra obra antes de avançar, para não haver choque na contratação.</div>` : ""; })()}
        ${ac.bloqueio || rs.outros > 0 ? `<div class="bt-alerta">${ac.bloqueio ? `${esc(ac.bloqueio)}` : ""}${rs.outros > 0 ? `<div>⚠ Esta pessoa tem ${rs.outros} outro(s) envio(s) no banco (mesmo CPF, telefone ou e-mail).</div>` : ""}</div>` : ""}
        ${avisoFicha ? `<div class="bt-aviso-ficha${avisoFicha.startsWith("⚠") ? " ruim" : ""}" role="status">${avisoFicha}</div>` : ""}
        <nav class="bt-abas" role="tablist" aria-label="Etapas do processo">${ABAS.map(([k, rot]) => `<button type="button" role="tab" data-aba="${k}" aria-selected="${k === aba}">${rot}${k === passo ? `<i class="bt-aba-ponto" title="Etapa atual"></i>` : ""}</button>`).join("")}</nav>
        <div class="bt-aba-corpo" role="tabpanel">${corpo[aba]()}</div>
      </aside>`;
    const ficha = modal.querySelector(".bt-ficha");
    if (antes && rolagem) ficha.scrollTop = rolagem;
    // mantém o item clicado no mesmo lugar da tela (bug de 15/12: a página descia)
    if (alvoAntes != null) { const el = modal.querySelector(ancora); if (el) ficha.scrollTop += el.getBoundingClientRect().top - alvoAntes; }
    const fechar = () => { aberto = null; entAberta.delete(id); passoDig.delete(id); abaFicha.delete(id); modal.innerHTML = ""; document.removeEventListener("keydown", tecla); };
    const tecla = (ev) => { if (ev.key === "Escape") fechar(); };
    document.removeEventListener("keydown", teclaFicha);
    teclaFicha = tecla;
    document.addEventListener("keydown", tecla);
    document.getElementById("bt-fechar").onclick = fechar;
    document.getElementById("bt-fundo").onclick = fechar;
    modal.querySelectorAll("[data-aba]").forEach((b) => b.addEventListener("click", () => { if (b.dataset.aba === aba) return; abaFicha.set(id, b.dataset.aba); abrirFicha(id); modal.querySelector(".bt-ficha").scrollTop = 0; }));
    const sel = document.getElementById("bt-funcao-def");
    if (sel) sel.onchange = (ev) => salvar(item, (n) => { n.funcao_definida = ev.target.value === n.triagem?.sugerida ? null : ev.target.value; }, `Função definida: ${T.rotFuncao(ev.target.value)}`);
    document.getElementById("bt-refazer")?.addEventListener("click", () => salvar(item, (n) => { n.triagem = T.triar(n.cand, n.texto_cv); }, "Triagem refeita"));
    document.getElementById("bt-cv")?.addEventListener("click", () => abrirCv(item));
    document.getElementById("bt-ocr")?.addEventListener("click", () => lerFoto(item));
    avisoFicha = "";
    ["data", "obs"].forEach((k) => { const el = document.getElementById(`bt-${k}`); if (!el) return; if (passoDig.get(id)?.[k] !== undefined) el.value = passoDig.get(id)[k]; el.addEventListener("input", () => passoDig.set(id, { ...passoDig.get(id), [k]: el.value })); });
    modal.querySelectorAll("[data-acao]").forEach((b) => b.addEventListener("click", () => acao(item, b.dataset.acao)));
    modal.querySelectorAll("[data-vinculo]").forEach((b) => b.addEventListener("click", () => { if (b.dataset.vinculo !== vinculoDe(r)) salvar(item, (n) => { n.vinculo = b.dataset.vinculo; }, `Mão de obra: ${b.dataset.vinculo}`); }));
    modal.querySelectorAll("[data-setor]").forEach((b) => b.addEventListener("click", () => { const s = b.dataset.setor === r.setor ? "" : b.dataset.setor; salvar(item, (n) => { n.setor = s; }, s ? `Setor: ${s}` : "Setor removido"); }));
    const ugbSel = document.getElementById("bt-ugb");
    if (ugbSel) ugbSel.onchange = (ev) => { const de = ugbDe(item), para = ev.target.value; salvar(item, (n) => { n.ugb = para; }, `Obra: ${de} → ${para}`, () => { aberto = null; msg = `${esc(c.nome)} foi para a obra ${esc(para)}.`; }); };
    document.getElementById("bt-ent-fazer")?.addEventListener("click", () => { entAberta.add(id); abaFicha.delete(id); abrirFicha(id); modal.querySelector(".bt-ficha").scrollTop = 0; });
    ligarConvite(item);
    ligarEntrevista(item);
    ligarPedidoDocs(item);
    ligarDocs(item);
    ligarForm47(item);
    ligarMensagens(item);
    ligarVerificacao(item);
    ligarDeslocamento(item);
    ligarIndicacao(item);
    ligarDesistencia(item);
    const ex = document.getElementById("bt-excluir");
    if (ex) ex.onclick = async () => {
      if (!ex.classList.contains("confirmar")) { ex.classList.add("confirmar"); ex.textContent = "Clique de novo para excluir de vez (não tem volta)"; return; }
      ex.disabled = true; ex.textContent = "Excluindo…";
      try { await T.api(null, { acao: "excluir", id: item.id, token: acesso.token }); itens = itens.filter((x) => x !== item); aberto = null; msg = `Candidato ${esc(c.nome)} excluído.`; render(); }
      catch (err) { ex.disabled = false; ex.textContent = `Erro: ${err.message}`; }
    };
  }
  let teclaFicha = null;

  // ---------- checklist de documentação (FORM 26) ----------
  const DADOS_DOC = [
    { id: "sexo", rot: "Sexo (define a reservista)", tipo: "sel", op: ["", "Masculino", "Feminino"] },
    { id: "admissao", rot: "Admissão prevista", tipo: "date" },
    // pedido de 15/12: número da SAP e data limite para o candidato entregar os documentos
    { id: "sap_num", rot: "Nº da SAP", tipo: "text" },
    { id: "prazo_docs", rot: "Data limite para entrega dos documentos", tipo: "date" },
    { id: "exame_em", rot: "Encaminhamento do exame", tipo: "date" },
    { id: "farda", rot: "Farda (tamanho)", tipo: "sel", op: ["", "PP", "P", "M", "G", "GG", "XG", "XGG"] },
    { id: "bota", rot: "Bota (número)", tipo: "sel", op: ["", ...Array.from({ length: 14 }, (_, i) => String(34 + i))] },
    { id: "alelo", rot: "Alelo", tipo: "sel", op: ["", "Sim", "Não"] },
    { id: "transporte", rot: "Vale-transporte (desconto de 6%)", tipo: "sel", op: ["", "Sim", "Não"] },
    { id: "passagens", rot: "Leva vale-transporte: quantas passagens por dia?", tipo: "num", se: ["transporte", "Sim"] },
    { id: "seguro", rot: "Está recebendo seguro-desemprego?", tipo: "sel", op: ["", "Sim", "Não"] },
    { id: "filhos_ir", rot: "Filhos dependentes para IR?", tipo: "sel", op: ["", "Sim", "Não", "Não tem filhos"] },
    { id: "cor", rot: "Autodeclaração de cor/raça", tipo: "sel", op: ["", "Branca", "Preta", "Parda", "Amarela", "Indígena", "Prefere não declarar"] },
    // contato de emergência (pedido de 04/12) — obrigatório para concluir a documentação
    { id: "emerg_nome", rot: "Contato de emergência · nome *", tipo: "text", grupo: "emergencia" },
    { id: "emerg_tel", rot: "Contato de emergência · telefone *", tipo: "tel", grupo: "emergencia" },
    { id: "emerg_parentesco", rot: "Grau de parentesco *", tipo: "sel", grupo: "emergencia", op: T.PARENTESCOS },
  ];
  const exameOk = (item) => ["entregue", "conferido"].includes((rascunho.get(item.id) ?? item.r.docs)?.itens?.exame);
  const docsDe = (item) => rascunho.get(item.id) ?? item.r.docs ?? { itens: {}, dados: {} };
  function docsHtml(item) {
    const d = docsDe(item), pr = T.progressoDocs(d), prazo = prazoDocs(item.r, d), exame = prazoExame(item.r, d), recife = prazoRecife(d), editando = rascunho.has(item.id);
    const linha = (doc) => {
      const v = d.itens?.[doc.id] ?? "pendente";
      const nota = doc.id === "exame" && exame && !exame.feito ? `Prazo: ${exame.limite.toLocaleDateString("pt-BR")} (${T.PRAZO_EXAME_UTEIS} dias úteis)${exame.vencido ? " · ATRASADO" : ""}` : "";
      return `<div class="bt-doc bt-doc-${v}">
        <div class="bt-doc-txt"><b>${esc(doc.rot)}${doc.obrig ? ` <span class="bt-obrig" title="Obrigatório">*</span>` : ""}${d.auto?.[doc.id] && ["entregue", "conferido"].includes(v) ? ` <span class="bt-auto">✓ enviado pelo candidato</span>` : ""}</b>${doc.cond || doc.obs || nota ? `<small${exame?.vencido && nota ? ` class="bt-docs-vencido"` : ""}>${esc([doc.cond, doc.obs, nota].filter(Boolean).join(" "))}</small>` : ""}</div>
        <div class="bt-doc-seg" role="group" aria-label="${esc(doc.rot)}">${Object.entries(T.DOC_STATUS).map(([k, s]) => `<button type="button" data-doc="${doc.id}" data-v="${k}" aria-pressed="${v === k}" style="--cor:${s.cor}">${k === "na" ? "N/A" : s.rot}</button>`).join("")}</div>
      </div>`;
    };
    const naEtapa = ["documentacao", "contratado"].includes(T.etapaAtual(item.r));
    return `<section class="bt-docs"><details class="bt-docs-det"${naEtapa || editando || rascunhoAberto.has(item.id) ? " open" : ""}>
      <summary><h4>Checklist de documentação · FORM 26</h4><span class="bt-docs-resumo">${pr.ok}/${pr.total} obrigatórios${naEtapa ? "" : " · abre de vez na etapa Documentação"}</span></summary>
      ${naEtapa ? "" : `<p class="footnote" style="margin:0 0 10px;">O candidato ainda não chegou na etapa Documentação, mas você já pode adiantar o que ele entregou.</p>`}
      <div class="bt-docs-prog">
        <div class="bt-docs-num"><b>${pr.ok}</b>/${pr.total}<small>obrigatórios entregues</small></div>
        <div class="bt-ader bt-docs-barra"><i style="width:${pr.total ? (pr.ok / pr.total) * 100 : 0}%; background:${pr.completo ? "#2E9E5B" : "#B86A00"}"></i></div>
        <ul class="bt-prazos">
          <li class="${prazo?.vencido && !pr.completo ? "bt-docs-vencido" : ""}"><b>Documentos do candidato</b> ${prazo ? `até ${prazo.limite.toLocaleDateString("pt-BR")}${prazo.vencido && !pr.completo ? " · VENCIDO" : ""}` : `${T.PRAZO_DOCS_UTEIS} dias úteis depois do pedido`}</li>
          <li class="${exame?.vencido ? "bt-docs-vencido" : ""}"><b>Exame admissional</b> ${exame ? (exame.feito ? "✓ feito" : `até ${exame.limite.toLocaleDateString("pt-BR")}${exame.vencido ? " · ATRASADO" : ""}`) : `${T.PRAZO_EXAME_UTEIS} dias úteis depois da aprovação no teste`}</li>
          <li class="${recife?.vencido ? "bt-docs-vencido" : ""}"><b>FORM 47 para Recife</b> ${recife ? (recife.enviado ? `✓ enviado em ${dataBR(`${recife.enviado}T12:00:00`)}` : `até ${recife.limite.toLocaleDateString("pt-BR")}${recife.vencido ? " · ATRASADO" : ""}`) : `${T.DIAS_RECIFE} dias antes da admissão (informe a admissão)`}</li>
        </ul>
      </div>
      ${[["", "Dados da admissão"], ["emergencia", `Contato de emergência ${T.emergenciaOk(d.dados) ? "✓" : "<small>(obrigatório)</small>"}`]].map(([g, tit]) => `
      <div class="bt-docs-grupo">${tit}</div>
      <div class="bt-docs-dados">${DADOS_DOC.filter((x) => (x.grupo || "") === g && (!x.se || d.dados?.[x.se[0]] === x.se[1])).map((x) => `<label class="bt-campo"><span>${esc(x.rot)}</span>${x.tipo === "date"
        ? `<input type="date" class="select" data-dado="${x.id}" min="2020-01-01" max="2099-12-31" value="${esc(d.dados?.[x.id] ?? "")}" />`
        : x.tipo === "sel" ? `<select class="select" data-dado="${x.id}">${x.op.map((o) => `<option${(d.dados?.[x.id] ?? "") === o ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`
        : x.tipo === "num" ? `<input type="number" class="select" data-dado="${x.id}" min="1" max="12" step="1" inputmode="numeric" value="${esc(d.dados?.[x.id] ?? "")}" />`
        : `<input type="${x.tipo}" class="select" data-dado="${x.id}" value="${esc(d.dados?.[x.id] ?? "")}" maxlength="80"${x.tipo === "tel" ? ` inputmode="tel" placeholder="(81) 9 0000-0000"` : ""} />`}</label>`).join("")}</div>`).join("")}
      <div class="bt-docs-grupo">Documentos do candidato <small>(${T.PRAZO_DOCS_UTEIS} dias úteis depois do pedido · * obrigatório)</small></div>
      ${T.DOCS_CANDIDATO.map(linha).join("")}
      <div class="bt-docs-grupo">Responsabilidade da empresa</div>
      ${T.DOCS_EMPRESA.map(linha).join("")}
      ${pr.faltam.length ? `<p class="bt-docs-falta"><b>Faltam:</b> ${pr.faltam.map((x) => esc(x.rot)).join(" · ")}</p>` : `<p class="bt-docs-ok">✓ Todos os documentos obrigatórios entregues.</p>`}
      <div class="bt-docs-acoes">
        <button type="button" class="btn btn-primary" id="bt-docs-salvar"${editando ? "" : " disabled"}>${editando ? "Salvar documentação" : "Documentação salva"}</button>
        <button type="button" class="btn" id="bt-docs-descartar"${editando ? "" : " hidden"}>Descartar alterações</button>
        <button type="button" class="btn" id="bt-docs-imprimir">${ic("imprimir")}Imprimir FORM 26</button>
        <span class="bt-docs-aviso" id="bt-docs-aviso"${editando ? "" : " hidden"}>• alterações não salvas</span>
      </div>
    </details></section>`;
  }
  function ligarDocs(item) {
    document.querySelector(".bt-docs-det")?.addEventListener("toggle", (e) => { if (e.target.open) rascunhoAberto.add(item.id); else rascunhoAberto.delete(item.id); });
    const editar = (fn, ancora) => { const d = structuredClone(docsDe(item)); d.itens ??= {}; d.dados ??= {}; fn(d); rascunho.set(item.id, d); abrirFicha(item.id, ancora); };
    document.querySelectorAll(".bt-ficha [data-doc]").forEach((b) => b.addEventListener("click", () => editar((d) => { d.itens[b.dataset.doc] = b.dataset.v; }, `[data-doc="${b.dataset.doc}"][data-v="${b.dataset.v}"]`)));
    document.querySelectorAll(".bt-ficha [data-dado]").forEach((el) => el.addEventListener("input", () => {
      // sexo muda a exigência da reservista, então redesenha; os outros só guardam o
      // valor (redesenhar a cada tecla tirava o cursor do campo e estragava a data)
      if (el.dataset.dado === "transporte") return editar((d) => { d.dados.transporte = el.value; if (el.value !== "Sim") delete d.dados.passagens; }, '[data-dado="transporte"]');
      if (el.dataset.dado === "sexo") return editar((d) => { d.dados.sexo = el.value; if (el.value === "Feminino") d.itens.reservista = "na"; else if (d.itens.reservista === "na") d.itens.reservista = "pendente"; }, '[data-dado="sexo"]');
      // data pela metade (ano ainda sendo digitado, ex.: 0002) não vai para o rascunho: um redesenho da ficha
      // no meio da digitação devolveria a data errada para o campo (bug de 15/12)
      if (el.type === "date" && el.value && el.value < "1900") return;
      const d = structuredClone(docsDe(item)); d.itens ??= {}; d.dados ??= {}; d.dados[el.dataset.dado] = el.value; rascunho.set(item.id, d);
      const b = document.getElementById("bt-docs-salvar"); b.disabled = false; b.textContent = "Salvar documentação";
      document.getElementById("bt-docs-descartar").hidden = document.getElementById("bt-docs-aviso").hidden = false;
      const novo = document.createElement("div"); novo.innerHTML = docsHtml(item);
      [".bt-docs-prog", ".bt-docs-resumo"].forEach((q) => document.querySelector(`.bt-docs ${q}`)?.replaceWith(novo.querySelector(q)));
    }));
    document.getElementById("bt-docs-descartar")?.addEventListener("click", () => { rascunho.delete(item.id); abrirFicha(item.id); });
    document.getElementById("bt-docs-imprimir")?.addEventListener("click", () => imprimirForm26(item));
    document.getElementById("bt-docs-salvar")?.addEventListener("click", async () => {
      const d = rascunho.get(item.id); if (!d) return;
      const ruim = [...document.querySelectorAll(".bt-ficha input[type=date][data-dado]")].find((x) => !x.validity.valid);
      if (ruim) { ruim.setCustomValidity("Data incompleta ou errada. Use dia, mês e ano com 4 números."); ruim.reportValidity(); ruim.setCustomValidity(""); return; }
      const pr = T.progressoDocs(d);
      rascunho.delete(item.id);
      await salvar(item, (n) => { n.docs = { ...d, atualizado_em: new Date().toISOString(), por: session.nome }; }, `Documentação atualizada: ${pr.ok}/${pr.total} obrigatórios`);
    });
  }
  // FORM 26 preenchido, no mesmo formato do papel (marca X no que foi entregue/conferido)
  function imprimirForm26(item) {
    const r = item?.r ?? { cand: { nome: "", telefone: "" } }, d = item ? docsDe(item) : { itens: {}, dados: {} }, dd = d.dados || {};
    const linhaVazia = "_".repeat(34);
    const marca = (id) => { const v = d.itens?.[id] ?? "pendente"; return v === "conferido" ? "( X ) conf." : v === "entregue" ? "( X )" : v === "na" ? "( N/A )" : "(&nbsp;&nbsp;&nbsp;)"; };
    const lin = (doc) => `<tr><td class="m">${marca(doc.id)}</td><td>${esc(doc.rot.toUpperCase())}${doc.obrig ? " *" : ""}${doc.cond || doc.obs ? `<small> — ${esc([doc.cond, doc.obs].filter(Boolean).join(" "))}</small>` : ""}</td></tr>`;
    const br = (iso) => (iso ? iso.split("-").reverse().join("/") : "____/____/______");
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>FORM 26${r.cand.nome ? ` · ${esc(r.cand.nome)}` : " (em branco)"}</title><style>
      @page { size: A4; margin: 12mm; } body { font: 11px Arial, sans-serif; color: #111; }
      h1 { font-size: 16px; text-align: center; margin: 0 0 4px; } .sub { display: flex; justify-content: space-between; font-weight: bold; margin: 10px 0 4px; }
      table { width: 100%; border-collapse: collapse; } td { border-bottom: 1px solid #ccc; padding: 3px 4px; vertical-align: top; } td.m { width: 70px; white-space: nowrap; font-weight: bold; }
      small { color: #555; } .grade { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 18px; margin-top: 12px; border-top: 2px solid #111; padding-top: 8px; }
      .grade b { display: inline-block; min-width: 120px; } .rod { text-align: right; margin-top: 10px; color: #555; }
    </style></head><body>
      <h1>CHECKLIST DE DOCUMENTAÇÃO PARA ADMISSÃO</h1>
      <div class="sub"><span>Documentações do candidato (até 3 dias antes da admissão)</span><span>Doc. que possuem (*) são obrigatórias</span></div>
      <table>${T.DOCS_CANDIDATO.map(lin).join("")}</table>
      <div class="sub"><span>Documentações de responsabilidade da empresa</span></div>
      <table>${T.DOCS_EMPRESA.map(lin).join("")}</table>
      <div class="grade">
        <div><b>NOME:</b> ${esc(r.cand.nome) || linhaVazia}</div><div><b>TELEFONE:</b> ${esc(r.cand.telefone) || linhaVazia}</div>
        <div><b>FUNÇÃO:</b> ${item ? esc(T.rotFuncao(funcaoDe(r))) : linhaVazia}</div><div><b>ENCAM. EXAME:</b> ${br(dd.exame_em)}</div>
        <div><b>Farda tam.:</b> ${esc(dd.farda || "______")} &nbsp; <b style="min-width:0">Bota tam.:</b> ${esc(dd.bota || "______")}</div><div><b>Admissão prevista:</b> ${br(dd.admissao)}</div>
        <div><b>Alelo:</b> ${esc(dd.alelo || "______")}</div><div><b>Vale-transporte (6%):</b> ${esc(dd.transporte || "______")}${dd.transporte === "Sim" ? ` · ${esc(dd.passagens || "___")} passagem(ns)/dia` : ""}</div>
        <div><b>Seguro-desemprego?</b> ${esc(dd.seguro || "______")}</div><div><b>Filhos dependentes p/ IR?</b> ${esc(dd.filhos_ir || "______")}</div>
        <div><b>Cor/raça (autodeclaração):</b> ${esc(dd.cor || "______")}</div><div><b>Intermunicipal:</b> ${r.deslocamento?.outra_cidade ? `${esc(r.deslocamento.cidade || "sim")}${r.deslocamento.valor !== "" && r.deslocamento.valor != null ? ` · passagem ${dinheiro(passagemMes(r.deslocamento))}/mês` : ""}` : item ? "Não" : "______"}</div>
        <div><b>Contato de emergência:</b> ${esc(dd.emerg_nome || linhaVazia)}</div><div><b>Telefone:</b> ${esc(dd.emerg_tel || "______________")} &nbsp; <b style="min-width:0">Parentesco:</b> ${esc(dd.emerg_parentesco || "__________")}</div>
      </div>
      <div class="rod">FORM. 26/07 · gerado pelo Banco de Talentos em ${new Date().toLocaleString("pt-BR")}</div>
      <script>setTimeout(() => print(), 250);<\/script></body></html>`);
    w.document.close();
  }

  // Botão "Checklist de documentação": quem está em documentação (progresso e
  // prazo), os itens do FORM 26 e a impressão em branco.
  function mostrarChecklist() {
    const modal = document.getElementById("bt-modal");
    const emDoc = daUgb().filter((x) => ["documentacao", "aprovado"].includes(etapaVista(x)))
      .sort((a, b) => (etapaVista(a) === "documentacao" ? 0 : 1) - (etapaVista(b) === "documentacao" ? 0 : 1));
    const item = (doc) => `<li><span>${esc(doc.rot)}${doc.obrig ? ` <b class="bt-obrig">*</b>` : ""}</span>${doc.cond || doc.obs ? `<small>${esc([doc.cond, doc.obs].filter(Boolean).join(" "))}</small>` : ""}</li>`;
    modal.innerHTML = `<div class="bt-fundo" id="bt-fundo"></div>
      <div class="bt-qr-box bt-ck-box" role="dialog" aria-label="Checklist de documentação">
        <button type="button" class="bt-fechar" id="bt-ck-fechar" aria-label="Fechar">✕</button>
        <div class="card-title">Checklist de documentação para admissão · FORM 26</div>
        <p class="footnote">O checklist de cada candidato fica na ficha dele. Ele abre na etapa <b>Documentação</b>, que começa assim que ele é aprovado no teste prático.</p>
        <div class="bt-ck-tit">Candidatos em documentação</div>
        ${emDoc.length ? `<div class="bt-ck-lista">${emDoc.map((x) => { const pr = T.progressoDocs(x.r.docs), pz = prazoDocs(x.r), doc = etapaVista(x) === "documentacao"; return `
          <button type="button" class="bt-ck-cand" data-id="${x.id}">
            <b>${esc(x.r.cand.nome)}</b>
            <span>${doc ? `${pr.ok}/${pr.total} obrigatórios${pz ? ` · prazo ${pz.limite.toLocaleDateString("pt-BR")}${pz.vencido && !pr.completo ? " (vencido)" : ""}` : ""}` : "Aprovado: falta iniciar a documentação"}</span>
            <i><em style="width:${doc && pr.total ? (pr.ok / pr.total) * 100 : 0}%; background:${pr.completo ? "#2E9E5B" : "#B86A00"}"></em></i>
          </button>`; }).join("")}</div>`
          : `<p class="footnote">Ninguém em documentação ainda. Quando um candidato for aprovado no teste prático, ele aparece aqui.</p>`}
        <details class="bt-ck-itens"><summary>Ver os ${T.DOCS_CANDIDATO.length + T.DOCS_EMPRESA.length} itens do FORM 26</summary>
          <div class="bt-ck-tit">Documentos do candidato (até 3 dias antes da admissão)</div><ul>${T.DOCS_CANDIDATO.map(item).join("")}</ul>
          <div class="bt-ck-tit">Responsabilidade da empresa</div><ul>${T.DOCS_EMPRESA.map(item).join("")}</ul>
        </details>
        <button type="button" class="btn" id="bt-ck-branco">${ic("imprimir")}Imprimir FORM 26 em branco</button>
      </div>`;
    const fechar = () => { modal.innerHTML = ""; };
    document.getElementById("bt-fundo").onclick = fechar;
    document.getElementById("bt-ck-fechar").onclick = fechar;
    document.getElementById("bt-ck-branco").onclick = () => imprimirForm26(null);
    modal.querySelectorAll(".bt-ck-cand").forEach((b) => b.addEventListener("click", () => { rascunhoAberto.add(b.dataset.id); abrirFicha(b.dataset.id); }));
  }

  async function acao(item, k, como = "") {
    const obs = document.getElementById("bt-obs")?.value.trim() || "";
    const usaData = ["entrevista", "cpf_ok", "libera_cpf"].includes(k), local = document.getElementById("bt-local")?.value.trim();
    const campo = usaData ? document.getElementById("bt-data") : null, data = campo?.value || "";
    if (campo && !campo.validity.valid) { campo.setCustomValidity("Complete o dia, o mês, o ano e o horário, ou deixe tudo em branco."); campo.reportValidity(); campo.setCustomValidity(""); return; }
    const dataIso = data ? new Date(data).toISOString() : null;
    const agora = new Date().toISOString();
    const passo = {
      entrevista: (s) => { s.etapa = "entrevista"; s.entrevista_em = dataIso; if (local && dataIso) s.entrevista_local = local; if (como) s.convite_em = agora; delete s.entrevista_ok; delete s.bloqueado_ate; delete s.motivo_bloqueio; },
      cpf_ok: (s) => { s.etapa = "teste"; s.teste_em = dataIso; if (local && dataIso) s.teste_local = local; if (como) s.teste_convite_em = agora; },
      libera_cpf: (s) => { s.etapa = "teste"; s.teste_em = dataIso; if (local && dataIso) s.teste_local = local; if (como) s.teste_convite_em = agora; },
      reprova_cpf: (s) => { s.etapa = "bloqueado"; s.motivo_bloqueio = "cpf"; s.bloqueado_ate = T.somaMeses(agora, T.MESES_BLOQUEIO); },
      banco: (s) => { s.etapa = "banco"; },
      reativar: (s) => { s.etapa = item.r.desistencia?.etapa || "triagem"; },
      aprova_entrevista: (s) => { s.entrevista_ok = true; delete s.bloqueado_ate; delete s.motivo_bloqueio; s.etapa = cpfEmDia(item.r) ? "teste" : "verificacao"; },
      reprova_entrevista: (s) => { s.etapa = "eliminado"; s.motivo_eliminacao = "Reprovado na entrevista"; delete s.motivo_bloqueio; delete s.bloqueado_ate; },
      aprova_teste: (s) => { s.etapa = "documentacao"; },
      reprova_teste: (s) => { s.etapa = "eliminado"; s.motivo_eliminacao = "Reprovado no teste prático"; },
      documentacao: (s) => { s.etapa = "documentacao"; },
      contratado: (s) => { s.etapa = "contratado"; },
      contratado_pend: (s) => { s.etapa = "contratado"; },
    }[k];
    const textoObs = [k === "cpf_ok" ? "Verificação de CPF: nada consta" : k === "libera_cpf" ? "Verificação de CPF: liberado na análise humana" : k === "reprova_cpf" ? "Verificação de CPF: reprovado na análise humana" : k === "banco" ? "Aprovado – guardado no Banco de Talentos" : k === "reativar" ? "Processo retomado após desistência" : k === "aprova_entrevista" ? "Aprovado na entrevista" : k === "reprova_entrevista" ? "Reprovado na entrevista" : k === "aprova_teste" ? "Aprovado no teste prático" : k === "reprova_teste" ? "Reprovado no teste prático" : k === "documentacao" ? "Documentação de admissão iniciada" : k === "contratado_pend" ? `Contratado com pendências: ${T.progressoDocs(item.r.docs).faltam.map((d) => d.rot).join("; ")}` : "",
      como, dataIso ? `agendado para ${dataHoraBR(dataIso)}${k === "entrevista" && local ? ` · ${local}` : ""}` : "", obs].filter(Boolean).join(" · ");
    if ((k === "contratado" || k === "contratado_pend") && !exameOk(item)) { msg = "⚠ Exame admissional pendente: não dá para marcar como contratado."; return render(); }
    if (k === "contratado_pend" && rascunho.has(item.id)) { msg = "⚠ Salve a documentação antes de marcar como contratado."; return render(); }
    const ent = rascunhoEnt.get(item.id); // entrevista digitada e ainda não salva vai junto
    await salvar(item, (n) => {
      if (ent) porEntrevista(n, ent);
      n.status ??= { etapa: "triagem", historico: [] }; passo(n.status); n.status.historico.push({ em: agora, etapa: n.status.etapa, por: session.nome, obs: textoObs });
      // começa o checklist com o que já se sabe: teste prático aprovado e currículo recebido
      if (k === "libera_cpf" || k === "reprova_cpf") { n.verificacao = { ...(n.verificacao || {}), decisao: k === "libera_cpf" ? "liberado" : "reprovado", decisao_por: session.nome, decisao_em: agora, decisao_obs: obs }; n.verificacao.parecer = T.situacaoCpf(n.verificacao).parecer; }
      if (k === "reativar") delete n.desistencia;
      if (k === "documentacao" || k === "aprova_teste") n.docs = { dados: {}, ...n.docs, itens: { teste_pratico: "conferido", ...(item.tem_cv ? { curriculo: "entregue" } : {}), cnh: "na", ...n.docs?.itens } };
    }, "", () => { if (ent) limparRascunho(item); entAberta.delete(item.id); passoDig.delete(item.id); abaFicha.delete(item.id); msg = `✓ ${esc(item.r.cand.nome)} agora está em <b>${esc(T.ETAPAS[etapaVista(item)]?.rot)}</b>.`; }, true);
  }

  // versão gravada agora no servidor (outra aba ou outra pessoa salvou depois que esta tela abriu)
  async function maisNova(item) {
    let apos = "";
    do {
      const p = await T.api({ o: "lista", apos }), b = p.itens.find((x) => x.id === item.id);
      if (b) { const r = await T.decifrar(b, acesso.priv); r.triagem ??= item.r.triagem; item.r = r; item.sha = b.sha; return true; }
      apos = p.proximo;
    } while (apos);
    return false;
  }
  // repetir: mudança de etapa pode ser refeita sozinha sobre a versão mais nova
  async function salvar(item, mudar, obsHist, aoSalvar, repetir = false) {
    const novo = structuredClone(item.r);
    mudar(novo);
    if (obsHist) { novo.status ??= { etapa: "triagem", historico: [] }; novo.status.historico.push({ em: new Date().toISOString(), etapa: novo.status.etapa, por: session.nome, obs: obsHist }); }
    document.querySelectorAll(".bt-ficha button, .bt-ficha select").forEach((b) => { b.disabled = true; });
    try {
      const { sha } = await T.api(null, { acao: "atualizar", id: item.id, sha: item.sha, token: acesso.token, registro: await T.cifrar(novo, acesso.pub) });
      item.r = novo; item.sha = sha;
      aoSalvar?.();
    } catch (e) {
      msg = `⚠ Não salvei a alteração de ${esc(item.r.cand.nome)}: ${esc(e.message)}`;
      if (e.status === 409) {
        const etapa = T.etapaAtual(item.r);
        const achou = await maisNova(item).catch(() => false);
        if (achou && repetir && T.etapaAtual(item.r) === etapa) return salvar(item, mudar, obsHist, aoSalvar);
        if (achou) msg = `⚠ A ficha de ${esc(item.r.cand.nome)} tinha sido alterada em outra tela. Já atualizei aqui: confira e clique de novo.`;
      }
      if (e.status === 403) { T.sair(); acesso = null; return entrar(); }
    }
    if (aberto) avisoFicha = msg;
    render();
  }

  // Currículo em foto não tem texto: OCR (tesseract.js, português) no navegador
  // do RH — a foto decifrada não sai do computador — e refaz a triagem.
  async function lerFoto(item) {
    const b = document.getElementById("bt-ocr"); b.disabled = true; b.textContent = "Lendo a foto… (a 1ª vez demora ~30 s)";
    try {
      const env = await T.api({ o: "cv", id: item.id });
      const arq = await T.decifrar(env, acesso.priv);
      if (!window.Tesseract) await new Promise((ok, erro) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js"; s.onload = ok; s.onerror = erro; document.head.append(s); });
      const { data } = await window.Tesseract.recognize(new Blob([T.d64(arq.b64)], { type: arq.tipo }), "por");
      const texto = String(data?.text || "").trim();
      if (!texto) { b.disabled = false; b.textContent = "Não achei texto na foto. Abra o currículo e defina a função à mão."; return; }
      await salvar(item, (n) => {
        n.texto_cv = texto.slice(0, 60000);
        const d = T.dadosDoCv(texto);
        n.cand.email ||= d.email; n.cand.cpf ||= d.cpf; n.cand.cnh ||= d.cnh;
        n.triagem = T.triar(n.cand, n.texto_cv);
      }, "Texto da foto lido (OCR) e triagem refeita");
    } catch (e) { b.disabled = false; b.textContent = `Não consegui ler a foto: ${e.message || e}`; }
  }

  // Mostra o currículo dentro da ficha (PDF num quadro, foto como imagem) e
  // dá os links de abrir/baixar; o arquivo só existe decifrado na memória da aba.
  async function abrirCv(item) {
    const b = document.getElementById("bt-cv"); b.disabled = true; b.textContent = "Abrindo…";
    try {
      const env = await T.api({ o: "cv", id: item.id });
      const arq = await T.decifrar(env, acesso.priv);
      const url = URL.createObjectURL(new Blob([T.d64(arq.b64)], { type: arq.tipo }));
      const pdf = arq.tipo === "application/pdf";
      b.outerHTML = `<div class="bt-cv">
        ${pdf ? `<iframe src="${url}" title="Currículo" class="bt-cv-quadro"></iframe>` : `<img src="${url}" alt="Currículo" class="bt-cv-img" />`}
        <div class="bt-cv-links"><a class="btn" href="${url}" target="_blank" rel="noopener">Abrir em outra aba</a><a class="btn" href="${url}" download="${esc(arq.nome || "curriculo")}">Baixar</a></div></div>`;
    } catch (e) { b.disabled = false; b.textContent = `Erro ao abrir: ${e.message}`; }
  }

  // ---------- QR code: cartaz com a marca ----------
  // Pedido de 03/12: a imagem antiga cortava o texto; agora é um cartaz 1080x1500
  // (bom pra imprimir em A4 e mandar no WhatsApp) com a logo da Viana & Moura,
  // desenhada com a mesma geometria do LOGO_MARK_SVG de js/app.js, e a logo
  // também no centro do QR (correção de erro "H" aguenta até 30% coberto).
  const LOGO = {
    linhas: [[36, 48, 36, 60], [80, 3, 80, 11]],
    poligonos: [
      [23, 64, 36, 72, 36, 94, 23, 86], [36, 72, 49, 64, 49, 86, 36, 94], [23, 89, 36, 97, 36, 119, 23, 111], [36, 97, 49, 89, 49, 111, 36, 119],
      [23, 114, 36, 122, 36, 144, 23, 136], [36, 122, 49, 114, 49, 136, 36, 144], [23, 139, 36, 147, 36, 169, 23, 161], [36, 147, 49, 139, 49, 161, 36, 169],
      [67, 14, 80, 22, 80, 44, 67, 36], [80, 22, 93, 14, 93, 36, 80, 44], [67, 39, 80, 47, 80, 69, 67, 61], [80, 47, 93, 39, 93, 61, 80, 69],
      [67, 64, 80, 72, 80, 94, 67, 86], [80, 72, 93, 64, 93, 86, 80, 94], [67, 89, 80, 97, 80, 119, 67, 111], [80, 97, 93, 89, 93, 111, 80, 119],
      [67, 114, 80, 122, 80, 144, 67, 136], [80, 122, 93, 114, 93, 136, 80, 144], [67, 139, 80, 147, 80, 169, 67, 161], [80, 147, 93, 139, 93, 161, 80, 169],
    ],
  };
  // logo com altura h, canto superior esquerdo em (x, y); face esquerda mais clara, como volume
  function desenharLogo(g, x, y, h, cor, corSombra = cor) {
    const esc_ = h / 172;
    g.save(); g.translate(x - 16 * esc_, y); g.scale(esc_, esc_);
    LOGO.poligonos.forEach((p, i) => {
      g.beginPath(); g.moveTo(p[0], p[1]); for (let j = 2; j < p.length; j += 2) g.lineTo(p[j], p[j + 1]); g.closePath();
      g.fillStyle = i % 2 ? corSombra : cor; g.fill();
    });
    g.strokeStyle = cor; g.lineWidth = 1.6; g.lineCap = "round";
    LOGO.linhas.forEach(([a, b, c, d]) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); });
    g.restore();
    return (84 / 172) * h; // largura
  }
  const retRedondo = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
  // texto que diminui a fonte até caber em `max` px
  function textoCabe(g, txt, x, y, max, tam, peso = "700", familia = "Bahnschrift, 'Arial Narrow', Arial, sans-serif") {
    let t = tam;
    do { g.font = `${peso} ${t}px ${familia}`; t -= 2; } while (g.measureText(txt).width > max && t > 10);
    g.fillText(txt, x, y);
  }

  function cartaz(qr, { olhos = true, selo = true } = {}) {
    const W = 1080, H = 1500, CREME = "#FFF7EC", OURO = "#E3B354", OURO_ESC = "#B9862E", VINHO = "#7E2C2F";
    const cv = Object.assign(document.createElement("canvas"), { width: W, height: H });
    const g = cv.getContext("2d");
    // fundo vinho com brilho e círculos, como os cartões do site
    const fundo = g.createLinearGradient(0, 0, W, H); fundo.addColorStop(0, "#5E1E21"); fundo.addColorStop(0.55, "#8E3236"); fundo.addColorStop(1, "#A23A3E");
    g.fillStyle = fundo; g.fillRect(0, 0, W, H);
    g.fillStyle = "rgba(255,255,255,.05)";
    [[W - 60, 120, 260], [80, H - 140, 220], [W - 140, H - 380, 120]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); });
    g.globalAlpha = 0.07; desenharLogo(g, W - 300, 230, 560, CREME); g.globalAlpha = 1;
    // faixa dourada no topo
    g.fillStyle = OURO; g.fillRect(0, 0, W, 14);

    // marca
    const lw = desenharLogo(g, 80, 70, 130, OURO, OURO_ESC);
    g.textAlign = "left"; g.textBaseline = "alphabetic";
    g.fillStyle = CREME; textoCabe(g, "VIANA & MOURA", 80 + lw + 26, 140, 560, 58, "800");
    g.fillStyle = OURO; textoCabe(g, "C O N S T R U Ç Õ E S", 80 + lw + 28, 182, 560, 26, "600", "Arial, sans-serif");

    // chamada
    g.fillStyle = OURO; textoCabe(g, "BANCO DE TALENTOS · VAGAS PARA OBRA", 80, 292, W - 160, 30, "700", "Arial, sans-serif");
    g.fillStyle = CREME; textoCabe(g, "Trabalhe com a gente!", 76, 380, W - 160, 104, "800");
    g.fillStyle = "rgba(255,247,236,.85)"; textoCabe(g, "Envie seu currículo pelo celular em 3 minutos.", 80, 438, W - 160, 34, "500", "Arial, sans-serif");

    // funções em "pílulas"
    const funcoes = ["Servente", "Servente prático", "Pedreiro", "Serviços gerais", "Aux. de suprimentos", "Pintor", "Eletricista", "Marceneiro", "Jovem aprendiz"];
    g.font = "600 26px Arial, sans-serif";
    let px = 80, py = 486;
    funcoes.forEach((f) => {
      const w = g.measureText(f).width + 36;
      if (px + w > W - 80) { px = 80; py += 56; }
      retRedondo(g, px, py, w, 44, 22); g.fillStyle = f === "e mais" ? "rgba(227,179,84,.22)" : "rgba(255,247,236,.13)"; g.fill();
      g.strokeStyle = "rgba(227,179,84,.55)"; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = CREME; g.fillText(f, px + 18, py + 31); px += w + 12;
    });

    // cartão branco com o QR
    // cartão do tamanho exato do QR (módulos inteiros) + legenda
    const n = qr.getModuleCount(), mod = Math.floor(560 / n), lq = n * mod;
    const cy = py + 80, cw = lq + 88, cx = (W - cw) / 2, ch = 44 + lq + 84;
    g.save(); g.shadowColor = "rgba(20,5,5,.45)"; g.shadowBlur = 40; g.shadowOffsetY = 14;
    retRedondo(g, cx, cy, cw, ch, 34); g.fillStyle = "#FFFFFF"; g.fill(); g.restore();
    const qx = cx + 44, qy = cy + 44;
    g.fillStyle = "#2B1414";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect(qx + x * mod, qy + y * mod, mod, mod);
    // olhos do QR em vinho
    if (olhos) [[0, 0], [n - 7, 0], [0, n - 7]].forEach(([ox, oy]) => {
      g.fillStyle = "#FFFFFF"; g.fillRect(qx + ox * mod, qy + oy * mod, 7 * mod, 7 * mod);
      // quadrados (arredondar atrapalhou leitores de QR nos testes); só a cor muda
      g.fillStyle = VINHO; g.fillRect(qx + ox * mod, qy + oy * mod, 7 * mod, 7 * mod);
      g.fillStyle = "#FFFFFF"; g.fillRect(qx + (ox + 1) * mod, qy + (oy + 1) * mod, 5 * mod, 5 * mod);
      g.fillStyle = VINHO; g.fillRect(qx + (ox + 2) * mod, qy + (oy + 2) * mod, 3 * mod, 3 * mod);
    });
    // selo da logo no meio do QR (até ~20% da área; o nível H recupera 30%)
    const sl = Math.round(n * mod * 0.22), sx = qx + (n * mod - sl) / 2, sy = qy + (n * mod - sl) / 2;
    if (selo) {
    retRedondo(g, sx - 10, sy - 10, sl + 20, sl + 20, 22); g.fillStyle = "#FFFFFF"; g.fill();
    retRedondo(g, sx, sy, sl, sl, 16); g.fillStyle = VINHO; g.fill();
    const lh = sl * 0.78; desenharLogo(g, sx + (sl - (84 / 172) * lh) / 2, sy + (sl - lh) / 2, lh, OURO, OURO_ESC);
    }
    g.textAlign = "center"; g.fillStyle = VINHO;
    textoCabe(g, "Aponte a câmera do celular aqui", W / 2, qy + lq + 54, cw - 60, 34, "700", "Arial, sans-serif");

    // passos
    const passos = ["Escaneie", "Preencha", "Envie o currículo"], by = Math.min(cy + ch + 74, H - 150), bw = (W - 160 - 40) / 3;
    passos.forEach((t, i) => {
      const bx = 80 + i * (bw + 20);
      g.beginPath(); g.arc(bx + 34, by, 30, 0, Math.PI * 2); g.fillStyle = OURO; g.fill();
      g.fillStyle = VINHO; g.textAlign = "center"; g.font = "800 32px Bahnschrift, Arial, sans-serif"; g.fillText(String(i + 1), bx + 34, by + 11);
      g.fillStyle = CREME; g.textAlign = "left"; textoCabe(g, t, bx + 76, by + 11, bw - 80, 30, "700", "Arial, sans-serif");
    });

    // rodapé com o link
    g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(0, H - 92, W, 92);
    g.fillStyle = "rgba(255,247,236,.8)"; g.textAlign = "center";
    textoCabe(g, LINK_PUBLICO.replace(/^https?:\/\//, ""), W / 2, H - 38, W - 120, 28, "600", "Arial, sans-serif");
    return cv;
  }

  async function mostrarQr() {
    const modal = document.getElementById("bt-modal");
    modal.innerHTML = `<div class="bt-fundo" id="bt-fundo"></div><div class="bt-qr-box" role="dialog" aria-label="QR code"><p class="footnote">Gerando…</p></div>`;
    const box = modal.querySelector(".bt-qr-box");
    const fechar = () => { modal.innerHTML = ""; };
    document.getElementById("bt-fundo").onclick = fechar;
    try {
      if (!window.qrcode) await new Promise((ok, erro) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js"; s.onload = ok; s.onerror = erro; document.head.append(s); });
      const qr = window.qrcode(0, "H"); qr.addData(LINK_PUBLICO); qr.make();
      const png = cartaz(qr).toDataURL("image/png");
      box.innerHTML = `
        <button type="button" class="bt-fechar" id="bt-qr-fechar" aria-label="Fechar">✕</button>
        <div class="card-title">Cartaz com QR code para candidatos · ${UGB}</div>
        <p class="footnote">Imprima e cole na obra, ou mande a imagem no WhatsApp. Quem escanear abre o formulário e envia o currículo; não vê os outros candidatos.</p>
        <img src="${png}" alt="Cartaz Trabalhe com a gente, com QR code para enviar currículo" class="bt-qr-img" />
        <div class="bt-qr-botoes">
          <a class="btn btn-primary" href="${png}" download="cartaz-banco-de-talentos-${UGB}.png">${ic("baixar")}Baixar cartaz</a>
          <button type="button" class="btn" id="bt-imprimir">${ic("imprimir")}Imprimir</button>
        </div>
        <div class="bt-link"><input class="select" readonly value="${esc(LINK_PUBLICO)}" id="bt-link" /><button type="button" class="btn" id="bt-copiar">Copiar link</button></div>`;
      document.getElementById("bt-qr-fechar").onclick = fechar;
      document.getElementById("bt-copiar").onclick = async (e) => { try { await navigator.clipboard.writeText(LINK_PUBLICO); e.target.textContent = "Copiado ✓"; } catch { document.getElementById("bt-link").select(); } };
      document.getElementById("bt-imprimir").onclick = () => {
        const w = window.open("", "_blank");
        if (!w) return;
        w.document.write(`<!doctype html><title>Cartaz Banco de Talentos</title><style>@page{size:A4;margin:8mm}html,body{margin:0;height:100%}body{display:flex;align-items:center;justify-content:center}img{max-width:100%;max-height:100%}</style><img src="${png}" onload="setTimeout(()=>print(),200)">`);
        w.document.close();
      };
    } catch {
      box.innerHTML = `<button type="button" class="bt-fechar" id="bt-qr-fechar">✕</button><p>Não consegui gerar o QR code agora. O link para os candidatos é:</p><p><b>${esc(LINK_PUBLICO)}</b></p>`;
      document.getElementById("bt-qr-fechar").onclick = fechar;
    }
  }

  entrar();
})();
