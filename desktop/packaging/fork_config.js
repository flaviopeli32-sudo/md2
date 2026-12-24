const { createCommonConfig } = require('./builder_config');

module.exports = {
    ...createCommonConfig(),
    appId: 'it.rsbim.md2',
    productName: 'MD2 RSBIM',
    extraResources: [],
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
