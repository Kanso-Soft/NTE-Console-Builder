# NTE Console Builder

Draw the cells you can use, choose your modules and set the constraints. NTE Console Builder searches for valid placements and gives you a set of layouts to inspect. You can change the grid and run another search without rebuilding each candidate by hand.

![NTE Console Builder board designer with geometry and module controls](docs/screenshots/overview.png)

*English frontend preview.*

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
