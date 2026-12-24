const { createCommonConfig } = require('./builder_config');

module.exports = {
    ...createCommonConfig(),
    appId: 'it.rsbim.md2',
    productName: 'MD2 RSBIM',
    extraResources: [],
    // Stage both sibling projects under the application root before packaging.
    files: [
        '!**/*.map',
        '!node_modules/node-pty/prebuilds/darwin-*/**',
        '!node_modules/node-pty/prebuilds/win32-arm64/**',
        { from: '.', to: '.', filter: ['package.json', 'shared/**/*.mjs'] },
        {
            from: '.', to: 'desktop', filter: [
                'main.js', 'src/**/*.js', 'src/**/*.mjs', 'build/md2.ico', 'renderer/**/*', '!**/*.test.mjs', '!**/*.map',
            ],
        },
    ],
    win: {
        artifactName: 'MD2-RSBIM-Setup-x64.exe',
        executableName: 'md2-rsbim',
        icon: 'build/md2.ico',
        target: [{ arch: ['x64'], target: 'nsis' }],
    },
    nsis: {
        artifactName: 'MD2-RSBIM-Setup-x64.exe',
        installerIcon: 'build/md2.ico',
        uninstallerIcon: 'build/md2.ico',
    },
};
