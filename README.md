# Portafolio de Edrei

Página de diseño 3D, simulación y fabricación. En línea: https://edrei-portafolio.github.io

## Agregar un prototipo

1. En Fusion entra a **Archivo → Exportar**, elige el tipo **STEP** y guarda.
2. Abre https://edrei-portafolio.github.io/agregar/ y arrastra el archivo.
3. Elige los materiales, escribe el nombre y qué hace la pieza, gira el modelo hasta que la portada te guste y presiona **Guardar la carpeta**. Elige o crea una carpeta tuya, por ejemplo «Prototipos»: el navegador no deja guardar directo en el Escritorio, Documentos ni Descargas. Si prefieres, descárgala en .zip y descomprímela.
4. Abre [la página para subir proyectos](https://github.com/edrei-portafolio/edrei-portafolio.github.io/upload/main/proyectos), arrastra la carpeta completa y presiona **Commit changes**.

En uno o dos minutos el proyecto aparece solo en la página, con su visor 3D, sus medidas y su lugar en el menú. El archivo STEP nunca se publica: solo una copia liviana para verla en pantalla.

**¿No aparece?** Si a la carpeta le falta algo, GitHub te manda un correo. En [Actions](https://github.com/edrei-portafolio/edrei-portafolio.github.io/actions) abre la última ejecución: el resumen dice qué falta y cómo arreglarlo.

- **Cambiar un texto:** abre `proyectos/<nombre>/ficha.txt` en GitHub, presiona el lápiz, edita y guarda.
- **Cambiar la portada:** sube a la carpeta una imagen llamada `portada.jpg` o `portada.png`. Se usa esa en lugar de la que se creó sola.
- **Quitar un proyecto:** borra su carpeta, o escribe `publicar: no` en su ficha.

Los tres proyectos actuales son **modelos de muestra**. Sube primero uno tuyo y después borra esas carpetas.

### La ficha

```
nombre: Soporte para cámara
frase: Sujeta una cámara de 400 g y absorbe la vibración del motor.
estado: Pieza fabricada
Medidas: 80 × 45 × 60 mm
Material: PETG
Proceso: Impresión 3D
vista: -34, 22
orden: 1
descripcion de la imagen: Soporte negro para cámara, con cuatro tornillos
```

Puedes agregar los datos que quieras: cada línea `Nombre: valor` se vuelve una fila de la tabla. `vista` es el ángulo inicial y `orden` es el lugar en la lista: el 1 sale primero y más grande.

## Tus datos de contacto

Están en [`assets/js/config.js`](https://github.com/edrei-portafolio/edrei-portafolio.github.io/edit/main/assets/js/config.js): WhatsApp, correo, foto y redes. Apenas pongas tu número, aparece el botón **Enviar por WhatsApp**.

## Que Google te encuentre

1. Entra a [Search Console](https://search.google.com/search-console) con tu cuenta de Google, elige **Prefijo de la URL** y escribe `https://edrei-portafolio.github.io/`.
2. Descarga el archivo `google….html` que te ofrece y [súbelo aquí](https://github.com/edrei-portafolio/edrei-portafolio.github.io/upload/main). Espera dos minutos y presiona **Verificar**.
3. En **Sitemaps** escribe `sitemap.xml` y presiona **Enviar**.

Pon también el enlace de la página en tu Instagram, LinkedIn y WhatsApp: así Google la encuentra antes.

## Qué hay en cada carpeta

| Carpeta | Contenido |
|---|---|
| `index.html` | La página principal: portada, proyectos, tipos de trabajo, cómo trabajo, sobre mí, preguntas y contacto |
| `proyectos/` | Una carpeta por proyecto |
| `servicios/` | Una página por servicio |
| `agregar/` | La página para agregar prototipos. No aparece en Google |
| `assets/css/estilos.css` | Colores, letra y estilos de todo el sitio |
| `assets/js/sitio.js`, `visor.js` | Menú, formulario y visor 3D |
| `tools/generar.mjs` | Arma la lista de proyectos, el marco de todas las páginas y el mapa del sitio. GitHub lo ejecuta solo |

Las partes entre `<!-- marco:… -->` y `<!-- proyectos:… -->` se escriben solas: si las editas a mano, se pierden.

Si cambias estilos o programas, sube el número `V` de `tools/generar.mjs` y ejecuta `node tools/generar.mjs`, para que nadie vea una versión vieja.

## Licencias de lo que usa

Three.js y meshoptimizer (MIT), `<model-viewer>` (Apache 2.0), occt-import-js (LGPL 2.1, texto en `agregar/lib/`), Archivo y JetBrains Mono (SIL Open Font License).
