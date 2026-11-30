import peste from "./trava-peste.js";
import covid from "./trava-covid.js";
import sarampo from "./trava-sarampo.js";
import ebola from "./trava-ebola.js";
import raiva from "./trava-raiva.js";
import tetano from "./trava-tetano.js";
import colera from "./trava-colera.js";
import album from "./trava-album.js";
import cegueira from "./trava-cegueira.js";
import cefaleia from "./trava-cefaleia.js";
import carrossel from "./trava-carrossel.js";
import a2ui from "./trava-a2ui.js";
import mudo from "./trava-mudo.js";
import sussurro from "./trava-sussurro.js";
import exilio from "./trava-exilio.js";

const registro = new Map();

for (const mod of [
  peste, covid, sarampo, ebola, raiva, tetano, colera,
  album, cegueira, cefaleia, carrossel, a2ui,
  mudo, sussurro, exilio,
]) {
  registro.set(mod.slug, mod);
}

export default registro;