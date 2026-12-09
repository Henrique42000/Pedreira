import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;
const HOST = '0.0.0.0';

const saidaDir = path.join(__dirname, 'Modelo3D-Pedreira', 'saida');

express.static.mime.define({
  'model/gltf-binary': ['glb'],
  'application/geo+json': ['geojson'],
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/saida', express.static(saidaDir));
app.use(express.static(saidaDir));

app.get('/', (_req, res) => {
  res.sendFile(path.join(saidaDir, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Pedreira 3D viewer listening at http://${HOST}:${PORT}`);
});
