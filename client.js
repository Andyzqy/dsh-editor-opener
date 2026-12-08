window.__ModuleLoader__.load({
  id: '@local/dsh-editor-opener',
  factory(require) {
    const { createElement: h, useEffect, useId, useRef, useState } = require('react');
    const namespace = 'editor-opener';
    const sessionFilePrefix = 'dsh-resource://file/session/';
    const dictionaries = {
      en: {
        title: 'Editor Opener', open: 'Open in external editor', failure: 'Could not open in the external editor',
        unavailable: 'The session workspace or file is unavailable', outside: 'The file is outside the session workspace',
        loading: 'Loading editor settings…', loadFailed: 'Could not load editor settings. Try again.', retry: 'Retry',
        detected: 'Editor availability', available: 'Available', notDetected: 'Not detected', pendingDetection: 'Checked after saving',
        previewHelp: 'If the selected editor is unavailable or fails to open, the file opens in the built-in preview.',
        rules: 'File rules', matchHelp: 'Separate file names or extensions with spaces, commas, or semicolons. The first matching rule wins. Use * to match any file.',
        rule: 'File rule', noRules: 'No file rules. File references will open in the built-in preview.',
        patterns: 'File names or extensions', editor: 'Editor', selectEditor: 'Select an editor',
        preview: 'Built-in preview', unknownEditor: 'Unknown editor', addRule: 'Add rule', removeRule: 'Remove rule',
        moveUp: 'Move up', moveDown: 'Move down', custom: 'Custom editors', customEditor: 'Custom editor',
        addEditor: 'Add custom editor', removeEditor: 'Remove custom editor',
        name: 'Display name', exe: 'Full path to the .exe', args: 'Arguments', argument: 'Argument',
        argsHelpBefore: 'Each field is passed as one argument. You can use ', argsHelpAfter: '.',
        removeArg: 'Remove argument', addArg: 'Add argument',
        editorUsed: 'Change or remove rules that use this editor before removing it.',
        save: 'Save changes', saving: 'Saving…', saved: 'Editor settings saved.',
        saveFailed: 'Could not save editor settings. Check the paths and rules, then try again.',
      },
      zh: {
        title: '外部编辑器', open: '在外部编辑器中打开', failure: '无法在外部编辑器中打开',
        unavailable: '无法读取会话工作区或文件', outside: '文件位于会话工作区之外',
        loading: '正在加载编辑器设置…', loadFailed: '无法加载编辑器设置，请重试。', retry: '重试',
        detected: '编辑器状态', available: '可用', notDetected: '未检测到', pendingDetection: '保存后检测',
        previewHelp: '如果所选编辑器不可用或启动失败，文件将在内置预览中打开。',
        rules: '文件规则', matchHelp: '用空格、逗号或分号分隔文件名或扩展名。按顺序使用第一条匹配的规则。使用 * 可匹配任意文件。',
        rule: '文件规则', noRules: '未配置文件规则。文件引用将在内置预览中打开。',
        patterns: '文件名或扩展名', editor: '编辑器', selectEditor: '选择编辑器',
        preview: '内置预览', unknownEditor: '未知编辑器', addRule: '添加规则', removeRule: '移除规则',
        moveUp: '上移', moveDown: '下移', custom: '自定义编辑器', customEditor: '自定义编辑器',
        addEditor: '添加自定义编辑器', removeEditor: '移除自定义编辑器',
        name: '显示名称', exe: '.exe 文件的完整路径', args: '参数', argument: '参数',
        argsHelpBefore: '每个字段作为一个参数传入。可使用 ', argsHelpAfter: '。',
        removeArg: '移除参数', addArg: '添加参数',
        editorUsed: '移除此编辑器前，请先修改或移除使用它的规则。',
        save: '保存更改', saving: '正在保存…', saved: '编辑器设置已保存。',
        saveFailed: '无法保存编辑器设置。请检查路径和规则后重试。',
      },
    };
    const styles = `
      .editor-opener-settings { display: grid; gap: 16px; width: 100%; padding-block: 12px; }
      .editor-opener-settings :is(h2, p, ul) { margin: 0; }
      .editor-opener-settings h2 { font-size: 14px; line-height: 20px; font-weight: 600; }
      .editor-opener-settings .eo-help { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
      .editor-opener-settings :is(form, section, fieldset, label) { display: grid; gap: 8px; min-width: 0; }
      .editor-opener-settings form { gap: 16px; }
      .editor-opener-settings section { border-top: 1px solid var(--dsw-alias-border-l2); padding-top: 16px; }
      .editor-opener-settings fieldset { border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; margin: 0; padding: 8px 12px 12px; }
      .editor-opener-settings legend { padding: 0 4px; }
      .editor-opener-settings ul { padding: 0; list-style: none; }
      .editor-opener-settings li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; padding-block: 4px; }
      .editor-opener-settings :is(input, select, button) { color: inherit; font: inherit; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; min-height: 32px; padding: 4px 8px; }
      .editor-opener-settings :is(input, select) { box-sizing: border-box; background: transparent; width: 100%; }
      .editor-opener-settings select option { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); }
      .editor-opener-settings button { justify-self: start; background: transparent; cursor: pointer; }
      .editor-opener-settings button:hover:not(:disabled) { background: var(--dsw-alias-hover-overlay); }
      .editor-opener-settings button:disabled { opacity: .55; cursor: default; }
      .editor-opener-settings .eo-actions { display: flex; flex-wrap: wrap; gap: 6px; }
      .editor-opener-settings .eo-save { font-weight: 600; }
    `;

    function matchRule(rules, path) {
      const name = path.split(/[\\/]/).pop().toLowerCase();
      return rules.find(({ extensions }) => extensions.toLowerCase().split(/[,;\s]+/).some(pattern => {
        if (!pattern) return false;
        if (pattern === '*') return true;
        const token = pattern.startsWith('*.') ? pattern.slice(1) : pattern;
        return name === token || name.endsWith(token.startsWith('.') ? token : `.${token}`);
      }))?.editor;
    }

    function externalEditorMatches(rules, path) {
      const editor = matchRule(rules, path);
      return editor !== undefined && editor !== 'preview';
    }

    function reference(sessionId, path, line) {
      if (!sessionId || typeof path !== 'string' || !path.split(/[\\/]/).pop() || path.includes('\0')) return;
      if (line === undefined) return { sessionId, path };
      if (Number.isSafeInteger(line) && line > 0 && line <= 2147483647) return { sessionId, path, line };
    }

    function clickedReference(event, address, options) {
      if (event?.type !== 'click' || !event.isTrusted || event.button !== 0 || event.detail < 1
        || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const element = event.target;
      if (!element?.closest?.('[data-chat-flow]')) return;
      const session = element.closest('[data-conversation-session]')?.getAttribute('data-conversation-session');
      if (!session || typeof address !== 'string' || !address.startsWith(sessionFilePrefix)) return;
      const parts = address.slice(sessionFilePrefix.length).split(/[?#]/, 1)[0].split('/');
      try {
        const sessionId = decodeURIComponent(parts.shift());
        const path = parts.map(decodeURIComponent).join('/');
        if (sessionId === session) return reference(sessionId, path, options?.params?.line);
      } catch {
        // Retain built-in navigation for addresses this plugin cannot decode.
      }
    }

    function launch(target) {
      return fetch('editor-opener/open', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(target),
      });
    }

    async function requestSettings(options) {
      const response = await fetch('editor-opener/settings', options);
      if (!response.ok) {
        const failure = await response.json().catch(() => undefined);
        throw new Error('Editor settings request failed', {
          cause: failure?.code === 'invalid-settings' && typeof failure.message === 'string' ? failure.message : undefined,
        });
      }
      const snapshot = await response.json();
      if (!Array.isArray(snapshot?.rules) || !Array.isArray(snapshot.customEditors) || !Array.isArray(snapshot.editors)) {
        throw new Error('Invalid editor settings response');
      }
      return snapshot;
    }

    function Settings({ t, load, save }) {
      const [draft, setDraft] = useState(null);
      const [accepted, setAccepted] = useState(null);
      const [status, setStatus] = useState('loading');
      const [detail, setDetail] = useState(null);
      const [attempt, setAttempt] = useState(0);
      const rowCounter = useRef(0);
      const mounted = useRef(false);
      const helpId = useId();

      function accept(snapshot) {
        const value = {
          ...snapshot,
          rules: snapshot.rules.map(rule => ({ ...rule, key: ++rowCounter.current })),
        };
        setAccepted(value);
        setDraft(value);
      }

      useEffect(() => {
        mounted.current = true;
        let current = true;
        load(true).then(snapshot => {
          if (!current) return;
          accept(snapshot);
          setStatus(null);
        }, () => { if (current) setStatus('loadFailed'); });
        return () => { current = false; mounted.current = false; };
      }, [attempt, load]);

      async function submit(event) {
        event.preventDefault();
        if (status === 'saving' || draft === accepted) return;
        setStatus('saving');
        const { rules, customEditors } = draft;
        try {
          const result = await save({ rules: rules.map(({ extensions, editor }) => ({ extensions, editor })), customEditors });
          if (!mounted.current) return;
          accept(result);
          setStatus('saved');
        } catch (error) {
          if (mounted.current) {
            setDetail(error.cause);
            setStatus('saveFailed');
          }
        }
      }

      function edit(list, change) {
        setDraft(value => ({ ...value, [list]: change(value[list]) }));
        setDetail(null);
        setStatus(null);
      }
      const updateRule = (key, patch) => edit('rules', rules => rules.map(rule => rule.key === key ? { ...rule, ...patch } : rule));
      const updateEditor = (id, patch) => edit('customEditors', editors => editors.map(editor => editor.id === id ? { ...editor, ...patch } : editor));
      function moveRule(from, to) {
        edit('rules', rules => {
          const next = [...rules];
          [next[from], next[to]] = [next[to], next[from]];
          return next;
        });
      }

      const saving = status === 'saving';
      const button = (label, onClick, disabled = false, props = {}) => h('button', {
        type: 'button', onClick, disabled: saving || disabled, ...props,
      }, t(label));
      const input = (label, value, onChange, props = {}) => h('label', null, t(label), h('input', {
        type: 'text', value, disabled: saving, onChange: event => onChange(event.target.value), ...props,
      }));
      const notice = h('div', { role: status?.endsWith('Failed') ? 'alert' : 'status' }, status && t(status),
        status === 'saveFailed' && detail && h('p', { className: 'eo-help' }, detail));
      const style = h('style', null, styles);
      if (!draft) return h('div', { className: 'editor-opener-settings' }, style, notice,
        status === 'loadFailed' && button('retry', () => { setStatus('loading'); setAttempt(value => value + 1); }));

      const customIds = new Set(draft.customEditors.map(editor => editor.id));
      const acceptedCustomIds = new Set(accepted.customEditors.map(editor => editor.id));
      const builtins = draft.editors.filter(editor => editor.id !== 'preview' && !acceptedCustomIds.has(editor.id) && !customIds.has(editor.id));
      const availability = [
        ...builtins.map(editor => ({ ...editor, status: editor.available ? 'available' : 'notDetected' })),
        ...draft.customEditors.map(({ id, exe, label }) => {
          const previous = accepted.customEditors.find(editor => editor.id === id);
          const detected = draft.editors.find(editor => editor.id === id);
          const changedPath = previous?.exe !== exe;
          const status = changedPath ? 'pendingDetection' : detected?.available ? 'available' : 'notDetected';
          return { id, label: label.trim() || t('customEditor'), status };
        }),
      ];
      const choices = [{ id: 'preview', label: t('preview') }, ...availability];
      const rules = draft.rules.map((rule, index) => {
        const legend = `${t('rule')} ${index + 1}`;
        return h('fieldset', { key: rule.key }, h('legend', null, legend),
          input('patterns', rule.extensions, extensions => updateRule(rule.key, { extensions }), {
            required: true, placeholder: 'Dockerfile, .cs, *.tar.gz', 'aria-describedby': `${helpId}-rules`,
          }),
          h('label', null, t('editor'), h('select', {
            value: rule.editor, required: true, disabled: saving,
            onChange: event => updateRule(rule.key, { editor: event.target.value }),
          },
          h('option', { value: '', disabled: true }, t('selectEditor')),
          rule.editor && !choices.some(editor => editor.id === rule.editor)
            && h('option', { value: rule.editor }, `${t('unknownEditor')}: ${rule.editor}`),
          choices.map(({ id, label, status }) => h('option', { key: id, value: id },
            status && status !== 'available' ? `${label} — ${t(status)}` : label)))),
          h('div', { className: 'eo-actions' },
            button('moveUp', () => moveRule(index, index - 1), index === 0, { 'aria-label': `${t('moveUp')} — ${legend}` }),
            button('moveDown', () => moveRule(index, index + 1), index === draft.rules.length - 1, { 'aria-label': `${t('moveDown')} — ${legend}` }),
            button('removeRule', () => edit('rules', list => list.filter(item => item.key !== rule.key)), false, { 'aria-label': `${t('removeRule')} — ${legend}` })));
      });
      const customEditors = draft.customEditors.map((editor, index) => {
        const legend = `${t('customEditor')} ${index + 1}`;
        const inUse = draft.rules.some(rule => rule.editor === editor.id);
        return h('fieldset', { key: editor.id }, h('legend', null, legend),
          input('name', editor.label, label => updateEditor(editor.id, { label }), { required: true }),
          input('exe', editor.exe, exe => updateEditor(editor.id, { exe }), { required: true, spellCheck: false }),
          h('fieldset', null, h('legend', null, t('args')),
            editor.args.map((value, argIndex) => h('div', { key: argIndex },
              h('label', null, `${t('argument')} ${argIndex + 1}`, h('input', {
                type: 'text', value, disabled: saving, 'aria-describedby': `${helpId}-args`,
                spellCheck: false, onChange: event => updateEditor(editor.id, {
                  args: editor.args.map((arg, i) => i === argIndex ? event.target.value : arg),
                }),
              })),
              button('removeArg', () => updateEditor(editor.id, { args: editor.args.filter((_, i) => i !== argIndex) }), false,
                { 'aria-label': `${t('removeArg')} ${argIndex + 1} — ${legend}` }))),
            button('addArg', () => updateEditor(editor.id, { args: [...editor.args, ''] }))),
          button('removeEditor', () => edit('customEditors', list => list.filter(item => item.id !== editor.id)), inUse,
            { 'aria-label': `${t('removeEditor')} — ${legend}` }),
          inUse && h('p', { className: 'eo-help' }, t('editorUsed')));
      });
      return h('div', { className: 'editor-opener-settings' }, style,
        h('form', { onSubmit: submit, 'aria-label': t('title'), 'aria-busy': saving },
          h('div', null, h('h2', null, t('detected')), h('ul', null, availability.map(({ id, label, status }) => h('li', { key: id },
            h('span', null, label), h('span', { className: 'eo-help' }, t(status)))))),
          h('section', { 'aria-labelledby': `${helpId}-rules-title` },
            h('h2', { id: `${helpId}-rules-title` }, t('rules')),
            h('p', { id: `${helpId}-rules`, className: 'eo-help' }, t('matchHelp')),
            h('p', { className: 'eo-help' }, t('previewHelp')),
            rules.length ? rules : h('p', { className: 'eo-help' }, t('noRules')),
            button('addRule', () => edit('rules', list => [...list, { key: ++rowCounter.current, extensions: '', editor: '' }]))),
          h('section', { 'aria-labelledby': `${helpId}-custom-title` },
            h('h2', { id: `${helpId}-custom-title` }, t('custom')),
            h('p', { id: `${helpId}-args`, className: 'eo-help' }, t('argsHelpBefore'),
              h('code', null, '{file}'), ' · ', h('code', null, '{workspace}'), ' · ', h('code', null, '{line}'), t('argsHelpAfter')),
            customEditors,
            button('addEditor', () => {
              const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
              const id = `custom-${Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')}`;
              edit('customEditors', list => [...list, { id, label: '', exe: '', args: ['{file}'] }]);
            })),
          h('button', { type: 'submit', className: 'eo-save', disabled: saving || draft === accepted }, t('save')),
          notice));
    }

    return {
      inject: ['contextMenus', 'locale', 'sidebarRight', 'slots'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(namespace, dictionaries));
        const t = ctx.locale.bind(namespace);
        let cached;
        let pending;
        let revision = 0;
        let expiresAt = 0;
        function accept(snapshot) {
          cached = snapshot;
          expiresAt = Date.now() + 3000;
        }
        function load(refresh = false) {
          if (pending) return pending;
          if (!refresh && cached && Date.now() < expiresAt) return Promise.resolve(cached);
          const requestRevision = revision;
          pending = requestSettings({ method: 'GET', cache: 'no-store' }).then(snapshot => {
            if (requestRevision !== revision) return cached;
            accept(snapshot);
            return snapshot;
          }).finally(() => { pending = undefined; });
          return pending;
        }
        async function save(settings) {
          const snapshot = await requestSettings({
            method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(settings),
          });
          revision++;
          accept(snapshot);
          return snapshot;
        }
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section', id: namespace, order: 90, label: () => t('title'), locale: namespace,
          inject: () => ({ load, save }),
        }, Settings));

        ctx.effect(() => {
          const sidebar = ctx.sidebarRight;
          const original = sidebar.openResource;
          const descriptor = Object.getOwnPropertyDescriptor(sidebar, 'openResource');
          let active = true;
          const openResource = function (address, options) {
            const target = clickedReference(window.event, address, options);
            if (!target) return original.call(this, address, options);
            const fallback = () => sidebar.openResourceIn(target.sessionId, address, options);
            void (async () => {
              try {
                const snapshot = await load();
                if (active && externalEditorMatches(snapshot.rules, target.path) && (await launch(target)).ok) return;
              } catch {
                // The original session's preview is the fallback for any failed request.
              }
              await fallback();
            })().catch(error => console.warn('Editor opener: sidebar fallback failed', error));
          };
          try {
            Object.defineProperty(sidebar, 'openResource', { configurable: true, writable: true, value: openResource });
          } catch {
            return;
          }
          return () => {
            active = false;
            if (Object.getOwnPropertyDescriptor(sidebar, 'openResource')?.value !== openResource) return;
            if (descriptor) Object.defineProperty(sidebar, 'openResource', descriptor);
            else delete sidebar.openResource;
          };
        });
        ctx.effect(() => ctx.contextMenus.register({
          id: 'editor-opener.open',
          target: 'file',
          order: 90,
          async resolve({ sessionId, path, line, paneId }, signal) {
            const target = reference(sessionId, path, line);
            if (!target) return [];
            const snapshot = await load().catch(() => undefined);
            if (signal?.aborted || !snapshot || !externalEditorMatches(snapshot.rules, path)) return [];
            return [{
              id: 'open',
              label: t('open'),
              failureLabel: t('failure'),
              async run() {
                let code;
                try {
                  const response = await launch(target);
                  if (response.ok) return;
                  ({ code } = await response.json());
                } catch {
                  // Both HTTP and transport failures fall back to the built-in preview.
                }
                const normalizedPath = path.replaceAll('\\', '/').replace(/^(?:\.\/)+/, '');
                const segments = [sessionId, ...normalizedPath.split('/')];
                const address = sessionFilePrefix + segments.map(segment => encodeURIComponent(segment).replace(/%3A/gi, ':')).join('/');
                await ctx.sidebarRight.openResourceIn(sessionId, address, { paneId, params: { line } });
                const message = code === 'outside-workspace' ? 'outside'
                  : code === 'workspace-unavailable' || code === 'file-unavailable' ? 'unavailable' : 'failure';
                ctx.contextMenus.notify(t(message), false);
              },
            }];
          },
        }));
      },
    };
  },
});
