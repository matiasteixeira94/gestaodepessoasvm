// Banco de Talentos sem senha na tela (decisão do usuário em 2026-12-08: basta
// o login). A senha fica só na variável TALENTOS_SENHA da Vercel; daqui sai, e
// apenas para quem passou no login (api/login.js), o que ela abre:
//   { p: chave privada (pkcs8, base64), t: token de escrita }
// no mesmo formato que js/talentos-comum.js guarda na sessão da aba.
// Devolve null sem a variável, com a senha errada ou sem acesso ao chave.json;
// aí a tela continua pedindo a senha.
import { pbkdf2 as pbkdf2Cb, createDecipheriv } from "node:crypto";
import { promisify } from "node:util";
import { headersGitHub, lerArquivoGitHub } from "./_github.js";

const pbkdf2 = promisify(pbkdf2Cb);
export const API_GESTAO_INDUSTRIAL = "https://gestaoindustrialvm.vercel.app/api/talentos";

let cache = null; // { valor, expiraEm }

async function lerChave() {
  if (process.env.GITHUB_TOKEN) return JSON.parse((await lerArquivoGitHub("chave.json", headersGitHub(process.env.GITHUB_TOKEN))).conteudo);
  const r = await fetch(`${API_GESTAO_INDUSTRIAL}?o=chave`, { redirect: "error", signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`chave: HTTP ${r.status}`);
  return (await r.json()).chave;
}

async function derivar(senha) {
  try {
    const { privada, escrita } = await lerChave();
    const bits = (x) => pbkdf2(senha, Buffer.from(x.sal, "base64"), x.iter, 32, "sha256");
    const dados = Buffer.from(privada.dados, "base64");
    const d = createDecipheriv("aes-256-gcm", await bits(privada), Buffer.from(privada.iv, "base64"));
    d.setAuthTag(dados.subarray(-16));
    const pkcs8 = Buffer.concat([d.update(dados.subarray(0, -16)), d.final()]); // senha errada = erro aqui
    return { p: pkcs8.toString("base64"), t: (await bits(escrita)).toString("hex") };
  } catch (e) {
    console.error("TALENTOS_SENHA não abriu o Banco de Talentos:", e.message);
    return null;
  }
}

export async function acessoTalentos() {
  const senha = process.env.TALENTOS_SENHA?.trim();
  if (!senha) return null;
  if (!cache || Date.now() > cache.expiraEm) {
    const valor = await derivar(senha);
    cache = { valor, expiraEm: Date.now() + (valor ? 5 * 60_000 : 30_000) };
  }
  return cache.valor;
}
