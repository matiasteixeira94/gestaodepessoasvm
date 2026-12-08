"use strict";
// Obras (UGBs) da plataforma, com as mesmas regiões do seletor da Gestão
// Industrial (pedido de 08/12/2026). Aqui nenhuma se divide em áreas: a gestão
// é da UGB inteira. Candidato sem `ugb` (anterior a essa data) é da CA-01.
window.UGBS = [
  { chave: "CA-01", label: "CA-01", regiao: "Agreste" },
  { chave: "CA-02", label: "CA-02", regiao: "Agreste" },
  { chave: "SC", label: "SC", regiao: "Agreste" },
  { chave: "GA", label: "GA", regiao: "Agreste" },
  { chave: "UDE", label: "UDE", regiao: "Agreste" },
  { chave: "IG", label: "IG", regiao: "RMR" },
  { chave: "JB", label: "JB", regiao: "RMR" },
  { chave: "SL", label: "SL", regiao: "RMR" },
  { chave: "UDE-RMR", label: "UDE", regiao: "RMR" },
];
window.UGB_PADRAO = "CA-01";
