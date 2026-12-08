// Validação de login pelo Extranet da Viana e Moura (API passada pelo SIG
// em 2026-10-02): 1) gera um token de aplicação com client_id/secret do
// "gestao_industrial"; 2) valida login/senha do colaborador com esse token.
// O client_secret fica SÓ na variável de ambiente EXTRANET_CLIENT_SECRET do
// Vercel — o repositório é público, nunca colocar o segredo no código.
// Sem essa variável, quem confere o login é o sistema Gestão Industrial
// (/api/login dele), que já tem o segredo.
const BASE = "https://extranetv3.vianaemoura.com.br/api/v1";
const TIMEOUT_MS = 10000;

// Token vale 300s (expires_in); guarda em memória enquanto a função estiver
// "quente" pra não pedir um token novo a cada login.
let tokenCache = null; // { token, expiraEm }

export class ExtranetIndisponivel extends Error {}

async function obterToken() {
  if (tokenCache && Date.now() < tokenCache.expiraEm) return tokenCache.token;
  const clientSecret = process.env.EXTRANET_CLIENT_SECRET;
  if (!clientSecret) throw new ExtranetIndisponivel("EXTRANET_CLIENT_SECRET não configurado");
  let resp;
  try {
    resp = await fetch(`${BASE}/auth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ client_id: process.env.EXTRANET_CLIENT_ID || "gestao_industrial", client_secret: clientSecret }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    throw new ExtranetIndisponivel(`token: ${e.message}`);
  }
  if (!resp.ok) throw new ExtranetIndisponivel(`token: HTTP ${resp.status}`);
  const json = await resp.json();
  if (!json.access_token) throw new ExtranetIndisponivel("token: resposta sem access_token");
  const validadeS = Number(json.expires_in) || 300;
  tokenCache = { token: json.access_token, expiraEm: Date.now() + Math.max(30, validadeS - 30) * 1000 };
  return json.access_token;
}

// Nome de exibição: o formato exato da resposta de sucesso ainda não foi
// visto (só o de erro) — procura os campos mais prováveis e cai no login.
function extrairNome(json, login) {
  const candidatos = [json, json?.data, json?.usuario, json?.user, json?.data?.usuario, json?.data?.user];
  for (const c of candidatos) {
    if (!c || typeof c !== "object") continue;
    const nome = c.nome ?? c.name ?? c.nome_completo ?? c.nomeCompleto;
    if (typeof nome === "string" && nome.trim()) return nome.trim();
  }
  return login;
}

// Devolve { nome } se login/senha forem válidos no Extranet, null se forem
// inválidos; lança ExtranetIndisponivel se não deu pra consultar.
export async function validarNoExtranet(login, senha) {
  if (!process.env.EXTRANET_CLIENT_SECRET) return validarNoGestaoIndustrial(login, senha);
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const token = await obterToken();
    let resp;
    try {
      resp = await fetch(`${BASE}/login/validar`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ login, senha }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      throw new ExtranetIndisponivel(`validar: ${e.message}`);
    }
    const json = await resp.json().catch(() => ({}));
    if (resp.ok) return { nome: extrairNome(json, login) };
    // 401 "Unauthorized" = token da aplicação vencido/recusado → pega outro
    // e tenta 1x de novo; 401 com outra mensagem = login/senha errados.
    if (resp.status === 401 && json?.message === "Unauthorized" && tentativa === 0) {
      tokenCache = null;
      continue;
    }
    // Registra a recusa no log da Vercel (nunca a senha) pra dar pra
    // diagnosticar quando um colaborador real não consegue entrar.
    console.warn(`extranet recusou login "${login}": HTTP ${resp.status} ${JSON.stringify(json).slice(0, 300)}`);
    if (resp.status === 401 || resp.status === 400 || resp.status === 404 || resp.status === 422) return null;
    throw new ExtranetIndisponivel(`validar: HTTP ${resp.status}`);
  }
  throw new ExtranetIndisponivel("validar: token recusado");
}

const LOGIN_GESTAO_INDUSTRIAL = "https://gestaoindustrialvm.vercel.app/api/login";

async function validarNoGestaoIndustrial(usuario, senha) {
  let resp;
  try {
    resp = await fetch(LOGIN_GESTAO_INDUSTRIAL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ usuario, senha }),
      redirect: "error", // a senha só vai para esse endereço
      signal: AbortSignal.timeout(2 * TIMEOUT_MS + 5000),
    });
  } catch (e) {
    throw new ExtranetIndisponivel(`gestão industrial: ${e.message}`);
  }
  if (resp.status === 401) return null;
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || !json.ok) throw new ExtranetIndisponivel(`gestão industrial: HTTP ${resp.status}`);
  // conta restrita a uma tela de lá (semNav) não entra aqui
  return json.semNav ? null : { nome: String(json.nome || usuario) };
}
