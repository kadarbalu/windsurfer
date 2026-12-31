import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The game is hosted as one self-contained page, so everything is inlined.
export default defineConfig({ plugins: [viteSingleFile()], assetsInclude: ['**/*.glb'] });
