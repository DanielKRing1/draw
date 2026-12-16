# Drawing Perspectives

A static browser app for studying images; processing stays on the device.

Build with Node.js 24:

```sh
npm ci
mkdir -p public/models
gh release download pages-assets-v1 --pattern anime2sketch-improved-9e87c13f83558a8a.onnx --dir public/models
npm run build
```

The build checks the pinned model hashes. Serve `dist` at the root of an HTTPS hostname. See `licenses/NOTICE.md` for attribution. Anime2Sketch is fetched separately on demand.
