# dsh-floating-note

**English** | [简体中文](README.md)

A floating notes panel for the DeepSeek Harness chat interface. Keep reusable
prompts and snippets beside the composer, then fill one into the current
conversation with a click.

- npm: `@belowthetree/dsh-floating-note`
- Repository: <https://github.com/belowthetree/dsh-note>
- License: MITNC-1.0

## Features

- Draggable floating panel, both expanded and collapsed; its position is
  remembered for this browser profile.
- Add, edit, and delete notes; cards offer Edit, Delete, and Fill.
- Fill puts a note into the current conversation's composer; an empty composer
  is filled, a plain draft is appended, and structured drafts are edited at the
  cursor so chips, quotes, and commands keep working.
- English and Chinese UI; notes stay local and the model cannot read them.

## Install

### From npm

Install into a DSH profile, not into an arbitrary project.

1. Open **Plugins → Add plugin** in DSH.
2. Enter `@belowthetree/dsh-floating-note` and install it.

Or from a terminal, adding it to the desktop profile:

```sh
dsh plugin --profile desktop add @belowthetree/dsh-floating-note
```

Replace `desktop` with your profile name. If the registry copy is not available
yet, use the source install below.

### From source

```sh
git clone https://github.com/belowthetree/dsh-note.git
```

Then choose the cloned `dsh-note` directory in **Plugins → Add plugin**. There
is no build step.

## Usage

| Where | Action |
|---|---|
| Header | Drag the grip to move; focus it and use arrow keys to nudge |
| Header | `+` writes a note; the chevron collapses the panel |
| Collapsed pill | Drag to move; click to expand; focus it and use arrow keys to nudge |
| Editor | Save, Close (keep the draft), or Cancel (discard) |
| Card | Edit updates in place; Delete asks for a second click; Fill targets the composer |

`Ctrl/Cmd+Enter` saves. `Esc` records a new-note draft; in edit mode it cancels.
Arrow keys nudge the panel or pill 16px; hold Shift for 48px.
An edit shows Save and Cancel only — Save updates the existing card in place.
The panel is hidden while Settings or another central panel is open.

## Storage

Notes, the draft, and the panel position live in this browser profile's local
storage under the `dsh-note.*` keys. The Host stores nothing, the model cannot
read the notes, and clearing the page's site data removes them.

## Development

| File | Role |
|---|---|
| `client.js` | Panel, editor, cards, composer bridge, and UI dictionaries |
| `index.js` | Empty Host half; the feature is browser-local |
| `cordis.patch.yml` | Bundle loader row |
| `locale/`, `docs/`, `icon.svg` | Plugin metadata, detail image, and icon |

`client.js` is plain JavaScript, so there is no build step. Check a change with:

```sh
node --check client.js
```

After editing a linked local install, recompose the row in **Plugins** or reload
the page.

## License

[MIT + NO CLAUDE License (MITNC-1.0)](LICENSE)
