/* 打包：把 src 下的片段拼成单文件 public/index.html */
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, 'src');
const OUT = path.join(__dirname, 'public', 'index.html');

const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

const parts = [
  read('head.html'),
  read('style.css'),
  '</style>\n</head>\n<body>\n',
  read('body.html'),
  '\n<script>\n',
  read('qr.js'),
  '\n</script>\n<script>\n',
  read('app-core.js'),
  '\n</script>\n<script>\n',
  read('scene.js'),
  '\n</script>\n<script>\n',
  read('app-ui.js'),
  '\n</script>\n</body>\n</html>\n'
];

const html = parts.join('');
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html, 'utf8');
console.log('已生成 ' + path.relative(__dirname, OUT) + ' · ' + (Buffer.byteLength(html) / 1024).toFixed(1) + ' KB');