const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Module, createRequire } = require('node:module');
const file = path.resolve(__dirname, '../web/lib/siteContent.ts');
const req = createRequire(file);
const ts = req('typescript');
const compiled = new Module(file);
compiled.filename = file;
compiled.require = req;
compiled._compile(
  ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText,
  file,
);
const { installSiteContent, emptySiteContent } = compiled.exports;
const fr = req('./i18n/locales/fr.json');
const ar = req('./i18n/locales/ar.json');

test('CMS overrides preserve defaults and never alter admin translations', async () => {
  const instance = req('i18next').createInstance();
  await instance.init({
    lng: 'fr',
    fallbackLng: 'fr',
    resources: { fr: { translation: fr }, ar: { translation: ar } },
  });
  installSiteContent(instance, {
    revision: 1,
    translations: {
      fr: {
        'hero.landingTitle': 'Published hero',
        'legal.privacy.sections.collect.body': 'First\n\nSecond',
        'siteInfo.phone': '+212600000000',
      },
      ar: { 'hero.landingTitle': 'Published Arabic hero' },
    },
  });
  assert.equal(
    instance.t('hero.landingTitle', { ns: 'storefront' }),
    'Published hero',
  );
  assert.equal(
    instance.t('hero.landingTitle', { ns: 'translation' }),
    fr.hero.landingTitle,
  );
  assert.equal(
    instance.t('footer.contactLabel', { ns: 'storefront' }),
    fr.footer.contactLabel,
  );
  assert.equal(
    instance.t('legal.privacy.sections.collect.body', { ns: 'storefront' }),
    'First\n\nSecond',
  );
  assert.equal(
    instance.t('siteInfo.phone', { ns: 'storefront' }),
    '+212600000000',
  );
  await instance.changeLanguage('ar');
  assert.equal(
    instance.t('hero.landingTitle', { ns: 'storefront' }),
    'Published Arabic hero',
  );
  assert.equal(
    instance.t('hero.landingTitle', { ns: 'translation' }),
    ar.hero.landingTitle,
  );
  installSiteContent(instance, emptySiteContent);
  assert.equal(
    instance.t('hero.landingTitle', { ns: 'storefront' }),
    ar.hero.landingTitle,
  );
  assert.equal(instance.exists('siteInfo.phone', { ns: 'storefront' }), false);
});

test('Per-provider resource clones cannot leak edited content between requests', async () => {
  const shared = req('i18next').createInstance();
  await shared.init({
    lng: 'fr',
    resources: {
      fr: { translation: fr, storefront: fr },
      ar: { translation: ar, storefront: ar },
    },
  });
  const first = shared.cloneInstance({ forkResourceStore: true });
  const second = shared.cloneInstance({ forkResourceStore: true });
  installSiteContent(first, {
    revision: 1,
    translations: { fr: { 'hero.landingTitle': 'Only first request' }, ar: {} },
  });
  assert.equal(
    first.t('hero.landingTitle', { ns: 'storefront' }),
    'Only first request',
  );
  assert.equal(
    second.t('hero.landingTitle', { ns: 'storefront' }),
    fr.hero.landingTitle,
  );
  assert.equal(
    shared.t('hero.landingTitle', { ns: 'storefront' }),
    fr.hero.landingTitle,
  );
});
