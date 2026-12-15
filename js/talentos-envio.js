"use strict";
// Banco de Talentos · envio de currículo (talentos.html, link do QR code).
// Pedido de 03/12: o candidato só manda o currículo (PDF ou foto) com nome e
// WhatsApp — a triagem sai do próprio currículo (TALENTOS.triar). Nome e
// WhatsApp ficam obrigatórios porque currículo em foto não tem texto legível
// na hora (o RH lê depois com "Ler texto da foto") e o RH precisa do contato.
// Sem login: monta o registro, faz a triagem no celular, cifra com a chave
// pública e manda pra api/talentos.js. ?rh=1 marca a origem como "RH".
(async function () {
  const T = window.TALENTOS;
  const main = document.getElementById("principal");
  const origemRh = new URLSearchParams(location.search).has("rh");
  const ugb = window.UGBS.find((u) => u.chave === new URLSearchParams(location.search).get("ugb"))?.chave ?? window.UGB_PADRAO; // obra do QR code
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  let pub;
  try { pub = await T.publica(); } catch (e) {
    main.innerHTML = `<div class="bloco"><div class="erro">O envio de currículos ainda não está disponível. Tente de novo mais tarde.</div></div>`;
    return;
  }

  main.innerHTML = `
    <form id="f" novalidate>
      <div class="bloco">
        <h2><span class="n">1</span>${origemRh ? `Currículo · obra ${ugb}` : "Seu currículo"}</h2>
        <label class="arquivo" id="caixa-arquivo"><input type="file" name="arquivo" accept="application/pdf,image/*">
          <span class="arq-icone" id="arq-icone">📄</span>
          <b id="arq-titulo">Toque aqui para enviar o currículo</b><small id="arq-sub">PDF ou foto do currículo · até 25 MB</small></label>
      </div>
      <div class="bloco">
        <h2><span class="n">2</span>Como falamos com você?</h2>
        <label class="campo"><span>Nome completo <em>*</em></span><input type="text" name="nome" autocomplete="name" required maxlength="90"></label>
        <label class="campo"><span>WhatsApp <em>*</em></span><input type="tel" name="telefone" autocomplete="tel" inputmode="tel" placeholder="(81) 9 0000-0000" required maxlength="20"></label>
        <label class="campo"><span>Alguém indicou você? Nome de quem indicou (opcional)</span><input type="text" name="indicacao" maxlength="80" placeholder="Ex.: João, pedreiro da obra"></label>
        <label class="lgpd"><input type="checkbox" name="lgpd" required><span>Autorizo a Viana &amp; Moura a guardar meus dados e meu currículo para processos seletivos, pelo prazo de até 2 anos. Posso pedir a exclusão a qualquer momento.</span></label>
      </div>
      <div id="erro" class="erro" hidden></div>
      <button type="submit" class="enviar" id="btn">Enviar currículo</button>
      <p class="rodape">Seu currículo sai do celular protegido (criptografado). Só a equipe de seleção consegue ler.</p>
    </form>`;

  const f = document.getElementById("f");
  let lido = null;
  // aviso de "Falta: …" some assim que a pessoa mexe no formulário
  ["input", "change"].forEach((ev) => f.addEventListener(ev, () => { document.getElementById("erro").hidden = true; }));
  f.arquivo.addEventListener("change", async () => {
    const file = f.arquivo.files[0];
    const caixa = document.getElementById("caixa-arquivo"), tit = document.getElementById("arq-titulo"), sub = document.getElementById("arq-sub"), ic = document.getElementById("arq-icone");
    lido = null; caixa.classList.remove("ok");
    if (!file) return;
    tit.textContent = "Lendo o currículo…"; ic.textContent = "⏳";
    try {
      lido = await T.lerArquivo(file);
      caixa.classList.add("ok"); ic.textContent = "✅";
      tit.textContent = file.name.length > 40 ? `${file.name.slice(0, 37)}…` : file.name;
      sub.textContent = "Currículo pronto. Toque para trocar o arquivo.";
      // nome do PDF: primeira linha com 2+ palavras só de letras (ajuda a preencher)
      if (!f.nome.value && lido.texto) {
        const nome = lido.texto.split(/\n|  +/).map((l) => l.trim()).find((l) => /^[A-Za-zÀ-ÿ]+(\s+[A-Za-zÀ-ÿ]+){1,5}$/.test(l) && !/curr[ií]culo|vitae|dados pessoais/i.test(l));
        if (nome) f.nome.value = nome.toLowerCase().replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase()).replace(/\b(Da|De|Do|Das|Dos|E)\b/g, (m) => m.toLowerCase());
      }
      if (!f.telefone.value && lido.texto) {
        const tel = (lido.texto.match(/\(?\d{2}\)?\s*9?\s*\d{4}[-\s.]?\d{4}/) || [])[0];
        if (tel) f.telefone.value = tel;
      }
    } catch (e) {
      f.arquivo.value = ""; ic.textContent = "📄";
      tit.textContent = "Toque aqui para enviar o currículo";
      sub.textContent = e.message;
    }
  });

  f.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const erro = document.getElementById("erro"), btn = document.getElementById("btn");
    const v = (n) => String(f[n]?.value ?? "").trim();
    const falta = [];
    if (!lido) falta.push("o currículo (PDF ou foto)");
    if (v("nome").split(/\s+/).length < 2) falta.push("nome completo");
    if (v("telefone").replace(/\D/g, "").length < 10) falta.push("WhatsApp com DDD");
    if (!f.lgpd.checked) falta.push("a autorização");
    if (falta.length) { erro.hidden = false; erro.textContent = `Falta: ${falta.join(", ")}.`; erro.scrollIntoView({ block: "center" }); return; }
    erro.hidden = true; btn.disabled = true; btn.textContent = "Enviando…";
    const doCv = T.dadosDoCv(lido.texto);
    const cand = { nome: v("nome").replace(/\s+/g, " "), telefone: v("telefone"), email: doCv.email, cpf: doCv.cpf, cnh: doCv.cnh };
    const agora = new Date().toISOString();
    const registro = {
      cand, ugb, origem: origemRh ? "RH" : "QR code", enviado_em: agora, consentimento_lgpd: agora, indicacao: v("indicacao").replace(/\s+/g, " "),
      texto_cv: lido.texto, arquivo: { nome: lido.arquivo.nome, tipo: lido.arquivo.tipo },
      triagem: T.triar(cand, lido.texto),
      status: { etapa: "triagem", historico: [{ em: agora, etapa: "triagem", obs: origemRh ? "Cadastrado pelo RH" : "Currículo enviado pelo QR code" }] },
    };
    try {
      await T.api(null, { acao: "enviar", registro: await T.cifrar(registro, pub), cv: await T.cifrar(lido.arquivo, pub) });
      main.innerHTML = `<div class="bloco fim"><div class="ok">✓</div><h2>Currículo enviado!</h2>
        <p>Obrigado, ${esc(cand.nome.split(" ")[0])}. Nossa equipe vai analisar e, se o seu perfil combinar com uma vaga, entramos em contato pelo WhatsApp <b>${esc(cand.telefone)}</b>.</p>
        ${origemRh ? `<p><a href="talentos.html?rh=1&ugb=${ugb}">Cadastrar outro currículo</a></p>` : ""}</div>`;
      window.scrollTo({ top: 0 });
    } catch (e) {
      btn.disabled = false; btn.textContent = "Enviar currículo";
      erro.hidden = false; erro.textContent = e.message || "Não consegui enviar. Verifique a internet e tente de novo.";
    }
  });
})();
