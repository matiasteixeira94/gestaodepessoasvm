// Banco de Talentos (CA-01 · Gestão, pedido do usuário em 2026-12-03).
// Guarda os currículos CIFRADOS no branch de dados BRANCH_TALENTOS (sem deploy
// na Vercel, ver vercel.json), pela API de conteúdo do GitHub:
//   chave.json      chave pública + privada cifrada com a senha do RH (scripts/gerar_chave_talentos.py)
//   c/<id>.json     registro do candidato {k, iv, dados} (dados, triagem e status, cifrados)
//   cv/<id>.json    arquivo do currículo (PDF/foto), cifrado à parte (só é lido ao abrir)
// O servidor nunca vê nada em claro: quem cifra/decifra é o navegador
// (js/talentos-comum.js).
//
// GET  ?o=chave                 -> chave.json
// GET  ?o=lista&apos=<id>       -> { ok, itens: [{ id, sha, k, iv, dados }], total, proximo } (em páginas; sem `apos`, vem tudo)
// GET  ?o=cv&id=<id>            -> { ok, k, iv, dados }
// POST { acao:"enviar", registro, cv?, token? }         público (QR code), limitado por IP; com o token do RH, sem limite
// POST { acao:"atualizar", id, sha, registro, token }   RH (token derivado da senha)
// POST { acao:"excluir", id, token }                    RH
// GET  ?o=vagas                 -> { ok, vagas: {k, iv, dados} | null, sha }
// POST { acao:"vagas", registro, sha, token }          RH: vagas a preencher por obra e função
// POST documentos de admissão do candidato: ver _documentos.js
import { createHash, timingSafeEqual, randomBytes } from "node:crypto";
import { obterIp, limiteExcedido } from "./_rateLimit.js";
import { ACOES_DOCS, tratarDocs, caminhosDocs, gravarNovo } from "./_documentos.js";
import { API_GESTAO_INDUSTRIAL } from "./_acessoTalentos.js";
import { REPO, BRANCH_TALENTOS, headersGitHub, lerArquivoGitHub, lerArquivoBrutoGitHub, gravarArquivoGitHub, shaArquivoGitHub } from "./_github.js";

const TIMEOUT_MS = 15_000;
const ID_OK = /^\d{14}-[a-f0-9]{6}$/;
const B64_OK = /^[A-Za-z0-9+/=]+$/;
const MAX_REGISTRO = 400_000;   // base64 do registro (dados + texto do currículo)
const MAX_CV = 3_800_000;       // base64 do arquivo cifrado (2 MB viram ~3,73 MB; o corpo da função na Vercel vai até 4,5 MB)

const envelopeOk = (e, max) => e && typeof e === "object" &&
  [e.k, e.iv, e.dados].every((x) => typeof x === "string" && x.length && B64_OK.test(x)) &&
  e.k.length < 1000 && e.iv.length < 40 && e.dados.length <= max;

// Página: até 100 candidatos e ~3 MB (a resposta da Vercel vai até 4,5 MB).
const MAX_PAGINA = 100, MAX_BYTES_PAGINA = 3_000_000;

// Lista pela API de árvores (a de conteúdo para em 1.000 arquivos) e lê a
// página inteira numa consulta GraphQL só, em vez de uma por candidato.
async function listar(headers, apos) {
  const base = `https://api.github.com/repos/${REPO}`;
  const r = await fetch(`${base}/git/trees/${encodeURIComponent(`${BRANCH_TALENTOS}:c`)}`, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (r.status === 404) {
    // pasta c/ ainda não existe (nenhum candidato) é normal; repositório sem acesso, não
    await lerArquivoGitHub("chave.json", headers, BRANCH_TALENTOS);
    return { itens: [], total: 0, proximo: "" };
  }
  if (!r.ok) throw new Error(`Listagem falhou: HTTP ${r.status}`);
  const todos = (await r.json()).tree
    .filter((f) => f.type === "blob" && f.path.endsWith(".json"))
    .map((f) => ({ id: f.path.slice(0, -5), sha: f.sha, size: f.size }))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const resto = todos.filter((f) => f.id > apos);
  const pagina = [];
  let bytes = 0;
  for (const f of resto) {
    if (pagina.length && (pagina.length >= MAX_PAGINA || bytes + f.size > MAX_BYTES_PAGINA)) break;
    pagina.push(f); bytes += f.size;
  }
  const textos = await lerBlobs(pagina, headers);
  for (let i = 0; i < pagina.length; i += 10) { // o que o GraphQL não devolveu inteiro, lê um a um
    await Promise.all(pagina.slice(i, i + 10).map(async (f) => {
      if (textos.has(f.sha)) return;
      const b = await fetch(`${base}/git/blobs/${f.sha}`, { headers: { ...headers, Accept: "application/vnd.github.raw" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!b.ok) throw new Error(`Leitura de ${f.id} falhou: HTTP ${b.status}`);
      textos.set(f.sha, await b.text());
    }));
  }
  return {
    itens: pagina.map((f) => ({ ...JSON.parse(textos.get(f.sha)), id: f.id, sha: f.sha })),
    total: todos.length,
    proximo: pagina.length < resto.length ? pagina.at(-1).id : "",
  };
}

async function lerBlobs(arquivos, headers) {
  const textos = new Map();
  if (!arquivos.length) return textos;
  const [dono, nome] = REPO.split("/");
  const campos = arquivos.map((f, i) => `b${i}: object(oid: "${f.sha}") { ... on Blob { text isTruncated } }`).join("\n");
  try {
    const r = await fetch("https://api.github.com/graphql", {
      method: "POST", headers, signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({ query: `query($dono: String!, $nome: String!) { repository(owner: $dono, name: $nome) { ${campos} } }`, variables: { dono, nome } }),
    });
    const repo = (await r.json()).data?.repository;
    arquivos.forEach((f, i) => { const b = repo?.[`b${i}`]; if (b?.text && !b.isTruncated) textos.set(f.sha, b.text); });
  } catch (e) { console.warn("talentos graphql:", e.message); }
  return textos;
}

async function tokenValido(token, headers) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return false;
  const { conteudo } = await lerArquivoGitHub("chave.json", headers, BRANCH_TALENTOS);
  const esperado = Buffer.from(JSON.parse(conteudo).escrita.hash, "hex");
  const recebido = createHash("sha256").update(Buffer.from(token, "hex")).digest();
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido);
}

async function excluirArquivo(caminho, headers) {
  const sha = await shaArquivoGitHub(caminho, headers, BRANCH_TALENTOS);
  if (!sha) return;
  const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${caminho}`, {
    method: "DELETE", headers, signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({ message: `Banco de Talentos: exclui ${caminho}`, sha, branch: BRANCH_TALENTOS }),
  });
  if (!r.ok) throw new Error(`Exclusão de ${caminho} falhou: HTTP ${r.status}`);
}

// Sem GITHUB_TOKEN, quem lê e grava é a API do sistema Gestão Industrial (mesmos
// dados, já cifrados; este arquivo e _documentos.js existem lá também, então
// mudança aqui precisa ir para lá). O formulário do QR code envia direto para lá
// (API_ENVIO em js/talentos-comum.js), porque o limite de envios é por IP.
async function repassar(req, res) {
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ ok: false, erro: "Método não permitido" });
  const opcoes = { redirect: "error", signal: AbortSignal.timeout(50_000) };
  let url = API_GESTAO_INDUSTRIAL;
  if (req.method === "GET") {
    const q = new URLSearchParams({ o: String(req.query?.o ?? "") });
    for (const k of ["id", "apos"]) if (req.query?.[k] !== undefined) q.set(k, String(req.query[k]));
    url += `?${q}`;
  } else {
    opcoes.method = "POST";
    opcoes.headers = { "Content-Type": "application/json" };
    opcoes.body = typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {});
  }
  try {
    const r = await fetch(url, opcoes);
    return res.status(r.status).json(await r.json());
  } catch (e) {
    console.error("talentos repasse:", e);
    return res.status(502).json({ ok: false, erro: "Não consegui acessar os dados agora. Tente de novo em instantes." });
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  // formulário do QR code do site Gestão de Pessoas (ver API_ENVIO em js/talentos-comum.js)
  if (req.headers.origin === "https://gestaodepessoasvm.vercel.app") {
    res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Vary", "Origin");
    if (req.method === "OPTIONS") return res.status(204).end();
  }
  const token = process.env.GITHUB_TOKEN;
  if (!token) return repassar(req, res);
  const headers = headersGitHub(token);

  if (req.method === "GET") {
    const o = req.query?.o;
    try {
      if (o === "chave") {
        const { conteudo } = await lerArquivoGitHub("chave.json", headers, BRANCH_TALENTOS);
        return res.status(200).json({ ok: true, chave: JSON.parse(conteudo) });
      }
      if (o === "lista") {
        const apos = String(req.query.apos ?? "");
        const pg = await listar(headers, ID_OK.test(apos) ? apos : "");
        // a tela antiga (matiasdev) não manda `apos` e espera a lista inteira
        while (req.query.apos === undefined && pg.proximo) { const mais = await listar(headers, pg.proximo); pg.itens.push(...mais.itens); pg.proximo = mais.proximo; }
        return res.status(200).json({ ok: true, ...pg });
      }
      if (o === "vagas") {
        // vagas a preencher por obra e função (pedido de 11/12), cifradas como os currículos
        try {
          const { conteudo, sha } = await lerArquivoGitHub("vagas.json", headers, BRANCH_TALENTOS);
          return res.status(200).json({ ok: true, vagas: JSON.parse(conteudo), sha });
        } catch (e) { if (e.status === 404) return res.status(200).json({ ok: true, vagas: null, sha: null }); throw e; }
      }
      if (o === "cv" && ID_OK.test(String(req.query.id))) {
        // leitura "raw": no formato JSON o GitHub devolve vazio acima de 1 MB
        const bruto = await lerArquivoBrutoGitHub(`cv/${req.query.id}.json`, headers, BRANCH_TALENTOS);
        return res.status(200).json({ ok: true, ...JSON.parse(bruto.toString("utf8")) });
      }
      return res.status(400).json({ ok: false, erro: "Consulta inválida." });
    } catch (e) {
      console.error("talentos GET:", e);
      return res.status(e.status === 404 ? 404 : 502).json({ ok: false, erro: e.status === 404 ? "Não encontrado." : "Não consegui ler agora." });
    }
  }
  if (req.method !== "POST") return res.status(405).json({ ok: false, erro: "Método não permitido" });

  let body = req.body ?? {};
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  const ip = obterIp(req);

  if (body.acao === "enviar") {
    // QR code público: até 6 envios por IP a cada hora. O RH (com o token) cadastra
    // em lote, por exemplo currículos de papel já reprovados (pedido de 15/12).
    const doRh = typeof body.token === "string" && await tokenValido(body.token, headers).catch(() => false);
    if (!doRh && limiteExcedido(`talentos:${ip}`, { max: 6, janelaMs: 60 * 60 * 1000 })) {
      return res.status(429).json({ ok: false, erro: "Muitos envios deste aparelho. Tente de novo mais tarde." });
    }
    if (!envelopeOk(body.registro, MAX_REGISTRO) || (body.cv != null && !envelopeOk(body.cv, MAX_CV))) {
      return res.status(400).json({ ok: false, erro: "Envio inválido ou arquivo grande demais (máx. 2 MB)." });
    }
    const agora = new Date();
    const id = `${agora.toISOString().replace(/\D/g, "").slice(0, 14)}-${randomBytes(3).toString("hex")}`;
    const reg = { v: 1, criado_em: agora.toISOString(), k: body.registro.k, iv: body.registro.iv, dados: body.registro.dados, tem_cv: !!body.cv };
    try {
      if (body.cv) await gravarNovo(`cv/${id}.json`, JSON.stringify({ k: body.cv.k, iv: body.cv.iv, dados: body.cv.dados }), `Banco de Talentos: currículo ${id}`, headers);
      await gravarNovo(`c/${id}.json`, JSON.stringify(reg), `Banco de Talentos: candidato ${id}`, headers);
      return res.status(200).json({ ok: true, id });
    } catch (e) {
      console.error("talentos enviar:", e);
      return res.status(502).json({ ok: false, erro: "Não consegui enviar agora. Tente de novo em instantes." });
    }
  }

  if (ACOES_DOCS.has(body.acao)) {
    if (!ID_OK.test(String(body.id))) return res.status(400).json({ ok: false, erro: "Candidato inválido." });
    try { return await tratarDocs(body, res, { headers, ip, tokenValido, envelopeOk }); }
    catch (e) {
      console.error(`talentos ${body.acao}:`, e);
      return res.status(e.status === 404 ? 404 : 502).json({ ok: false, erro: e.status === 404 ? "Não encontrado." : "Não consegui agora. Tente de novo em instantes." });
    }
  }

  // vagas a preencher (pedido de 11/12): um arquivo só, vagas.json, cifrado pela tela do RH
  if (body.acao === "vagas") {
    if (limiteExcedido(`talentos-rh:${ip}`, { max: 120, janelaMs: 15 * 60 * 1000 })) {
      return res.status(429).json({ ok: false, erro: "Muitas alterações seguidas. Aguarde alguns minutos." });
    }
    try {
      if (!(await tokenValido(body.token, headers))) return res.status(403).json({ ok: false, erro: "Senha do Banco de Talentos inválida." });
      if (!envelopeOk(body.registro, 200_000) || (body.sha != null && typeof body.sha !== "string")) return res.status(400).json({ ok: false, erro: "Vagas inválidas." });
      const reg = { v: 1, k: body.registro.k, iv: body.registro.iv, dados: body.registro.dados, alterado_em: new Date().toISOString() };
      await gravarArquivoGitHub("vagas.json", JSON.stringify(reg), body.sha || null, "Banco de Talentos: vagas", headers, { branch: BRANCH_TALENTOS });
      return res.status(200).json({ ok: true, sha: await shaArquivoGitHub("vagas.json", headers, BRANCH_TALENTOS) });
    } catch (e) {
      console.error("talentos vagas:", e);
      if (e.status === 409 || e.status === 422) return res.status(409).json({ ok: false, erro: "Outra pessoa alterou as vagas agora. Clique em Atualizar e tente de novo." });
      return res.status(502).json({ ok: false, erro: "Não consegui gravar agora. Tente de novo." });
    }
  }

  if (body.acao === "atualizar" || body.acao === "excluir") {
    if (limiteExcedido(`talentos-rh:${ip}`, { max: 120, janelaMs: 15 * 60 * 1000 })) {
      return res.status(429).json({ ok: false, erro: "Muitas alterações seguidas. Aguarde alguns minutos." });
    }
    if (!ID_OK.test(String(body.id))) return res.status(400).json({ ok: false, erro: "Candidato inválido." });
    try {
      if (!(await tokenValido(body.token, headers))) return res.status(403).json({ ok: false, erro: "Senha do Banco de Talentos inválida." });
      if (body.acao === "excluir") {
        for (const c of await caminhosDocs(body.id, headers)) await excluirArquivo(c, headers);
        await excluirArquivo(`cv/${body.id}.json`, headers);
        await excluirArquivo(`c/${body.id}.json`, headers);
        return res.status(200).json({ ok: true });
      }
      if (!envelopeOk(body.registro, MAX_REGISTRO) || typeof body.sha !== "string") return res.status(400).json({ ok: false, erro: "Registro inválido." });
      const { conteudo } = await lerArquivoGitHub(`c/${body.id}.json`, headers, BRANCH_TALENTOS);
      const atual = JSON.parse(conteudo);
      const reg = { ...atual, k: body.registro.k, iv: body.registro.iv, dados: body.registro.dados, alterado_em: new Date().toISOString() };
      await gravarArquivoGitHub(`c/${body.id}.json`, JSON.stringify(reg), body.sha, `Banco de Talentos: atualiza ${body.id}`, headers, { branch: BRANCH_TALENTOS });
      const sha = await shaArquivoGitHub(`c/${body.id}.json`, headers, BRANCH_TALENTOS);
      return res.status(200).json({ ok: true, sha });
    } catch (e) {
      console.error(`talentos ${body.acao}:`, e);
      if (e.status === 409) return res.status(409).json({ ok: false, erro: "Outra pessoa alterou este candidato agora. Recarregue a lista." });
      return res.status(502).json({ ok: false, erro: "Não consegui gravar agora. Tente de novo." });
    }
  }
  return res.status(400).json({ ok: false, erro: "Ação inválida." });
}
