const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');
const AdmZip = require('adm-zip');

const app = express();
const PORT = 3000;

// Configuração do Multer para upload
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const mangaFolder = path.join(__dirname, 'uploads', req.body.mangaName || 'geral');
    if (!fsSync.existsSync(mangaFolder)) {
      fsSync.mkdirSync(mangaFolder, { recursive: true });
    }
    cb(null, mangaFolder);
  },
  filename: (req, file, cb) => {
    cb(null, file.originalname);
  }
});

const upload = multer({ 
  storage: storage,
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['.zip', '.rar', '.cbr', '.cbz', '.jpg', '.jpeg', '.png', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedTypes.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Formato não suportado'));
    }
  }
});

// Configuração EJS
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static('public'));
app.use(express.json());

// Servir arquivos de upload
app.use('/manga', express.static(path.join(__dirname, 'uploads')));

// Rota principal
app.get('/', async (req, res) => {
  try {
    const mangas = await getMangaList();
    res.render('index', { mangas });
  } catch (error) {
    res.status(500).send('Erro ao carregar mangás');
  }
});

// Rota para ver mangá específico
app.get('/manga/:name', async (req, res) => {
  try {
    const mangaPath = path.join(__dirname, 'uploads', req.params.name);
    const chapters = await getChapters(mangaPath);
    const coverImage = await getCoverImage(mangaPath);
    
    res.render('manga', {
      mangaName: req.params.name,
      chapters: chapters,
      coverImage: coverImage
    });
  } catch (error) {
    res.status(404).send('Mangá não encontrado');
  }
});

// Rota para ler capítulo
app.get('/read/:manga/:chapter', async (req, res) => {
  try {
    const chapterPath = path.join(__dirname, 'uploads', req.params.manga, req.params.chapter);
    const pages = await getPages(chapterPath);
    
    res.render('reader', {
      mangaName: req.params.manga,
      chapterName: req.params.chapter,
      pages: pages
    });
  } catch (error) {
    res.status(404).send('Capítulo não encontrado');
  }
});

// Rota de upload
app.post('/upload', upload.array('mangaFiles', 100), async (req, res) => {
  try {
    for (const file of req.files) {
      if (file.originalname.endsWith('.zip') || file.originalname.endsWith('.cbz')) {
        await extractZip(file.path, path.dirname(file.path));
        await fs.unlink(file.path);
      }
    }
    res.redirect('/');
  } catch (error) {
    res.status(500).send('Erro no upload: ' + error.message);
  }
});

// API para listar mangás
app.get('/api/mangas', async (req, res) => {
  try {
    const mangas = await getMangaList();
    res.json(mangas);
  } catch (error) {
    res.status(500).json({ error: 'Erro ao listar mangás' });
  }
});

// Funções auxiliares
async function getMangaList() {
  const uploadsPath = path.join(__dirname, 'uploads');
  
  if (!fsSync.existsSync(uploadsPath)) {
    await fs.mkdir(uploadsPath);
    return [];
  }
  
  const items = await fs.readdir(uploadsPath);
  const mangas = [];
  
  for (const item of items) {
    const itemPath = path.join(uploadsPath, item);
    const stat = await fs.stat(itemPath);
    
    if (stat.isDirectory()) {
      const coverImage = await getCoverImage(itemPath);
      mangas.push({
        name: item,
        coverImage: coverImage
      });
    }
  }
  
  return mangas;
}

async function getChapters(mangaPath) {
  const items = await fs.readdir(mangaPath);
  const chapters = [];
  
  for (const item of items) {
    const itemPath = path.join(mangaPath, item);
    const stat = await fs.stat(itemPath);
    
    if (stat.isDirectory()) {
      const pages = await getPages(itemPath);
      chapters.push({
        name: item,
        pageCount: pages.length,
        firstPage: pages[0] || null
      });
    }
  }
  
  return chapters.sort((a, b) => a.name.localeCompare(b.name));
}

async function getPages(chapterPath) {
  if (!fsSync.existsSync(chapterPath)) return [];
  
  const files = await fs.readdir(chapterPath);
  const imageFiles = files.filter(file => {
    const ext = path.extname(file).toLowerCase();
    return ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext);
  });
  
  return imageFiles.sort((a, b) => {
    const numA = parseInt(a.match(/\d+/)?.[0] || '0');
    const numB = parseInt(b.match(/\d+/)?.[0] || '0');
    return numA - numB;
  });
}

async function getCoverImage(mangaPath) {
  try {
    const chapters = await getChapters(mangaPath);
    if (chapters.length > 0 && chapters[0].firstPage) {
      return `/manga/${path.basename(mangaPath)}/${chapters[0].name}/${chapters[0].firstPage}`;
    }
  } catch (error) {
    // Retorna null se não encontrar capa
  }
  return null;
}

async function extractZip(zipPath, extractTo) {
  const zip = new AdmZip(zipPath);
  zip.extractAllTo(extractTo, true);
}

app.listen(PORT, () => {
  console.log(`📚 Servidor de Mangás rodando em http://localhost:${PORT}`);
});