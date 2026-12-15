"use strict";
// Envio dos documentos de admissão pelo candidato (documentos.html, pedido de
// 08/12/2026). O RH gera o link na ficha: documentos.html#c=<id>&k=<chave>. A
// chave vai depois do # para não aparecer em registros de acesso. Cada arquivo
// sai do celular já cifrado; por este link só dá para enviar, não para ler.
(async function () {
  const T = window.TALENTOS;
  const main = document.getElementById("principal");
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const h = new URLSearchParams(location.hash.slice(1)), id = h.get("c") || "", chave = h.get("k") || "";
  const aviso = (t) => { main.innerHTML = `<div class="bloco"><div class="erro" style="margin:0;">${esc(t)}</div></div>`; };
  addEventListener("hashchange", () => location.reload());
  const previa = location.hash === "#previa"; // teste aberto pelo RH: funciona igual, mas não grava nada
  if (!previa && (!id || !chave)) return aviso("Link incompleto. Abra o link que a equipe da Viana & Moura mandou no seu WhatsApp.");

  let pub, enviados = {}, nome = previa ? "Nome do Candidato" : "";
  if (!previa) try {
    pub = await T.publica();
    const j = await T.api(null, { acao: "docs_enviados", id, chave });
    enviados = j.enviados;
    if (j.nome) nome = await T.decifrarNome(j.nome, chave).catch(() => "");
  } catch (e) { return aviso(e.status === 403 || e.status === 400 ? "Este link não vale mais. Peça um link novo para a equipe da Viana & Moura." : "Não consegui abrir agora. Verifique a internet e tente de novo."); }

  // ---------- dados para a ficha de cadastro (FORM 47), pedido de 15/12 ----------
  // A pessoa preenche aqui o que só ela sabe (endereço, conta, filiação, filhos…)
  // e o RH recebe tudo já no formulário da ficha. Rascunho fica só neste celular.
  const F47 = window.FORM47, RASC = `f47:${id || "previa"}`;
  const OPCIONAIS = ["Habilitação (CNH)", "Certificado militar (homens)", "Cônjuge", "Filho(a) 1", "Filho(a) 2", "Filho(a) 3", "Filho(a) 4"];
  let rasc = {};
  try { rasc = JSON.parse(localStorage.getItem(RASC) || "{}"); } catch { rasc = {}; }
  if (!rasc.nome && nome) rasc.nome = nome;
  function cadastroHtml() {
    const campo = (c) => {
      const v = rasc[c.id] ?? "", rot = `${esc(c.rot)}${c.obrig ? " <em>*</em>" : ""}`;
      const input = c.tipo === "lista" ? `<select name="${c.id}"><option value="">Escolha…</option>${F47.LISTAS[c.lista].map((o) => `<option${o === v ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`
        : c.tipo === "data" ? `<input type="date" name="${c.id}" min="1900-01-01" max="2099-12-31" value="${esc(v)}">`
        : `<input type="${c.tipo === "email" ? "email" : c.id === "fone" ? "tel" : "text"}" name="${c.id}" maxlength="120" value="${esc(v)}"${c.tipo === "num" ? ' inputmode="numeric"' : ""}>`;
      return `<label class="campo"><span>${rot}</span>${input}</label>`;
    };
    const grupo = (g) => {
      const cs = F47.CAMPOS.filter((c) => c.cand && c.grupo === g);
      if (!cs.length) return "";
      return OPCIONAIS.includes(g)
        ? `<details class="grupo"${cs.some((c) => rasc[c.id]) ? " open" : ""}><summary>${esc(g)} <small>(se tiver)</small></summary>${cs.map(campo).join("")}</details>`
        : `<h3 class="grupo-tit">${esc(g)}</h3>${cs.map(campo).join("")}`;
    };
    return `<form class="bloco" id="cad" novalidate><h2><span class="n">4</span>Seus dados para a ficha de cadastro</h2>
      <p class="dica" style="margin:0 0 12px;">Preencha igual aos seus documentos. Os itens com * são obrigatórios. O que você digitar fica guardado neste celular até enviar.</p>
      ${F47.GRUPOS.map(grupo).join("")}
      <div class="erro" id="cad-erro" hidden></div>
      <button type="submit" class="enviar">${enviados.cadastro ? "Dados enviados ✓ · enviar de novo" : "Enviar meus dados"}</button></form>`;
  }

  // só os obrigatórios (pedido de 08/12)
  const docs = T.DOCS_CANDIDATO.filter((d) => d.obrig);
  const sempre = docs.filter((d) => !d.cond), homens = docs.filter((d) => d.homens), casos = docs.filter((d) => d.cond && !d.homens);
  const situacao = (n) => (n ? `✓ ${n} arquivo${n > 1 ? "s" : ""} ${previa ? "lido" : "enviado"}${n > 1 ? "s" : ""}${previa ? " (teste, não gravou)" : ""}` : "");
  const linha = (d) => `<div class="doc${enviados[d.id] ? " ok" : ""}" data-doc="${d.id}">
      <div><b>${esc(d.rot.replace(/ \(cópia\)/, ""))}</b>${d.cond || d.obs ? `<small>${esc([d.cond, d.obs].filter(Boolean).join(" "))}</small>` : ""}<span class="sit" role="status">${situacao(enviados[d.id])}</span></div>
      <label class="botao"><input type="file" accept="application/pdf,image/*" multiple><span>${enviados[d.id] ? "Enviar mais" : "Enviar"}</span></label></div>`;
  main.innerHTML = `${previa ? `<div class="bloco teste"><b>PÁGINA DE TESTE · nada é gravado</b><br>Os botões funcionam, mas o arquivo não chega ao RH. Para enviar de verdade, gere o link do candidato na ficha dele.</div>` : ""}
    <div class="bloco">${nome ? `<p class="dono">Documentos de <b>${esc(nome)}</b><small>Não é você? Não envie nada e avise a equipe da Viana &amp; Moura.</small></p>` : ""}<p class="progresso" id="prog"></p><p class="dica">Toque em <b>Enviar</b> e tire uma foto ou escolha o arquivo. Se tiver frente e verso, mande as duas fotos. Pode parar e continuar depois pelo mesmo link.</p></div>
    <div class="bloco"><h2><span class="n">1</span>Obrigatórios</h2>${[...sempre, ...homens].map(linha).join("")}</div>
    <div class="bloco"><h2><span class="n">2</span>Só se for o seu caso</h2>${casos.map(linha).join("")}</div>
    <form class="bloco" id="emerg" novalidate><h2><span class="n">3</span>Contato de emergência</h2>
      <p class="dica" style="margin:0 0 12px;">Para quem devemos ligar se acontecer alguma coisa?</p>
      <label class="campo"><span>Nome <em>*</em></span><input type="text" name="nome" maxlength="80"></label>
      <label class="campo"><span>Telefone com DDD <em>*</em></span><input type="tel" name="tel" inputmode="tel" maxlength="20" placeholder="(81) 9 0000-0000"></label>
      <label class="campo"><span>O que é seu? <em>*</em></span><select name="parentesco">${T.PARENTESCOS.map((p) => `<option value="${esc(p)}">${esc(p || "Escolha…")}</option>`).join("")}</select></label>
      <div class="erro" id="emerg-erro" hidden></div>
      <button type="submit" class="enviar">${enviados.emergencia ? "Contato enviado ✓ · enviar outro" : "Enviar contato"}</button></form>
    ${F47 ? cadastroHtml() : ""}
    <p class="rodape">Seus documentos saem do celular protegidos (criptografados) e são usados só para a sua admissão. Só a equipe da Viana &amp; Moura consegue abrir.</p>`;

  const progresso = () => {
    const ok = sempre.filter((d) => enviados[d.id]).length + (enviados.emergencia ? 1 : 0), total = sempre.length + 1;
    document.getElementById("prog").innerHTML = ok === total ? `<b>✓ Quase pronto!</b> ${homens.some((d) => !enviados[d.id]) ? "Se você é homem, falta a carteira de reservista. " : ""}Veja se algum item da parte 2 é o seu caso.` : `<b>${ok} de ${total}</b> obrigatórios enviados`;
  };
  progresso();

  const mandar = async (doc, conteudo) => {
    if (!previa) await T.api(null, { acao: "enviar_doc", id, chave, doc, arquivo: await T.cifrar(conteudo, pub) });
    enviados[doc] = (enviados[doc] || 0) + 1;
    progresso();
  };

  // um envio por vez, mesmo que a pessoa toque em vários itens
  let fila = Promise.resolve(), pendentes = 0;
  addEventListener("beforeunload", (e) => { if (pendentes) e.preventDefault(); });
  main.querySelectorAll(".doc input").forEach((campo) => campo.addEventListener("change", () => {
    const arquivos = [...campo.files], caixa = campo.closest(".doc"), sit = caixa.querySelector(".sit"), rot = caixa.querySelector(".botao span");
    campo.value = "";
    if (!arquivos.length) return;
    campo.disabled = true; caixa.classList.remove("ruim"); sit.textContent = "Aguardando…"; pendentes++;
    fila = fila.then(async () => {
      const falhas = [];
      for (const [i, f] of arquivos.entries()) {
        sit.textContent = `Enviando${arquivos.length > 1 ? ` ${i + 1} de ${arquivos.length}` : ""}…`;
        try { await mandar(caixa.dataset.doc, (await T.lerArquivo(f, { semTexto: true })).arquivo); }
        catch (e) { falhas.push(e instanceof TypeError ? "Sem internet. Tente de novo." : e.message); }
      }
      const n = enviados[caixa.dataset.doc];
      caixa.classList.toggle("ok", !!n); caixa.classList.toggle("ruim", !!falhas.length);
      sit.textContent = [situacao(n), falhas.length ? `${falhas.length} não foi enviado: ${falhas[0]}` : ""].filter(Boolean).join(" · ");
      rot.textContent = n ? "Enviar mais" : "Enviar";
      campo.disabled = false; pendentes--;
    });
  }));

  const cad = document.getElementById("cad");
  if (cad) {
    const valores = () => Object.fromEntries([...cad.elements].filter((el) => el.name).map((el) => [el.name, el.value.trim()]).filter(([, v]) => v));
    cad.addEventListener("input", () => { try { localStorage.setItem(RASC, JSON.stringify(valores())); } catch { /* sem espaço: segue sem rascunho */ } document.getElementById("cad-erro").hidden = true; });
    cad.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const v = valores(), e = document.getElementById("cad-erro"), b = cad.querySelector("button[type=submit]");
      const falta = F47.CAMPOS.filter((c) => c.cand && c.obrig && !v[c.id]);
      if (falta.length && !e.dataset.avisado) {
        e.hidden = false; e.dataset.avisado = "1";
        e.textContent = `Faltam ${falta.length} item(ns) obrigatório(s): ${falta.slice(0, 6).map((c) => c.rot).join(", ")}${falta.length > 6 ? "…" : ""}. Se não souber agora, toque em Enviar de novo: manda o que já tem e depois você completa.`;
        cad.querySelector(`[name="${falta[0].id}"]`)?.focus();
        return;
      }
      b.disabled = true; b.textContent = "Enviando…";
      try { await mandar("cadastro", { cadastro: v }); e.hidden = true; delete e.dataset.avisado; b.textContent = previa ? "Teste ok (não gravou)" : "Dados enviados ✓ · enviar de novo"; }
      catch (err) { e.hidden = false; e.textContent = err instanceof TypeError ? "Sem internet. Tente de novo." : err.message; b.textContent = "Enviar meus dados"; }
      b.disabled = false;
    });
  }

  const f = document.getElementById("emerg"), erro = document.getElementById("emerg-erro");
  f.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const d = { emerg_nome: f.nome.value.trim(), emerg_tel: f.tel.value.trim(), emerg_parentesco: f.parentesco.value }, b = f.querySelector("button");
    erro.hidden = T.emergenciaOk(d);
    if (!erro.hidden) { erro.textContent = "Preencha nome, telefone com DDD e o que a pessoa é sua."; return; }
    b.disabled = true; b.textContent = "Enviando…";
    try { await mandar("emergencia", d); b.textContent = previa ? "Teste ok (não gravou)" : "Contato enviado ✓ · enviar outro"; }
    catch (e) { erro.hidden = false; erro.textContent = e instanceof TypeError ? "Sem internet. Tente de novo." : e.message; b.textContent = "Enviar contato"; }
    b.disabled = false;
  });
})();
