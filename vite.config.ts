import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The game is hosted as one self-contained page, so everything is inlined.
export default defineConfig({
  plugins: [viteSingleFile()],
  // Some tests sail for an hour or more, which takes a busy computer longer than the usual 5 seconds.
  test: { testTimeout: 30_000 },
});
