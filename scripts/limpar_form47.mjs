// Gera assets/form47-modelo.xlsx a partir do FORM 47 do DP (pedido de 15/12/2026):
//   node scripts/limpar_form47.mjs "C:\...\FORM 47 - Ficha de Cadastro..xlsx"
// O arquivo original tem abas ocultas com dados de outras pessoas e empresas
// ("Tatiana", "Base", "Plan1", "Médias"). O modelo publicado no site fica só com
// a "Ficha Cadastral", a "Planilha2" (valor das passagens) e a "Planilha1" (listas
// de opção da ficha), e os textos das abas retiradas são apagados.
import fs from "node:fs";
import zlib from "node:zlib";

const [entrada, saida = new URL("../assets/form47-modelo.xlsx", import.meta.url)] = process.argv.slice(2);
if (!entrada) { console.error("uso: node scripts/limpar_form47.mjs <FORM 47.xlsx> [saida.xlsx]"); process.exit(1); }

// ---------- zip ----------
function lerZip(buf) {
  let fim = buf.length - 22;
  while (buf.readUInt32LE(fim) !== 0x06054b50) fim--;
  const n = buf.readUInt16LE(fim + 10);
  let p = buf.readUInt32LE(fim + 16);
  const arquivos = new Map();
  for (let i = 0; i < n; i++) {
    const metodo = buf.readUInt16LE(p + 10), tamC = buf.readUInt32LE(p + 20), lNome = buf.readUInt16LE(p + 28), lExtra = buf.readUInt16LE(p + 30), lCom = buf.readUInt16LE(p + 32), loc = buf.readUInt32LE(p + 42);
    const nome = buf.toString("utf8", p + 46, p + 46 + lNome);
    const ini = loc + 30 + buf.readUInt16LE(loc + 26) + buf.readUInt16LE(loc + 28);
    const dados = buf.subarray(ini, ini + tamC);
    arquivos.set(nome, metodo === 8 ? zlib.inflateRawSync(dados) : Buffer.from(dados));
    p += 46 + lNome + lExtra + lCom;
  }
  return arquivos;
}
function gravarZip(arquivos) {
  const locais = [], centrais = [];
  let off = 0;
  for (const [nome, dados] of arquivos) {
    const nb = Buffer.from(nome, "utf8"), comp = zlib.deflateRawSync(dados), crc = zlib.crc32(dados);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8);
    h.writeUInt32LE(0, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(dados.length, 22);
    h.writeUInt16LE(nb.length, 26); h.writeUInt16LE(0, 28);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(dados.length, 24);
    c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(off, 42);
    locais.push(h, nb, comp); centrais.push(c, nb);
    off += 30 + nb.length + comp.length;
  }
  const central = Buffer.concat(centrais), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(arquivos.size, 8); e.writeUInt16LE(arquivos.size, 10);
  e.writeUInt32LE(central.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...locais, central, e]);
}

// ---------- limpeza ----------
const z = lerZip(fs.readFileSync(entrada));
const txt = (n) => z.get(n).toString("utf8");
const put = (n, s) => z.set(n, Buffer.from(s, "utf8"));
const FICAM = ["Ficha Cadastral", "Planilha2", "Planilha1"];

let wb = txt("xl/workbook.xml"), rels = txt("xl/_rels/workbook.xml.rels"), tipos = txt("[Content_Types].xml");
const folhas = [...wb.matchAll(/<sheet name="([^"]+)" [^>]*r:id="(rId\d+)"\/>/g)].map((m) => ({ nome: m[1], rid: m[2], tag: m[0] }));
const alvo = (rid) => `xl/${rels.match(new RegExp(`Id="${rid}"[^>]*Target="([^"]+)"`))[1]}`;
const sai = new Set();
// tudo o que uma parte usa (pelos .rels), recursivamente
const usados = (parte, vistos = new Set()) => {
  if (vistos.has(parte)) return vistos;
  vistos.add(parte);
  const r = parte.replace(/([^/]+)$/, "_rels/$1.rels");
  if (z.has(r)) {
    vistos.add(r);
    const base = parte.replace(/[^/]+$/, "");
    for (const m of txt(r).matchAll(/Target="([^"]+)"(?: TargetMode="External")?/g)) {
      if (/^mailto:|^https?:/.test(m[1]) || m[0].includes("External")) continue;
      const partes = (base + m[1]).split("/"), norm = [];
      partes.forEach((x) => (x === ".." ? norm.pop() : norm.push(x)));
      usados(norm.join("/"), vistos);
    }
  }
  return vistos;
};
const fica = new Set(folhas.filter((f) => FICAM.includes(f.nome)).flatMap((f) => [...usados(alvo(f.rid))]));
for (const f of folhas.filter((x) => !FICAM.includes(x.nome))) {
  for (const p of usados(alvo(f.rid))) if (!fica.has(p)) sai.add(p);
  wb = wb.replace(f.tag, "");
  rels = rels.replace(new RegExp(`<Relationship Id="${f.rid}"[^>]*/>`), "");
}
// calcChain: o Excel refaz sozinho
sai.add("xl/calcChain.xml");
rels = rels.replace(/<Relationship [^>]*Target="calcChain.xml"\/>/, "");
for (const p of sai) { z.delete(p); tipos = tipos.replace(new RegExp(`<Override PartName="/${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*/>`), ""); }
// a ficha passa a ser a primeira aba
const idx = FICAM.indexOf("Ficha Cadastral");
wb = wb.replace(/localSheetId="\d+"/g, `localSheetId="${idx}"`).replace(/firstSheet="\d+"/, "firstSheet=\"0\"").replace(/activeTab="\d+"/, `activeTab="${idx}"`);
put("xl/workbook.xml", wb); put("xl/_rels/workbook.xml.rels", rels); put("[Content_Types].xml", tipos);

// textos compartilhados que só as abas retiradas usavam ficam vazios
const restantes = [...z.keys()].filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
const usadosSs = new Set();
for (const n of restantes) for (const m of txt(n).matchAll(/<c [^>]*t="s"[^>]*>\s*<v>(\d+)<\/v>/g)) usadosSs.add(+m[1]);
let i = -1;
put("xl/sharedStrings.xml", txt("xl/sharedStrings.xml").replace(/<si>[\s\S]*?<\/si>/g, (si) => (++i, usadosSs.has(i) ? si : "<si><t></t></si>")));

// propriedades do documento: só as abas que ficaram, sem autor
put("docProps/app.xml", txt("docProps/app.xml")
  .replace(/<vt:i4>\d+<\/vt:i4>/, `<vt:i4>${FICAM.length}</vt:i4>`)
  .replace(/<TitlesOfParts>[\s\S]*<\/TitlesOfParts>/, `<TitlesOfParts><vt:vector size="${FICAM.length + 1}" baseType="lpstr">${FICAM.map((f) => `<vt:lpstr>${f}</vt:lpstr>`).join("")}<vt:lpstr>'Ficha Cadastral'!Area_de_impressao</vt:lpstr></vt:vector></TitlesOfParts>`)
  .replace(/<Company>[^<]*<\/Company>/, "<Company></Company>"));
if (z.has("docProps/core.xml")) put("docProps/core.xml", txt("docProps/core.xml").replace(/<dc:creator>[^<]*<\/dc:creator>/, "<dc:creator></dc:creator>").replace(/<cp:lastModifiedBy>[^<]*<\/cp:lastModifiedBy>/, "<cp:lastModifiedBy></cp:lastModifiedBy>"));

fs.writeFileSync(saida, gravarZip(z));
console.log(`ok: ${[...z.keys()].length} partes · retiradas: ${[...sai].join(", ")}`);
