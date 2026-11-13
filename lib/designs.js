// Design registry. A store picks one with "design" in store.json; each design is a CSS file in
// public/themes/<name>.css layered on top of public/shop.css (structure), plus its own fonts.
// Fonts must cover Arabic for "ar" stores.
export const DESIGNS = {
  base: {
    label: 'Base (neutral)',
    fonts: {
      ar: 'https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;800&display=swap',
      fr: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&display=swap',
    },
  },
};

export const designOf = (s) => (DESIGNS[s.design] ? s.design : 'base');
