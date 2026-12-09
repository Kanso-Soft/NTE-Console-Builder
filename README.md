# NTE Console Builder

A desktop utility that searches for module layouts on a configurable grid. Mark the cells you can use, select modules and constraints, and inspect the layouts returned by the Rust solver.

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
