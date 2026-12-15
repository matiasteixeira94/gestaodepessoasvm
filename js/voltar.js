"use strict";
// Botão "Voltar" em todas as telas (pedido de 15/12). Volta para a tela anterior
// do próprio sistema. Se a tela foi aberta direto (link do WhatsApp, QR code, aba
// nova), vai para `padrao`; sem `padrao`, o botão não aparece, porque não há para
// onde voltar. A tela de login nunca conta como anterior: com a sessão aberta ela
// manda de novo para a escolha da obra.
window.GPVoltar = (() => {
  const LOGIN = /\/(inicio\.html)?$/;
  function temAnterior() {
    try {
      const r = new URL(document.referrer);
      return r.origin === location.origin && r.pathname !== location.pathname && !LOGIN.test(r.pathname) && history.length > 1;
    } catch { return false; }
  }
  function voltar(padrao) {
    if (temAnterior()) history.back();
    else if (padrao) location.href = padrao;
  }
  let estilo = false;
  function botao(padrao, { claro = false } = {}) {
    if (!padrao && !temAnterior()) return null;
    if (!estilo) {
      estilo = true;
      const s = document.createElement("style");
      s.textContent = `.gp-voltar { display: inline-flex; align-items: center; gap: 6px; padding: 7px 13px 7px 9px; border-radius: 999px; border: 1px solid color-mix(in srgb, currentColor 28%, transparent); background: transparent; color: inherit; font: inherit; font-size: 13.5px; font-weight: 600; line-height: 1; cursor: pointer; }
.gp-voltar:hover { background: color-mix(in srgb, currentColor 10%, transparent); }
.gp-voltar:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.gp-voltar svg { width: 16px; height: 16px; flex: none; }
.gp-voltar.claro { color: #fff; border-color: rgba(255, 255, 255, .45); }`;
      document.head.append(s);
    }
    const b = document.createElement("button");
    b.type = "button";
    b.className = `gp-voltar${claro ? " claro" : ""}`;
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg><span>Voltar</span>`;
    b.addEventListener("click", () => voltar(padrao));
    return b;
  }
  return { botao, voltar, temAnterior };
})();
