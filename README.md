# dsh-floating-note

A floating notes panel for the DeepSeek Harness chat interface. Jot reusable
text (prompts, snippets, checklists), then drop a note into the composer when
you need it.

npm package: `@belowthetree/dsh-floating-note` · Repository:
<https://github.com/belowthetree/dsh-note> · License: MIT

## Where it appears

The panel starts at the bottom-right of the chat view, above the message
composer. Drag the panel header (the dotted grip) to move it anywhere on
screen, or focus the grip and use the arrow keys (Shift for a larger step);
the position is remembered for this browser profile. It is hidden while
Settings, the Plugin Manager, or another central panel replaces the
conversation, and it stays available while you switch conversations or use a
brand-new session.

## Use it

- **+** opens the floating input box. Type the note.
- **保存 / Save** turns the text into a note card and closes the box.
- **关闭 / Close** records the current edit as a draft and closes the box;
  opening the box again restores that draft.
- **取消 / Cancel** discards the current edit without recording it.
- **填写 / Fill** puts the note into the current conversation's composer. An
  empty composer is filled; a plain draft receives the note appended after a
  blank line. When the draft contains a reference chip, a quote, or a command
  claim, the note is inserted at the cursor so those structures survive. If
  the cursor is not a single insertion point, or a command sits at the very
  start, Fill explains instead of editing. While no conversation composer is
  mounted, or while the composer is submitting, the button is marked
  unavailable and activating it explains why.
- **编辑 / Edit** opens the floating input box with the note's text. Save
  updates the card in place; Cancel discards the change. An edit has no
  Close-and-keep-draft step, so Escape cancels it.
- **删除 / Delete** arms a confirmation on the first click and removes the card
  on the second; the confirmation expires after three seconds.

The header's chevron collapses the panel into a small pill (the note count
stays visible); clicking the pill expands it again. The chevron is blocked
while the input box is open — save, close, or cancel the edit first. The header
is also the drag handle, and the grip is keyboard-focusable (arrow keys move by
16 px, Shift by 48 px): the panel is kept inside the viewport, and a drag or
arrow-key move stores the position in `dsh-note.position.v1`. Opening the
editor temporarily nudges the panel down when it sits near the top edge, then
restores the position when the editor closes unless you moved the panel
meanwhile. Ctrl/Cmd+Enter saves. Escape records a new-note draft; in edit mode
it cancels the edit. Both shortcuts ignore an active IME composition.

The editor hint — “关闭会保留草稿，取消不记录。” / “Close keeps this draft;
Cancel discards the edit.” — is the in-place reminder of the two policies when
adding a note; in edit mode it changes to “保存会更新这条笔记，取消不保存修改。”
/ “Save updates this note; Cancel discards the change.”

## Storage and privacy

Notes, the unsent draft, the dragged placement, and the collapsed state are
stored in this browser profile's local storage under `dsh-note.notes.v1`,
`dsh-note.draft.v1`, `dsh-note.position.v1`, and `dsh-note.ui.v1`. The keys keep
the original `dsh-note` prefix so upgrading from the pre-rename package
preserves existing notes. If local
storage refuses a note or draft write (private mode, quota, or a blocked
origin), the panel shows a warning instead of implying the change was saved;
a failed note write keeps the editor open so the text is not lost. The Host
half stores nothing, and the agent/model cannot read the notes. Clearing site
data for the Harness page removes them; they are not synchronized across
devices.

## Package layout

| File | Role |
|---|---|
| `package.json` | Bundle manifest: `dsh.bundle.patch` plus the `dsh.client` web half. |
| `cordis.patch.yml` | Inserts the `dsh-floating-note` loader row. |
| `index.js` | Host half; intentionally empty because the feature is browser-local. |
| `client.js` | The panel, editor, note cards, composer hand-off, and dictionaries. |
| `locale/en.json`, `locale/zh.json` | Plugin Manager title, description, and detail document. |
| `docs/` | Single feature image for the bundle detail page. |
| `icon.svg` | Bundle and plugin-row icon. |
| `LICENSE` | MIT license. |

## Install

Clone this repository and add its directory to DSH:

```sh
git clone https://github.com/belowthetree/dsh-note.git
```

In **Plugins**, choose **Add plugin** and pick the cloned `dsh-note` directory
(the package is `@belowthetree/dsh-floating-note`), or install the package
directory with the Plugin Manager. The bundle inserts one loader row and
enables it; no restart is needed after installation in a running profile. The
package is not published to npm.

After changing `client.js` in a linked local installation, recompose the row
(for example by toggling it with the Plugin Manager) or reload the page; the
bundle's `engines.dsh` range must include the running Harness version.

## Uninstall

Disable or remove the bundle in **Plugins**. The panel disappears; stored
notes remain in local storage until that site data is cleared.
