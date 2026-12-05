// Permite importar el JSON de marca sin habilitar resolveJsonModule; el tipo real se valida en brand.config.ts.
declare module '*.json' {
  const value: unknown;
  export default value;
}
