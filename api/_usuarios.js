// Contas locais: ficam na variável de ambiente USUARIOS_JSON da Vercel, nunca
// no repositório. Formato: [{"usuario":"...","senhaHash":"sal:hash","nome":"..."}]
// (gerar o hash: ver _senha.js). Sem a variável, só entra quem tem login no Extranet.
function carregar() {
  try {
    const lista = JSON.parse(process.env.USUARIOS_JSON || "[]");
    return Array.isArray(lista) ? lista : [];
  } catch {
    console.error("USUARIOS_JSON inválido");
    return [];
  }
}
export const USUARIOS = carregar();
