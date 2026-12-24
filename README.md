# MD FileViewer

MD FileViewer is a Markdown reader for Visual Studio Code. It presents the documents of a folder as a tree, displays the outline of the current document, and renders the text with typography designed for sustained reading.

![The viewer with the file tree and the outline](docs/images/viewer.png)

## Features

- **Integrated navigation.** The file tree and the document outline are displayed within the viewer. Another document may be selected without leaving the page.
- **Search.** Text may be found in the current document or in all files of the tree. A search result opens the document at the corresponding passage.
- **Folder selection.** The tree lists the Markdown files of the workspace, or those of any other folder on the computer.
- **Reading typography.** Font, line length, spacing and tables are arranged in the manner of a printed book. The Pretendard and Noto Serif KR typefaces are included.
- **Ten themes.** Five light and five dark themes are provided. Each theme is previewed as the selection moves through the list.
- **Adjustable size.** A slider changes the size of the text and of the diagrams while preserving the reading position.
- **Diagrams.** Mermaid diagrams are rendered in the colours of the selected theme.
- **Magnification.** Any diagram or image may be opened in a full-window view, in which it can be enlarged and moved.
- **Synchronisation.** The preview reflects changes to the source immediately, and both views scroll together.

## Themes

![The ten themes](docs/images/themes.png)

| Light | Dark |
|---|---|
| Clean | Midnight |
| Paper | Nord |
| Newsprint | Dracula |
| Solarized Light | Forest |
| Mint | Terminal |

![The Midnight theme](docs/images/dark.png)

## Usage

1. Open a Markdown file and select the preview button in the editor title bar. Alternatively, select the MD FileViewer icon in the activity bar and choose a file.
2. Select a file in the upper section of the side panel to display it, or a heading in the lower section to move to it.
3. Drag the edge of the panel, or the line between the two sections, to adjust the layout.
4. Use the buttons in the editor title bar to edit the source or to change the theme.

### Keyboard

The following keys apply after a file or a heading has been selected in the side panel.

| Key | Action |
|---|---|
| `Up`, `Down` | Display the previous or the next file or heading |
| `Left`, `Right` | Collapse or expand a folder |
| `Home`, `End` | Move to the first or the last item |

### Search

Select the magnifier button to search the current document, or use the field above the file tree to search all files. Letter case is ignored.

| Key | Action |
|---|---|
| `Ctrl+F` | Search the current document |
| `Ctrl+Shift+F` | Search all files |
| `Enter`, `F3` | Move to the next match |
| `Shift+Enter`, `Shift+F3` | Move to the previous match |
| `Esc` | Close the search |

### Magnified View

Select a diagram or an image to open the magnified view.

![A diagram in the magnified view](docs/images/zoom.png)

| Input | Action |
|---|---|
| Mouse wheel, `+`, `-` | Enlarge or reduce |
| Drag | Move |
| Double-click, `0` | Fit to the window |
| `Esc` | Close |

## Desktop Application

MD FileViewer is also available as a stand-alone application for Windows. It provides the same viewer and does not require Visual Studio Code.

| Download | Description |
|---|---|
| [MD-FileViewer-Setup-1.0.1.exe](https://github.com/frody/md-fileviewer/releases/download/v1.0.1/MD-FileViewer-Setup-1.0.1.exe) | Installer |
| [MD-FileViewer-Portable-1.0.1.exe](https://github.com/frody/md-fileviewer/releases/download/v1.0.1/MD-FileViewer-Portable-1.0.1.exe) | Portable version, which requires no installation |

A 64-bit edition of Windows 10 or later is required. All versions are listed on the [Releases](https://github.com/frody/md-fileviewer/releases) page.

Open a file or a folder from the **File** menu, or drag it onto the window. The theme and the language are selected from the **View** menu. The most recent document is restored when the application is started again.

The application is not digitally signed. Windows may therefore display a warning when it is first started; select **More info** and then **Run anyway** to continue.

## Settings

| Setting | Default | Description |
|---|---|---|
| `mdFileViewer.theme` | `clean` | The preview theme. The value `auto` follows the colour theme of Visual Studio Code. |
| `mdFileViewer.language` | `auto` | The language of messages and view titles. |
| `mdFileViewer.fontSize` | `15` | The font size in pixels. |
| `mdFileViewer.contentWidth` | `720` | The maximum width of the text in pixels. |
| `mdFileViewer.scrollSync` | `true` | Whether the editor and the preview scroll together. |
| `mdFileViewer.exclude` | `**/{node_modules,.git,vendor}/**` | The files omitted from the tree. |

## Languages

The interface is available in Chinese (Simplified), English, French, Japanese, Korean, Portuguese (Brazil), Russian and Spanish. The names of commands and settings follow the display language of Visual Studio Code.

## Development

```sh
npm install
npm run build
npm test
npm run package
```

Press `F5` in Visual Studio Code to start the extension in a development window. The integration test requires an installed copy of Visual Studio Code; its location may be specified in the `VSCODE_EXE` environment variable.

The desktop application is located in the `desktop` folder. The following commands create the Windows executables in `desktop/release`, after the dependencies of the main project have been installed.

```sh
cd desktop
npm install
npm run dist
```

## Licence

This project is distributed under the [MIT License](LICENSE). The licences of the included components are listed in [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).
