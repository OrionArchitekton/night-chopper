import fs from 'node:fs';
const modules=['math','geometry','models','world','renderer','compatibility','app'];
let code=modules.map(name=>fs.readFileSync(`src/${name}.js`,'utf8').replace(/^import .*?;\s*$/gm,'').replace(/\bexport (?=(?:const|let|class|function)\b)/g,'')).join('\n\n');
let html=fs.readFileSync('index.html','utf8').replace('<link rel="stylesheet" href="style.css">',`<style>${fs.readFileSync('style.css','utf8')}</style>`).replace('<script type="module" src="src/app.js"></script>',`<script>\n(()=>{'use strict';\n${code}\n})();\n</script>`);
fs.writeFileSync('Night_Chopper_Graphics_Preview.html',html);
console.log('Built self-contained offline preview:',Buffer.byteLength(html),'bytes');
