// Documentos de admissão enviados pelo candidato (pedido de 08/12/2026), usados
// por api/talentos.js. Ficam CIFRADOS no branch de dados, como os currículos:
//   d/<id>/link.json                 { hash, expira, nome }: hash da chave do link e o nome do
//                                    candidato, que só a chave do link decifra
//   d/<id>/<doc>.<data>-<rand>.json  arquivo cifrado { k, iv, dados }
// O link (documentos.html#c=<id>&k=<chave>) só permite ENVIAR e ver quais tipos
// já foram enviados. Listar e abrir exige o token do RH.
//
// POST { acao:"link_docs", id, hash, expira, nome, token }  RH: cria ou troca o link
// POST { acao:"docs_recebidos", id, token }              RH -> { arquivos: [{ nome, doc, em }] }
// POST { acao:"docs_recebidos", id, todos:true, token }  RH -> { todos: { <id>: [{ nome, doc, em }] } } numa consulta só
// POST { acao:"abrir_doc", id, nome, token }             RH -> { k, iv, dados }
// POST { acao:"docs_enviados", id, chave }               candidato -> { enviados: { doc: quantidade }, nome }
// POST { acao:"enviar_doc", id, chave, doc, arquivo }    candidato
//
// Este arquivo é igual nos repositórios gestaodepessoasvm e matiasdev.
import { createHash, timingSafeEqual, randomBytes } from "node:crypto";
import { limiteExcedido } from "./_rateLimit.js";
import { REPO, BRANCH_TALENTOS, lerArquivoBrutoGitHub, gravarArquivoGitHub, shaArquivoGitHub } from "./_github.js";

const DOC_OK = /^[a-z_]{2,30}$/;
const NOME_OK = /^([a-z_]{2,30})\.(\d{14})-[a-f0-9]{6}\.json$/;
const HEX64 = /^[a-f0-9]{64}$/;
const MAX_ARQUIVOS = 80;        // por candidato
const MAX_DIAS_LINK = 90;
const MAX_DOC = 3_800_000;

export const ACOES_DOCS = new Set(["link_docs", "docs_recebidos", "abrir_doc", "docs_enviados", "enviar_doc"]);

// Dois envios ao mesmo tempo no mesmo branch dão 409 no GitHub: tenta de novo.
export async function gravarNovo(caminho, conteudo, mensagem, headers) {
  for (let i = 0; ; i++) {
    try { return await gravarArquivoGitHub(caminho, conteudo, null, mensagem, headers, { branch: BRANCH_TALENTOS }); }
    catch (e) { if (e.status !== 409 || i >= 4) throw e; await new Promise((ok) => setTimeout(ok, 300 * (i + 1) + Math.random() * 400)); }
  }
}

// Arquivos de d/<id>/ (sem o link.json)
async function arquivosDe(id, headers) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/git/trees/${encodeURIComponent(`${BRANCH_TALENTOS}:d/${id}`)}`, { headers, signal: AbortSignal.timeout(15_000) });
  if (r.status === 404) return [];
  if (!r.ok) throw new Error(`Listagem de documentos falhou: HTTP ${r.status}`);
  return (await r.json()).tree.map((f) => f.path).filter((p) => NOME_OK.test(p)).sort();
}
export async function caminhosDocs(id, headers) {
  const nomes = await arquivosDe(id, headers);
  return [`d/${id}/link.json`, ...nomes.map((n) => `d/${id}/${n}`)]; // o link sai primeiro: ninguém envia durante a exclusão
}

// devolve o link.json se a chave confere e não venceu; senão, null
async function linkValido(id, chave, headers) {
  if (typeof chave !== "string" || !HEX64.test(chave)) return null;
  let link;
  try { link = JSON.parse((await lerArquivoBrutoGitHub(`d/${id}/link.json`, headers, BRANCH_TALENTOS)).toString("utf8")); }
  catch (e) { if (e.status === 404) return null; throw e; }
  const recebido = createHash("sha256").update(Buffer.from(chave, "hex")).digest();
  return timingSafeEqual(Buffer.from(link.hash, "hex"), recebido) && new Date(link.expira) > new Date() ? link : null;
}

export async function tratarDocs(body, res, { headers, ip, tokenValido, envelopeOk }) {
  const erro = (status, texto) => res.status(status).json({ ok: false, erro: texto });
  const { acao, id } = body;

  if (acao === "docs_enviados" || acao === "enviar_doc") {
    // Pelo site novo, todos chegam com o IP da Vercel: limite folgado por IP e outro por candidato.
    if (limiteExcedido(`docs-ip:${ip}`, { max: 1000, janelaMs: 15 * 60 * 1000 })) return erro(429, "Muitos envios agora. Tente de novo em alguns minutos.");
    const link = await linkValido(id, body.chave, headers);
    if (!link) return erro(403, "Este link não vale mais. Peça um link novo para a equipe da Viana & Moura.");
    const arquivos = await arquivosDe(id, headers);
    if (acao === "docs_enviados") {
      const enviados = {};
      arquivos.forEach((n) => { const d = n.match(NOME_OK)[1]; enviados[d] = (enviados[d] || 0) + 1; });
      return res.status(200).json({ ok: true, enviados, nome: link.nome ?? null });
    }
    if (!DOC_OK.test(String(body.doc)) || !envelopeOk(body.arquivo, MAX_DOC)) return erro(400, "Arquivo inválido ou grande demais (máx. 2 MB).");
    if (arquivos.length >= MAX_ARQUIVOS) return erro(400, "Limite de arquivos atingido. Fale com a equipe da Viana & Moura.");
    const { k, iv, dados } = body.arquivo;
    const nome = `${body.doc}.${new Date().toISOString().replace(/\D/g, "").slice(0, 14)}-${randomBytes(3).toString("hex")}.json`;
    await gravarNovo(`d/${id}/${nome}`, JSON.stringify({ k, iv, dados }), `Banco de Talentos: documento de ${id}`, headers);
    return res.status(200).json({ ok: true });
  }

  if (!(await tokenValido(body.token, headers))) return erro(403, "Senha do Banco de Talentos inválida.");
  if (acao === "docs_recebidos") {
    const info = (nome) => {
      const [, doc, d] = nome.match(NOME_OK);
      return { nome, doc, em: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${d.slice(8, 10)}:${d.slice(10, 12)}:${d.slice(12)}Z` };
    };
    if (!body.todos) return res.status(200).json({ ok: true, arquivos: (await arquivosDe(id, headers)).map(info) });
    const r = await fetch(`https://api.github.com/repos/${REPO}/git/trees/${encodeURIComponent(`${BRANCH_TALENTOS}:d`)}?recursive=1`, { headers, signal: AbortSignal.timeout(15_000) });
    if (!r.ok && r.status !== 404) throw new Error(`Listagem de documentos falhou: HTTP ${r.status}`);
    const todos = {};
    for (const p of r.ok ? (await r.json()).tree.map((f) => f.path).sort() : []) {
      const [dono, nome] = p.split("/");
      if (nome && NOME_OK.test(nome)) (todos[dono] ??= []).push(info(nome));
    }
    return res.status(200).json({ ok: true, todos });
  }
  if (acao === "abrir_doc") {
    if (!NOME_OK.test(String(body.nome))) return erro(400, "Documento inválido.");
    return res.status(200).json({ ok: true, ...JSON.parse((await lerArquivoBrutoGitHub(`d/${id}/${body.nome}`, headers, BRANCH_TALENTOS)).toString("utf8")) });
  }
  // link_docs
  const dias = (new Date(body.expira) - Date.now()) / 864e5;
  if (!HEX64.test(String(body.hash)) || !(dias > 0 && dias <= MAX_DIAS_LINK)) return erro(400, "Link inválido.");
  const caminho = `d/${id}/link.json`, sha = await shaArquivoGitHub(caminho, headers, BRANCH_TALENTOS);
  const n = body.nome, nome = [n?.iv, n?.dados].every((x) => typeof x === "string" && /^[A-Za-z0-9+/=]{1,600}$/.test(x)) ? { iv: n.iv, dados: n.dados } : undefined;
  const texto = JSON.stringify({ hash: body.hash, expira: body.expira, nome }), msg = `Banco de Talentos: link de documentos de ${id}`;
  if (sha) await gravarArquivoGitHub(caminho, texto, sha, msg, headers, { branch: BRANCH_TALENTOS });
  else await gravarNovo(caminho, texto, msg, headers);
  return res.status(200).json({ ok: true });
}
