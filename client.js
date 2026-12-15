window.__ModuleLoader__.load({
  id: '@local/dsh-editor-opener',
  factory(require) {
    const { createElement: h, useEffect, useId, useSyncExternalStore } = require('react');
    const namespace = 'editor-opener';
    const sessionFilePrefix = 'dsh-resource://file/session/';
    const dictionaries = {
      en: {
        title: 'External apps', open: 'Open in external app', failure: 'Could not open in the external app',
        unavailable: 'The session workspace or file is unavailable', outside: 'The file is outside the session workspace',
        loading: 'Loading app settings…', loadFailed: 'Could not load app settings. Try again.', retry: 'Retry',
        detected: 'App availability', available: 'Available', notDetected: 'Not detected', pendingDetection: 'Checked after saving',
        previewHelp: 'If the selected app is unavailable or fails to open, the file opens in the built-in preview.',
        rules: 'File rules', matchHelp: 'Put multiple extensions or file names in one rule, separated by commas, semicolons, or spaces. All entries use the selected app. The first matching rule wins. Use * to match any file.',
        rule: 'File rule', noRules: 'No file rules. File references will open in the built-in preview.',
        patterns: 'File names or extensions', editor: 'App', selectEditor: 'Select an app',
        preview: 'Built-in preview', unknownEditor: 'Unknown app', defaultBrowser: 'Default browser', commandPrompt: 'Windows Command Prompt (batch files)', addRule: 'Add rule', removeRule: 'Remove rule',
        moveUp: 'Move up', moveDown: 'Move down', custom: 'Custom apps', customEditor: 'Custom app',
        addEditor: 'Add custom app', removeEditor: 'Remove custom app',
        name: 'Display name', exe: 'Full path to an .exe, .bat, or .cmd', args: 'Arguments', argument: 'Argument',
        argsHelpBefore: 'Each field is passed as one argument. You can use ', argsHelpAfter: '.',
        removeArg: 'Remove argument', addArg: 'Add argument',
        editorUsed: 'Change or remove rules that use this app before removing it.',
        pending: 'Changes waiting to save…', saving: 'Saving…', saved: 'Complete changes saved.',
        invalid: 'Incomplete or invalid rows stay as drafts until you reload or close this page. Check the rule patterns, app choices, and .exe paths.',
        saveFailed: 'Could not save app settings. Check the paths and rules, then try again.',
        resetPath: 'Use automatic detection',
        invalidPath: 'Enter a full Windows path ending in .exe, .bat, or .cmd.',
        browse: 'Browse…', picking: 'Choosing an executable…', pickFailed: 'Could not open the executable picker. Try again or enter the path.',
      },
      zh: {
        title: '外部应用', open: '在外部应用中打开', failure: '无法在外部应用中打开',
        unavailable: '无法读取会话工作区或文件', outside: '文件位于会话工作区之外',
        loading: '正在加载应用设置…', loadFailed: '无法加载应用设置，请重试。', retry: '重试',
        detected: '应用状态', available: '可用', notDetected: '未检测到', pendingDetection: '保存后检测',
        previewHelp: '如果所选应用不可用或启动失败，文件将在内置预览中打开。',
        rules: '文件规则', matchHelp: '一条规则可以填写多个扩展名或文件名，用逗号、分号或空格分隔，全部使用所选应用。按顺序使用第一条匹配的规则。使用 * 可匹配任意文件。',
        rule: '文件规则', noRules: '未配置文件规则。文件引用将在内置预览中打开。',
        patterns: '文件名或扩展名', editor: '应用', selectEditor: '选择应用',
        preview: '内置预览', unknownEditor: '未知应用', defaultBrowser: '默认浏览器', commandPrompt: 'Windows 命令提示符（批处理文件）', addRule: '添加规则', removeRule: '移除规则',
        moveUp: '上移', moveDown: '下移', custom: '自定义应用', customEditor: '自定义应用',
        addEditor: '添加自定义应用', removeEditor: '移除自定义应用',
        name: '显示名称', exe: '.exe、.bat 或 .cmd 文件的完整路径', args: '参数', argument: '参数',
        argsHelpBefore: '每个字段作为一个参数传入。可使用 ', argsHelpAfter: '。',
        removeArg: '移除参数', addArg: '添加参数',
        editorUsed: '移除此应用前，请先修改或移除使用它的规则。',
        pending: '更改等待保存…', saving: '正在保存…', saved: '已保存完整的更改。',
        invalid: '不完整或无效的条目将保留为草稿，重新加载或关闭页面后会丢失。请检查匹配规则、应用和 .exe 路径。',
        saveFailed: '无法保存应用设置。请检查路径和规则后重试。',
        resetPath: '恢复自动检测',
        invalidPath: '请输入以 .exe、.bat 或 .cmd 结尾的 Windows 完整路径。',
        browse: '浏览…', picking: '正在选择可执行文件…', pickFailed: '无法打开可执行文件选择器。请重试或手动输入路径。',
      },
    };
    const styles = `
      .editor-opener-settings { display: grid; gap: 16px; width: 100%; padding-block: 12px; }
      .editor-opener-settings :is(h2, p, ul) { margin: 0; }
      .editor-opener-settings h2 { font-size: 14px; line-height: 20px; font-weight: 600; }
      .editor-opener-settings .eo-editor-list > summary { cursor: pointer; }
      .editor-opener-settings .eo-editor-list > summary h2 { display: inline; }
      .editor-opener-settings .eo-editor-list > summary .eo-help { margin-inline-start: 8px; }
      .editor-opener-settings .eo-editor-list > ul { margin-block-start: 6px; }
      .editor-opener-settings :is(.eo-settings-notice, .eo-editor-message, label, legend) { font-size: 12px; line-height: 18px; }
      .editor-opener-settings .eo-help { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
      .editor-opener-settings :is(form, section, fieldset, label) { display: grid; gap: 8px; min-width: 0; }
      .editor-opener-settings form { gap: 16px; }
      .editor-opener-settings section { border-top: 1px solid var(--dsw-alias-border-l2); padding-top: 16px; }
      .editor-opener-settings fieldset { border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; margin: 0; padding: 8px 12px 12px; }
      .editor-opener-settings legend { padding: 0 4px; }
      .editor-opener-settings ul { padding: 0; list-style: none; }
      .editor-opener-settings li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; padding-block: 4px; }
      .editor-opener-settings :is(input, select, button) { color: inherit; font: inherit; font-size: 12px; line-height: 18px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; min-height: 32px; padding: 4px 8px; }
      .editor-opener-settings :is(input, select) { box-sizing: border-box; background: transparent; width: 100%; }
      .editor-opener-settings select option { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); }
      .editor-opener-settings button { justify-self: start; background: transparent; cursor: pointer; }
      .editor-opener-settings button:hover:not(:disabled) { background: var(--dsw-alias-hover-overlay); }
      .editor-opener-settings button:disabled { opacity: .55; cursor: default; }
      .editor-opener-settings .eo-actions { display: flex; flex-wrap: wrap; gap: 6px; }
      .editor-opener-settings .eo-editor-status { display: flex; align-items: center; justify-content: flex-start; gap: 4px 8px; padding-block: 6px; }
      .editor-opener-settings .eo-editor-name { flex: 0 0 10.5rem; max-width: 100%; }
      .editor-opener-settings .eo-builtin-path { flex: 1 1 12rem; min-width: 0; }
      .editor-opener-settings .eo-editor-status button { white-space: nowrap; font-size: 12px; }
      .editor-opener-settings .eo-editor-actions { display: flex; flex-wrap: wrap; gap: 4px 8px; max-width: 100%; }
      .editor-opener-settings .eo-editor-message { flex-basis: 100%; }
      .editor-opener-settings .eo-editor-announcement:empty { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
      .editor-opener-settings .eo-path { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: 8px; }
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

    // The same review address and index 0 are used by the group header and
    // the first file. Only an actual row (or the single-file header) is a file.
    function changedReference(element, sessionId, address, index) {
      const match = /^dsh-resource:\/\/changes-review\/session\/([^/]+)\/(\d+)\/([1-9]\d*)$/.exec(address);
      if (!match || match[1] !== encodeURIComponent(sessionId) || !Number.isSafeInteger(index) || index < 0) return;
      const button = element.closest('button[aria-describedby]');
      const card = button?.closest('[data-changed-files]');
      if (!card || !Number.isSafeInteger(Number(match[2])) || !Number.isSafeInteger(Number(match[3]))) return;
      const single = card.hasAttribute('data-single');
      if (single ? index !== 0 : !button.closest('li')) return;
      return { sessionId, seq: match[2], turn: Number(match[3]), index, single };
    }

    async function resolveChangedFile({ sessionId, seq, turn, index, single }) {
      const response = await fetch(`api/changes.summary?sessionId=${encodeURIComponent(sessionId)}&seq=${seq}`);
      if (!response.ok) return;
      const summary = await response.json();
      if (summary?.turn !== turn || !Number.isSafeInteger(summary.total) || summary.total <= index
        || (summary.total === 1) !== single || !Array.isArray(summary.files)) return;
      const file = summary.files[index]?.path;
      if (typeof file !== 'string' || !file) return;
      // Never use the shortened display label. Relative paths use the turn's
      // original directory, not the current directory or the active session.
      const absolute = /^(?:[a-z]:[\\/]|[\\/]{2})/i;
      if (absolute.test(file)) return reference(sessionId, file);
      if (typeof summary.cwd !== 'string' || !absolute.test(summary.cwd) || /^[\\/]|^[a-z]:/i.test(file)) return;
      return reference(sessionId, `${summary.cwd.replace(/[\\/]+$/, '')}/${file}`);
    }

    function clickedReference(event, address, options) {
      if (event?.type !== 'click' || !event.isTrusted || event.button !== 0 || event.detail < 1
        || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const element = event.target;
      if (!element?.closest?.('[data-chat-flow]')) return;
      const session = element.closest('[data-conversation-session]')?.getAttribute('data-conversation-session');
      if (!session || typeof address !== 'string') return;
      if (!address.startsWith(sessionFilePrefix)) return changedReference(element, session, address, options?.params?.index);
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
        throw new Error('Invalid app settings response');
      }
      return snapshot;
    }

    // Match the host's executable syntax check. Only the host can check file availability.
    function executablePath(path) {
      return typeof path === 'string' && (/^[a-z]:[\\/]/i.test(path) || /^[\\/]{2}[^\\/]+[\\/][^\\/]+[\\/]/.test(path))
        && !/[\0\r\n"<>|%]/.test(path) && /\.(?:exe|bat|cmd)$/i.test(path);
    }

    async function pickExecutable() {
      const response = await fetch('editor-opener/pick-executable', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
      });
      if (!response.ok) throw new Error('Executable picker request failed');
      const result = await response.json();
      if (result?.path !== null && !executablePath(result?.path)) throw new Error('Invalid executable picker response');
      return result.path;
    }

    function configBody({ rules, customEditors, overrides = {} }) {
      return JSON.stringify({
        rules: rules.map(({ extensions, editor }) => ({ extensions, editor })),
        customEditors: customEditors.map(({ id, label, exe, args }) => ({ id, label, exe, args })),
        overrides: Object.fromEntries(Object.entries(overrides).sort(([a], [b]) => a.localeCompare(b))),
      });
    }

    function projectDraft(draft, accepted) {
      const validText = text => !!text.trim() && !text.includes('\0');
      const savedEditors = new Map(accepted.customEditors.map(editor => [editor.id, editor]));
      const savedRules = new Map(accepted.rules.map(rule => [rule.key, rule]));
      const ids = new Set(['preview', ...accepted.editors.filter(({ id }) => !savedEditors.has(id)).map(({ id }) => id)]);
      let invalid = false;
      const customEditors = draft.customEditors.flatMap(editor => {
        const { id, label, exe, args } = editor;
        if (validText(label) && executablePath(exe.trim()) && !args.some(arg => arg.includes('\0'))) {
          ids.add(id);
          return [{ id, label: label.trim(), exe: exe.trim(), args }];
        }
        invalid = true;
        if (savedEditors.has(id)) {
          ids.add(id);
          return [savedEditors.get(id)];
        }
        return [];
      });
      const retained = new Set(ids);
      const rules = draft.rules.flatMap(rule => {
        const { key, extensions, editor } = rule;
        if (validText(extensions) && extensions.split(/[,;\s]+/).some(Boolean) && retained.has(editor)) {
          return [{ key, extensions: extensions.trim(), editor }];
        }
        invalid = true;
        const saved = savedRules.get(key);
        if (!saved) return [];
        if (!ids.has(saved.editor)) {
          // An unfinished existing rule still needs its last saved editor.
          ids.add(saved.editor);
          customEditors.push(savedEditors.get(saved.editor));
        }
        return [saved];
      });
      const overrides = {};
      for (const [id, value] of Object.entries(draft.overrides)) {
        const exe = value.trim();
        if (!exe) continue;
        if (executablePath(exe)) overrides[id] = exe;
        else {
          invalid = true;
          if (accepted.overrides[id]) overrides[id] = accepted.overrides[id];
        }
      }
      return { rules, customEditors, overrides, invalid };
    }

    // This store belongs to the Client plugin instance, so the panel can unmount while a write is pending.
    function createSettingsStore(load, save) {
      const listeners = new Set();
      let state = { status: 'loading', draft: null, accepted: null, invalid: false, picker: null };
      let loading;
      let timer;
      let inFlight = false;
      let ready = false;
      let failed;
      // A transport failure may arrive after the host has already committed the PUT.
      let uncertain = false;
      let saved = false;
      let rowCounter = 0;

      function publish(patch) {
        state = { ...state, ...patch };
        for (const listener of listeners) listener();
      }

      function start() {
        if (loading || state.draft) return;
        publish({ status: 'loading' });
        loading = load(true).then(snapshot => {
          const accepted = { ...snapshot, overrides: snapshot.overrides ?? {}, rules: snapshot.rules.map(rule => ({ ...rule, key: ++rowCounter })) };
          publish({ draft: { rules: accepted.rules, customEditors: accepted.customEditors, overrides: accepted.overrides }, accepted, status: null });
        }, () => publish({ status: 'loadFailed' })).finally(() => { loading = undefined; });
      }

      function candidate() {
        if (!state.draft) return;
        const config = projectDraft(state.draft, state.accepted);
        const body = configBody(config);
        return { config, body, dirty: uncertain || body !== configBody(state.accepted) };
      }

      function show(next = candidate()) {
        if (!next) return;
        const status = failed?.body === next.body ? 'saveFailed'
          : inFlight ? 'saving' : next.dirty ? 'pending' : saved ? 'saved' : null;
        publish({ status, detail: status === 'saveFailed' ? failed.detail : null, invalid: next.config.invalid });
      }

      function flush() {
        clearTimeout(timer);
        timer = undefined;
        ready = true;
        const next = candidate();
        if (inFlight || !next?.dirty || failed?.body === next.body) return;
        ready = false;
        inFlight = true;
        show(next);
        void save(next.body).then(snapshot => {
          uncertain = false;
          saved = true;
          // Update the saved baseline and detection only. The draft may have changed during the request.
          state = { ...state, accepted: {
            ...snapshot, overrides: snapshot.overrides ?? {}, rules: snapshot.rules.map((rule, i) => ({ ...rule, key: next.config.rules[i].key })),
          } };
        }, error => {
          uncertain = true;
          failed = { body: next.body, detail: error.cause };
        }).finally(() => {
          inFlight = false;
          show();
          if (ready) flush();
        });
      }

      function edit(list, change) {
        const draft = { ...state.draft, [list]: change(state.draft[list]) };
        state = { ...state, draft };
        const next = candidate();
        if (failed?.body !== next.body) failed = undefined;
        show(next);
        clearTimeout(timer);
        ready = false;
        timer = next.dirty || inFlight ? setTimeout(flush, 400) : undefined;
      }

      function updateEditor(id, change) {
        edit('customEditors', editors => editors.map(editor => editor.id === id ? { ...editor, ...change(editor) } : editor));
      }

      function updateOverride(id, exe) {
        edit('overrides', overrides => {
          const next = { ...overrides };
          if (exe === undefined) delete next[id];
          else next[id] = exe;
          return next;
        });
      }

      async function browse(id, applyPath = exe => updateEditor(id, () => ({ exe }))) {
        if (state.picker?.status === 'picking') return;
        publish({ picker: { id, status: 'picking' } });
        try {
          const path = await pickExecutable();
          const current = state.picker?.id === id;
          publish({ picker: null });
          if (current && path !== null) applyPath(path);
        } catch {
          publish({ picker: state.picker?.id === id ? { id, status: 'pickFailed' } : null });
        }
      }

      function dismissPicker(id) {
        if (state.picker?.id !== id) return;
        // Keep the single-dialog lock until this request settles, even if the row is removed or edited.
        publish({ picker: state.picker.status === 'picking' ? { id: null, status: 'picking' } : null });
      }

      return {
        getSnapshot: () => state,
        subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
        start, edit, updateEditor, updateOverride, browse, dismissPicker, flush,
        pending: () => inFlight || !!candidate()?.dirty,
        retry() { if (!state.draft) start(); else { failed = undefined; flush(); } },
        addRule() { edit('rules', rules => [...rules, { key: ++rowCounter, extensions: '', editor: '' }]); },
      };
    }

    function Settings({ t, store }) {
      const { draft, accepted, status, detail, invalid, picker } = useSyncExternalStore(store.subscribe, store.getSnapshot);
      const helpId = useId();
      useEffect(() => {
        store.start();
        return store.flush;
      }, [store]);

      const { edit, updateEditor } = store;
      const updateRule = (key, patch) => edit('rules', rules => rules.map(rule => rule.key === key ? { ...rule, ...patch } : rule));
      function moveRule(from, to) {
        edit('rules', rules => {
          const next = [...rules];
          [next[from], next[to]] = [next[to], next[from]];
          return next;
        });
      }

      const button = (label, onClick, disabled = false, props = {}) => h('button', {
        type: 'button', onClick, disabled, ...props,
      }, t(label));
      const input = (label, value, onChange, props = {}) => h('label', null, t(label), h('input', {
        type: 'text', value, onChange: event => onChange(event.target.value), ...props,
      }));
      const notice = h('div', { className: 'eo-settings-notice' },
        h('div', { role: 'status' }, status && !status.endsWith('Failed') && t(status), invalid && h('p', null, t('invalid')),
          picker?.status === 'picking' && picker.id === null && h('p', null, t('picking'))),
        status?.endsWith('Failed') && h('div', null,
          h('div', { role: 'alert' }, t(status), detail && h('p', { className: 'eo-help' }, detail)),
          button('retry', store.retry)));
      const style = h('style', null, styles);
      if (!draft) return h('div', { className: 'editor-opener-settings' }, style, notice);

      const customIds = new Set(draft.customEditors.map(editor => editor.id));
      const acceptedCustomIds = new Set(accepted.customEditors.map(editor => editor.id));
      const builtins = accepted.editors.filter(editor => editor.id !== 'preview' && !acceptedCustomIds.has(editor.id) && !customIds.has(editor.id));
      const availability = [
        ...builtins.map(editor => ({ ...editor, label: editor.id === 'windows-cmd' ? t('commandPrompt') : editor.id === 'default-browser' ? t('defaultBrowser') : editor.label, status: editor.available ? 'available' : 'notDetected' })),
        ...draft.customEditors.map(({ id, exe, label }) => {
          const previous = accepted.customEditors.find(editor => editor.id === id);
          const detected = accepted.editors.find(editor => editor.id === id);
          const changedPath = previous?.exe !== exe.trim();
          const status = changedPath ? 'pendingDetection' : detected?.available ? 'available' : 'notDetected';
          return { id, label: label.trim() || t('customEditor'), status };
        }),
      ];
      const choices = [{ id: 'preview', label: t('preview') }, ...availability];
      const retainedRules = projectDraft(draft, accepted).rules;
      const rules = draft.rules.map((rule, index) => {
        const legend = `${t('rule')} ${index + 1}`;
        return h('fieldset', { key: rule.key }, h('legend', null, legend),
          input('patterns', rule.extensions, extensions => updateRule(rule.key, { extensions }), {
            required: true, placeholder: 'Dockerfile, .cs, *.tar.gz', 'aria-describedby': `${helpId}-rules`,
          }),
          h('label', null, t('editor'), h('select', {
            value: rule.editor, required: true,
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
        const inUse = draft.rules.some(rule => rule.editor === editor.id) || retainedRules.some(rule => rule.editor === editor.id);
        return h('fieldset', { key: editor.id }, h('legend', null, legend),
          input('name', editor.label, label => updateEditor(editor.id, () => ({ label })), { required: true }),
          h('div', { className: 'eo-path' },
            input('exe', editor.exe, exe => {
              store.dismissPicker(editor.id);
              updateEditor(editor.id, () => ({ exe }));
            }, { required: true, spellCheck: false }),
            button('browse', () => store.browse(editor.id), picker?.status === 'picking', { 'aria-label': `${t('browse')} — ${legend}` })),
          picker?.id === editor.id && h('p', { className: 'eo-help', role: picker.status === 'pickFailed' ? 'alert' : 'status' }, t(picker.status)),
          h('fieldset', null, h('legend', null, t('args')),
            editor.args.map((value, argIndex) => h('div', { key: argIndex },
              h('label', null, `${t('argument')} ${argIndex + 1}`, h('input', {
                type: 'text', value, 'aria-describedby': `${helpId}-args`,
                spellCheck: false, onChange: event => updateEditor(editor.id, ({ args }) => ({
                  args: args.map((arg, i) => i === argIndex ? event.target.value : arg),
                })),
              })),
              button('removeArg', () => updateEditor(editor.id, ({ args }) => ({ args: args.filter((_, i) => i !== argIndex) })), false,
                { 'aria-label': `${t('removeArg')} ${argIndex + 1} — ${legend}` }))),
            button('addArg', () => updateEditor(editor.id, ({ args }) => ({ args: [...args, ''] })))),
          button('removeEditor', () => {
            store.dismissPicker(editor.id);
            edit('customEditors', list => list.filter(item => item.id !== editor.id));
          }, inUse,
            { 'aria-label': `${t('removeEditor')} — ${legend}` }),
          inUse && h('p', { className: 'eo-help' }, t('editorUsed')));
      });
      return h('div', { className: 'editor-opener-settings' }, style,
        notice,
        h('form', { onSubmit: event => event.preventDefault(), 'aria-label': t('title') },
          h('details', { className: 'eo-editor-list' }, h('summary', null, h('h2', null, t('detected')),
            builtins.some(({ id }) => draft.overrides[id]?.trim() && !executablePath(draft.overrides[id].trim()))
              && h('span', { className: 'eo-help' }, t('invalidPath')),
            picker?.status === 'pickFailed' && builtins.some(({ id }) => id === picker.id)
              && h('span', { className: 'eo-help' }, t('pickFailed'))), h('ul', null, availability.map(({ id, label, status, exe }) => {
            const builtin = builtins.some(editor => editor.id === id);
            const systemBrowser = builtin && id === 'default-browser';
            const override = draft.overrides[id];
            const typed = override?.trim() ?? '';
            const invalidPath = !!typed && !executablePath(typed);
            const detection = builtin && !invalidPath && typed !== (accepted.overrides[id] ?? '') ? 'pendingDetection' : status;
            const errorId = `${helpId}-${id}-path-error`;
            const setPath = value => { store.dismissPicker(id); store.updateOverride(id, value); };
            return h('li', { key: id, className: 'eo-editor-status' },
              h('div', { className: 'eo-editor-name' }, label, ' · ', h('span', { className: 'eo-help' }, t(detection))),
              builtin && h('input', {
                className: 'eo-builtin-path', type: 'text', readOnly: systemBrowser, value: override ?? exe ?? '', title: override ?? exe,
                spellCheck: false, placeholder: t('exe'), 'aria-label': `${label} — ${t('exe')}`,
                'aria-invalid': invalidPath || undefined, 'aria-describedby': invalidPath ? errorId : undefined,
                onChange: event => setPath(event.target.value),
                onBlur: () => { if (override !== undefined && !typed) store.updateOverride(id, undefined); },
              }),
              builtin && !systemBrowser && h('div', { className: 'eo-editor-actions' },
                button('browse', () => store.browse(id, value => store.updateOverride(id, value)),
                  picker?.status === 'picking', { 'aria-label': `${t('browse')} — ${label}` }),
                button('resetPath', () => setPath(undefined), override === undefined && !accepted.overrides[id],
                  { 'aria-label': `${t('resetPath')} — ${label}` })),
              builtin && h('span', {
                className: 'eo-editor-announcement eo-editor-message',
                role: 'status',
              }, picker?.id === id && picker.status === 'picking' ? t('picking') : null),
              invalidPath && h('p', { id: errorId, role: 'alert', className: 'eo-help eo-editor-message' }, t('invalidPath')),
              builtin && picker?.id === id && picker.status === 'pickFailed' && h('p', { className: 'eo-editor-message', role: 'alert' }, t('pickFailed')));
          }))),
          h('section', { 'aria-labelledby': `${helpId}-rules-title` },
            h('h2', { id: `${helpId}-rules-title` }, t('rules')),
            h('p', { id: `${helpId}-rules`, className: 'eo-help' }, t('matchHelp')),
            h('p', { className: 'eo-help' }, t('previewHelp')),
            rules.length ? rules : h('p', { className: 'eo-help' }, t('noRules')),
            button('addRule', store.addRule)),
          h('section', { 'aria-labelledby': `${helpId}-custom-title` },
            h('h2', { id: `${helpId}-custom-title` }, t('custom')),
            h('p', { id: `${helpId}-args`, className: 'eo-help' }, t('argsHelpBefore'),
              h('code', null, '{file}'), ' · ', h('code', null, '{workspace}'), ' · ', h('code', null, '{line}'), t('argsHelpAfter')),
            customEditors,
            button('addEditor', () => {
              const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
              const id = `custom-${Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')}`;
              edit('customEditors', list => [...list, { id, label: '', exe: '', args: [] }]);
            }))));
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
        async function save(body) {
          const snapshot = await requestSettings({
            method: 'PUT', headers: { 'content-type': 'application/json' }, body, keepalive: true,
          });
          revision++;
          accept(snapshot);
          return snapshot;
        }
        const store = createSettingsStore(load, save);
        ctx.effect(() => {
          function beforeUnload(event) {
            if (!store.pending() && !store.getSnapshot().invalid) return;
            store.flush();
            event.preventDefault();
            event.returnValue = true;
          }
          const update = () => {
            if (store.pending() || store.getSnapshot().invalid) window.addEventListener('beforeunload', beforeUnload);
            else window.removeEventListener('beforeunload', beforeUnload);
          };
          const unsubscribe = store.subscribe(update);
          window.addEventListener('pagehide', store.flush);
          return () => {
            unsubscribe();
            window.removeEventListener('beforeunload', beforeUnload);
            window.removeEventListener('pagehide', store.flush);
            store.flush();
          };
        });
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section', id: namespace, order: 90, label: () => t('title'), locale: namespace,
          inject: () => ({ store }),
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
                const file = target.seq === undefined ? target : await resolveChangedFile(target);
                if (file && active) {
                  const snapshot = await load();
                  if (active && externalEditorMatches(snapshot.rules, file.path) && (await launch(file)).ok) return;
                }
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
