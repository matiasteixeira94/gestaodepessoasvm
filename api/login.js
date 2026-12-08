// Login em 1 etapa: usuário/senha, validados no servidor (nunca no
// navegador). Sem conta de usuário nem banco de dados — primeiro confere as
// contas locais de _usuarios.js; se não bater, valida no Extranet da Viana
// e Moura (login/senha do colaborador, ver _extranet.js — desde
// 2026-10-02). Sem WhatsApp/Z-API (removido em 2026-07-24).
import { USUARIOS } from "./_usuarios.js";
import { validarNoExtranet, ExtranetIndisponivel } from "./_extranet.js";
import { acessoTalentos } from "./_acessoTalentos.js";
import { verificarSenha } from "./_senha.js";
import { obterIp, limiteExcedido } from "./_rateLimit.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  // A tela pergunta se o login já basta para abrir o Banco de Talentos.
  if (req.method === "GET") return res.status(200).json({ ok: true, semSenha: !!(await acessoTalentos()) });
  if (req.method !== "POST") return res.status(405).json({ erro: "Método não permitido" });

  const ip = obterIp(req);
  if (limiteExcedido(ip, { max: 10, janelaMs: 15 * 60 * 1000 })) {
    return res.status(429).json({ erro: "Muitas tentativas. Aguarde alguns minutos e tente de novo." });
  }

  const { usuario, senha } = req.body ?? {};
  const usuarioNormalizado = String(usuario ?? "").trim().toLowerCase();
  const encontrado = USUARIOS.find((u) => u.usuario === usuarioNormalizado);
  if (encontrado && verificarSenha(senha, encontrado.senhaHash)) {
    return res.status(200).json({
      ok: true,
      usuario: encontrado.usuario,
      nome: encontrado.nome,
      talentos: await acessoTalentos(),
    });
  }

  // Não é conta local (ou a senha local não bateu): login do Extranet.
  const login = String(usuario ?? "").trim();
  if (!login || !senha) return res.status(401).json({ erro: "Usuário ou senha inválidos." });
  try {
    const extranet = await validarNoExtranet(login, String(senha));
    if (!extranet) return res.status(401).json({ erro: "Usuário ou senha inválidos." });
    return res.status(200).json({ ok: true, usuario: login.toLowerCase(), nome: extranet.nome, origem: "extranet", talentos: await acessoTalentos() });
  } catch (e) {
    if (!(e instanceof ExtranetIndisponivel)) throw e;
    console.error("login extranet:", e.message);
    return res.status(502).json({ erro: "Não consegui validar o login no Extranet agora. Tente de novo em instantes." });
  }
}
