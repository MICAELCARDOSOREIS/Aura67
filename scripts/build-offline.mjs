import { generateWorker } from "./offline.mjs";
console.log(
  "Arquivos públicos selecionados para uso offline:",
  generateWorker("out"),
);
