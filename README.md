# NTE Console Builder

NTE Console Builder works out which Neverness to Everness modules fit the console you have unlocked. Draw the usable cells, enter how many copies of each shape you own and exclude pieces you want to keep free. The solver searches placements on that exact board and reports when it hits the configured result limit or times out.

The gallery lets you compare layouts side by side, then open one at full size to see exactly which modules it needs. Save the board and inventory as a preset for later. When you settle on a layout, copy its board as a PNG and use the image as a placement reference in the game.

![NTE Console Builder Solution Inspector showing a 5×4 board filled by seven modules](docs/screenshots/overview.png)

## Install on Windows

Download the x64 installer from [GitHub Releases](https://github.com/Kanso-Soft/NTE-Console-Builder/releases). Setup includes the Microsoft online bootstrapper for WebView2 if the runtime is missing.

## Build from source

On Windows with Rust, MSVC Build Tools, Node.js, and WebView2 installed:

```powershell
npm ci
npm run tauri dev
npm run tauri build
```

The project is an independent fan utility. The MIT license applies to the original application code. Game names and material remain the property of their respective owners.
