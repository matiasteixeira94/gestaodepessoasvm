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

  // A ficha de cadastro (FORM 47) é preenchida só pelo DP (pedido de 17/12): aqui o
  // candidato manda os documentos e o contato de emergência. Apaga o rascunho que a
  // versão anterior guardava neste celular.
  try { Object.keys(localStorage).filter((k) => k.startsWith("f47:")).forEach((k) => localStorage.removeItem(k)); } catch { /* sem acesso ao armazenamento */ }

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
