# NTE Console Builder

Draw the cells you can use and enter the modules you have. NTE Console Builder searches for valid placements, then lets you filter the results and see the exact module count in each layout. Copy the layout you want as a PNG for reference while placing modules in the game.

![NTE Console Builder Solution Inspector showing a 5×4 board filled by seven modules](docs/screenshots/overview.png)

*English v0.1.2 frontend preview with a sample layout.*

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
