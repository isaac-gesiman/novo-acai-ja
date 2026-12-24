// Arquivo gerado a partir de assets/texturas_novo_acai_ja_atualizadas/manifesto.json
// e variantes.json. Nao editar manualmente: atualize o pacote de texturas e regenere com
//   node apps/api/scripts/generate-catalog-reference.js
// Os itens sao catalogo de referencia: nao indicam disponibilidade em nenhuma loja
// nem parceria com as marcas citadas.

export interface CatalogReferenceCategoryData {
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
}

export interface CatalogReferenceVariantData {
  key: string;
  name: string;
  file: string;
}

export interface CatalogReferenceIngredientData {
  slug: string;
  name: string;
  sourceName: string;
  categorySlug: string;
  textureFile: string;
  variants: CatalogReferenceVariantData[];
}

export interface CatalogReferenceProductTemplateData {
  slug: string;
  name: string;
  productKind: 'acai_tradicional' | 'vitamina';
  strawPolicy: 'never' | 'required';
  mixStyle: 'layered' | 'homogeneous';
  requiresCustomizer: boolean;
}

export interface CatalogReferenceSizeData {
  name: string;
  volumeMl: number;
  isDefault: boolean;
}

export const CATALOG_REFERENCE_CATEGORIES_DATA: ReadonlyArray<CatalogReferenceCategoryData> = [
  {
    "slug": "acai",
    "name": "Açaí e bases",
    "description": "Bases de açaí tradicional e vitaminas.",
    "sortOrder": 10
  },
  {
    "slug": "frutas",
    "name": "Frutas",
    "description": "Frutas em pedaços, fatias ou polpas.",
    "sortOrder": 20
  },
  {
    "slug": "cremes",
    "name": "Cremes",
    "description": "Cremes e pastas.",
    "sortOrder": 30
  },
  {
    "slug": "coberturas",
    "name": "Coberturas",
    "description": "Caldas e coberturas líquidas.",
    "sortOrder": 40
  },
  {
    "slug": "complementos",
    "name": "Complementos",
    "description": "Farelos, granulados e complementos diversos.",
    "sortOrder": 50
  },
  {
    "slug": "barras",
    "name": "Barras",
    "description": "Barras de chocolate e similares.",
    "sortOrder": 60
  },
  {
    "slug": "bombons",
    "name": "Bombons",
    "description": "Bombons e doces.",
    "sortOrder": 70
  },
  {
    "slug": "wafer",
    "name": "Wafers",
    "description": "Wafers e biscoitos recheados.",
    "sortOrder": 80
  },
  {
    "slug": "oreo_biscoitos",
    "name": "Biscoitos e cookies",
    "description": "Biscoitos, cookies e brownies.",
    "sortOrder": 90
  },
  {
    "slug": "outros",
    "name": "Outros",
    "description": "Outros ingredientes e tubetes.",
    "sortOrder": 100
  }
];

export const CATALOG_REFERENCE_INGREDIENTS_DATA: ReadonlyArray<CatalogReferenceIngredientData> = [
  {
    "slug": "acai-cremoso",
    "name": "Açaí Cremoso",
    "sourceName": "acai cremoso",
    "categorySlug": "acai",
    "textureFile": "acai/acai_cremoso.png",
    "variants": []
  },
  {
    "slug": "acai-claro",
    "name": "Açaí Claro",
    "sourceName": "acai claro",
    "categorySlug": "acai",
    "textureFile": "acai/acai_claro.png",
    "variants": []
  },
  {
    "slug": "acai-com-leite",
    "name": "Açaí com Leite",
    "sourceName": "acai com leite",
    "categorySlug": "acai",
    "textureFile": "acai/acai_com_leite.png",
    "variants": []
  },
  {
    "slug": "vitamina-de-banana",
    "name": "Vitamina de Banana",
    "sourceName": "vitamina de banana",
    "categorySlug": "acai",
    "textureFile": "acai/vitamina_de_banana.png",
    "variants": []
  },
  {
    "slug": "vitamina-de-morango",
    "name": "Vitamina de Morango",
    "sourceName": "vitamina de morango",
    "categorySlug": "acai",
    "textureFile": "acai/vitamina_de_morango.png",
    "variants": []
  },
  {
    "slug": "vitamina-de-acai",
    "name": "Vitamina de Açaí",
    "sourceName": "vitamina de acai",
    "categorySlug": "acai",
    "textureFile": "acai/vitamina_de_acai.png",
    "variants": []
  },
  {
    "slug": "morango",
    "name": "Morango",
    "sourceName": "morango",
    "categorySlug": "frutas",
    "textureFile": "frutas/morango.png",
    "variants": []
  },
  {
    "slug": "banana",
    "name": "Banana",
    "sourceName": "banana",
    "categorySlug": "frutas",
    "textureFile": "frutas/banana.png",
    "variants": []
  },
  {
    "slug": "kiwi",
    "name": "Kiwi",
    "sourceName": "kiwi",
    "categorySlug": "frutas",
    "textureFile": "frutas/kiwi.png",
    "variants": []
  },
  {
    "slug": "manga",
    "name": "Manga",
    "sourceName": "manga",
    "categorySlug": "frutas",
    "textureFile": "frutas/manga.png",
    "variants": []
  },
  {
    "slug": "uva",
    "name": "Uva",
    "sourceName": "uva",
    "categorySlug": "frutas",
    "textureFile": "frutas/uva.png",
    "variants": []
  },
  {
    "slug": "abacaxi",
    "name": "Abacaxi",
    "sourceName": "abacaxi",
    "categorySlug": "frutas",
    "textureFile": "frutas/abacaxi.png",
    "variants": []
  },
  {
    "slug": "melao",
    "name": "Melão",
    "sourceName": "melao",
    "categorySlug": "frutas",
    "textureFile": "frutas/melao.png",
    "variants": []
  },
  {
    "slug": "melancia",
    "name": "Melancia",
    "sourceName": "melancia",
    "categorySlug": "frutas",
    "textureFile": "frutas/melancia.png",
    "variants": []
  },
  {
    "slug": "mirtilo",
    "name": "Mirtilo",
    "sourceName": "mirtilo",
    "categorySlug": "frutas",
    "textureFile": "frutas/mirtilo.png",
    "variants": []
  },
  {
    "slug": "coco",
    "name": "Coco",
    "sourceName": "coco",
    "categorySlug": "frutas",
    "textureFile": "frutas/coco.png",
    "variants": []
  },
  {
    "slug": "leite-ninho",
    "name": "Leite Ninho",
    "sourceName": "leite ninho",
    "categorySlug": "cremes",
    "textureFile": "cremes/leite_ninho.png",
    "variants": []
  },
  {
    "slug": "nutella",
    "name": "Nutella",
    "sourceName": "nutella",
    "categorySlug": "cremes",
    "textureFile": "cremes/nutella.png",
    "variants": []
  },
  {
    "slug": "chocolate",
    "name": "Chocolate",
    "sourceName": "chocolate",
    "categorySlug": "cremes",
    "textureFile": "cremes/chocolate.png",
    "variants": []
  },
  {
    "slug": "pistache",
    "name": "Pistache",
    "sourceName": "pistache",
    "categorySlug": "cremes",
    "textureFile": "cremes/pistache.png",
    "variants": []
  },
  {
    "slug": "doce-de-leite",
    "name": "Doce de Leite",
    "sourceName": "doce de leite",
    "categorySlug": "cremes",
    "textureFile": "cremes/doce_de_leite.png",
    "variants": []
  },
  {
    "slug": "pacoca-cremosa",
    "name": "Paçoca Cremosa",
    "sourceName": "pacoca cremosa",
    "categorySlug": "cremes",
    "textureFile": "cremes/pacoca_cremosa.png",
    "variants": []
  },
  {
    "slug": "creme-de-morango",
    "name": "Creme de Morango",
    "sourceName": "creme de morango",
    "categorySlug": "cremes",
    "textureFile": "cremes/creme_de_morango.png",
    "variants": []
  },
  {
    "slug": "baunilha",
    "name": "Baunilha",
    "sourceName": "baunilha",
    "categorySlug": "cremes",
    "textureFile": "cremes/baunilha.png",
    "variants": []
  },
  {
    "slug": "brigadeiro",
    "name": "Brigadeiro",
    "sourceName": "brigadeiro",
    "categorySlug": "cremes",
    "textureFile": "cremes/brigadeiro.png",
    "variants": []
  },
  {
    "slug": "maracuja",
    "name": "Maracujá",
    "sourceName": "maracuja",
    "categorySlug": "cremes",
    "textureFile": "cremes/maracuja.png",
    "variants": []
  },
  {
    "slug": "mel",
    "name": "Mel",
    "sourceName": "mel",
    "categorySlug": "coberturas",
    "textureFile": "coberturas/mel.png",
    "variants": []
  },
  {
    "slug": "calda-chocolate",
    "name": "Calda de Chocolate",
    "sourceName": "calda chocolate",
    "categorySlug": "coberturas",
    "textureFile": "coberturas/calda_chocolate.png",
    "variants": []
  },
  {
    "slug": "calda-morango",
    "name": "Calda de Morango",
    "sourceName": "calda morango",
    "categorySlug": "coberturas",
    "textureFile": "coberturas/calda_morango.png",
    "variants": []
  },
  {
    "slug": "calda-caramelo",
    "name": "Calda de Caramelo",
    "sourceName": "calda caramelo",
    "categorySlug": "coberturas",
    "textureFile": "coberturas/calda_caramelo.png",
    "variants": []
  },
  {
    "slug": "leite-condensado",
    "name": "Leite Condensado",
    "sourceName": "leite condensado",
    "categorySlug": "coberturas",
    "textureFile": "coberturas/leite_condensado.png",
    "variants": []
  },
  {
    "slug": "granola",
    "name": "Granola",
    "sourceName": "granola",
    "categorySlug": "complementos",
    "textureFile": "complementos/granola.png",
    "variants": []
  },
  {
    "slug": "leite-em-po",
    "name": "Leite em Pó",
    "sourceName": "leite em po",
    "categorySlug": "complementos",
    "textureFile": "complementos/leite_em_po.png",
    "variants": []
  },
  {
    "slug": "pacoca",
    "name": "Paçoca",
    "sourceName": "pacoca",
    "categorySlug": "complementos",
    "textureFile": "complementos/pacoca.png",
    "variants": []
  },
  {
    "slug": "granulado-chocolate",
    "name": "Granulado de Chocolate",
    "sourceName": "granulado chocolate",
    "categorySlug": "complementos",
    "textureFile": "complementos/granulado_chocolate.png",
    "variants": []
  },
  {
    "slug": "granulado-colorido",
    "name": "Granulado Colorido",
    "sourceName": "granulado colorido",
    "categorySlug": "complementos",
    "textureFile": "complementos/granulado_colorido.png",
    "variants": []
  },
  {
    "slug": "farinha-lactea",
    "name": "Farinha Láctea",
    "sourceName": "farinha lactea",
    "categorySlug": "complementos",
    "textureFile": "complementos/farinha_lactea.png",
    "variants": []
  },
  {
    "slug": "chocoball",
    "name": "Chocoball",
    "sourceName": "chocoball",
    "categorySlug": "complementos",
    "textureFile": "complementos/chocoball.png",
    "variants": []
  },
  {
    "slug": "amendoim",
    "name": "Amendoim",
    "sourceName": "amendoim",
    "categorySlug": "complementos",
    "textureFile": "complementos/amendoim.png",
    "variants": []
  },
  {
    "slug": "castanha",
    "name": "Castanha",
    "sourceName": "castanha",
    "categorySlug": "complementos",
    "textureFile": "complementos/castanha.png",
    "variants": []
  },
  {
    "slug": "confete",
    "name": "Confete",
    "sourceName": "confete",
    "categorySlug": "complementos",
    "textureFile": "complementos/confete.png",
    "variants": []
  },
  {
    "slug": "biscoito",
    "name": "Biscoito",
    "sourceName": "biscoito",
    "categorySlug": "complementos",
    "textureFile": "complementos/biscoito.png",
    "variants": []
  },
  {
    "slug": "flocos-arroz",
    "name": "Flocos de Arroz",
    "sourceName": "flocos arroz",
    "categorySlug": "complementos",
    "textureFile": "complementos/flocos_arroz.png",
    "variants": []
  },
  {
    "slug": "oreo-tradicional",
    "name": "Oreo Tradicional",
    "sourceName": "oreo tradicional",
    "categorySlug": "oreo_biscoitos",
    "textureFile": "oreo_biscoitos/oreo_tradicional.png",
    "variants": [
      {
        "key": "inteiro",
        "name": "Inteiro",
        "file": "oreo_biscoitos/variantes/oreo_tradicional_inteiro.png"
      },
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "oreo_biscoitos/variantes/oreo_tradicional_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "oreo_biscoitos/variantes/oreo_tradicional_farelo.png"
      }
    ]
  },
  {
    "slug": "oreo-golden",
    "name": "Oreo Golden",
    "sourceName": "oreo golden",
    "categorySlug": "oreo_biscoitos",
    "textureFile": "oreo_biscoitos/oreo_golden.png",
    "variants": [
      {
        "key": "inteiro",
        "name": "Inteiro",
        "file": "oreo_biscoitos/variantes/oreo_golden_inteiro.png"
      },
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "oreo_biscoitos/variantes/oreo_golden_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "oreo_biscoitos/variantes/oreo_golden_farelo.png"
      }
    ]
  },
  {
    "slug": "oreo-morango",
    "name": "Oreo Morango",
    "sourceName": "oreo morango",
    "categorySlug": "oreo_biscoitos",
    "textureFile": "oreo_biscoitos/oreo_morango.png",
    "variants": [
      {
        "key": "inteiro",
        "name": "Inteiro",
        "file": "oreo_biscoitos/variantes/oreo_morango_inteiro.png"
      },
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "oreo_biscoitos/variantes/oreo_morango_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "oreo_biscoitos/variantes/oreo_morango_farelo.png"
      }
    ]
  },
  {
    "slug": "oreo-chocolate",
    "name": "Oreo Chocolate",
    "sourceName": "oreo chocolate",
    "categorySlug": "oreo_biscoitos",
    "textureFile": "oreo_biscoitos/oreo_chocolate.png",
    "variants": [
      {
        "key": "inteiro",
        "name": "Inteiro",
        "file": "oreo_biscoitos/variantes/oreo_chocolate_inteiro.png"
      },
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "oreo_biscoitos/variantes/oreo_chocolate_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "oreo_biscoitos/variantes/oreo_chocolate_farelo.png"
      }
    ]
  },
  {
    "slug": "oreo-milkshake",
    "name": "Oreo Milkshake",
    "sourceName": "oreo milkshake",
    "categorySlug": "oreo_biscoitos",
    "textureFile": "oreo_biscoitos/oreo_milkshake.png",
    "variants": [
      {
        "key": "inteiro",
        "name": "Inteiro",
        "file": "oreo_biscoitos/variantes/oreo_milkshake_inteiro.png"
      },
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "oreo_biscoitos/variantes/oreo_milkshake_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "oreo_biscoitos/variantes/oreo_milkshake_farelo.png"
      }
    ]
  },
  {
    "slug": "mini-oreo",
    "name": "Mini Oreo",
    "sourceName": "mini oreo",
    "categorySlug": "oreo_biscoitos",
    "textureFile": "oreo_biscoitos/mini_oreo.png",
    "variants": [
      {
        "key": "inteiro",
        "name": "Inteiro",
        "file": "oreo_biscoitos/variantes/mini_oreo_inteiro.png"
      },
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "oreo_biscoitos/variantes/mini_oreo_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "oreo_biscoitos/variantes/mini_oreo_farelo.png"
      }
    ]
  },
  {
    "slug": "negresco-tradicional",
    "name": "Negresco Tradicional",
    "sourceName": "negresco tradicional",
    "categorySlug": "oreo_biscoitos",
    "textureFile": "oreo_biscoitos/negresco_tradicional.png",
    "variants": [
      {
        "key": "inteiro",
        "name": "Inteiro",
        "file": "oreo_biscoitos/variantes/negresco_tradicional_inteiro.png"
      },
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "oreo_biscoitos/variantes/negresco_tradicional_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "oreo_biscoitos/variantes/negresco_tradicional_farelo.png"
      }
    ]
  },
  {
    "slug": "negresco-eclipse",
    "name": "Negresco Eclipse",
    "sourceName": "negresco eclipse",
    "categorySlug": "oreo_biscoitos",
    "textureFile": "oreo_biscoitos/negresco_eclipse.png",
    "variants": [
      {
        "key": "inteiro",
        "name": "Inteiro",
        "file": "oreo_biscoitos/variantes/negresco_eclipse_inteiro.png"
      },
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "oreo_biscoitos/variantes/negresco_eclipse_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "oreo_biscoitos/variantes/negresco_eclipse_farelo.png"
      }
    ]
  },
  {
    "slug": "negresco-morango",
    "name": "Negresco Morango",
    "sourceName": "negresco morango",
    "categorySlug": "oreo_biscoitos",
    "textureFile": "oreo_biscoitos/negresco_morango.png",
    "variants": [
      {
        "key": "inteiro",
        "name": "Inteiro",
        "file": "oreo_biscoitos/variantes/negresco_morango_inteiro.png"
      },
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "oreo_biscoitos/variantes/negresco_morango_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "oreo_biscoitos/variantes/negresco_morango_farelo.png"
      }
    ]
  },
  {
    "slug": "escureto-richester",
    "name": "Escureto Richester",
    "sourceName": "escureto richester",
    "categorySlug": "oreo_biscoitos",
    "textureFile": "oreo_biscoitos/escureto_richester.png",
    "variants": [
      {
        "key": "inteiro",
        "name": "Inteiro",
        "file": "oreo_biscoitos/variantes/escureto_richester_inteiro.png"
      },
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "oreo_biscoitos/variantes/escureto_richester_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "oreo_biscoitos/variantes/escureto_richester_farelo.png"
      }
    ]
  },
  {
    "slug": "bauducco-choco-biscuit-ao-leite",
    "name": "Bauducco Choco Biscuit ao Leite",
    "sourceName": "bauducco choco biscuit ao leite",
    "categorySlug": "oreo_biscoitos",
    "textureFile": "oreo_biscoitos/bauducco_choco_biscuit_ao_leite.png",
    "variants": [
      {
        "key": "inteiro",
        "name": "Inteiro",
        "file": "oreo_biscoitos/variantes/bauducco_choco_biscuit_ao_leite_inteiro.png"
      },
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "oreo_biscoitos/variantes/bauducco_choco_biscuit_ao_leite_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "oreo_biscoitos/variantes/bauducco_choco_biscuit_ao_leite_farelo.png"
      }
    ]
  },
  {
    "slug": "bauducco-choco-biscuit-meio-amargo",
    "name": "Bauducco Choco Biscuit Meio Amargo",
    "sourceName": "bauducco choco biscuit meio amargo",
    "categorySlug": "oreo_biscoitos",
    "textureFile": "oreo_biscoitos/bauducco_choco_biscuit_meio_amargo.png",
    "variants": [
      {
        "key": "inteiro",
        "name": "Inteiro",
        "file": "oreo_biscoitos/variantes/bauducco_choco_biscuit_meio_amargo_inteiro.png"
      },
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "oreo_biscoitos/variantes/bauducco_choco_biscuit_meio_amargo_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "oreo_biscoitos/variantes/bauducco_choco_biscuit_meio_amargo_farelo.png"
      }
    ]
  },
  {
    "slug": "piraque-maltado-black",
    "name": "Piraquê Maltado Black",
    "sourceName": "piraque maltado black",
    "categorySlug": "oreo_biscoitos",
    "textureFile": "oreo_biscoitos/piraque_maltado_black.png",
    "variants": [
      {
        "key": "inteiro",
        "name": "Inteiro",
        "file": "oreo_biscoitos/variantes/piraque_maltado_black_inteiro.png"
      },
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "oreo_biscoitos/variantes/piraque_maltado_black_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "oreo_biscoitos/variantes/piraque_maltado_black_farelo.png"
      }
    ]
  },
  {
    "slug": "kitkat-tradicional",
    "name": "Kit Kat Tradicional",
    "sourceName": "kitkat tradicional",
    "categorySlug": "wafer",
    "textureFile": "wafer/kitkat_tradicional.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/kitkat_tradicional_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/kitkat_tradicional_farelo.png"
      }
    ]
  },
  {
    "slug": "kitkat-white",
    "name": "Kit Kat White",
    "sourceName": "kitkat white",
    "categorySlug": "wafer",
    "textureFile": "wafer/kitkat_white.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/kitkat_white_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/kitkat_white_farelo.png"
      }
    ]
  },
  {
    "slug": "kitkat-dark",
    "name": "Kit Kat Dark",
    "sourceName": "kitkat dark",
    "categorySlug": "wafer",
    "textureFile": "wafer/kitkat_dark.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/kitkat_dark_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/kitkat_dark_farelo.png"
      }
    ]
  },
  {
    "slug": "kitkat-morango",
    "name": "Kit Kat Morango",
    "sourceName": "kitkat morango",
    "categorySlug": "wafer",
    "textureFile": "wafer/kitkat_morango.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/kitkat_morango_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/kitkat_morango_farelo.png"
      }
    ]
  },
  {
    "slug": "kitkat-caramelo",
    "name": "Kit Kat Caramelo",
    "sourceName": "kitkat caramelo",
    "categorySlug": "wafer",
    "textureFile": "wafer/kitkat_caramelo.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/kitkat_caramelo_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/kitkat_caramelo_farelo.png"
      }
    ]
  },
  {
    "slug": "kitkat-maracuja",
    "name": "Kit Kat Maracujá",
    "sourceName": "kitkat maracuja",
    "categorySlug": "wafer",
    "textureFile": "wafer/kitkat_maracuja.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/kitkat_maracuja_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/kitkat_maracuja_farelo.png"
      }
    ]
  },
  {
    "slug": "kitkat-cappuccino",
    "name": "Kit Kat Cappuccino",
    "sourceName": "kitkat cappuccino",
    "categorySlug": "wafer",
    "textureFile": "wafer/kitkat_cappuccino.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/kitkat_cappuccino_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/kitkat_cappuccino_farelo.png"
      }
    ]
  },
  {
    "slug": "kitkat-chunky",
    "name": "Kit Kat Chunky",
    "sourceName": "kitkat chunky",
    "categorySlug": "wafer",
    "textureFile": "wafer/kitkat_chunky.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/kitkat_chunky_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/kitkat_chunky_farelo.png"
      }
    ]
  },
  {
    "slug": "bis-tradicional",
    "name": "Bis Tradicional",
    "sourceName": "bis tradicional",
    "categorySlug": "wafer",
    "textureFile": "wafer/bis_tradicional.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/bis_tradicional_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/bis_tradicional_farelo.png"
      }
    ]
  },
  {
    "slug": "bis-branco",
    "name": "Bis Branco",
    "sourceName": "bis branco",
    "categorySlug": "wafer",
    "textureFile": "wafer/bis_branco.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/bis_branco_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/bis_branco_farelo.png"
      }
    ]
  },
  {
    "slug": "bis-oreo",
    "name": "Bis Oreo",
    "sourceName": "bis oreo",
    "categorySlug": "wafer",
    "textureFile": "wafer/bis_oreo.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/bis_oreo_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/bis_oreo_farelo.png"
      }
    ]
  },
  {
    "slug": "bis-xtra",
    "name": "Bis Xtra",
    "sourceName": "bis xtra",
    "categorySlug": "wafer",
    "textureFile": "wafer/bis_xtra.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/bis_xtra_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/bis_xtra_farelo.png"
      }
    ]
  },
  {
    "slug": "trento-chocolate",
    "name": "Trento Chocolate",
    "sourceName": "trento chocolate",
    "categorySlug": "wafer",
    "textureFile": "wafer/trento_chocolate.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/trento_chocolate_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/trento_chocolate_farelo.png"
      }
    ]
  },
  {
    "slug": "trento-branco",
    "name": "Trento Branco",
    "sourceName": "trento branco",
    "categorySlug": "wafer",
    "textureFile": "wafer/trento_branco.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/trento_branco_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/trento_branco_farelo.png"
      }
    ]
  },
  {
    "slug": "trento-avela",
    "name": "Trento Avelã",
    "sourceName": "trento avela",
    "categorySlug": "wafer",
    "textureFile": "wafer/trento_avela.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/trento_avela_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/trento_avela_farelo.png"
      }
    ]
  },
  {
    "slug": "trento-morango",
    "name": "Trento Morango",
    "sourceName": "trento morango",
    "categorySlug": "wafer",
    "textureFile": "wafer/trento_morango.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/trento_morango_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/trento_morango_farelo.png"
      }
    ]
  },
  {
    "slug": "trento-cheesecake",
    "name": "Trento Cheesecake",
    "sourceName": "trento cheesecake",
    "categorySlug": "wafer",
    "textureFile": "wafer/trento_cheesecake.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/trento_cheesecake_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/trento_cheesecake_farelo.png"
      }
    ]
  },
  {
    "slug": "trento-mousse-maracuja",
    "name": "Trento Mousse Maracujá",
    "sourceName": "trento mousse maracuja",
    "categorySlug": "wafer",
    "textureFile": "wafer/trento_mousse_maracuja.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/trento_mousse_maracuja_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/trento_mousse_maracuja_farelo.png"
      }
    ]
  },
  {
    "slug": "trento-torta-de-maca",
    "name": "Trento Torta de Maçã",
    "sourceName": "trento torta de maca",
    "categorySlug": "wafer",
    "textureFile": "wafer/trento_torta_de_maca.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/trento_torta_de_maca_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/trento_torta_de_maca_farelo.png"
      }
    ]
  },
  {
    "slug": "trento-allegro",
    "name": "Trento Allegro",
    "sourceName": "trento allegro",
    "categorySlug": "wafer",
    "textureFile": "wafer/trento_allegro.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/trento_allegro_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/trento_allegro_farelo.png"
      }
    ]
  },
  {
    "slug": "trento-massimo",
    "name": "Trento Massimo",
    "sourceName": "trento massimo",
    "categorySlug": "wafer",
    "textureFile": "wafer/trento_massimo.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/trento_massimo_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/trento_massimo_farelo.png"
      }
    ]
  },
  {
    "slug": "hersheys-mais-ao-leite",
    "name": "Hershey's Mais ao Leite",
    "sourceName": "hersheys mais ao leite",
    "categorySlug": "wafer",
    "textureFile": "wafer/hersheys_mais_ao_leite.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/hersheys_mais_ao_leite_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/hersheys_mais_ao_leite_farelo.png"
      }
    ]
  },
  {
    "slug": "hersheys-mais-branco",
    "name": "Hershey's Mais Branco",
    "sourceName": "hersheys mais branco",
    "categorySlug": "wafer",
    "textureFile": "wafer/hersheys_mais_branco.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/hersheys_mais_branco_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/hersheys_mais_branco_farelo.png"
      }
    ]
  },
  {
    "slug": "hersheys-mais-cookies-and-creme",
    "name": "Hershey's Mais Cookies and Creme",
    "sourceName": "hersheys mais cookies and creme",
    "categorySlug": "wafer",
    "textureFile": "wafer/hersheys_mais_cookies_and_creme.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/hersheys_mais_cookies_and_creme_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/hersheys_mais_cookies_and_creme_farelo.png"
      }
    ]
  },
  {
    "slug": "bauducco-roll-chocolate",
    "name": "Bauducco Roll Chocolate",
    "sourceName": "bauducco roll chocolate",
    "categorySlug": "wafer",
    "textureFile": "wafer/bauducco_roll_chocolate.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/bauducco_roll_chocolate_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/bauducco_roll_chocolate_farelo.png"
      }
    ]
  },
  {
    "slug": "bauducco-roll-morango",
    "name": "Bauducco Roll Morango",
    "sourceName": "bauducco roll morango",
    "categorySlug": "wafer",
    "textureFile": "wafer/bauducco_roll_morango.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/bauducco_roll_morango_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/bauducco_roll_morango_farelo.png"
      }
    ]
  },
  {
    "slug": "bauducco-roll-avela",
    "name": "Bauducco Roll Avelã",
    "sourceName": "bauducco roll avela",
    "categorySlug": "wafer",
    "textureFile": "wafer/bauducco_roll_avela.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/bauducco_roll_avela_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/bauducco_roll_avela_farelo.png"
      }
    ]
  },
  {
    "slug": "bauducco-roll-brigadeiro",
    "name": "Bauducco Roll Brigadeiro",
    "sourceName": "bauducco roll brigadeiro",
    "categorySlug": "wafer",
    "textureFile": "wafer/bauducco_roll_brigadeiro.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/bauducco_roll_brigadeiro_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/bauducco_roll_brigadeiro_farelo.png"
      }
    ]
  },
  {
    "slug": "piraque-goiabinha",
    "name": "Piraquê Goiabinha",
    "sourceName": "piraque goiabinha",
    "categorySlug": "wafer",
    "textureFile": "wafer/piraque_goiabinha.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/piraque_goiabinha_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/piraque_goiabinha_farelo.png"
      }
    ]
  },
  {
    "slug": "piraque-maltado",
    "name": "Piraquê Maltado",
    "sourceName": "piraque maltado",
    "categorySlug": "wafer",
    "textureFile": "wafer/piraque_maltado.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/piraque_maltado_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/piraque_maltado_farelo.png"
      }
    ]
  },
  {
    "slug": "piraque-roladinho-chocolate",
    "name": "Piraquê Roladinho Chocolate",
    "sourceName": "piraque roladinho chocolate",
    "categorySlug": "wafer",
    "textureFile": "wafer/piraque_roladinho_chocolate.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "wafer/variantes/piraque_roladinho_chocolate_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "wafer/variantes/piraque_roladinho_chocolate_farelo.png"
      }
    ]
  },
  {
    "slug": "snickers-tradicional",
    "name": "Snickers Tradicional",
    "sourceName": "snickers tradicional",
    "categorySlug": "barras",
    "textureFile": "barras/snickers_tradicional.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/snickers_tradicional_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/snickers_tradicional_farelo.png"
      }
    ]
  },
  {
    "slug": "snickers-branco",
    "name": "Snickers Branco",
    "sourceName": "snickers branco",
    "categorySlug": "barras",
    "textureFile": "barras/snickers_branco.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/snickers_branco_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/snickers_branco_farelo.png"
      }
    ]
  },
  {
    "slug": "snickers-maracuja",
    "name": "Snickers Maracujá",
    "sourceName": "snickers maracuja",
    "categorySlug": "barras",
    "textureFile": "barras/snickers_maracuja.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/snickers_maracuja_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/snickers_maracuja_farelo.png"
      }
    ]
  },
  {
    "slug": "snickers-pe-de-moleque",
    "name": "Snickers Pé de Moleque",
    "sourceName": "snickers pe de moleque",
    "categorySlug": "barras",
    "textureFile": "barras/snickers_pe_de_moleque.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/snickers_pe_de_moleque_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/snickers_pe_de_moleque_farelo.png"
      }
    ]
  },
  {
    "slug": "twix",
    "name": "Twix",
    "sourceName": "twix",
    "categorySlug": "barras",
    "textureFile": "barras/twix.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/twix_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/twix_farelo.png"
      }
    ]
  },
  {
    "slug": "charge",
    "name": "Charge",
    "sourceName": "charge",
    "categorySlug": "barras",
    "textureFile": "barras/charge.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/charge_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/charge_farelo.png"
      }
    ]
  },
  {
    "slug": "crunch",
    "name": "Crunch",
    "sourceName": "crunch",
    "categorySlug": "barras",
    "textureFile": "barras/crunch.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/crunch_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/crunch_farelo.png"
      }
    ]
  },
  {
    "slug": "suflair-tradicional",
    "name": "Suflair Tradicional",
    "sourceName": "suflair tradicional",
    "categorySlug": "barras",
    "textureFile": "barras/suflair_tradicional.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/suflair_tradicional_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/suflair_tradicional_farelo.png"
      }
    ]
  },
  {
    "slug": "suflair-duo",
    "name": "Suflair Duo",
    "sourceName": "suflair duo",
    "categorySlug": "barras",
    "textureFile": "barras/suflair_duo.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/suflair_duo_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/suflair_duo_farelo.png"
      }
    ]
  },
  {
    "slug": "galak",
    "name": "Galak",
    "sourceName": "galak",
    "categorySlug": "barras",
    "textureFile": "barras/galak.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/galak_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/galak_farelo.png"
      }
    ]
  },
  {
    "slug": "laka-oreo",
    "name": "Laka Oreo",
    "sourceName": "laka oreo",
    "categorySlug": "barras",
    "textureFile": "barras/laka_oreo.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/laka_oreo_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/laka_oreo_farelo.png"
      }
    ]
  },
  {
    "slug": "diamante-negro",
    "name": "Diamante Negro",
    "sourceName": "diamante negro",
    "categorySlug": "barras",
    "textureFile": "barras/diamante_negro.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/diamante_negro_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/diamante_negro_farelo.png"
      }
    ]
  },
  {
    "slug": "alpino",
    "name": "Alpino",
    "sourceName": "alpino",
    "categorySlug": "barras",
    "textureFile": "barras/alpino.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/alpino_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/alpino_farelo.png"
      }
    ]
  },
  {
    "slug": "chokito",
    "name": "Chokito",
    "sourceName": "chokito",
    "categorySlug": "barras",
    "textureFile": "barras/chokito.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/chokito_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/chokito_farelo.png"
      }
    ]
  },
  {
    "slug": "prestigio",
    "name": "Prestígio",
    "sourceName": "prestigio",
    "categorySlug": "barras",
    "textureFile": "barras/prestigio.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/prestigio_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/prestigio_farelo.png"
      }
    ]
  },
  {
    "slug": "sensacao",
    "name": "Sensação",
    "sourceName": "sensacao",
    "categorySlug": "barras",
    "textureFile": "barras/sensacao.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/sensacao_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/sensacao_farelo.png"
      }
    ]
  },
  {
    "slug": "caribe",
    "name": "Caribe",
    "sourceName": "caribe",
    "categorySlug": "barras",
    "textureFile": "barras/caribe.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/caribe_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/caribe_farelo.png"
      }
    ]
  },
  {
    "slug": "lollo",
    "name": "Lollo",
    "sourceName": "lollo",
    "categorySlug": "barras",
    "textureFile": "barras/lollo.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/lollo_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/lollo_farelo.png"
      }
    ]
  },
  {
    "slug": "baton-ao-leite",
    "name": "Baton ao Leite",
    "sourceName": "baton ao leite",
    "categorySlug": "barras",
    "textureFile": "barras/baton_ao_leite.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/baton_ao_leite_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/baton_ao_leite_farelo.png"
      }
    ]
  },
  {
    "slug": "baton-branco",
    "name": "Baton Branco",
    "sourceName": "baton branco",
    "categorySlug": "barras",
    "textureFile": "barras/baton_branco.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/baton_branco_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/baton_branco_farelo.png"
      }
    ]
  },
  {
    "slug": "baton-duo",
    "name": "Baton Duo",
    "sourceName": "baton duo",
    "categorySlug": "barras",
    "textureFile": "barras/baton_duo.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/baton_duo_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/baton_duo_farelo.png"
      }
    ]
  },
  {
    "slug": "stikadinho",
    "name": "Stikadinho",
    "sourceName": "stikadinho",
    "categorySlug": "barras",
    "textureFile": "barras/stikadinho.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/stikadinho_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/stikadinho_farelo.png"
      }
    ]
  },
  {
    "slug": "talento-avela",
    "name": "Talento Avelã",
    "sourceName": "talento avela",
    "categorySlug": "barras",
    "textureFile": "barras/talento_avela.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/talento_avela_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/talento_avela_farelo.png"
      }
    ]
  },
  {
    "slug": "talento-castanha-do-para",
    "name": "Talento Castanha do Pará",
    "sourceName": "talento castanha do para",
    "categorySlug": "barras",
    "textureFile": "barras/talento_castanha_do_para.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/talento_castanha_do_para_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/talento_castanha_do_para_farelo.png"
      }
    ]
  },
  {
    "slug": "talento-doce-de-leite",
    "name": "Talento Doce de Leite",
    "sourceName": "talento doce de leite",
    "categorySlug": "barras",
    "textureFile": "barras/talento_doce_de_leite.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/talento_doce_de_leite_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/talento_doce_de_leite_farelo.png"
      }
    ]
  },
  {
    "slug": "talento-frutas-vermelhas",
    "name": "Talento Frutas Vermelhas",
    "sourceName": "talento frutas vermelhas",
    "categorySlug": "barras",
    "textureFile": "barras/talento_frutas_vermelhas.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/talento_frutas_vermelhas_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/talento_frutas_vermelhas_farelo.png"
      }
    ]
  },
  {
    "slug": "kinder-bueno",
    "name": "Kinder Bueno",
    "sourceName": "kinder bueno",
    "categorySlug": "barras",
    "textureFile": "barras/kinder_bueno.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/kinder_bueno_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/kinder_bueno_farelo.png"
      }
    ]
  },
  {
    "slug": "kinder-bueno-white",
    "name": "Kinder Bueno White",
    "sourceName": "kinder bueno white",
    "categorySlug": "barras",
    "textureFile": "barras/kinder_bueno_white.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/kinder_bueno_white_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/kinder_bueno_white_farelo.png"
      }
    ]
  },
  {
    "slug": "kinder-chocolate",
    "name": "Kinder Chocolate",
    "sourceName": "kinder chocolate",
    "categorySlug": "barras",
    "textureFile": "barras/kinder_chocolate.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/kinder_chocolate_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/kinder_chocolate_farelo.png"
      }
    ]
  },
  {
    "slug": "nutella-b-ready",
    "name": "Nutella B-ready",
    "sourceName": "nutella b ready",
    "categorySlug": "barras",
    "textureFile": "barras/nutella_b_ready.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/nutella_b_ready_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/nutella_b_ready_farelo.png"
      }
    ]
  },
  {
    "slug": "toblerone",
    "name": "Toblerone",
    "sourceName": "toblerone",
    "categorySlug": "barras",
    "textureFile": "barras/toblerone.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "barras/variantes/toblerone_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "barras/variantes/toblerone_farelo.png"
      }
    ]
  },
  {
    "slug": "ouro-branco",
    "name": "Ouro Branco",
    "sourceName": "ouro branco",
    "categorySlug": "bombons",
    "textureFile": "bombons/ouro_branco.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "bombons/variantes/ouro_branco_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "bombons/variantes/ouro_branco_farelo.png"
      }
    ]
  },
  {
    "slug": "sonho-de-valsa",
    "name": "Sonho de Valsa",
    "sourceName": "sonho de valsa",
    "categorySlug": "bombons",
    "textureFile": "bombons/sonho_de_valsa.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "bombons/variantes/sonho_de_valsa_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "bombons/variantes/sonho_de_valsa_farelo.png"
      }
    ]
  },
  {
    "slug": "serenata-de-amor",
    "name": "Serenata de Amor",
    "sourceName": "serenata de amor",
    "categorySlug": "bombons",
    "textureFile": "bombons/serenata_de_amor.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "bombons/variantes/serenata_de_amor_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "bombons/variantes/serenata_de_amor_farelo.png"
      }
    ]
  },
  {
    "slug": "ferrero-rocher",
    "name": "Ferrero Rocher",
    "sourceName": "ferrero rocher",
    "categorySlug": "bombons",
    "textureFile": "bombons/ferrero_rocher.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "bombons/variantes/ferrero_rocher_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "bombons/variantes/ferrero_rocher_farelo.png"
      }
    ]
  },
  {
    "slug": "raffaello",
    "name": "Raffaello",
    "sourceName": "raffaello",
    "categorySlug": "bombons",
    "textureFile": "bombons/raffaello.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "bombons/variantes/raffaello_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "bombons/variantes/raffaello_farelo.png"
      }
    ]
  },
  {
    "slug": "bombom-cereja",
    "name": "Bombom Cereja",
    "sourceName": "bombom cereja",
    "categorySlug": "bombons",
    "textureFile": "bombons/bombom_cereja.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "bombons/variantes/bombom_cereja_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "bombons/variantes/bombom_cereja_farelo.png"
      }
    ]
  },
  {
    "slug": "bombom-licor",
    "name": "Bombom Licor",
    "sourceName": "bombom licor",
    "categorySlug": "bombons",
    "textureFile": "bombons/bombom_licor.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "bombons/variantes/bombom_licor_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "bombons/variantes/bombom_licor_farelo.png"
      }
    ]
  },
  {
    "slug": "mon-cheri",
    "name": "Mon Chéri",
    "sourceName": "mon cheri",
    "categorySlug": "bombons",
    "textureFile": "bombons/mon_cheri.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "bombons/variantes/mon_cheri_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "bombons/variantes/mon_cheri_farelo.png"
      }
    ]
  },
  {
    "slug": "trufa-brigadeiro",
    "name": "Trufa Brigadeiro",
    "sourceName": "trufa brigadeiro",
    "categorySlug": "bombons",
    "textureFile": "bombons/trufa_brigadeiro.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "bombons/variantes/trufa_brigadeiro_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "bombons/variantes/trufa_brigadeiro_farelo.png"
      }
    ]
  },
  {
    "slug": "trufa-maracuja",
    "name": "Trufa Maracujá",
    "sourceName": "trufa maracuja",
    "categorySlug": "bombons",
    "textureFile": "bombons/trufa_maracuja.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "bombons/variantes/trufa_maracuja_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "bombons/variantes/trufa_maracuja_farelo.png"
      }
    ]
  },
  {
    "slug": "trufa-morango",
    "name": "Trufa Morango",
    "sourceName": "trufa morango",
    "categorySlug": "bombons",
    "textureFile": "bombons/trufa_morango.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "bombons/variantes/trufa_morango_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "bombons/variantes/trufa_morango_farelo.png"
      }
    ]
  },
  {
    "slug": "trufa-ninho",
    "name": "Trufa Ninho",
    "sourceName": "trufa ninho",
    "categorySlug": "bombons",
    "textureFile": "bombons/trufa_ninho.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "bombons/variantes/trufa_ninho_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "bombons/variantes/trufa_ninho_farelo.png"
      }
    ]
  },
  {
    "slug": "trufa-tradicional",
    "name": "Trufa Tradicional",
    "sourceName": "trufa tradicional",
    "categorySlug": "bombons",
    "textureFile": "bombons/trufa_tradicional.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "bombons/variantes/trufa_tradicional_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "bombons/variantes/trufa_tradicional_farelo.png"
      }
    ]
  },
  {
    "slug": "tubete-chocolate",
    "name": "Tubete Chocolate",
    "sourceName": "tubete chocolate",
    "categorySlug": "outros",
    "textureFile": "outros/tubete_chocolate.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "outros/variantes/tubete_chocolate_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "outros/variantes/tubete_chocolate_farelo.png"
      }
    ]
  },
  {
    "slug": "tubete-baunilha",
    "name": "Tubete Baunilha",
    "sourceName": "tubete baunilha",
    "categorySlug": "outros",
    "textureFile": "outros/tubete_baunilha.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "outros/variantes/tubete_baunilha_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "outros/variantes/tubete_baunilha_farelo.png"
      }
    ]
  },
  {
    "slug": "tubete-morango",
    "name": "Tubete Morango",
    "sourceName": "tubete morango",
    "categorySlug": "outros",
    "textureFile": "outros/tubete_morango.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "outros/variantes/tubete_morango_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "outros/variantes/tubete_morango_farelo.png"
      }
    ]
  },
  {
    "slug": "biju-simples",
    "name": "Biju Simples",
    "sourceName": "biju simples",
    "categorySlug": "outros",
    "textureFile": "outros/biju_simples.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "outros/variantes/biju_simples_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "outros/variantes/biju_simples_farelo.png"
      }
    ]
  },
  {
    "slug": "biju-recheado",
    "name": "Biju Recheado",
    "sourceName": "biju recheado",
    "categorySlug": "outros",
    "textureFile": "outros/biju_recheado.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "outros/variantes/biju_recheado_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "outros/variantes/biju_recheado_farelo.png"
      }
    ]
  },
  {
    "slug": "canudinho-wafer-chocolate",
    "name": "Canudinho Wafer Chocolate",
    "sourceName": "canudinho wafer chocolate",
    "categorySlug": "outros",
    "textureFile": "outros/canudinho_wafer_chocolate.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "outros/variantes/canudinho_wafer_chocolate_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "outros/variantes/canudinho_wafer_chocolate_farelo.png"
      }
    ]
  },
  {
    "slug": "casquinha-sorvete",
    "name": "Casquinha de Sorvete",
    "sourceName": "casquinha sorvete",
    "categorySlug": "outros",
    "textureFile": "outros/casquinha_sorvete.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "outros/variantes/casquinha_sorvete_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "outros/variantes/casquinha_sorvete_farelo.png"
      }
    ]
  },
  {
    "slug": "cestinha-sorvete",
    "name": "Cestinha de Sorvete",
    "sourceName": "cestinha sorvete",
    "categorySlug": "outros",
    "textureFile": "outros/cestinha_sorvete.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "outros/variantes/cestinha_sorvete_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "outros/variantes/cestinha_sorvete_farelo.png"
      }
    ]
  },
  {
    "slug": "cookie-americano",
    "name": "Cookie Americano",
    "sourceName": "cookie americano",
    "categorySlug": "outros",
    "textureFile": "outros/cookie_americano.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "outros/variantes/cookie_americano_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "outros/variantes/cookie_americano_farelo.png"
      }
    ]
  },
  {
    "slug": "cookie-duplo-chocolate",
    "name": "Cookie Duplo Chocolate",
    "sourceName": "cookie duplo chocolate",
    "categorySlug": "outros",
    "textureFile": "outros/cookie_duplo_chocolate.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "outros/variantes/cookie_duplo_chocolate_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "outros/variantes/cookie_duplo_chocolate_farelo.png"
      }
    ]
  },
  {
    "slug": "cookie-red-velvet",
    "name": "Cookie Red Velvet",
    "sourceName": "cookie red velvet",
    "categorySlug": "outros",
    "textureFile": "outros/cookie_red_velvet.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "outros/variantes/cookie_red_velvet_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "outros/variantes/cookie_red_velvet_farelo.png"
      }
    ]
  },
  {
    "slug": "brownie",
    "name": "Brownie",
    "sourceName": "brownie",
    "categorySlug": "outros",
    "textureFile": "outros/brownie.png",
    "variants": [
      {
        "key": "pedacos",
        "name": "Pedaços",
        "file": "outros/variantes/brownie_pedaços.png"
      },
      {
        "key": "farelo",
        "name": "Farelo",
        "file": "outros/variantes/brownie_farelo.png"
      }
    ]
  }
];

export const CATALOG_REFERENCE_PRODUCT_TEMPLATES_DATA: ReadonlyArray<CatalogReferenceProductTemplateData> = [
  {
    "slug": "acai-tradicional",
    "name": "Açaí Tradicional",
    "productKind": "acai_tradicional",
    "strawPolicy": "never",
    "mixStyle": "layered",
    "requiresCustomizer": true
  },
  {
    "slug": "vitamina-de-banana",
    "name": "Vitamina de Banana",
    "productKind": "vitamina",
    "strawPolicy": "required",
    "mixStyle": "homogeneous",
    "requiresCustomizer": true
  },
  {
    "slug": "vitamina-de-morango",
    "name": "Vitamina de Morango",
    "productKind": "vitamina",
    "strawPolicy": "required",
    "mixStyle": "homogeneous",
    "requiresCustomizer": true
  },
  {
    "slug": "vitamina-de-acai",
    "name": "Vitamina de Açaí",
    "productKind": "vitamina",
    "strawPolicy": "required",
    "mixStyle": "homogeneous",
    "requiresCustomizer": true
  }
];

export const CATALOG_REFERENCE_SIZES_DATA: ReadonlyArray<CatalogReferenceSizeData> = [
  {
    "name": "300 ml",
    "volumeMl": 300,
    "isDefault": true
  },
  {
    "name": "400 ml",
    "volumeMl": 400,
    "isDefault": false
  },
  {
    "name": "500 ml",
    "volumeMl": 500,
    "isDefault": false
  },
  {
    "name": "700 ml",
    "volumeMl": 700,
    "isDefault": false
  },
  {
    "name": "1 L",
    "volumeMl": 1000,
    "isDefault": false
  },
  {
    "name": "1.200 ml",
    "volumeMl": 1200,
    "isDefault": false
  },
  {
    "name": "1.500 ml",
    "volumeMl": 1500,
    "isDefault": false
  },
  {
    "name": "1.700 ml",
    "volumeMl": 1700,
    "isDefault": false
  },
  {
    "name": "2 L",
    "volumeMl": 2000,
    "isDefault": false
  }
];
