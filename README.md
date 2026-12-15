# Gestão de Pessoas · Viana & Moura

Banco de Talentos: currículos pelo QR code, triagem por função de obra e processo seletivo.

- `inicio.html`: login
- `selecionar-obra.html`: escolha da obra (lista em `js/ugbs.js`)
- `banco-talentos.html`: tela do RH (abre com o login; sem `TALENTOS_SENHA`, pede a senha do Banco de Talentos)
- `talentos.html`: formulário público do QR code (`?ugb=SC` manda para a obra; sem isso, CA-01)
- `envio-documentos.html`: tela do RH com quem precisa mandar documentos
- `documentos.html`: envio dos documentos de admissão (link por candidato, gerado na ficha)
- `api/`: funções da Vercel. `talentos.js` e `_documentos.js` também existem no `matiasdev`, que atende este site enquanto não houver `GITHUB_TOKEN`
- `js/form47.js` + `assets/form47-modelo.xlsx`: FORM 47 (Ficha de Cadastro para Recife) preenchido na ficha do candidato e baixado em Excel. O modelo é a planilha original limpa (só a Ficha Cadastral e as listas): se o FORM 47 mudar, gerar de novo com `node scripts/limpar_form47.mjs "<FORM 47.xlsx>"` e conferir as células em `js/form47.js`
- `vagas.json` (no repositório de dados, cifrado): vagas abertas por função em cada obra

## Variáveis na Vercel

| Variável | Para quê |
|---|---|
| `GITHUB_TOKEN` | ler e gravar os currículos cifrados (Contents: read and write no repositório de dados). Sem ele, os dados passam pela API do sistema Gestão Industrial; ao configurar, trocar `API_ENVIO` em `js/talentos-comum.js` |
| `EXTRANET_CLIENT_SECRET` | opcional: login direto no Extranet. Sem ela, o login é conferido pelo sistema Gestão Industrial |
| `TALENTOS_SENHA` | senha do Banco de Talentos: com ela, qualquer login válido abre os currículos sem digitar a senha |
| `USUARIOS_JSON` | contas locais (formato em `api/_usuarios.js`) |
| `TALENTOS_REPO`, `TALENTOS_BRANCH` | opcionais: onde os dados ficam (padrão em `api/_github.js`) |

Os currículos não ficam neste repositório. Nunca apontar `TALENTOS_REPO` para um repositório público.
