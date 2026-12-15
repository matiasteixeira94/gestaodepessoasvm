// Núcleo do sistema Gestão de Pessoas: sessão, tema e shell (sidebar/topbar).
// Mesma interface do sistema Gestão da Produção, de onde o Banco de Talentos saiu.
"use strict";

const GP = (() => {
  const SESSION_KEY = "gp_session_v2";
  const THEME_KEY = "gp_theme";
  const UGB_KEY = "gp_ugb"; // obra escolhida em selecionar-obra.html (lista em js/ugbs.js)
  const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutos sem interação → desloga sozinho
  // ?ugb=CA-01 no endereço já escolhe a obra (link do menu do Gestão Industrial, pedido de 15/12)
  { const u = new URLSearchParams(location.search).get("ugb"); if (u && window.UGBS?.some((x) => x.chave === u)) localStorage.setItem(UGB_KEY, u); }

  const LOGO_MARK_SVG = `<svg class="logomark" viewBox="16 0 84 172" role="img" aria-label="Viana e Moura Construções">
    <line x1="36" y1="48" x2="36" y2="60"/>
    <line x1="80" y1="3" x2="80" y2="11"/>
    <polygon points="23,64 36,72 36,94 23,86"/>
    <polygon points="36,72 49,64 49,86 36,94"/>
    <polygon points="23,89 36,97 36,119 23,111"/>
    <polygon points="36,97 49,89 49,111 36,119"/>
    <polygon points="23,114 36,122 36,144 23,136"/>
    <polygon points="36,122 49,114 49,136 36,144"/>
    <polygon points="23,139 36,147 36,169 23,161"/>
    <polygon points="36,147 49,139 49,161 36,169"/>
    <polygon points="67,14 80,22 80,44 67,36"/>
    <polygon points="80,22 93,14 93,36 80,44"/>
    <polygon points="67,39 80,47 80,69 67,61"/>
    <polygon points="80,47 93,39 93,61 80,69"/>
    <polygon points="67,64 80,72 80,94 67,86"/>
    <polygon points="80,72 93,64 93,86 80,94"/>
    <polygon points="67,89 80,97 80,119 67,111"/>
    <polygon points="80,97 93,89 93,111 80,119"/>
    <polygon points="67,114 80,122 80,144 67,136"/>
    <polygon points="80,122 93,114 93,136 80,144"/>
    <polygon points="67,139 80,147 80,169 67,161"/>
    <polygon points="80,147 93,139 93,161 80,169"/>
  </svg>`;

  const NAV_ICONS = {
    bancoTalentos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="7" r="4"/><path d="M2 21v-2a5 5 0 0 1 5-5h4"/><path d="m17.5 13 1.3 2.7 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4Z"/></svg>',
  };
  NAV_ICONS.envioDocumentos = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M12 18v-6"/><path d="m9 15 3-3 3 3"/></svg>';
  // Tela nova: acrescentar o item aqui e o ícone acima.
  const NAV_ITEMS = [
    { key: "bancoTalentos", href: "banco-talentos.html", label: "Banco de Talentos" },
    { key: "envioDocumentos", href: "envio-documentos.html", label: "Envio de Documentos" },
  ];

  function getSession() {
    let s;
    try { s = JSON.parse(localStorage.getItem(SESSION_KEY)); } catch { s = null; }
    // Sessão só é criada depois do login validado no servidor (usuário/senha
    // — ver api/login.js e inicio.html). Qualquer coisa sem essa forma
    // (sessão adulterada etc.) é tratada como deslogado e limpa.
    if (!s || typeof s.usuario !== "string" || typeof s.nome !== "string") {
      if (s) clearSession();
      return null;
    }
    return s;
  }
  function setSession(session) { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); }
  function clearSession() { localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem("gp_talentos_sessao"); }

  const getUgb = () => window.UGBS.find((u) => u.chave === localStorage.getItem(UGB_KEY)) ?? null;
  function setUgb(chave) { localStorage.setItem(UGB_KEY, chave); }

  function logout() {
    clearSession();
    window.location.href = "inicio.html";
  }

  function wireIdleLogout() {
    let timer;
    const reiniciar = () => {
      clearTimeout(timer);
      timer = setTimeout(logout, IDLE_TIMEOUT_MS);
    };
    ["mousemove", "mousedown", "keydown", "scroll", "touchstart"].forEach((evento) => {
      document.addEventListener(evento, reiniciar, { passive: true });
    });
    reiniciar();
  }

  function initials(name) {
    return name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  }

  function applyStoredTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved) document.documentElement.setAttribute("data-theme", saved);
  }

  function wireThemeToggle(btn) {
    if (!btn) return;
    const icon = btn.querySelector("#gp-theme-icon") || btn;
    const setIcon = () => {
      const isDark = getComputedStyle(document.documentElement).colorScheme === "dark" ||
        document.documentElement.getAttribute("data-theme") === "dark" ||
        (!document.documentElement.getAttribute("data-theme") && window.matchMedia("(prefers-color-scheme: dark)").matches);
      icon.textContent = isDark ? "☀" : "☾";
    };
    setIcon();
    btn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") ||
        (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      const next = current === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem(THEME_KEY, next);
      setIcon();
    });
  }

  function renderShell({ activeKey, eyebrow, title, actionsHtml, voltarPara = "selecionar-obra.html" }) {
    const session = getSession();
    if (!session) { window.location.href = "inicio.html"; return null; }
    const ugb = getUgb();
    if (!ugb) { window.location.href = "selecionar-obra.html"; return null; }
    wireIdleLogout();
    const mount = document.getElementById("gp-shell");
    if (!mount) return session;

    const navHtml = NAV_ITEMS.map((item) => `
      <a class="nav-link" href="${item.href}" ${item.key === activeKey ? 'aria-current="page"' : ""}>
        ${NAV_ICONS[item.key]}<span>${item.label}</span>
      </a>`).join("");

    mount.innerHTML = `
      <div class="mobile-topbar">
        <button class="mobile-topbar-toggle" id="gp-sidebar-toggle" type="button" aria-label="Abrir menu" aria-expanded="false">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
        </button>
        <a class="mobile-topbar-brand" href="banco-talentos.html">
          <div class="brand-mark" style="width:26px;height:26px;">${LOGO_MARK_SVG}</div>
          <span>Gestão de Pessoas</span>
        </a>
      </div>
      <div class="sidebar-backdrop" id="gp-sidebar-backdrop"></div>
      <aside class="sidebar" id="gp-sidebar">
        <a class="brand" href="banco-talentos.html">
          <div class="brand-mark">${LOGO_MARK_SVG}</div>
          <div class="brand-word">Gestão de Pessoas<small>Viana &amp; Moura Construções</small></div>
        </a>
        <nav class="nav-group">
          <div class="nav-label">Monitoramento</div>
          ${navHtml}
        </nav>
        <div class="sidebar-foot">
          <button class="btn btn-ghost" id="gp-theme-toggle" style="justify-content:flex-start" type="button">
            <span aria-hidden="true" id="gp-theme-icon">☾</span><span>Alternar tema</span>
          </button>
          <button class="btn btn-ghost" id="gp-logout" style="justify-content:flex-start" type="button">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:15px;height:15px;"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>
            <span>Sair</span>
          </button>
          <div class="user-card">
            <div class="user-avatar">${initials(session.nome)}</div>
            <div class="user-meta">
              <strong>${session.nome}</strong>
              <a href="selecionar-obra.html" style="display:block; font-size:11px; color:var(--ink-muted); text-decoration:none;">${ugb.chave} · trocar</a>
            </div>
          </div>
        </div>
      </aside>
      <div class="main">
        <header class="topbar">
          <div style="display:flex; align-items:center; gap:14px; min-width:0;">
            <span id="gp-voltar"></span>
            <div>
            <div class="topbar-eyebrow">${eyebrow ?? `Gestão de Pessoas · ${ugb.chave}`}</div>
            <h1>${title}</h1>
            </div>
          </div>
          <div class="topbar-actions">${actionsHtml ?? ""}</div>
        </header>
        <div class="content" id="gp-content"></div>
      </div>`;

    // botão Voltar (pedido de 15/12, js/voltar.js)
    const voltar = window.GPVoltar?.botao(voltarPara);
    if (voltar) document.getElementById("gp-voltar").replaceWith(voltar); else document.getElementById("gp-voltar").remove();
    wireThemeToggle(document.getElementById("gp-theme-toggle"));
    document.getElementById("gp-logout").addEventListener("click", logout);
    wireMobileSidebar(mount);
    return session;
  }

  function wireMobileSidebar(mount) {
    const toggle = document.getElementById("gp-sidebar-toggle");
    const backdrop = document.getElementById("gp-sidebar-backdrop");
    if (!toggle || !backdrop) return;
    const close = () => { mount.classList.remove("sidebar-open"); toggle.setAttribute("aria-expanded", "false"); };
    const open = () => { mount.classList.add("sidebar-open"); toggle.setAttribute("aria-expanded", "true"); };
    toggle.addEventListener("click", () => (mount.classList.contains("sidebar-open") ? close() : open()));
    backdrop.addEventListener("click", close);
    document.getElementById("gp-sidebar").addEventListener("click", (e) => { if (e.target.closest("a")) close(); });
  }

  return { getSession, setSession, getUgb, setUgb, logout, applyStoredTheme, renderShell };
})();

GP.applyStoredTheme();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
