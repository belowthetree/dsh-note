/**
 * `@belowthetree/dsh-floating-note` — browser half.
 *
 * The package was renamed from `dsh-note`; the locale namespace and localStorage
 * keys keep their original `dsh-note` prefix so existing notes and panel
 * positions survive the rename.
 *
 * Two seats, one owner:
 *  - `shell.overlay` (root scope) renders the floating notes panel. The entry
 *    wraps a fixed layer in the slot's `useDocumentPortal` component, so the
 *    panel lands in the document body — above the conversation columns and
 *    outside the composer's scroll container — and keeps the source's package
 *    style scope instead of hand-rolling a `react-dom` portal.
 *  - `conversation.composer.dock` (session scope) publishes the mounted
 *    composer's actions and current draft to the panel, so a note card can
 *    fill the composer of the conversation the user is looking at. This seat
 *    carries no owner props: the draft arrives through the `useInput` selector
 *    hook and the actions through the `inputActions` standard prop.
 *
 * Notes and the unsent editor draft live in origin-scoped localStorage; the
 * Host half stores nothing and the model never sees the notes.
 */
window.__ModuleLoader__.load({
  id: '@belowthetree/dsh-floating-note',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } = React;

    /** Runtime locale namespace; `locale/*.json` holds only Plugin Manager metadata. */
    const NS = 'dsh-floating-note';
    /** Stored note cards, newest first. */
    const NOTES_KEY = 'dsh-note.notes.v1';
    /** Draft kept by the input box's Close button. */
    const DRAFT_KEY = 'dsh-note.draft.v1';
    /** Panel chrome state (collapsed). */
    const UI_KEY = 'dsh-note.ui.v1';
    /** Dragged panel placement (`left` and `bottom` in CSS pixels). */
    const POS_KEY = 'dsh-note.position.v1';

    /** Runtime copy; `t` comes from the Client locale seat. */
    const EN = {
      'panel.title': 'Notes',
      'panel.add': 'Add note',
      'panel.collapse': 'Collapse notes',
      'panel.expand': 'Show notes',
      'panel.empty': 'No notes yet',
      'panel.emptyHint': 'Use + to add one',
      'panel.drag': 'Drag to move the panel',
      'panel.dragExpand': 'Drag to move; click to expand',
      'editor.title': 'New note',
      'editor.editTitle': 'Edit note',
      'editor.label': 'Note content',
      'editor.placeholder': 'Write a note…',
      'editor.hint': 'Close keeps this draft; Cancel discards the edit.',
      'editor.editHint': 'Save updates this note; Cancel discards the change.',
      'editor.busy': 'Finish the current edit first.',
      'editor.editSaveHint': 'Update note',
      'editor.save': 'Save',
      'editor.saveHint': 'Save as a note',
      'editor.cancel': 'Cancel',
      'editor.cancelHint': 'Discard this edit',
      'editor.close': 'Close and keep the draft',
      'editor.closeLabel': 'Close',
      'note.fill': 'Fill',
      'note.fillUnavailable': 'Open a conversation to fill',
      'note.filled': 'Filled into the composer',
      'note.fillBlocked': 'The composer is not editable right now',
      'note.fillCursor': 'Place the cursor in the composer first; a text selection or a leading command blocks this insert.',
      'note.edit': 'Edit',
      'note.editGone': 'This note was deleted; the edit cannot be saved.',
      'note.delete': 'Delete',
      'note.deleteConfirm': 'Confirm delete',
      'storage.failed': 'Local storage is unavailable; this change may not survive a reload.',
    };
    const ZH = {
      'panel.title': '笔记',
      'panel.add': '添加笔记',
      'panel.collapse': '收起笔记',
      'panel.expand': '展开笔记',
      'panel.empty': '还没有笔记',
      'panel.emptyHint': '点击 + 添加',
      'panel.drag': '拖动移动面板',
      'panel.dragExpand': '拖动移动，点击展开',
      'editor.title': '新建笔记',
      'editor.editTitle': '编辑笔记',
      'editor.label': '笔记内容',
      'editor.placeholder': '输入笔记内容…',
      'editor.hint': '关闭会保留草稿，取消不记录。',
      'editor.editHint': '保存会更新这条笔记，取消不保存修改。',
      'editor.busy': '请先保存或取消当前编辑。',
      'editor.editSaveHint': '更新笔记',
      'editor.save': '保存',
      'editor.saveHint': '保存为笔记',
      'editor.cancel': '取消',
      'editor.cancelHint': '取消本次编辑（不记录）',
      'editor.close': '关闭并保留草稿',
      'editor.closeLabel': '关闭',
      'note.fill': '填写',
      'note.fillUnavailable': '打开一个对话后即可填写',
      'note.filled': '已填入输入框',
      'note.fillBlocked': '输入框当前不可编辑',
      'note.fillCursor': '请先把光标放到输入框；有选中内容或命令在开头时无法插入。',
      'note.edit': '编辑',
      'note.editGone': '这条笔记已被删除，无法保存修改。',
      'note.delete': '删除',
      'note.deleteConfirm': '确认删除',
      'storage.failed': '本地存储不可用，此更改可能在刷新后丢失。',
    };

    /** Read one JSON value, treating absent and unreadable storage as the fallback. */
    function readStorage(key, fallback) {
      try {
        const raw = window.localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (error) {
        return fallback;
      }
    }

    /** Write one JSON value; `null` removes the key. @returns whether storage accepted it. */
    function writeStorage(key, value) {
      try {
        if (value === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (error) {
        /* Private mode or a full quota: the in-memory panel still works this session. */
        return false;
      }
    }

    /** Get the persisted cards, dropping anything that does not match the stored shape. */
    function loadNotes() {
      const raw = readStorage(NOTES_KEY, null);
      if (!Array.isArray(raw)) return [];
      const notes = [];
      for (const item of raw) {
        if (item === null || typeof item !== 'object') continue;
        if (typeof item.id !== 'string' || typeof item.text !== 'string') continue;
        if (item.text.trim() === '') continue;
        notes.push({
          id: item.id,
          text: item.text,
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : 0,
        });
      }
      return notes;
    }

    /** Get the draft Close remembered, or an empty string. */
    function loadDraft() {
      const raw = readStorage(DRAFT_KEY, null);
      return typeof raw === 'string' ? raw : '';
    }

    /** Get the persisted panel chrome state. */
    function loadCollapsed() {
      const raw = readStorage(UI_KEY, null);
      return Boolean(raw !== null && typeof raw === 'object' && raw.collapsed === true);
    }

    /** Get the dragged placement, or null while the default corner applies. */
    function loadPosition() {
      const raw = readStorage(POS_KEY, null);
      if (raw === null || typeof raw !== 'object') return null;
      if (typeof raw.left !== 'number' || typeof raw.bottom !== 'number') return null;
      if (!Number.isFinite(raw.left) || !Number.isFinite(raw.bottom)) return null;
      return { left: raw.left, bottom: raw.bottom };
    }

    /** Keep a placement inside the viewport with an 8px edge gutter. */
    function clampPosition(left, bottom, width, height) {
      const maxLeft = Math.max(8, window.innerWidth - width - 8);
      const maxBottom = Math.max(8, window.innerHeight - height - 8);
      return {
        left: Math.min(Math.max(8, left), maxLeft),
        bottom: Math.min(Math.max(8, bottom), maxBottom),
      };
    }

    /** Mint one note identity without a crypto dependency. */
    function makeId() {
      return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    }

    /**
     * Composer hand-off owned by the factory.
     *
     * Every mounted composer registers its own entry, so one composer's
     * cleanup cannot disable another and one composer's draft can never be
     * written through another's actions. The panel is told only whether Fill
     * can run ({ canFill }); drafts and actions are read lazily on a click,
     * so typing does not re-render the floating panel. When several composers
     * are mounted, the one whose input changed last is the target.
     */
    function createComposerBridge() {
      const entries = new Map();
      let currentKey = null;
      let clock = 0;
      let snapshot = { canFill: false };
      const listeners = new Set();

      /** The editor accepts text unless a submission has frozen it. */
      function editable(input) {
        if (input === null || typeof input !== 'object') return false;
        return input.phase === 'plain' || input.phase === 'claimed';
      }

      /** Publish only when the derived capability actually changes. */
      function publish() {
        const entry = currentKey === null ? null : entries.get(currentKey);
        const canFill = Boolean(entry && entry.actions && editable(entry.input));
        if (snapshot.canFill === canFill) return;
        snapshot = { canFill };
        for (const listener of [...listeners]) listener();
      }

      function current() {
        if (currentKey === null) return null;
        const entry = entries.get(currentKey);
        return entry === undefined ? null : entry;
      }

      return {
        subscribe(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
        getSnapshot() {
          return snapshot;
        },
        /** Register one mounted composer and make it the Fill target. */
        attach(key, input, actions) {
          if (key === null) return;
          entries.set(key, {
            input: input !== undefined ? input : null,
            actions: actions !== undefined ? actions : null,
            changedAt: ++clock,
          });
          currentKey = key;
          publish();
        },
        /** Refresh one composer's input; a changed document moves the Fill target. */
        setInput(key, input) {
          const entry = entries.get(key);
          if (entry === undefined) return;
          const previous = entry.input;
          const next = input !== undefined ? input : null;
          const previousRev = previous !== null && typeof previous.draftRev === 'number' ? previous.draftRev : undefined;
          const nextRev = next !== null && typeof next.draftRev === 'number' ? next.draftRev : undefined;
          const previousDraft = previous !== null && typeof previous.draft === 'string' ? previous.draft : '';
          const nextDraft = next !== null && typeof next.draft === 'string' ? next.draft : '';
          entry.input = next;
          if (previousRev !== nextRev || previousDraft !== nextDraft) {
            entry.changedAt = ++clock;
            currentKey = key;
          }
          publish();
        },
        /** Drop one composer; the most recently active survivor becomes the target. */
        detach(key) {
          if (!entries.delete(key)) return;
          if (currentKey !== key) return;
          let bestKey = null;
          let bestAt = -1;
          for (const [candidate, entry] of entries) {
            if (entry.changedAt > bestAt) {
              bestAt = entry.changedAt;
              bestKey = candidate;
            }
          }
          currentKey = bestKey;
          publish();
        },
        /** Actions of the current composer, or null. */
        currentActions() {
          const entry = current();
          return entry === null ? null : entry.actions;
        },
        /** Input state of the current composer, or null. */
        readInput() {
          const entry = current();
          return entry === null ? null : entry.input;
        },
      };
    }

    /**
     * Identity selector: the bridge mirrors the whole published input document.
     *
     * A hoisted selector keeps one function identity across renders, so the
     * snapshot hook re-reads the store instead of rebuilding its subscription.
     * @param state - the Session's published input state.
     * @returns the same state.
     */
    function wholeInput(state) {
      return state;
    }

    /**
     * Seat that binds one mounted composer to the panel.
     *
     * `conversation.composer.dock` carries no owner props, so the composer's
     * input arrives through the `useInput` standard hook. A runtime that does
     * not seat that hook mounts no bridge instead of crashing the dock entry;
     * the panel then reports Fill as unavailable.
     * @param props.useInput - selector hook over the Session's input state.
     * @param props.inputActions - stable composer actions for the Session.
     * @param props.bridge - factory-owned hand-off store.
     * @returns the bound bridge, or nothing while the standard hook is absent.
     */
    function NoteComposerBridge({ useInput, inputActions, bridge }) {
      if (typeof useInput !== 'function') return null;
      return h(NoteComposerBridgeLive, { useInput, inputActions, bridge });
    }

    /**
     * Mirror one mounted composer into the hand-off store.
     * @param props.useInput - selector hook over the Session's input state.
     * @param props.inputActions - stable composer actions for the Session.
     * @param props.bridge - factory-owned hand-off store.
     * @returns nothing; the entry renders no DOM.
     */
    function NoteComposerBridgeLive({ useInput, inputActions, bridge }) {
      const input = useInput(wholeInput);
      const key = useRef(null);
      if (key.current === null) key.current = {};
      const composerActions = inputActions !== undefined ? inputActions : null;
      useEffect(() => {
        bridge.attach(key.current, input, composerActions);
        return () => {
          bridge.detach(key.current);
        };
      }, [bridge, composerActions]);
      useEffect(() => {
        bridge.setInput(key.current, input);
      }, [bridge, input]);
      return null;
    }

    /** A small plus glyph for the panel header. */
    function plusIcon() {
      return h(
        'svg',
        { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true, focusable: 'false' },
        h('path', {
          d: 'M8 3v10M3 8h10',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': 1.6,
          'stroke-linecap': 'round',
        }),
      );
    }

    /** A chevron pointing down, drawn on the panel's collapse button. */
    function chevronIcon() {
      return h(
        'svg',
        { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true, focusable: 'false' },
        h('path', {
          d: 'M4 6l4 4 4-4',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': 1.6,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        }),
      );
    }

    /** A sheet-with-lines glyph on the collapsed pill. */
    function noteIcon() {
      return h(
        'svg',
        { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true, focusable: 'false' },
        h('path', {
          d: 'M3.5 2.5h6l3 3v8h-9z',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': 1.4,
          'stroke-linejoin': 'round',
        }),
        h('path', {
          d: 'M5.5 7h5M5.5 9.5h5M5.5 12h3',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': 1.2,
          'stroke-linecap': 'round',
        }),
      );
    }

    /** A six-dot grip marking the draggable header. */
    function dragIcon() {
      const dots = [[4, 4], [9, 4], [4, 7], [9, 7], [4, 10], [9, 10]];
      return h(
        'svg',
        { viewBox: '0 0 14 14', width: 12, height: 12, 'aria-hidden': true, focusable: 'false' },
        ...dots.map(([cx, cy]) => h('circle', { key: cx + '-' + cy, cx, cy, r: 1.1, fill: 'currentColor' })),
      );
    }

    const CSS = `
      .dsh-note-root {
        position: fixed;
        right: 20px;
        bottom: 168px;
        z-index: 900;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 8px;
        width: min(316px, calc(100vw - 40px));
        max-width: calc(100vw - 40px);
        max-height: calc(100vh - 188px);
        pointer-events: none;
        font-family: inherit;
        font-size: 13px;
        line-height: 1.5;
        color: var(--dsw-alias-label-primary);
      }
      .dsh-note-root > * {
        pointer-events: auto;
      }
      .dsh-note-panel,
      .dsh-note-editor {
        box-sizing: border-box;
        width: 100%;
        background: var(--dsw-alias-bg-overlay);
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: var(--dsw-radius-lg);
        box-shadow: var(--dsw-elevation-prominent);
        animation: dsh-note-in 120ms ease-out;
      }
      .dsh-note-panel {
        display: flex;
        flex-direction: column;
        max-height: min(44vh, 420px);
        min-height: 0;
        overflow: hidden;
      }
      .dsh-note-root[data-editing='true'] .dsh-note-panel {
        max-height: min(26vh, 240px);
      }
      .dsh-note-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 5px 6px 5px 12px;
        border-bottom: 1px solid var(--dsw-alias-border-l1);
        cursor: grab;
        user-select: none;
        touch-action: none;
      }
      .dsh-note-root[data-dragging='true'] .dsh-note-head,
      .dsh-note-root[data-dragging='true'] .dsh-note-pill {
        cursor: grabbing;
      }
      .dsh-note-grip {
        display: inline-flex;
        align-items: center;
        border-radius: var(--dsw-radius-sm, 4px);
        color: var(--dsw-alias-label-tertiary);
        cursor: grab;
      }
      .dsh-note-grip:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: 1px;
      }
      .dsh-note-title {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        font-weight: 600;
      }
      .dsh-note-count {
        min-width: 18px;
        padding: 0 5px;
        border-radius: 999px;
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-secondary);
        font-size: 11px;
        font-weight: 500;
        line-height: 16px;
        text-align: center;
      }
      .dsh-note-head-actions {
        display: flex;
        align-items: center;
        gap: 2px;
      }
      .dsh-note-notice {
        padding: 4px 12px;
        border-bottom: 1px solid var(--dsw-alias-border-l1);
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-state-success-primary);
        font-size: 12px;
      }
      .dsh-note-notice-error {
        color: var(--dsw-alias-state-error-primary);
      }
      .dsh-note-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        padding: 0;
        border: 0;
        border-radius: var(--dsw-radius-md);
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        cursor: pointer;
      }
      .dsh-note-icon:hover {
        background: var(--dsw-alias-interactive-bg-hover);
        color: var(--dsw-alias-label-primary);
      }
      .dsh-note-add,
      .dsh-note-add:hover {
        color: var(--dsw-alias-brand-primary);
      }
      .dsh-note-list {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
      }
      .dsh-note-card {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 8px 12px 10px;
        border-bottom: 1px solid var(--dsw-alias-border-l1);
      }
      .dsh-note-card:last-child {
        border-bottom: 0;
      }
      .dsh-note-card[data-editing='true'] {
        background: var(--dsw-alias-bg-layer-2);
        box-shadow: inset 2px 0 0 var(--dsw-alias-brand-primary);
      }
      .dsh-note-text {
        margin: 0;
        max-height: 108px;
        overflow-y: auto;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        color: var(--dsw-alias-label-primary);
      }
      .dsh-note-card-actions {
        display: flex;
        justify-content: flex-end;
        gap: 6px;
      }
      .dsh-note-chip {
        padding: 3px 9px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: var(--dsw-radius-md);
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        font: inherit;
        font-size: 12px;
        line-height: 18px;
        cursor: pointer;
      }
      .dsh-note-chip:hover:not(:disabled) {
        background: var(--dsw-alias-interactive-bg-hover);
        color: var(--dsw-alias-label-primary);
      }
      .dsh-note-chip:disabled {
        opacity: 0.4;
        cursor: default;
      }
      .dsh-note-chip[aria-disabled='true'] {
        opacity: 0.45;
        cursor: default;
      }
      .dsh-note-chip[aria-disabled='true']:hover {
        background: transparent;
        color: var(--dsw-alias-label-secondary);
      }
      .dsh-note-chip-danger:hover:not(:disabled) {
        border-color: var(--dsw-alias-state-error-primary);
        color: var(--dsw-alias-state-error-primary);
      }
      .dsh-note-chip-confirming {
        border-color: var(--dsw-alias-state-error-primary);
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
        color: var(--dsw-alias-state-error-primary);
        font-weight: 500;
      }
      .dsh-note-empty {
        padding: 18px 12px 20px;
        text-align: center;
        color: var(--dsw-alias-label-secondary);
      }
      .dsh-note-empty-hint {
        margin-top: 4px;
        color: var(--dsw-alias-label-tertiary);
        font-size: 12px;
      }
      .dsh-note-editor {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 10px;
      }
      .dsh-note-editor-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .dsh-note-editor-title {
        font-weight: 600;
      }
      .dsh-note-editor-hint {
        margin-top: -2px;
        color: var(--dsw-alias-label-tertiary);
        font-size: 12px;
        line-height: 1.45;
      }
      .dsh-note-textarea {
        box-sizing: border-box;
        width: 100%;
        min-height: 84px;
        max-height: 180px;
        padding: 8px;
        border: 1px solid var(--dsw-alias-border-l2);
        border-radius: var(--dsw-radius-md);
        background: var(--dsw-alias-bg-base);
        color: var(--dsw-alias-label-primary);
        font: inherit;
        font-size: 13px;
        line-height: 1.5;
        resize: vertical;
      }
      .dsh-note-textarea::placeholder {
        color: var(--dsw-alias-label-tertiary);
      }
      .dsh-note-textarea:focus {
        outline: none;
        border-color: var(--dsw-alias-brand-primary);
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent);
      }
      .dsh-note-editor-foot {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
      }
      .dsh-note-button {
        padding: 5px 14px;
        border: 1px solid var(--dsw-alias-border-l2);
        border-radius: var(--dsw-radius-md);
        background: transparent;
        color: var(--dsw-alias-label-primary);
        font: inherit;
        font-size: 12px;
        line-height: 18px;
        cursor: pointer;
      }
      .dsh-note-button:hover:not(:disabled) {
        background: var(--dsw-alias-interactive-bg-hover);
      }
      .dsh-note-button:disabled {
        opacity: 0.45;
        cursor: default;
      }
      .dsh-note-button-primary {
        border-color: var(--dsw-alias-brand-primary);
        color: var(--dsw-alias-brand-primary);
        font-weight: 500;
      }
      .dsh-note-button-primary:hover:not(:disabled) {
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent);
      }
      .dsh-note-icon:focus-visible,
      .dsh-note-chip:focus-visible,
      .dsh-note-button:focus-visible,
      .dsh-note-pill:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: 1px;
      }
      .dsh-note-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 10px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 999px;
        background: var(--dsw-alias-bg-overlay);
        color: var(--dsw-alias-label-secondary);
        box-shadow: var(--dsw-elevation-soft);
        font: inherit;
        font-size: 12px;
        line-height: 18px;
        cursor: grab;
        touch-action: none;
        user-select: none;
      }
      .dsh-note-pill:hover {
        background: var(--dsw-alias-bg-layer-1);
        color: var(--dsw-alias-label-primary);
      }
      @keyframes dsh-note-in {
        from {
          opacity: 0;
          transform: translateY(6px);
        }
        to {
          opacity: 1;
          transform: none;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .dsh-note-panel,
        .dsh-note-editor {
          animation: none;
        }
      }
    `;

    /**
     * Seat that reads the slot's document portal before mounting the panel.
     *
     * `shell.overlay` supplies `useDocumentPortal` as a standard prop; the
     * panel must not call that hook conditionally, so the guard lives in this
     * thin seat and the hook-owning component mounts only when it exists.
     * @param props.t - locale seat for the `dsh-floating-note` namespace.
     * @param props.bridge - composer hand-off store.
     * @param props.usePanelInfo - selects the active main panel.
     * @param props.useDocumentPortal - standard prop returning the portal component.
     * @returns the portaled panel, or nothing while the standard prop is absent.
     */
    function NotesPanelSeat({ t, bridge, usePanelInfo, useDocumentPortal }) {
      if (typeof useDocumentPortal !== 'function') return null;
      return h(NotesPanelPortal, { t, bridge, usePanelInfo, useDocumentPortal });
    }

    /**
     * Bind the document portal once, then render the panel inside it.
     *
     * The portal keeps the source's package style scope and puts the fixed
     * layer on the document body, where the composer's scroll container and
     * stacking contexts cannot clip it.
     * @param props.t - locale seat for the `dsh-floating-note` namespace.
     * @param props.bridge - composer hand-off store.
     * @param props.usePanelInfo - selects the active main panel.
     * @param props.useDocumentPortal - standard prop returning the portal component.
     * @returns the panel inside the document portal.
     */
    function NotesPanelPortal({ t, bridge, usePanelInfo, useDocumentPortal }) {
      const Portal = useDocumentPortal();
      return h(Portal, null, h(NotesPanel, { t, bridge, usePanelInfo }));
    }

    /**
     * Floating notes panel.
     * @param props.t - locale seat for the `dsh-floating-note` namespace.
     * @param props.bridge - composer hand-off store.
     * @param props.usePanelInfo - selects the active main panel; null means the conversation.
     * @returns the panel layer the seat portals to the document body.
     */
    function NotesPanel({ t, bridge, usePanelInfo }) {
      const [notes, setNotes] = useState(loadNotes);
      const [draft, setDraft] = useState(loadDraft);
      const [collapsed, setCollapsed] = useState(loadCollapsed);
      const [editorOpen, setEditorOpen] = useState(false);
      const [editingId, setEditingId] = useState(null);
      const [text, setText] = useState('');
      const [notice, setNotice] = useState(null);
      const [confirmingId, setConfirmingId] = useState(null);
      const [position, setPosition] = useState(loadPosition);
      const activePanelId = usePanelInfo((info) => info.activePanelId);
      const seed = useRef('');
      const textarea = useRef(null);
      const addButton = useRef(null);
      const pill = useRef(null);
      const list = useRef(null);
      const rootRef = useRef(null);
      const positionRef = useRef(position);
      const dragRef = useRef(null);
      /**
       * Placement to restore on the next plain collapse.
       *
       * Expanding may clamp the panel into the viewport, which rewrites
       * `position`; boxing the value keeps `{ value: null }` (the CSS default)
       * distinct from "no restore pending". A panel drag or nudge clears it.
       */
      const preExpandPosition = useRef(null);
      /** When the last pill drag ended; a trailing click must not expand. */
      const pillDragEndAt = useRef(0);
      const preOpenPosition = useRef(null);
      const editorShifted = useRef(false);
      const draggedWhileEditing = useRef(false);
      const returnFocus = useRef(null);
      const editorOpenRef = useRef(false);
      const wasHidden = useRef(false);
      const noticeTimer = useRef(null);
      const confirmTimer = useRef(null);
      const wasEditing = useRef(false);
      const focusAfterToggle = useRef(null);
      const composer = useSyncExternalStore(
        bridge.subscribe,
        bridge.getSnapshot,
        bridge.getSnapshot,
      );
      const canFill = composer.canFill === true;

      /* Keep the storage listener aware of the editor without re-subscribing. */
      useEffect(() => {
        editorOpenRef.current = editorOpen;
      }, [editorOpen]);

      /* Other windows of this origin share the same storage keys. */
      useEffect(() => {
        const onStorage = (event) => {
          if (event.key === null || event.key === NOTES_KEY) setNotes(loadNotes());
          if (event.key === null || event.key === DRAFT_KEY) setDraft(loadDraft());
          if (event.key === null || event.key === UI_KEY) {
            const next = loadCollapsed();
            /* A remote collapse waits until the local editor is closed. */
            if (!next || !editorOpenRef.current) {
              /* A remote toggle invalidates this window's pending collapse spot. */
              preExpandPosition.current = null;
              setCollapsed(next);
            }
          }
          if (event.key === null || event.key === POS_KEY) {
            /* A remote drag is authoritative; drop this window's restore point. */
            preExpandPosition.current = null;
            const next = loadPosition();
            if (next === null) {
              positionRef.current = null;
              setPosition(null);
            } else {
              const node = rootRef.current;
              const clamped = node === null
                ? next
                : clampVisible(next, node.offsetWidth, node.offsetHeight, pill.current);
              positionRef.current = clamped;
              setPosition(clamped);
            }
          }
        };
        window.addEventListener('storage', onStorage);
        return () => {
          window.removeEventListener('storage', onStorage);
        };
      }, []);

      /**
       * Clamp one placement in root coordinates against the visible box.
       *
       * Expanded, the visible box is the root itself. Collapsed, the pill is
       * right-aligned inside the fixed-width root, so a placement near the left
       * edge needs a negative root `left` to let the pill travel the whole
       * viewport.
       */
      function clampVisible(current, rootWidth, rootHeight, pillNode) {
        if (pillNode === null) return clampPosition(current.left, current.bottom, rootWidth, rootHeight);
        const width = pillNode.offsetWidth;
        const box = clampPosition(
          current.left + rootWidth - width,
          current.bottom,
          width,
          pillNode.offsetHeight,
        );
        return { left: box.left - rootWidth + width, bottom: box.bottom };
      }

      /** Clamp the displayed placement against the visible box (never persisted here). */
      function clampCurrent() {
        const current = positionRef.current;
        if (current === null) return;
        const root = rootRef.current;
        /* Hidden behind a central panel: keep the spot and clamp when it returns. */
        if (root === null) return;
        const next = clampVisible(current, root.offsetWidth, root.offsetHeight, pill.current);
        if (next.left === current.left && next.bottom === current.bottom) return;
        positionRef.current = next;
        setPosition(next);
      }

      /* Keep the remembered placement inside the viewport before the first paint. */
      useLayoutEffect(() => {
        clampCurrent();
        const onResize = () => {
          clampCurrent();
        };
        window.addEventListener('resize', onResize);
        return () => {
          window.removeEventListener('resize', onResize);
        };
      }, []);

      /* Re-clamp when the panel grows, expands, opens its editor, or becomes visible. */
      useLayoutEffect(() => {
        clampCurrent();
      }, [collapsed, editorOpen, notes.length, activePanelId]);

      /* Also follow content-driven size changes (list growth, textarea resize). */
      useEffect(() => {
        const node = rootRef.current;
        if (node === null || typeof ResizeObserver !== 'function') return;
        const observer = new ResizeObserver(() => {
          clampCurrent();
        });
        observer.observe(node);
        return () => {
          observer.disconnect();
        };
      }, [collapsed, editorOpen, activePanelId]);

      /* The editor opens above the panel: move the panel down just enough to show it. */
      useLayoutEffect(() => {
        if (!editorOpen) return;
        const root = rootRef.current;
        if (root === null) return;
        const rect = root.getBoundingClientRect();
        const overflow = 8 - rect.top;
        if (overflow <= 0) return;
        const current = positionRef.current;
        const left = current === null ? rect.left : current.left;
        const bottom = current === null ? window.innerHeight - rect.bottom : current.bottom;
        const next = clampPosition(left, bottom - overflow, rect.width, rect.height);
        if (next.bottom === bottom) return;
        applyPosition(next);
        editorShifted.current = true;
      }, [editorOpen]);

      /* Focus the editor when it opens, so typing starts without another click. */
      useEffect(() => {
        if (!editorOpen) return;
        const node = textarea.current;
        if (node !== null) node.focus();
      }, [editorOpen]);

      /* Return the keyboard to the trigger (the card's Edit, or +). */
      useEffect(() => {
        if (wasEditing.current && !editorOpen) {
          const trigger = returnFocus.current;
          returnFocus.current = null;
          const node = trigger !== null && trigger.isConnected ? trigger : addButton.current;
          if (node !== null) node.focus();
        }
        wasEditing.current = editorOpen;
      }, [editorOpen]);

      /* Re-focus the open editor after returning from a central panel. */
      useEffect(() => {
        const hidden = activePanelId !== null && activePanelId !== undefined;
        if (wasHidden.current && !hidden && editorOpen) {
          const node = textarea.current;
          if (node !== null) node.focus();
        }
        wasHidden.current = hidden;
      }, [activePanelId, editorOpen]);

      /* Move focus only for a user toggle, never for another window's storage event. */
      useEffect(() => {
        const target = focusAfterToggle.current;
        if (target === null) return;
        focusAfterToggle.current = null;
        const node = target === 'pill' ? pill.current : addButton.current;
        if (node !== null) node.focus();
      }, [collapsed]);

      /* Drop pending timers with the panel. */
      useEffect(() => () => {
        if (noticeTimer.current !== null) clearTimeout(noticeTimer.current);
        if (confirmTimer.current !== null) clearTimeout(confirmTimer.current);
      }, []);

      /** Show a short status line under the panel header. */
      function flashNotice(message, tone) {
        const failed = tone === 'error';
        setNotice({ text: message, tone: failed ? 'error' : 'success' });
        if (noticeTimer.current !== null) clearTimeout(noticeTimer.current);
        noticeTimer.current = setTimeout(() => {
          noticeTimer.current = null;
          setNotice(null);
        }, failed ? 4000 : 1800);
      }

      /** Drop a pending delete confirmation. */
      function clearConfirm() {
        if (confirmTimer.current !== null) {
          clearTimeout(confirmTimer.current);
          confirmTimer.current = null;
        }
        setConfirmingId(null);
      }

      /** Remember a draft (Close) or clear it; the empty draft removes the key. */
      function persistDraft(value) {
        setDraft(value);
        return writeStorage(DRAFT_KEY, value === '' ? null : value);
      }

      /** Apply one placement to state and to the drag-time mirror. */
      function applyPosition(next) {
        positionRef.current = next;
        setPosition(next);
      }

      /** Start dragging one surface; `mode` picks the panel header or the pill. */
      function startDrag(event, mode) {
        if (dragRef.current !== null) return;
        if (event.button !== 0) return;
        if (mode === 'panel' && event.target instanceof Element && event.target.closest('button') !== null) return;
        const root = rootRef.current;
        if (root === null) return;
        const node = mode === 'pill' ? pill.current : root;
        if (node === null) return;
        const rect = node.getBoundingClientRect();
        const current = positionRef.current;
        dragRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          mode,
          pointerType: event.pointerType,
          left: mode === 'pill' || current === null ? rect.left : current.left,
          bottom: mode === 'pill' || current === null ? window.innerHeight - rect.bottom : current.bottom,
          width: mode === 'pill' ? rect.width : root.offsetWidth,
          height: mode === 'pill' ? rect.height : root.offsetHeight,
          moved: false,
        };
        root.dataset.dragging = 'true';
        event.currentTarget.setPointerCapture(event.pointerId);
        /* The header is a plain div; the pill is a button that keeps its click. */
        if (mode === 'panel') event.preventDefault();
        else pillDragEndAt.current = 0;
      }

      /** Start dragging from the panel header, ignoring its buttons. */
      function onHeaderPointerDown(event) {
        startDrag(event, 'panel');
      }

      /** Start dragging the collapsed pill; a plain click still expands it. */
      function onPillPointerDown(event) {
        startDrag(event, 'pill');
      }

      /** Move the dragged surface with the captured pointer, clamped to the viewport. */
      function onDragPointerMove(event) {
        const drag = dragRef.current;
        if (drag === null || event.pointerId !== drag.pointerId) return;
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (!drag.moved) {
          /* The pill is also a click target, so it gets more slop than the header. */
          const slop = drag.mode === 'pill' ? Math.hypot(dx, dy) : Math.abs(dx) + Math.abs(dy);
          const threshold = drag.mode === 'pill' ? (drag.pointerType === 'touch' ? 8 : 5) : 3;
          if (slop < threshold) return;
        }
        drag.moved = true;
        const root = rootRef.current;
        if (drag.mode === 'pill') {
          const box = clampPosition(drag.left + dx, drag.bottom - dy, drag.width, drag.height);
          const rootWidth = root !== null ? root.offsetWidth : 316;
          applyPosition({ left: box.left - rootWidth + drag.width, bottom: box.bottom });
          return;
        }
        if (editorOpen) draggedWhileEditing.current = true;
        preExpandPosition.current = null;
        const width = root !== null ? root.offsetWidth : 316;
        const height = root !== null ? root.offsetHeight : 320;
        applyPosition(clampPosition(drag.left + dx, drag.bottom - dy, width, height));
      }

      /** Move the visible surface by one clamped step; used by keyboard arrow keys. */
      function moveBy(dx, dy) {
        const root = rootRef.current;
        if (root === null) return;
        const pillNode = pill.current;
        let next;
        if (pillNode !== null) {
          const rect = pillNode.getBoundingClientRect();
          const box = clampPosition(
            rect.left + dx,
            window.innerHeight - rect.bottom - dy,
            rect.width,
            rect.height,
          );
          const rootWidth = root.offsetWidth;
          next = { left: box.left - rootWidth + rect.width, bottom: box.bottom };
        } else {
          const rect = root.getBoundingClientRect();
          const current = positionRef.current;
          const left = current === null ? rect.left : current.left;
          const bottom = current === null ? window.innerHeight - rect.bottom : current.bottom;
          next = clampPosition(left + dx, bottom - dy, root.offsetWidth, root.offsetHeight);
          preExpandPosition.current = null;
          if (editorOpen) draggedWhileEditing.current = true;
        }
        applyPosition(next);
        if (!writeStorage(POS_KEY, next)) flashNotice(t('storage.failed'), 'error');
      }

      /** Arrow keys on the focused grip or pill move it 16px (48px with Shift). */
      function onNudgeKeyDown(event) {
        const step = event.shiftKey ? 48 : 16;
        let dx = 0;
        let dy = 0;
        if (event.key === 'ArrowLeft') dx = -step;
        else if (event.key === 'ArrowRight') dx = step;
        else if (event.key === 'ArrowUp') dy = -step;
        else if (event.key === 'ArrowDown') dy = step;
        else return;
        event.preventDefault();
        event.stopPropagation();
        moveBy(dx, dy);
      }

      /** Expand after a plain click; the click that trails a drag must not toggle. */
      function onPillClick(event) {
        /* Keyboard and assistive clicks report detail 0 and must not be swallowed. */
        if (event.detail !== 0 && Date.now() - pillDragEndAt.current < 250) return;
        toggleCollapsed();
      }

      /** Drop the drag state and its cursor affordance. */
      function clearDrag() {
        dragRef.current = null;
        if (rootRef.current !== null) delete rootRef.current.dataset.dragging;
      }

      /** Finish a drag; only a pointer-up after movement persists the placement. */
      function finishDrag(event, persist) {
        const drag = dragRef.current;
        if (drag === null || event.pointerId !== drag.pointerId) return;
        clearDrag();
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
        if (drag.mode === 'pill' && drag.moved) pillDragEndAt.current = Date.now();
        if (persist && drag.moved && positionRef.current !== null) {
          if (!writeStorage(POS_KEY, positionRef.current)) flashNotice(t('storage.failed'), 'error');
        }
      }

      /** A lost capture abandons the drag without persisting anything. */
      function onLostPointerCapture() {
        if (dragRef.current !== null) clearDrag();
      }

      /** Undo the transient editor-open shift unless the user dragged meanwhile. */
      function restoreAfterEditor() {
        const base = preOpenPosition.current;
        const shifted = editorShifted.current;
        const dragged = draggedWhileEditing.current;
        preOpenPosition.current = null;
        editorShifted.current = false;
        draggedWhileEditing.current = false;
        if (!shifted || dragged) return;
        positionRef.current = base;
        setPosition(base);
      }

      /** Open the input box for a new note (draft) or for editing an existing card. */
      function openEditor(note, trigger) {
        if (editorOpen) {
          flashNotice(t('editor.busy'), 'error');
          const node = textarea.current;
          if (node !== null) node.focus();
          return;
        }
        returnFocus.current = trigger !== undefined ? trigger : null;
        clearConfirm();
        preOpenPosition.current = positionRef.current;
        editorShifted.current = false;
        draggedWhileEditing.current = false;
        const editing = note !== undefined && note !== null;
        setEditingId(editing ? note.id : null);
        seed.current = editing ? note.text : draft;
        setText(editing ? note.text : draft);
        setEditorOpen(true);
      }

      /** Close and record the current edit for the next open (new-note mode). */
      function closeEditor() {
        const kept = text.trim() === '' ? '' : text;
        if (!persistDraft(kept)) flashNotice(t('storage.failed'), 'error');
        restoreAfterEditor();
        setEditingId(null);
        setEditorOpen(false);
      }

      /** Close without recording this edit; an earlier Close draft survives. */
      function cancelEditor() {
        restoreAfterEditor();
        setEditingId(null);
        setText(seed.current);
        setEditorOpen(false);
      }

      /** Store the current text: update the edited card, or add a new one. */
      function saveNote() {
        if (text.trim() === '') return;
        const editing = editingId !== null;
        const stored = loadNotes();
        const base = stored.length > 0 ? stored : notes;
        if (editing && !base.some((note) => note.id === editingId)) {
          flashNotice(t('note.editGone'), 'error');
          return;
        }
        const next = editing
          ? base.map((note) => (note.id === editingId ? { ...note, text } : note))
          : [{ id: makeId(), text, createdAt: Date.now() }, ...base];
        if (!writeStorage(NOTES_KEY, next)) {
          flashNotice(t('storage.failed'), 'error');
          return;
        }
        setNotes(next);
        if (confirmTimer.current !== null) {
          clearTimeout(confirmTimer.current);
          confirmTimer.current = null;
        }
        setConfirmingId(null);
        if (!editing) {
          if (!persistDraft('')) flashNotice(t('storage.failed'), 'error');
          if (list.current !== null) list.current.scrollTop = 0;
        }
        setEditingId(null);
        seed.current = '';
        setText('');
        restoreAfterEditor();
        setEditorOpen(false);
      }

      /** Remove one card after its confirmation click, only once storage accepts it. */
      function deleteNote(id) {
        if (id === editingId) cancelEditor();
        const next = notes.filter((note) => note.id !== id);
        if (!writeStorage(NOTES_KEY, next)) {
          flashNotice(t('storage.failed'), 'error');
          clearConfirm();
          return;
        }
        setNotes(next);
        clearConfirm();
      }

      /** A first click arms the confirmation; the second one deletes. */
      function requestDelete(id) {
        if (confirmingId === id) {
          deleteNote(id);
          return;
        }
        setConfirmingId(id);
        if (confirmTimer.current !== null) clearTimeout(confirmTimer.current);
        confirmTimer.current = setTimeout(() => {
          confirmTimer.current = null;
          setConfirmingId(null);
        }, 3000);
      }

      /**
       * Put the note into the mounted composer.
       *
       * An empty composer is filled and a plain draft receives the note as
       * new paragraphs. A draft with reference chips, a quote, or a command
       * claim is edited through a collapsed caret (captureInsertion +
       * insertText) so those structures survive; a selection, a leading
       * command, or a frozen editor reports why nothing changed.
       */
      function fillNote(note) {
        const actions = bridge.currentActions();
        if (actions === null) return;
        const input = bridge.readInput();
        const draft = input !== null && typeof input.draft === 'string' ? input.draft : '';
        const structured = input !== null && (
          (Array.isArray(input.occurrences) && input.occurrences.length > 0)
          || (input.claim !== undefined && input.claim !== null)
          || /(^|\n)>[ \t]?/.test(draft)
        );
        if (structured) {
          if (typeof actions.captureInsertion !== 'function' || typeof actions.insertText !== 'function') {
            flashNotice(t('note.fillBlocked'), 'error');
            return;
          }
          const span = actions.captureInsertion();
          const caret = span !== null && span !== undefined
            && typeof span.start === 'number' && typeof span.end === 'number';
          const claimAtStart = input.claim !== undefined && input.claim !== null && caret && span.start === 0;
          if (!caret || span.start !== span.end || claimAtStart) {
            flashNotice(t('note.fillCursor'), 'error');
            return;
          }
          const prefix = span.start > 0 ? ' ' : '';
          if (actions.insertText(prefix + note.text, span) !== true) {
            flashNotice(t('note.fillBlocked'), 'error');
            return;
          }
          flashNotice(t('note.filled'));
          return;
        }
        if (typeof actions.setDraft !== 'function') return;
        const next = draft.trim() === ''
          ? note.text
          : draft.replace(/\s+$/, '') + '\n\n' + note.text;
        actions.setDraft(next);
        flashNotice(t('note.filled'));
      }

      /** Collapse or expand the panel; an open editor must be finished first. */
      function toggleCollapsed() {
        if (editorOpen) {
          flashNotice(t('editor.busy'), 'error');
          return;
        }
        const next = !collapsed;
        if (next) {
          /* A plain collapse returns to the spot from before the expand clamp. */
          const saved = preExpandPosition.current;
          preExpandPosition.current = null;
          if (saved !== null) applyPosition(saved.value);
          /* Keep storage and the displayed pill spot from drifting apart. */
          if (!writeStorage(POS_KEY, positionRef.current)) flashNotice(t('storage.failed'), 'error');
        } else {
          preExpandPosition.current = { value: positionRef.current };
        }
        focusAfterToggle.current = next ? 'pill' : 'add';
        setCollapsed(next);
        writeStorage(UI_KEY, { collapsed: next });
      }

      /** Save on Ctrl/Cmd+Enter; Escape records a new draft or cancels an edit. */
      function onEditorKeyDown(event) {
        if (event.keyCode === 229) return;
        if (event.nativeEvent !== undefined && event.nativeEvent.isComposing) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          if (editingId !== null) cancelEditor();
          else closeEditor();
        } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          saveNote();
        }
      }

      const editorTitle = editingId !== null ? t('editor.editTitle') : t('editor.title');
      const editor = editorOpen
        ? h(
          'div',
          {
            className: 'dsh-note-editor',
            role: 'dialog',
            'aria-label': editorTitle,
            onKeyDown: onEditorKeyDown,
          },
          h(
            'div',
            { className: 'dsh-note-editor-head' },
            h('span', { className: 'dsh-note-editor-title' }, editorTitle),
          ),
          h('div', { className: 'dsh-note-editor-hint' }, editingId !== null ? t('editor.editHint') : t('editor.hint')),
          h('textarea', {
            ref: textarea,
            className: 'dsh-note-textarea',
            rows: 4,
            value: text,
            'aria-label': t('editor.label'),
            placeholder: t('editor.placeholder'),
            spellCheck: false,
            onChange: (event) => setText(event.target.value),
          }),
          h(
            'div',
            { className: 'dsh-note-editor-foot' },
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-note-button',
                title: t('editor.cancelHint'),
                onClick: cancelEditor,
              },
              t('editor.cancel'),
            ),
            editingId === null
              ? h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-note-button',
                  title: t('editor.close'),
                  onClick: closeEditor,
                },
                t('editor.closeLabel'),
              )
              : null,
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-note-button dsh-note-button-primary',
                title: editingId !== null ? t('editor.editSaveHint') : t('editor.saveHint'),
                disabled: text.trim() === '',
                onClick: saveNote,
              },
              t('editor.save'),
            ),
          ),
        )
        : null;

      const count = notes.length > 0
        ? h('span', { className: 'dsh-note-count' }, String(notes.length))
        : null;

      const panel = collapsed
        ? h(
          'button',
          {
            type: 'button',
            className: 'dsh-note-pill',
            ref: pill,
            title: t('panel.dragExpand'),
            'aria-label': t('panel.expand'),
            'aria-keyshortcuts': 'ArrowLeft ArrowRight ArrowUp ArrowDown',
            onClick: onPillClick,
            onPointerDown: onPillPointerDown,
            onPointerMove: onDragPointerMove,
            onPointerUp: (event) => finishDrag(event, true),
            onPointerCancel: (event) => finishDrag(event, false),
            onLostPointerCapture: onLostPointerCapture,
            onKeyDown: onNudgeKeyDown,
          },
          noteIcon(),
          h('span', null, t('panel.title')),
          count,
        )
        : h(
          'section',
          { className: 'dsh-note-panel', 'aria-label': t('panel.title') },
          h(
            'header',
            {
              className: 'dsh-note-head',
              title: t('panel.drag'),
              onPointerDown: onHeaderPointerDown,
              onPointerMove: onDragPointerMove,
              onPointerUp: (event) => finishDrag(event, true),
              onPointerCancel: (event) => finishDrag(event, false),
              onLostPointerCapture: onLostPointerCapture,
            },
            h(
              'span',
              { className: 'dsh-note-title' },
              h(
                'span',
                {
                  className: 'dsh-note-grip',
                  role: 'button',
                  tabIndex: 0,
                  title: t('panel.drag'),
                  'aria-label': t('panel.drag'),
                  'aria-keyshortcuts': 'ArrowLeft ArrowRight ArrowUp ArrowDown',
                  onKeyDown: onNudgeKeyDown,
                },
                dragIcon(),
              ),
              h('span', null, t('panel.title')),
              count,
            ),
            h(
              'div',
              { className: 'dsh-note-head-actions' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-note-icon dsh-note-add',
                  ref: addButton,
                  title: t('panel.add'),
                  'aria-label': t('panel.add'),
                  onClick: () => openEditor(),
                },
                plusIcon(),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-note-icon',
                  title: t('panel.collapse'),
                  'aria-label': t('panel.collapse'),
                  onClick: toggleCollapsed,
                },
                chevronIcon(),
              ),
            ),
          ),
          notice === null
            ? null
            : h(
              'div',
              {
                className: 'dsh-note-notice' + (notice.tone === 'error' ? ' dsh-note-notice-error' : ''),
                role: notice.tone === 'error' ? 'alert' : 'status',
              },
              notice.text,
            ),
          h(
            'div',
            { className: 'dsh-note-list', ref: list },
            notes.length === 0
              ? h(
                'div',
                { className: 'dsh-note-empty' },
                h('div', null, t('panel.empty')),
                h('div', { className: 'dsh-note-empty-hint' }, t('panel.emptyHint')),
              )
              : notes.map((note) => {
                const confirming = confirmingId === note.id;
                return h(
                  'article',
                  {
                    key: note.id,
                    className: 'dsh-note-card',
                    'data-editing': editingId === note.id ? 'true' : undefined,
                    'aria-current': editingId === note.id ? 'true' : undefined,
                  },
                  h('p', { className: 'dsh-note-text' }, note.text),
                  h(
                    'div',
                    { className: 'dsh-note-card-actions' },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-note-chip dsh-note-chip-danger'
                          + (confirming ? ' dsh-note-chip-confirming' : ''),
                        'aria-label': confirming ? t('note.deleteConfirm') : t('note.delete'),
                        disabled: editingId === note.id,
                        onClick: () => requestDelete(note.id),
                      },
                      confirming ? t('note.deleteConfirm') : t('note.delete'),
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-note-chip',
                        title: t('note.edit'),
                        'aria-label': t('note.edit'),
                        onClick: (event) => openEditor(note, event.currentTarget),
                      },
                      t('note.edit'),
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'dsh-note-chip',
                        'aria-disabled': canFill ? undefined : 'true',
                        title: canFill ? undefined : t('note.fillUnavailable'),
                        'aria-label': canFill ? t('note.fill') : t('note.fillUnavailable'),
                        onClick: () => {
                          if (!canFill) {
                            flashNotice(t('note.fillUnavailable'), 'error');
                            return;
                          }
                          fillNote(note);
                        },
                      },
                      t('note.fill'),
                    ),
                  ),
                );
              }),
          ),
        );

      if (activePanelId !== null && activePanelId !== undefined) return null;

      const rootStyle = position === null
        ? { right: '20px', bottom: '168px' }
        : { left: position.left + 'px', right: 'auto', bottom: position.bottom + 'px' };

      return h(
        'div',
        {
          className: 'dsh-note-root',
          ref: rootRef,
          style: rootStyle,
          'data-editing': editorOpen ? 'true' : 'false',
        },
        h('style', null, CSS),
        editor,
        panel,
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const bridge = createComposerBridge();
        ctx.effect(
          () => ctx.locale.register(NS, { en: EN, zh: ZH }),
          'dsh-floating-note: dictionaries',
        );
        ctx.slots.inject('shell.overlay', () => ctx.slots.register(
          { name: 'shell.overlay', id: 'dsh-note-panel', order: 30, locale: NS },
          (props) => h(NotesPanelSeat, {
            t: props.t,
            bridge,
            usePanelInfo: props.usePanelInfo,
            useDocumentPortal: props.useDocumentPortal,
          }),
        ));
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register(
          { name: 'conversation.composer.dock', id: 'dsh-note-composer-bridge', order: 40 },
          (props) => h(NoteComposerBridge, {
            useInput: props.useInput,
            inputActions: props.inputActions,
            bridge,
          }),
        ));
      },
    };
  },
});
