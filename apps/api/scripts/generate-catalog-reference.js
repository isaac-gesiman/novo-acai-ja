/**
 * Gera apps/api/src/modules/catalog/catalog-reference.data.ts a partir do pacote
 * de texturas (assets/texturas_novo_acai_ja_atualizadas/manifesto.json e variantes.json).
 *
 * Uso (na raiz do repositório):
 *   node apps/api/scripts/generate-catalog-reference.js
 *
 * Os itens gerados são referência de catálogo: não indicam disponibilidade em
 * nenhuma loja nem parceria com marcas.
 */
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const assetsDir = path.join(repoRoot, 'assets', 'texturas_novo_acai_ja_atualizadas');
const targetDir = path.join(repoRoot, 'apps', 'api', 'src', 'modules', 'catalog');
const targetFile = path.join(targetDir, 'catalog-reference.data.ts');

function slugify(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const TOKEN_NAMES = {
  acai: 'Açaí',
  cremoso: 'Cremoso',
  claro: 'Claro',
  com: 'com',
  leite: 'Leite',
  vitamina: 'Vitamina',
  de: 'de',
  banana: 'Banana',
  morango: 'Morango',
  kiwi: 'Kiwi',
  manga: 'Manga',
  uva: 'Uva',
  abacaxi: 'Abacaxi',
  melao: 'Melão',
  melancia: 'Melancia',
  mirtilo: 'Mirtilo',
  coco: 'Coco',
  ninho: 'Ninho',
  nutella: 'Nutella',
  chocolate: 'Chocolate',
  pistache: 'Pistache',
  doce: 'Doce',
  pacoca: 'Paçoca',
  cremosa: 'Cremosa',
  creme: 'Creme',
  baunilha: 'Baunilha',
  brigadeiro: 'Brigadeiro',
  maracuja: 'Maracujá',
  mel: 'Mel',
  calda: 'Calda',
  caramelo: 'Caramelo',
  condensado: 'Condensado',
  granola: 'Granola',
  em: 'em',
  po: 'Pó',
  granulado: 'Granulado',
  colorido: 'Colorido',
  farinha: 'Farinha',
  lactea: 'Láctea',
  chocoball: 'Chocoball',
  amendoim: 'Amendoim',
  castanha: 'Castanha',
  confete: 'Confete',
  biscoito: 'Biscoito',
  flocos: 'Flocos',
  arroz: 'Arroz',
  oreo: 'Oreo',
  golden: 'Golden',
  milkshake: 'Milkshake',
  mini: 'Mini',
  negresco: 'Negresco',
  eclipse: 'Eclipse',
  escureto: 'Escureto',
  richester: 'Richester',
  bauducco: 'Bauducco',
  choco: 'Choco',
  biscuit: 'Biscuit',
  ao: 'ao',
  meio: 'Meio',
  amargo: 'Amargo',
  piraque: 'Piraquê',
  maltado: 'Maltado',
  black: 'Black',
  kitkat: 'Kit Kat',
  white: 'White',
  dark: 'Dark',
  chunky: 'Chunky',
  cappuccino: 'Cappuccino',
  bis: 'Bis',
  xtra: 'Xtra',
  trento: 'Trento',
  branco: 'Branco',
  avela: 'Avelã',
  cheesecake: 'Cheesecake',
  mousse: 'Mousse',
  torta: 'Torta',
  maca: 'Maçã',
  allegro: 'Allegro',
  massimo: 'Massimo',
  hersheys: "Hershey's",
  mais: 'Mais',
  cookies: 'Cookies',
  and: 'and',
  roll: 'Roll',
  goiabinha: 'Goiabinha',
  roladinho: 'Roladinho',
  snickers: 'Snickers',
  pe: 'Pé',
  moleque: 'Moleque',
  twix: 'Twix',
  charge: 'Charge',
  crunch: 'Crunch',
  suflair: 'Suflair',
  duo: 'Duo',
  galak: 'Galak',
  laka: 'Laka',
  diamante: 'Diamante',
  negro: 'Negro',
  alpino: 'Alpino',
  chokito: 'Chokito',
  prestigio: 'Prestígio',
  sensacao: 'Sensação',
  caribe: 'Caribe',
  lollo: 'Lollo',
  baton: 'Baton',
  stikadinho: 'Stikadinho',
  talento: 'Talento',
  para: 'Pará',
  frutas: 'Frutas',
  vermelhas: 'Vermelhas',
  kinder: 'Kinder',
  bueno: 'Bueno',
  toblerone: 'Toblerone',
  ouro: 'Ouro',
  sonho: 'Sonho',
  valsa: 'Valsa',
  serenata: 'Serenata',
  amor: 'Amor',
  ferrero: 'Ferrero',
  rocher: 'Rocher',
  raffaello: 'Raffaello',
  bombom: 'Bombom',
  cereja: 'Cereja',
  licor: 'Licor',
  mon: 'Mon',
  cheri: 'Chéri',
  trufa: 'Trufa',
  tubete: 'Tubete',
  biju: 'Biju',
  simples: 'Simples',
  recheado: 'Recheado',
  canudinho: 'Canudinho',
  wafer: 'Wafer',
  casquinha: 'Casquinha',
  sorvete: 'Sorvete',
  cestinha: 'Cestinha',
  cookie: 'Cookie',
  americano: 'Americano',
  duplo: 'Duplo',
  red: 'Red',
  velvet: 'Velvet',
  brownie: 'Brownie',
};

// Termos compostos que precisam de forma própria (conectores, marcas compostas etc.).
const PHRASE_OVERRIDES = {
  'calda chocolate': 'Calda de Chocolate',
  'calda morango': 'Calda de Morango',
  'calda caramelo': 'Calda de Caramelo',
  'granulado chocolate': 'Granulado de Chocolate',
  'flocos arroz': 'Flocos de Arroz',
  'nutella b ready': 'Nutella B-ready',
  'casquinha sorvete': 'Casquinha de Sorvete',
  'cestinha sorvete': 'Cestinha de Sorvete',
  'escureto richester': 'Escureto Richester',
  'hersheys mais cookies and creme': "Hershey's Mais Cookies and Creme",
};

const LOWERCASE_CONNECTORS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'com', 'ao', 'em', 'and']);

function displayName(sourceName) {
  const normalized = sourceName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (PHRASE_OVERRIDES[normalized]) return PHRASE_OVERRIDES[normalized];

  const tokens = normalized.split(' ');
  return tokens
    .map((token, index) => {
      const mapped = TOKEN_NAMES[token];
      if (!mapped) {
        if (index > 0 && LOWERCASE_CONNECTORS.has(token)) return token;
        return token.charAt(0).toUpperCase() + token.slice(1);
      }
      if (index > 0 && LOWERCASE_CONNECTORS.has(mapped)) return mapped;
      return mapped;
    })
    .join(' ');
}

const VARIANT_NAMES = {
  inteiro: 'Inteiro',
  pedacos: 'Pedaços',
  farelo: 'Farelo',
};

const REFERENCE_CATEGORIES = [
  {
    slug: 'acai',
    name: 'Açaí e bases',
    description: 'Bases de açaí tradicional e vitaminas.',
    sortOrder: 10,
  },
  {
    slug: 'frutas',
    name: 'Frutas',
    description: 'Frutas em pedaços, fatias ou polpas.',
    sortOrder: 20,
  },
  { slug: 'cremes', name: 'Cremes', description: 'Cremes e pastas.', sortOrder: 30 },
  {
    slug: 'coberturas',
    name: 'Coberturas',
    description: 'Caldas e coberturas líquidas.',
    sortOrder: 40,
  },
  {
    slug: 'complementos',
    name: 'Complementos',
    description: 'Farelos, granulados e complementos diversos.',
    sortOrder: 50,
  },
  {
    slug: 'barras',
    name: 'Barras',
    description: 'Barras de chocolate e similares.',
    sortOrder: 60,
  },
  { slug: 'bombons', name: 'Bombons', description: 'Bombons e doces.', sortOrder: 70 },
  {
    slug: 'wafer',
    name: 'Wafers',
    description: 'Wafers e biscoitos recheados.',
    sortOrder: 80,
  },
  {
    slug: 'oreo_biscoitos',
    name: 'Biscoitos e cookies',
    description: 'Biscoitos, cookies e brownies.',
    sortOrder: 90,
  },
  { slug: 'outros', name: 'Outros', description: 'Outros ingredientes e tubetes.', sortOrder: 100 },
];

// Sugestões de produtos; a loja decide quais cria, ativa e precifica.
const REFERENCE_PRODUCT_TEMPLATES = [
  {
    slug: 'acai-tradicional',
    name: 'Açaí Tradicional',
    productKind: 'acai_tradicional',
    strawPolicy: 'never',
    mixStyle: 'layered',
    requiresCustomizer: true,
  },
  {
    slug: 'vitamina-de-banana',
    name: 'Vitamina de Banana',
    productKind: 'vitamina',
    strawPolicy: 'required',
    mixStyle: 'homogeneous',
    requiresCustomizer: true,
  },
  {
    slug: 'vitamina-de-morango',
    name: 'Vitamina de Morango',
    productKind: 'vitamina',
    strawPolicy: 'required',
    mixStyle: 'homogeneous',
    requiresCustomizer: true,
  },
  {
    slug: 'vitamina-de-acai',
    name: 'Vitamina de Açaí',
    productKind: 'vitamina',
    strawPolicy: 'required',
    mixStyle: 'homogeneous',
    requiresCustomizer: true,
  },
];

const REFERENCE_SIZES = [
  { name: '300 ml', volumeMl: 300, isDefault: true },
  { name: '400 ml', volumeMl: 400, isDefault: false },
  { name: '500 ml', volumeMl: 500, isDefault: false },
  { name: '700 ml', volumeMl: 700, isDefault: false },
  { name: '1 L', volumeMl: 1000, isDefault: false },
  { name: '1.200 ml', volumeMl: 1200, isDefault: false },
  { name: '1.500 ml', volumeMl: 1500, isDefault: false },
  { name: '1.700 ml', volumeMl: 1700, isDefault: false },
  { name: '2 L', volumeMl: 2000, isDefault: false },
];

const manifest = JSON.parse(fs.readFileSync(path.join(assetsDir, 'manifesto.json'), 'utf8'));
const variantes = JSON.parse(fs.readFileSync(path.join(assetsDir, 'variantes.json'), 'utf8'));

const variantsBySlug = new Map();
for (const variant of variantes) {
  const slug = slugify(variant.nome);
  const key = slugify(variant.variante);
  if (!variantsBySlug.has(slug)) variantsBySlug.set(slug, []);
  const list = variantsBySlug.get(slug);
  if (list.some((entry) => entry.key === key)) continue;
  list.push({
    key,
    name: VARIANT_NAMES[key] ?? variant.variante.charAt(0).toUpperCase() + variant.variante.slice(1),
    file: variant.arquivo,
  });
}

const seenSlugs = new Set();
const ingredients = manifest.map((item) => {
  const slug = slugify(item.nome);
  if (seenSlugs.has(slug)) {
    throw new Error(`Slug duplicado no manifesto: ${slug}`);
  }
  seenSlugs.add(slug);
  const category = REFERENCE_CATEGORIES.find((entry) => entry.slug === item.categoria);
  if (!category) {
    throw new Error(`Categoria desconhecida no manifesto: ${item.categoria} (${item.nome})`);
  }
  return {
    slug,
    name: displayName(item.nome),
    sourceName: item.nome,
    categorySlug: item.categoria,
    textureFile: item.textura,
    variants: variantsBySlug.get(slug) ?? [],
  };
});

const variantSlugs = [...variantsBySlug.keys()];
const unknownVariantNames = variantSlugs.filter((slug) => !seenSlugs.has(slug));
if (unknownVariantNames.length > 0) {
  throw new Error(`Variantes sem item no manifesto: ${unknownVariantNames.join(', ')}`);
}

const lines = [];
lines.push('// Arquivo gerado a partir de assets/texturas_novo_acai_ja_atualizadas/manifesto.json');
lines.push('// e variantes.json. Nao editar manualmente: atualize o pacote de texturas e regenere com');
lines.push('//   node apps/api/scripts/generate-catalog-reference.js');
lines.push('// Os itens sao catalogo de referencia: nao indicam disponibilidade em nenhuma loja');
lines.push('// nem parceria com as marcas citadas.');
lines.push('');
lines.push('export interface CatalogReferenceCategoryData {');
lines.push('  slug: string;');
lines.push('  name: string;');
lines.push('  description: string;');
lines.push('  sortOrder: number;');
lines.push('}');
lines.push('');
lines.push('export interface CatalogReferenceVariantData {');
lines.push('  key: string;');
lines.push('  name: string;');
lines.push('  file: string;');
lines.push('}');
lines.push('');
lines.push('export interface CatalogReferenceIngredientData {');
lines.push('  slug: string;');
lines.push('  name: string;');
lines.push('  sourceName: string;');
lines.push('  categorySlug: string;');
lines.push('  textureFile: string;');
lines.push('  variants: CatalogReferenceVariantData[];');
lines.push('}');
lines.push('');
lines.push('export interface CatalogReferenceProductTemplateData {');
lines.push('  slug: string;');
lines.push('  name: string;');
lines.push("  productKind: 'acai_tradicional' | 'vitamina';");
lines.push("  strawPolicy: 'never' | 'required';");
lines.push("  mixStyle: 'layered' | 'homogeneous';");
lines.push('  requiresCustomizer: boolean;');
lines.push('}');
lines.push('');
lines.push('export interface CatalogReferenceSizeData {');
lines.push('  name: string;');
lines.push('  volumeMl: number;');
lines.push('  isDefault: boolean;');
lines.push('}');
lines.push('');
lines.push(
  'export const CATALOG_REFERENCE_CATEGORIES_DATA: ReadonlyArray<CatalogReferenceCategoryData> = ' +
    JSON.stringify(REFERENCE_CATEGORIES, null, 2) +
    ';',
);
lines.push('');
lines.push(
  'export const CATALOG_REFERENCE_INGREDIENTS_DATA: ReadonlyArray<CatalogReferenceIngredientData> = ' +
    JSON.stringify(ingredients, null, 2) +
    ';',
);
lines.push('');
lines.push(
  'export const CATALOG_REFERENCE_PRODUCT_TEMPLATES_DATA: ReadonlyArray<CatalogReferenceProductTemplateData> = ' +
    JSON.stringify(REFERENCE_PRODUCT_TEMPLATES, null, 2) +
    ';',
);
lines.push('');
lines.push(
  'export const CATALOG_REFERENCE_SIZES_DATA: ReadonlyArray<CatalogReferenceSizeData> = ' +
    JSON.stringify(REFERENCE_SIZES, null, 2) +
    ';',
);
lines.push('');

fs.mkdirSync(targetDir, { recursive: true });
fs.writeFileSync(targetFile, lines.join('\n'), 'utf8');

const totalVariants = ingredients.reduce((sum, item) => sum + item.variants.length, 0);
console.log(
  `Gerado ${path.relative(repoRoot, targetFile)}: ${ingredients.length} ingredientes, ` +
    `${totalVariants} variantes, ${REFERENCE_CATEGORIES.length} categorias, ` +
    `${REFERENCE_PRODUCT_TEMPLATES.length} modelos de produto.`,
);
