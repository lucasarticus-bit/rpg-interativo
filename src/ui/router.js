(function (RPG) {
  'use strict';

  // Rotas por hash. Rotas com needsId usam #/rota/:characterId.
  const ROUTES = Object.freeze([
    { name: 'dashboard', label: 'Dashboard', needsId: false, hint: 'Visão geral do grupo e do salvamento.' },
    { name: 'personagens', label: 'Personagens', needsId: false, hint: 'Atributos, recursos e retratos.' },
    { name: 'ficha', label: 'Ficha', needsId: true, hint: 'Ficha completa de um personagem.' },
    { name: 'habilidades', label: 'Habilidades', needsId: true, hint: 'Habilidades, danos e bloqueios por nível.' },
    { name: 'magias', label: 'Magias', needsId: true, hint: 'Magias preparadas e disponíveis.' },
    { name: 'inventario', label: 'Inventário', needsId: true, hint: 'Equipamentos e itens carregados.' },
    { name: 'combate', label: 'Combate', needsId: false, hint: 'Encontro tático no tabuleiro.' },
    { name: 'progressao', label: 'Progressão', needsId: true, hint: 'Níveis e ganhos da classe.' },
    { name: 'midia', label: 'Mídia', needsId: false, hint: 'Imagens e vídeos enviados por você.' },
  ]);

  const info = (name) => ROUTES.find((r) => r.name === name) || null;

  function decode(text) {
    try {
      return decodeURIComponent(text);
    } catch (error) {
      return text;
    }
  }

  // "#/ficha/pc_paladin" -> { name:'ficha', id:'pc_paladin', known:true }
  function parse(hash) {
    const parts = String(hash || '').replace(/^#\/?/, '').split('/').filter(Boolean);
    if (!parts.length) return { name: 'dashboard', id: null, known: true };
    const route = info(parts[0]);
    if (!route) return { name: 'dashboard', id: null, known: false };
    return { name: route.name, id: route.needsId && parts[1] ? decode(parts[1]) : null, known: true };
  }

  function href(name, id) {
    const route = info(name) || ROUTES[0];
    return route.needsId && id ? `#/${route.name}/${encodeURIComponent(id)}` : `#/${route.name}`;
  }

  (RPG.ui = RPG.ui || {}).router = { ROUTES, info, parse, href };
})(globalThis.RPG = globalThis.RPG || {});
