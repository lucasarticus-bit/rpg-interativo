(function (RPG) {
  'use strict';

  // Geradores de dados injetaveis. O estado do gerador semeado e um unico numero
  // (inteiro sem sinal de 32 bits), para poder ser salvo em JSON.

  function hashSeed(seed) {
    if (typeof seed === 'number' && Number.isFinite(seed)) {
      return (Math.floor(seed) % 4294967296 + 4294967296) % 4294967296;
    }
    // Textos: FNV-1a.
    const text = String(seed === undefined || seed === null ? 1 : seed);
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function checkSides(sides) {
    if (!Number.isInteger(sides) || sides < 1) {
      throw new Error(`rng.die: numero de faces invalido (${sides})`);
    }
  }

  // mulberry32
  function seeded(seed, state) {
    let current = (state === undefined || state === null) ? hashSeed(seed) : state >>> 0;
    function next() {
      current = (current + 0x6D2B79F5) >>> 0;
      let t = current;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      die(sides) {
        checkSides(sides);
        return Math.floor(next() * sides) + 1;
      },
      getState() { return current; },
    };
  }

  // Valores roteirizados, para testes.
  function scripted(values) {
    const list = Array.from(values || []);
    let index = 0;
    return {
      die(sides) {
        checkSides(sides);
        if (index >= list.length) {
          throw new Error(`rng.scripted: valores esgotados (pedido d${sides}, ja usados ${index})`);
        }
        const value = list[index];
        if (!Number.isInteger(value) || value < 1 || value > sides) {
          throw new Error(`rng.scripted: valor ${value} invalido para d${sides} (posicao ${index})`);
        }
        index += 1;
        return value;
      },
      getState() { return index; },
      remaining() { return list.length - index; },
    };
  }

  const rng = { seeded, scripted, hashSeed };
  (RPG.core = RPG.core || {}).rng = rng;
})(globalThis.RPG = globalThis.RPG || {});
