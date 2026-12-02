(function (RPG) {
  'use strict';

  // Janela de salvamento: exportar, importar e restaurar os dados iniciais.
  const MAX_IMPORT_BYTES = 12 * 1024 * 1024;

  function fileName(date) {
    const two = (n) => String(n).padStart(2, '0');
    const d = date || new Date();
    return `rpg-interativo-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.json`;
  }

  // Entrega um texto como arquivo, sem rede.
  function download(text, name) {
    try {
      const { h } = RPG.ui.dom;
      const url = globalThis.URL.createObjectURL(new globalThis.Blob([text], { type: 'application/json' }));
      const anchor = h('a', { href: url, download: name, hidden: true, testid: 'download-anchor' });
      globalThis.document.body.appendChild(anchor);
      anchor.click();
      anchor.parentNode.removeChild(anchor);
      const timer = globalThis.setTimeout(() => globalThis.URL.revokeObjectURL(url), 10000);
      if (timer && typeof timer.unref === 'function') timer.unref();
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: `Não foi possível baixar o arquivo (${(error && error.message) || error}). Copie o texto manualmente.` };
    }
  }

  async function copy(text, field) {
    try {
      await globalThis.navigator.clipboard.writeText(text);
      return { ok: true };
    } catch (error) {
      field.focus();
      field.select();
      const done = typeof globalThis.document.execCommand === 'function' && globalThis.document.execCommand('copy');
      return done ? { ok: true } : { ok: false, reason: 'O navegador não permitiu copiar. O texto está selecionado: use Ctrl+C.' };
    }
  }

  function open(store) {
    const { h, replace } = RPG.ui.dom;
    const { button } = RPG.ui.components;
    const toast = RPG.ui.toast;
    const modal = RPG.ui.modal;

    // Mensagens aparecem dentro da janela (os avisos ficam atras do fundo modal).
    const feedback = h('div', { class: 'feedback', 'aria-live': 'polite', testid: 'data-feedback' });
    const say = (result, successText) => {
      replace(feedback, h('p', {
        class: ['notice', result.ok ? 'tone-success' : 'tone-danger'], role: result.ok ? 'status' : 'alert',
      }, result.ok ? successText : result.reason));
      return result.ok;
    };

    const output = h('textarea', {
      class: 'code', rows: 6, readonly: true, testid: 'data-export-text', 'aria-label': 'Salvamento exportado',
    });
    const outputArea = h('div', { class: 'stack', hidden: true }, output,
      h('div', { class: 'card-actions' },
        button({
          label: 'Baixar arquivo', testid: 'data-export-download', variant: 'primary',
          onClick: () => say(download(output.value, fileName()), 'Download iniciado.'),
        }),
        button({
          label: 'Copiar texto', testid: 'data-export-copy',
          onClick: async () => say(await copy(output.value, output), 'Texto copiado.'),
        })));

    const fileInput = h('input', {
      type: 'file', accept: '.json,application/json', testid: 'data-import-file',
      'aria-label': 'Arquivo de salvamento',
      onChange: async (event) => {
        const file = event.target.files && event.target.files[0];
        if (!file) return;
        if (file.size > MAX_IMPORT_BYTES) {
          say({ ok: false, reason: 'O arquivo é grande demais para ser um salvamento.' });
          return;
        }
        try {
          input.value = await file.text();
          say({ ok: true }, `Arquivo "${file.name}" carregado. Clique em Importar para aplicar.`);
        } catch (error) {
          say({ ok: false, reason: `Não foi possível ler o arquivo (${(error && error.message) || error}).` });
        }
      },
    });
    const input = h('textarea', {
      class: 'code', rows: 5, testid: 'data-import-text', 'aria-label': 'Texto do salvamento',
      placeholder: 'Ou cole aqui o JSON exportado',
    });

    const section = (title, text, ...children) => h('section', { class: 'data-section' },
      h('h3', null, title), h('p', { class: 'muted' }, text), children);

    const handle = modal.open({
      title: 'Salvamento',
      testid: 'data-modal',
      content: [
        feedback,
        section('Exportar', 'Gera um JSON com o estado atual, para guardar ou levar a outro navegador.',
          h('div', { class: 'card-actions' }, button({
            label: 'Exportar JSON', testid: 'data-export', variant: 'primary',
            onClick: async () => {
              output.value = await store.exportText();
              outputArea.removeAttribute('hidden');
              say({ ok: true }, 'Exportação pronta.');
            },
          })),
          outputArea),
        section('Importar', 'Substitui o estado atual. Um arquivo inválido é recusado e nada é alterado.',
          h('div', { class: 'stack' }, fileInput, input,
            h('div', { class: 'card-actions' }, button({
              label: 'Importar', testid: 'data-import', variant: 'primary',
              onClick: async () => {
                const text = input.value.trim();
                if (!text) {
                  say({ ok: false, reason: 'Escolha um arquivo ou cole o JSON antes de importar.' });
                  return;
                }
                const sure = await modal.confirm({
                  title: 'Importar salvamento?', testid: 'confirm-import', confirmLabel: 'Importar',
                  message: 'O estado atual (personagens, inventário, combate e histórico) será substituído.',
                });
                if (!sure) return;
                if (say(await store.importText(text), 'Salvamento importado.')) {
                  handle.close();
                  toast.success('Salvamento importado.');
                }
              },
            })))),
        section('Restaurar', 'Apaga o salvamento deste navegador e volta aos personagens iniciais.',
          h('div', { class: 'card-actions' }, button({
            label: 'Restaurar dados iniciais', testid: 'data-reset', variant: 'danger',
            onClick: async () => {
              const sure = await modal.confirm({
                title: 'Restaurar dados iniciais?', testid: 'confirm-reset', confirmLabel: 'Restaurar',
                danger: true, message: 'Todo o progresso salvo será apagado. Essa ação não pode ser desfeita.',
              });
              if (!sure) return;
              if (say(await store.reset(), 'Dados iniciais restaurados.')) {
                handle.close();
                toast.success('Dados iniciais restaurados.');
              }
            },
          }))),
      ],
    });
    return handle;
  }

  (RPG.ui = RPG.ui || {}).dataManager = { open, download, fileName, MAX_IMPORT_BYTES };
})(globalThis.RPG = globalThis.RPG || {});
