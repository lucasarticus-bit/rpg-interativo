(function (RPG) {
  'use strict';

  const LIMITS = Object.freeze({
    types: Object.freeze(['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
    maxBytes: 10 * 1024 * 1024,
    size: 256,
    quality: 0.85,
  });

  function validateImageFile(file) {
    if (!file) return { ok: false, reason: 'Nenhum arquivo escolhido.' };
    if (!LIMITS.types.includes(file.type)) {
      return { ok: false, reason: 'Formato não aceito. Use PNG, JPEG, WebP ou GIF.' };
    }
    if (file.size > LIMITS.maxBytes) return { ok: false, reason: 'A imagem passa de 10 MB.' };
    return { ok: true };
  }

  // Recorte quadrado central, sem ampliar imagens pequenas.
  function cropSquare(width, height, max) {
    const side = Math.min(width, height);
    return {
      sx: Math.floor((width - side) / 2),
      sy: Math.floor((height - side) / 2),
      side,
      out: Math.max(1, Math.min(side, max || LIMITS.size)),
    };
  }

  const readDataUrl = (file) => new Promise((resolve, reject) => {
    const reader = new globalThis.FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('falha ao ler o arquivo'));
    reader.readAsDataURL(file);
  });

  const decodeImage = (src) => new Promise((resolve, reject) => {
    const image = new globalThis.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('o arquivo não é uma imagem válida'));
    image.src = src;
  });

  // Arquivo escolhido -> { ok, dataUrl } com no maximo 256 x 256.
  async function resizePortrait(file) {
    const check = validateImageFile(file);
    if (!check.ok) return check;
    try {
      const image = await decodeImage(await readDataUrl(file));
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (!width || !height) return { ok: false, reason: 'A imagem está vazia.' };
      const box = cropSquare(width, height);
      const canvas = globalThis.document.createElement('canvas');
      canvas.width = box.out;
      canvas.height = box.out;
      const context = canvas.getContext('2d');
      context.fillStyle = '#221d19';
      context.fillRect(0, 0, box.out, box.out);
      context.drawImage(image, box.sx, box.sy, box.side, box.side, 0, 0, box.out, box.out);
      return { ok: true, dataUrl: canvas.toDataURL('image/jpeg', LIMITS.quality) };
    } catch (error) {
      return { ok: false, reason: `Não foi possível processar a imagem (${(error && error.message) || error}).` };
    }
  }

  const ui = (RPG.ui = RPG.ui || {});
  ui.image = { LIMITS, validateImageFile, cropSquare, resizePortrait };
})(globalThis.RPG = globalThis.RPG || {});
