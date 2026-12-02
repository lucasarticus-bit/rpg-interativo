(function (RPG) {
  'use strict';

  // Mídia: upload e galeria de imagens e vídeos básicos. Os arquivos ficam no navegador (IndexedDB),
  // fora do salvamento do jogo; nada é enviado a servidor algum.

  const KIND_LABEL = Object.freeze({ image: 'Imagem', video: 'Vídeo' });
  const FILTERS = Object.freeze([
    { id: 'all', label: 'Todos' }, { id: 'image', label: 'Imagens' }, { id: 'video', label: 'Vídeos' },
  ]);

  const library = () => RPG.store.media.shared();

  // URLs temporárias dos arquivos mostrados; liberadas a cada redesenho.
  let urls = [];

  function objectUrl(blob) {
    if (!globalThis.URL || typeof globalThis.URL.createObjectURL !== 'function') return null;
    try {
      const url = globalThis.URL.createObjectURL(blob);
      urls.push(url);
      return url;
    } catch (error) {
      return null;
    }
  }

  function releaseUrls() {
    for (const url of urls) {
      try { globalThis.URL.revokeObjectURL(url); } catch (error) { /* ja liberada */ }
    }
    urls = [];
  }

  async function load(ctx) {
    const st = ctx.state;
    st.loading = true;
    const listed = await library().list();
    st.loading = false;
    st.loaded = true;
    st.items = listed.items;
    if (!listed.ok) RPG.ui.toast.error(listed.reason);
    ctx.refresh();
  }

  async function upload(ctx, files) {
    const st = ctx.state;
    const chosen = [...(files || [])];
    if (!chosen.length || st.busy || !st.loaded) return;
    st.busy = true;
    ctx.refresh();
    const problems = [];
    let sent = 0;
    for (const file of chosen) {
      const added = await library().add(file, st.items.length); // eslint-disable-line no-await-in-loop
      if (added.ok) {
        st.items = [added.item, ...st.items];
        sent += 1;
      } else {
        problems.push(added.reason);
      }
    }
    st.busy = false;
    if (sent) RPG.ui.toast.success(sent === 1 ? 'Arquivo enviado.' : `${sent} arquivos enviados.`);
    if (problems.length) {
      RPG.ui.toast.error(problems.length === 1 ? problems[0] : `${problems[0]} (e mais ${problems.length - 1} recusado(s)).`);
    }
    ctx.refresh();
  }

  function viewer(item) {
    const { h } = RPG.ui.dom;
    const url = objectUrl(item.blob);
    const stale = urls.slice();
    const content = !url
      ? h('p', { class: 'notice tone-warn' }, 'Este navegador não consegue mostrar o arquivo.')
      : item.kind === 'image'
        ? h('img', { class: 'media-full', src: url, alt: item.name, testid: 'media-viewer-image' })
        : h('video', { class: 'media-full', src: url, controls: true, preload: 'metadata', testid: 'media-viewer-video', 'aria-label': item.name });
    RPG.ui.modal.open({
      title: item.name,
      testid: 'media-viewer',
      content,
      actions: [{ label: 'Fechar', testid: 'media-viewer-ok', variant: 'primary' }],
      onClose: () => {
        for (const u of stale) {
          try { globalThis.URL.revokeObjectURL(u); } catch (error) { /* ja liberada */ }
        }
        urls = urls.filter((u) => !stale.includes(u));
      },
    });
  }

  async function remove(ctx, item) {
    const sure = await RPG.ui.modal.confirm({
      title: 'Remover arquivo?', testid: 'confirm-media-remove', confirmLabel: 'Remover', danger: true,
      message: `"${item.name}" será apagado deste navegador. Isso não pode ser desfeito.`,
    });
    if (!sure) return;
    const removed = await library().remove(item.id);
    if (!RPG.ui.toast.result(removed, 'Arquivo removido.')) return;
    ctx.state.items = ctx.state.items.filter((i) => i.id !== item.id);
    ctx.refresh();
  }

  function thumb(item) {
    const { h } = RPG.ui.dom;
    const url = objectUrl(item.blob);
    if (!url) return h('div', { class: 'media-thumb media-thumb-missing', 'aria-hidden': 'true' }, KIND_LABEL[item.kind]);
    if (item.kind === 'image') return h('img', { class: 'media-thumb', src: url, alt: '', loading: 'lazy' });
    return h('video', { class: 'media-thumb', src: `${url}#t=0.1`, preload: 'metadata', muted: true, 'aria-hidden': 'true' });
  }

  function itemCard(ctx, item) {
    const { card, button, badge } = RPG.ui.components;
    return card({
      testid: `media-item-${item.id}`,
      className: 'media-card',
      title: item.name,
      headingLevel: 3,
      subtitle: `${RPG.store.media.sizeText(item.size)} · ${RPG.ui.format.dateTime(item.added_at)}`,
      badges: [badge(KIND_LABEL[item.kind], item.kind === 'image' ? 'info' : 'warn')],
      body: thumb(item),
      actions: [
        button({
          label: item.kind === 'image' ? 'Ver imagem' : 'Assistir', testid: `media-open-${item.id}`, variant: 'primary',
          ariaLabel: `${item.kind === 'image' ? 'Ver' : 'Assistir'} ${item.name}`, onClick: () => viewer(item),
        }),
        button({
          label: 'Remover', testid: `media-remove-${item.id}`, variant: 'danger', ariaLabel: `Remover ${item.name}`,
          onClick: () => remove(ctx, item),
        }),
      ],
    });
  }

  function render(ctx) {
    const { h } = RPG.ui.dom;
    const { pageHeader, button, segmented } = RPG.ui.components;
    const { LIMITS, ACCEPT, megabytes, sizeText } = RPG.store.media;
    const st = ctx.state;
    releaseUrls();
    if (!st.loaded && !st.loading) load(ctx);
    const items = st.items || [];
    const filter = st.filter || 'all';
    const shown = filter === 'all' ? items : items.filter((i) => i.kind === filter);
    const count = (kind) => (kind === 'all' ? items.length : items.filter((i) => i.kind === kind).length);
    const total = items.reduce((n, i) => n + i.size, 0);

    const input = h('input', {
      type: 'file', hidden: true, multiple: true, accept: ACCEPT.join(','), testid: 'media-file',
      'aria-label': 'Escolher imagens e vídeos',
      onChange: (event) => {
        const files = [...(event.target.files || [])];
        event.target.value = '';
        return upload(ctx, files);
      },
    });
    const drop = h('div', {
      class: ['media-drop', st.over && 'is-over'], testid: 'media-drop',
      onDragover: (event) => {
        event.preventDefault();
        if (!st.over) { st.over = true; event.currentTarget.classList.add('is-over'); }
      },
      onDragleave: (event) => { st.over = false; event.currentTarget.classList.remove('is-over'); },
      onDrop: (event) => {
        event.preventDefault();
        st.over = false;
        return upload(ctx, event.dataTransfer && event.dataTransfer.files);
      },
    },
    input,
    button({
      label: st.busy ? 'Enviando…' : 'Enviar arquivos', testid: 'media-upload', variant: 'primary',
      disabledReason: !st.loaded ? 'Carregando a biblioteca…' : st.busy ? 'Aguarde o envio terminar.' : null,
      onClick: () => input.click(),
    }),
    h('p', { class: 'muted' }, 'ou solte imagens e vídeos aqui.'),
    h('p', { class: 'muted media-limits', testid: 'media-limits' },
      `Imagens PNG, JPEG, WebP ou GIF (até ${megabytes(LIMITS.image.maxBytes)} MB). `
      + `Vídeos MP4 ou WebM (até ${megabytes(LIMITS.video.maxBytes)} MB). Até ${LIMITS.maxItems} arquivos.`));

    let gallery;
    if (!st.loaded) {
      gallery = h('p', { class: 'muted', testid: 'media-loading' }, 'Carregando a biblioteca…');
    } else if (!items.length) {
      gallery = h('p', { class: 'notice tone-info', testid: 'media-empty' }, 'Nenhum arquivo ainda. Envie imagens ou vídeos para vê-los aqui.');
    } else if (!shown.length) {
      gallery = h('p', { class: 'muted', testid: 'media-filter-empty' }, 'Nenhum arquivo deste tipo.');
    } else {
      gallery = h('div', { class: 'grid media-grid', testid: 'media-grid' }, shown.map((item) => itemCard(ctx, item)));
    }

    return [
      pageHeader({ title: 'Mídia', nameEn: 'Media', description: 'Envie imagens e vídeos básicos e veja-os numa galeria.' }),
      library().persistent ? null : h('p', { class: 'notice tone-warn', role: 'status', testid: 'media-volatile' },
        'Este navegador não permite guardar arquivos: eles valem só até a página ser recarregada.'),
      h('section', { class: 'panel stack' }, drop),
      h('p', { class: 'muted', testid: 'media-note' },
        'Os arquivos ficam só neste navegador e não entram no salvamento nem na exportação do jogo.'),
      h('section', { class: 'block', 'aria-labelledby': 'media-galeria-titulo', testid: 'media-gallery' },
        h('h2', { id: 'media-galeria-titulo' }, 'Galeria'),
        items.length ? h('div', { class: 'media-toolbar' },
          segmented({
            label: 'Filtrar por tipo', testid: 'media-filter', value: filter,
            options: FILTERS.map((f) => ({ id: f.id, label: `${f.label} (${count(f.id)})` })),
            onChange: (id) => { st.filter = id; ctx.refresh(); },
          }),
          h('p', { class: 'muted', testid: 'media-total' }, `${items.length} arquivo(s) · ${sizeText(total)}`)) : null,
        gallery),
    ];
  }

  const ui = (RPG.ui = RPG.ui || {});
  (ui.views = ui.views || {}).midia = { render };
})(globalThis.RPG = globalThis.RPG || {});
