import { readFile, writeFile } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
for (const name of ['index.html', 'admin/index.html']) {
  const url = new URL(name, root);
  const html = await readFile(url,'utf8');
  if (html.includes('name="online-menu-mode"') || html.split('</head>').length !== 2) throw new Error('Unexpected HTML mode/head: ' + name);
  await writeFile(url,html.replace('</head>','<meta name="online-menu-mode" content="production">\n</head>'));
}
