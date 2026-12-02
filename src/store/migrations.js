(function (RPG) {
  'use strict';

  const SCHEMA_VERSION = 1;
  // steps[n] converte um estado salvo da versao n para a n + 1. Vazio na versao 1.
  const steps = {};

  function migrate(payload, options) {
    const opts = options || {};
    const target = opts.target || SCHEMA_VERSION;
    const table = opts.steps || steps;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, reason: 'O conteúdo salvo não é um objeto válido.' };
    }
    let version = payload.schema_version;
    if (!Number.isInteger(version) || version < 1) {
      return { ok: false, reason: 'Versão do esquema ausente ou inválida.' };
    }
    if (version > target) {
      return { ok: false, reason: `Os dados são de uma versão mais nova (${version}) que a suportada (${target}).` };
    }
    let current = structuredClone(payload);
    while (version < target) {
      if (typeof table[version] !== 'function') {
        return { ok: false, reason: `Não há migração da versão ${version} para a ${version + 1}.` };
      }
      current = table[version](current);
      version += 1;
      current.schema_version = version;
    }
    return { ok: true, payload: current };
  }

  (RPG.store = RPG.store || {}).migrations = { schema_version: SCHEMA_VERSION, steps, migrate };
})(globalThis.RPG = globalThis.RPG || {});
