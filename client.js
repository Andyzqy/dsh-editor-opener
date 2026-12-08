window.__ModuleLoader__.load({
  id: '@local/dsh-editor-opener',
  factory() {
    const namespace = 'editor-opener';
    const dictionaries = {
      en: {
        open: 'Open this line in Trae CN', failure: 'Could not open the reference in Trae CN',
        unavailable: 'The session workspace or file is unavailable',
        outside: 'The file is outside the session workspace',
      },
      zh: {
        open: '在 Trae CN 中打开到此行', failure: '无法在 Trae CN 中打开这条引用',
        unavailable: '无法读取会话工作区或文件', outside: '文件位于会话工作区之外',
      },
    };
    function isCodeLine(path, line) {
      return /\.cs$/i.test(path) && Number.isSafeInteger(line) && line > 0 && line <= 2147483647;
    }

    function clickedReference(event, address, options) {
      if (event?.type !== 'click' || !event.isTrusted || event.button !== 0 || event.detail < 1
        || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const element = event.target;
      if (!element?.closest?.('[data-chat-flow]')) return;
      const session = element.closest('[data-conversation-session]')?.getAttribute('data-conversation-session');
      if (!session || typeof address !== 'string' || !address.startsWith('dsh-resource://file/session/')) return;
      const parts = address.slice('dsh-resource://file/session/'.length).split('/');
      try {
        const sessionId = decodeURIComponent(parts.shift());
        const path = parts.map(decodeURIComponent).join('/');
        const line = options?.params?.line;
        if (sessionId === session && isCodeLine(path, line)) return { sessionId, path, line };
      } catch {
        // Let the built-in opener process addresses this plugin cannot decode.
      }
    }

    function launch(target) {
      return fetch('editor-opener/open', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(target),
      });
    }

    return {
      inject: ['contextMenus', 'locale', 'sidebarRight'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(namespace, dictionaries));
        const t = ctx.locale.bind(namespace);
        ctx.effect(() => {
          const sidebar = ctx.sidebarRight;
          const original = sidebar.openResource;
          const descriptor = Object.getOwnPropertyDescriptor(sidebar, 'openResource');
          const openResource = function (address, options) {
            const target = clickedReference(window.event, address, options);
            if (!target) return original.call(this, address, options);
            const fallback = () => sidebar.openResourceIn(target.sessionId, address, options);
            void launch(target).then(response => {
              if (!response.ok) fallback();
            }, fallback).catch(error => {
              console.warn('Trae opener: sidebar fallback failed', error);
            });
          };
          try {
            Object.defineProperty(sidebar, 'openResource', { configurable: true, writable: true, value: openResource });
          } catch {
            return;
          }
          return () => {
            if (Object.getOwnPropertyDescriptor(sidebar, 'openResource')?.value !== openResource) return;
            if (descriptor) Object.defineProperty(sidebar, 'openResource', descriptor);
            else delete sidebar.openResource;
          };
        });
        ctx.effect(() => ctx.contextMenus.register({
          id: 'editor-opener.open',
          target: 'file',
          order: 90,
          resolve({ sessionId, path, line }) {
            if (!isCodeLine(path, line)) return [];
            return [{
              id: 'open',
              label: t('open'),
              failureLabel: t('failure'),
              async run() {
                const response = await launch({ sessionId, path, line });
                if (response.ok) return;
                const { code } = await response.json().catch(() => ({}));
                if (code === 'outside-workspace' || code === 'workspace-unavailable' || code === 'file-unavailable') {
                  ctx.contextMenus.notify(t(code === 'outside-workspace' ? 'outside' : 'unavailable'), false);
                  return;
                }
                throw new Error(t('failure'));
              },
            }];
          },
        }));
      },
    };
  },
});
