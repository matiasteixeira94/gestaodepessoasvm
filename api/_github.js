// Acesso à API do GitHub, onde ficam os dados cifrados do Banco de Talentos.
// Arquivo com "_" na frente não vira rota na Vercel.
//
// Onde os dados ficam: por padrão, no repositório PRIVADO matiasdev (branch só
// de dados), o mesmo usado pela tela antiga, então as duas mostram a mesma
// lista. Para mudar, definir TALENTOS_REPO / TALENTOS_BRANCH na Vercel.
// NÃO apontar para repositório público: são dados pessoais de candidatos.
export const REPO = process.env.TALENTOS_REPO || "matiasteixeira94/matiasdev";
export const BRANCH_TALENTOS = process.env.TALENTOS_BRANCH || "banco-talentos-dados";

// Sem timeout, uma lentidão do GitHub prende a função até o limite do Vercel.
const TIMEOUT_MS = 15_000;

export function headersGitHub(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
    "User-Agent": "gestao-pessoas-app",
  };
}

// O watcher local (PowerShell) já gravou arquivos com BOM UTF-8 na frente,
// e JSON.parse não aceita - remove antes de devolver o texto.
function removerBOM(texto) {
  return texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto;
}

export async function lerArquivoGitHub(caminho, headers, branch = BRANCH_TALENTOS) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${caminho}?ref=${branch}`, {
    headers,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    const e = new Error(`Leitura de ${caminho} falhou: HTTP ${res.status}`);
    e.status = res.status;
    throw e;
  }
  const json = await res.json();
  return { conteudo: removerBOM(Buffer.from(json.content, "base64").toString("utf8")), sha: json.sha };
}

// Arquivo binário (foto) — media type "raw" aceita arquivo acima de 1 MB.
export async function lerArquivoBrutoGitHub(caminho, headers, branch = BRANCH_TALENTOS) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${caminho}?ref=${branch}`, {
    headers: { ...headers, Accept: "application/vnd.github.raw" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    const e = new Error(`Leitura de ${caminho} falhou: HTTP ${res.status}`);
    e.status = res.status;
    throw e;
  }
  return Buffer.from(await res.arrayBuffer());
}

// sha do arquivo (null se ainda não existe) — necessário para sobrescrever.
export async function shaArquivoGitHub(caminho, headers, branch = BRANCH_TALENTOS) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${caminho}?ref=${branch}`, {
    method: "GET",
    headers,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Consulta de ${caminho} falhou: HTTP ${res.status}`);
  return (await res.json()).sha ?? null;
}

// `conteudo` é texto (UTF-8) ou, com { base64: true }, já em base64 (foto).
export async function gravarArquivoGitHub(caminho, conteudo, sha, mensagem, headers, { branch = BRANCH_TALENTOS, base64 = false } = {}) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/contents/${caminho}`, {
    method: "PUT",
    headers,
    body: JSON.stringify({
      message: mensagem,
      content: base64 ? conteudo : Buffer.from(conteudo, "utf8").toString("base64"),
      ...(sha ? { sha } : {}),
      branch,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    const e = new Error(`Gravação de ${caminho} falhou: HTTP ${res.status}`);
    e.status = res.status;
    throw e;
  }
}
