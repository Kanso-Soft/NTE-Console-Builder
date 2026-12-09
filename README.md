# NTE Console Builder

NTE Console Builder searches for valid Neverness to Everness module arrangements on a custom grid. Mark unlocked cells on your board, enter how many copies of each module shape you own, and lock cells you want left open. The Rust branch-and-bound solver searches placements on that exact mask and tells you cleanly if a run hits its result cap or timeout.

Compare matching configurations side by side in the gallery, inspect individual module IDs, and save boards with inventories as presets. Once you pick a layout, copy the board as a PNG reference for in-game placement.

![NTE Console Builder Solution Inspector showing a 5×4 board filled by seven modules](docs/screenshots/overview.png)

[Download NTE Console Builder for Windows](https://github.com/Kanso-Soft/NTE-Console-Builder/releases/latest). Setup includes the Microsoft online bootstrapper when WebView2 is not yet installed.

## Build from source

With Rust, MSVC Build Tools, Node.js, and WebView2 installed on Windows:

```powershell
npm ci
npm run tauri dev
npm run tauri build
```

## License

This is an independent fan utility. Original application code is licensed under the [MIT License](LICENSE). Game names and materials remain the property of their respective owners.
