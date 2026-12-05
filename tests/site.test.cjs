const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const support = fs.readFileSync(path.join(root, 'apoio.html'), 'utf8');
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const pixKey = 'c15b0dc5-808e-4b1b-aa90-6ff25ae1c0d9';

test('páginas têm título, descrição, endereço canônico e navegação', () => {
  for (const [html, url] of [
    [index, 'https://raphaeltw.github.io/mercadinho_do_mes/'],
    [support, 'https://raphaeltw.github.io/mercadinho_do_mes/apoio.html'],
  ]) {
    assert.match(html, /<title>[^<]+<\/title>/);
    assert.match(html, /<meta name="description" content="[^"]+"/);
    assert.ok(html.includes(`<link rel="canonical" href="${url}" />`));
    assert.ok(sitemap.includes(`<loc>${url}</loc>`));
    assert.match(html, /href="apoio\.html"/);
    assert.match(html, /href="\.\/"/);
  }
  const jsonLd = JSON.parse(index.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(jsonLd['@type'], 'WebApplication');
  assert.equal(jsonLd.isAccessibleForFree, true);
  assert.equal(jsonLd.offers.price, '0');
});

test('página de apoio usa a chave e o QR Pix aprovados no projeto de referência', () => {
  assert.ok(support.includes(`<code class="support-pix-key d-block mb-3" id="pixKey">${pixKey}</code>`));
  const svg = fs.readFileSync(path.join(root, 'src', 'img', 'donation-pix.svg'));
  const hash = crypto.createHash('sha256').update(svg).digest('hex');
  assert.equal(hash, '5808eb46034f1b16660b66c7896a440c6483d32f3a54c9a878595a7605ac7a95');
  assert.ok(!/<script|https?:\/\//i.test(svg.toString('utf8').replace('http://www.w3.org/2000/svg', '')));
});

test('a chave Pix só é copiada após clique', async () => {
  const script = fs.readFileSync(path.join(root, 'src', 'js', 'support.js'), 'utf8');
  let click;
  let copied;
  const status = { textContent: '' };
  const document = {
    getElementById(id) {
      if (id === 'copyPixBtn') return { addEventListener(event, handler) { if (event === 'click') click = handler; } };
      if (id === 'pixKey') return { textContent: pixKey };
      if (id === 'copyPixStatus') return status;
      return null;
    },
  };
  const navigator = { clipboard: { async writeText(value) { copied = value; } } };
  vm.runInNewContext(script, { document, navigator, window: { isSecureContext: true } });
  assert.equal(copied, undefined);
  await click();
  assert.equal(copied, pixKey);
  assert.match(status.textContent, /copiada/);
});
