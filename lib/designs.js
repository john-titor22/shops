// Design registry. A store picks one with "design" in store.json; each design is a CSS file in
// public/themes/<name>.css layered on top of public/shop.css (structure), plus its own fonts.
// Fonts must cover Arabic for "ar" stores.
const G = 'https://fonts.googleapis.com/css2?';
export const DESIGNS = {
  base: {
    label: 'Base (neutral)',
    fonts: {
      ar: G + 'family=Cairo:wght@400;600;800&display=swap',
      fr: G + 'family=Inter:wght@400;600;800&display=swap',
    },
  },
  // Warm craft: arched windows, tile-band trims, terracotta and saffron, serif display.
  souk: {
    label: 'Souk (artisanal, chaleureux)',
    fonts: {
      ar: G + 'family=El+Messiri:wght@500;700&family=Tajawal:wght@400;500;700&display=swap',
      fr: G + 'family=Fraunces:opsz,wght@9..144,600;9..144,800&family=Work+Sans:wght@400;500;600;700&display=swap',
    },
  },
  // Editorial minimal: white space, hairline rules, square corners, numbered sections, one accent.
  mono: {
    label: 'Mono (éditorial, minimal)',
    fonts: {
      ar: G + 'family=Amiri:wght@400;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500&display=swap',
      fr: G + 'family=Instrument+Serif&family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500&display=swap',
    },
  },
  // Loud social-ad energy: thick outlines, hard offset shadows, sticker badges, giant price.
  pop: {
    label: 'Pop (énergique, réseaux sociaux)',
    fonts: {
      ar: G + 'family=Lalezar&family=Changa:wght@400;500;600;700;800&display=swap',
      fr: G + 'family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Rubik:wght@400;500;600;700;800&display=swap',
    },
  },
  // Night desk: near-black, product images as the light source, condensed caps, amber accent,
  // 8-point zellige star used as a mark only.
  zerbiya: {
    label: 'Zerbiya (setup sombre, premium)',
    fonts: {
      ar: G + 'family=Noto+Kufi+Arabic:wght@400;500;700&family=Barlow+Condensed:wght@600;700&family=JetBrains+Mono:wght@500&display=swap',
      fr: G + 'family=Barlow+Condensed:wght@600;700&family=Barlow:wght@400;500;600&family=JetBrains+Mono:wght@500&family=Noto+Kufi+Arabic:wght@600&display=swap',
    },
  },
};

export const designOf = (s) => (DESIGNS[s.design] ? s.design : 'base');
