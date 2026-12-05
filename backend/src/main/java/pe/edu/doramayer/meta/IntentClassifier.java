package pe.edu.doramayer.meta;

/** Clasificador de intención independiente del proveedor. Devuelve location|contact|levels|history|unknown. */
interface IntentClassifier {
    String classify(String normalized);
}
