# Compilar el visor y el convertidor

Solo hace falta si editas `tools/visor/motor.js` o `tools/agregar/convierte.js`.

```bash
npm install --no-save three@0.188 esbuild meshoptimizer @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions
```

```bash
npx esbuild tools/visor/motor.js --bundle --minify --format=esm --target=es2021 --legal-comments=none --outfile=assets/js/visor-motor.min.js
```

```bash
npx esbuild tools/agregar/convierte.js --bundle --minify --format=esm --target=es2022 --legal-comments=none --external:node:fs --external:node:path --outfile=agregar/convierte.min.js
```
