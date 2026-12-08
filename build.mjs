import * as esbuild from 'esbuild';
import fs from 'fs';
await esbuild.build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2019'],
  outfile: 'public/game.js',
  logLevel: 'info'
});
const tpl = 'src/index.template.html';
if (fs.existsSync(tpl)) {
  const v = Date.now().toString(36);
  fs.writeFileSync('public/index.html', fs.readFileSync(tpl, 'utf8').replace('__V__', v));
  console.log('index.html stamped', v);
}
