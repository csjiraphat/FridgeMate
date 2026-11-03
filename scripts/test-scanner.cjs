const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
const stage = root;
const ts = require(root + '/frontend/node_modules/typescript');
const changed = [];
const overlay = file => file;
function typecheck(area) {
  const compiler = require(`${root}/${area}/node_modules/typescript`);
  const configPath = `${root}/${area}/tsconfig.json`;
  const config = compiler.readConfigFile(configPath, file => compiler.sys.readFile(overlay(file)));
  const parsed = compiler.parseJsonConfigFileContent(config.config, compiler.sys, `${root}/${area}`);
  const options = { ...parsed.options, noEmit: true, incremental: false };
  const host = compiler.createCompilerHost(options);
  const original = { readFile: host.readFile, fileExists: host.fileExists, directoryExists: host.directoryExists };
  host.readFile = file => original.readFile(overlay(file));
  host.fileExists = file => original.fileExists(overlay(file));
  host.directoryExists = file => original.directoryExists(overlay(file));
  const newFiles = changed.filter(file => file.includes(`${path.sep}${area}${path.sep}`) && /\.tsx?$/.test(file)).map(file => path.join(root, path.relative(stage, file)));
  const program = compiler.createProgram([...new Set([...parsed.fileNames, ...newFiles])], options, host);
  const diagnostics = compiler.getPreEmitDiagnostics(program);
  if (diagnostics.length) {
    console.log(compiler.formatDiagnosticsWithColorAndContext(diagnostics, { getCurrentDirectory: () => root, getCanonicalFileName: f => f, getNewLine: () => '\n' }));
    throw new Error(`${area}: ${diagnostics.length} type errors`);
  }
  console.log(`PASS ${area} TypeScript`);
}
function load(relative, mocks = {}, globals = {}) {
  const source = fs.readFileSync(overlay(path.join(stage, relative)), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const result = { exports: {} };
  const requireOriginal = createRequire(path.join(root, relative));
  const requireMock = name => {
    if (name in mocks) return mocks[name];
    if (name.startsWith('@/utils/')) return load(`frontend/src/utils/${name.slice('@/utils/'.length)}.ts`, mocks);
    if (name === '@/constants/Scanner') return load('frontend/src/constants/Scanner.ts', mocks, globals);
    if (name === '@/components/common/LoginRequiredNotice') return load('frontend/src/components/common/LoginRequiredNotice.tsx', mocks, globals);
    if (name.startsWith('.') && name.endsWith('.json')) {
      return JSON.parse(fs.readFileSync(overlay(path.resolve(root, path.dirname(relative), name)), 'utf8'));
    }
    return requireOriginal(name);
  };
  vm.runInNewContext(code, { module: result, exports: result.exports, require: requireMock, console, Date, Uint8ClampedArray, Map, Number, Error, ...globals }, { filename: relative });
  return result.exports;
}
function harness(overrides = {}) {
  const slots = [];
  let cursor = 0;
  let cleanup;
  const calls = { local: [], off: [], ai: [], saved: [], routes: [], picker: 0, images: 0 };
  let currentUser = overrides.user === undefined ? { id: 'member-test', role: 'user' } : overrides.user;
  const product = { name: 'นมทดสอบ', category: 'Dairy', quantity: 1, unit: 'กล่อง', expiryDate: '2026-11-12' };
  const mocks = {
    react: {
      useState(initial) {
        const index = cursor++;
        if (!(index in slots)) slots[index] = initial;
        return [slots[index], value => { slots[index] = value; }];
      },
      useRef(initial) {
        const index = cursor++;
        if (!(index in slots)) slots[index] = { current: initial };
        return slots[index];
      },
      useEffect(effect) { const index = cursor++; if (!(index in slots)) { slots[index] = true; cleanup = effect(); } },
    },
    'expo-router': { useRouter: () => ({ push: route => calls.routes.push(route) }) },
    'expo-image-picker': { launchImageLibraryAsync: async () => { calls.picker++; return overrides.picker ? overrides.picker() : { canceled: false, assets: [{ uri: 'file://test.png' }] }; } },
    '@/services/api': { api: {
      scanImageForQR: async (...args) => { calls.images++; return overrides.decode ? overrides.decode(...args) : 'qr-milk-123'; },
      lookupBarcodeWithGemini: async code => { calls.ai.push(code); return overrides.ai?.(code) ?? product; },
    } },
    '@/services/barcodeService': { fetchProductFromOpenFoodFacts: async code => { calls.off.push(code); return overrides.off?.(code) ?? product; } },
    '@/services/localBarcodeCatalog': load('frontend/src/services/localBarcodeCatalog.ts'),
    '@/store/FridgeStore': { useFridge: () => ({
      user: currentUser,
      qrLookup: async code => { calls.local.push(code); return overrides.local ? overrides.local(code) : product; },
      addIngredient: async item => { calls.saved.push(item); },
    }) },
  };
  const { useIngredientScanner } = load('frontend/src/hooks/useIngredientScanner.ts', mocks);
  return { calls, product, render() { cursor = 0; return useIngredientScanner(); }, setUser(user) { currentUser = user; }, unmount() { cleanup?.(); } };
}
async function verifyHook() {
  const gallery = harness();
  await gallery.render().handleChooseImage();
  assert.equal(gallery.render().scannedResult.name, gallery.product.name);
  assert.equal(gallery.render().isScanning, false);
  assert.equal(gallery.render().isLoading, false);
  assert.deepEqual(gallery.calls.local, ['qr-milk-123']);
  console.log('PASS gallery decode reaches product lookup and editor');

  let release;
  const duplicate = harness({ local: () => new Promise(resolve => { release = resolve; }) });
  const handlers = duplicate.render();
  const first = handlers.handleBarcodeScanned({ type: 'ean13', data: '8851234567890' });
  await Promise.resolve();
  await handlers.handleBarcodeScanned({ type: 'ean13', data: '8851234567890' });
  await handlers.handleChooseImage();
  assert.equal(duplicate.calls.local.length, 1);
  release(duplicate.product);
  await first;
  duplicate.render().handleCancelScan();
  const next = duplicate.render().handleBarcodeScanned({ type: 'qr', data: 'qr-cheese-789' });
  await Promise.resolve();
  release(duplicate.product);
  await next;
  assert.equal(duplicate.calls.local.length, 2);
  console.log('PASS duplicate scan lock and immediate rescan');

  const cancel = harness({ picker: async () => ({ canceled: true }) });
  await cancel.render().handleChooseImage();
  assert.equal(cancel.render().isScanning, true);
  await cancel.render().handleBarcodeScanned({ type: 'qr', data: 'qr-milk-123' });
  assert.ok(cancel.render().scannedResult);
  console.log('PASS gallery cancellation preserves scanner and releases lock');

  const failure = harness({ decode: async () => { throw new Error('อ่านภาพไม่สำเร็จ'); } });
  await failure.render().handleChooseImage();
  assert.equal(failure.render().isManualMode, true);
  assert.equal(failure.render().errorMsg, 'อ่านภาพไม่สำเร็จ');
  assert.equal(failure.render().isLoading, false);
  console.log('PASS image failure opens manual entry');

  const unknown = harness({ local: async () => { throw new Error('missing'); }, off: async () => { throw new Error('missing'); }, ai: async () => { throw new Error('missing'); } });
  await unknown.render().handleBarcodeScanned({ type: 'qr', data: 'https://example.test/?a=1&b=2' });
  assert.equal(unknown.render().isManualMode, true);
  assert.equal(unknown.calls.off.length, 0);
  assert.equal(unknown.calls.ai.length, 0);
  assert.equal(unknown.render().scannedResult.barcode, 'https://example.test/?a=1&b=2');
  unknown.render().setEditName('  ผัก  ');
  unknown.render().setEditQty('-2');
  await unknown.render().handleSaveScannedItem();
  assert.equal(unknown.calls.saved.length, 0);
  unknown.render().setEditQty('2.5');
  unknown.render().setEditExpiryDate('2026-02-30');
  await unknown.render().handleSaveScannedItem();
  assert.equal(unknown.calls.saved.length, 0);
  unknown.render().setEditExpiryDate('2026-11-12');
  await unknown.render().handleSaveScannedItem();
  assert.equal(unknown.calls.saved[0].name, 'ผัก');
  assert.equal(unknown.calls.saved[0].quantity, 2.5);
  assert.deepEqual(unknown.calls.routes, ['/(tabs)']);
  console.log('PASS unknown QR fallback, invalid data rejection, and saving');

  const manual = harness({ local: async () => { throw new Error('missing'); } });
  manual.render().handleManualEntry();
  await manual.render().handleBarcodeScanned({ type: 'manual_barcode', data: ' 8851234567890 ' });
  assert.deepEqual(manual.calls.off, ['8851234567890']);
  assert.equal(manual.render().isManualMode, false);
  console.log('PASS manual barcode lookup works without camera permission');
}
function verifyDecoder() {
  const zxing = require(`${root}/backend/node_modules/@zxing/library`);
  const { decodeBarcodeZXing } = load('backend/src/utils/barcodeDecoder.ts');
  const samples = [
    [zxing.BarcodeFormat.EAN_13, '5901234123457'],
    [zxing.BarcodeFormat.EAN_8, '96385074'],
    [zxing.BarcodeFormat.UPC_A, '012345678905'],
    [zxing.BarcodeFormat.CODE_39, 'FRIDGE123'],
    [zxing.BarcodeFormat.CODE_128, 'FridgeMate-123'],
  ];
  for (const [format, value] of samples) {
    const L = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
    const invert = bits => bits.replace(/[01]/g, x => x === '0' ? '1' : '0');
    const G = L.map(bits => invert([...bits].reverse().join('')));
    const R = L.map(invert);
    let bars;
    if ([zxing.BarcodeFormat.EAN_13, zxing.BarcodeFormat.UPC_A].includes(format)) {
      const ean = value.padStart(13, '0');
      const parity = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'][+ean[0]];
      bars = '101' + [...ean.slice(1, 7)].map((digit, index) => (parity[index] === 'L' ? L : G)[+digit]).join('') + '01010' + [...ean.slice(7)].map(digit => R[+digit]).join('') + '101';
    } else if (format === zxing.BarcodeFormat.EAN_8) {
      bars = '101' + [...value.slice(0, 4)].map(digit => L[+digit]).join('') + '01010' + [...value.slice(4)].map(digit => R[+digit]).join('') + '101';
    } else if (format === zxing.BarcodeFormat.CODE_39) {
      const Reader = require(`${root}/backend/node_modules/@zxing/library/cjs/core/oned/Code39Reader`).default;
      bars = [...`*${value}*`].map(char => {
        const encoding = char === '*' ? Reader.ASTERISK_ENCODING : Reader.CHARACTER_ENCODINGS[Reader.ALPHABET_STRING.indexOf(char)];
        return Array.from({ length: 9 }, (_, index) => (index % 2 ? '0' : '1').repeat(encoding & (1 << (8 - index)) ? 3 : 1)).join('');
      }).join('0');
    } else {
      const Reader = require(`${root}/backend/node_modules/@zxing/library/cjs/core/oned/Code128Reader`).default;
      const codes = [104, ...[...value].map(char => char.charCodeAt(0) - 32)];
      codes.push(codes.reduce((sum, code, index) => sum + code * (index || 1), 0) % 103, 106);
      bars = codes.map(code => Array.from(Reader.CODE_PATTERNS[code], (size, index) => (index % 2 ? '0' : '1').repeat(size)).join('')).join('');
    }
    bars = '0'.repeat(20) + bars + '0'.repeat(20);
    const scale = 3, width = bars.length * scale, height = 160;
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      data.fill(bars[Math.floor(x / scale)] === '1' ? 0 : 255, index, index + 3);
      data[index + 3] = 255;
    }
    const actual = decodeBarcodeZXing({ bitmap: { width, height, data } });
    assert.ok(actual === value || (format === zxing.BarcodeFormat.UPC_A && actual === `0${value}`), `${zxing.BarcodeFormat[format]}: ${actual}`);
    console.log(`PASS image decode ${zxing.BarcodeFormat[format]}: ${actual}`);
  }
  assert.equal(decodeBarcodeZXing({ bitmap: { width: 100, height: 100, data: new Uint8Array(40000).fill(255) } }), null);
  console.log('PASS blank image returns no code');
  const matrix = new zxing.QRCodeWriter().encode('qr-milk-123', zxing.BarcodeFormat.QR_CODE, 256, 256, new Map());
  const rgba = new Uint8ClampedArray(256 * 256 * 4);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const offset = (y * 256 + x) * 4;
    rgba.fill(matrix.get(x, y) ? 0 : 255, offset, offset + 3);
    rgba[offset + 3] = 255;
  }
  assert.equal(require(`${root}/backend/node_modules/jsqr`)(rgba, 256, 256).data, 'qr-milk-123');
  console.log('PASS QR image decode with existing jsQR engine');
}
function verifyPermissionUI() {
  const palette = new Proxy({ status: { fresh: '#000' } }, { get: (target, key) => target[key] || '#000' });
  const node = (type, props) => typeof type === 'function' ? type(props) : ({ type, props });
  let isScanning = true;
  let focused = false;
  let user = { id: 'member-test', role: 'user' };
  let permissionReads = 0;
  let scannerReads = 0;
  const routes = [];
  const screen = load('frontend/src/app/(tabs)/scan.tsx', {
    react: { useCallback: fn => fn, useEffect() {}, useRef: value => ({ current: value }), useState: () => [focused, () => {}] },
    'react/jsx-runtime': { jsx: node, jsxs: node },
    'expo-router': { useFocusEffect() {}, useRouter: () => ({ push: route => routes.push(route) }) },
    '@expo/vector-icons': { Ionicons: 'Icon' },
    'react-native': {
      ActivityIndicator: 'Loading', Animated: { Value: class { interpolate() {} }, View: 'Animation' },
      KeyboardAvoidingView: 'Keyboard', Linking: {}, Platform: { OS: 'android' }, Pressable: 'Button',
      StyleSheet: { create: value => value, absoluteFill: {} }, Text: 'Text', TextInput: 'Input',
      useColorScheme: () => 'light', View: 'View', ScrollView: 'Scroll',
    },
    'expo-camera': { CameraView: 'Camera', useCameraPermissions: () => { permissionReads++; return [{ granted: false, canAskAgain: true }, () => {}]; } },
    '@/constants/Colors': { Colors: { light: palette } },
    '@/constants/Scanner': load('frontend/src/constants/Scanner.ts'),
    '@/store/FridgeStore': { useFridge: () => ({ user }) },
    '@/components/fridge/CategorySelector': { CATEGORY_MAP: {} },
    '@/hooks/useIngredientScanner': { useIngredientScanner: () => { scannerReads++; return { isScanning, scannedResult: {}, isManualMode: false, editName: '', editExpiryDate: '', manualBarcodeInput: '' }; } },
  }, { __DEV__: false });
  const texts = tree => {
    if (typeof tree === 'string') return tree;
    if (Array.isArray(tree)) return tree.map(texts).join(' ');
    return tree?.props ? texts(tree.props.children) : '';
  };
  assert.ok(texts(screen.default()).includes('พิมพ์บาร์โค้ดหรือเพิ่มสินค้าเอง'));
  isScanning = false;
  assert.ok(texts(screen.default()).includes('สแกนวัตถุดิบสำเร็จ!'));
  assert.ok(!texts(screen.default()).includes('ต้องการสิทธิ์เข้าถึงกล้องถ่ายภาพ'));
  console.log('PASS denied camera permission still allows manual entry and result editor');
  user = null;
  const previousPermissions = permissionReads;
  const previousScanners = scannerReads;
  const locked = screen.default();
  assert.ok(texts(locked).includes('กรุณาเข้าสู่ระบบก่อนใช้งาน'));
  assert.ok(!texts(locked).includes('พิมพ์บาร์โค้ดหรือเพิ่มสินค้าเอง'));
  assert.ok(!texts(locked).includes('สแกนวัตถุดิบสำเร็จ!'));
  assert.equal(permissionReads, previousPermissions);
  assert.equal(scannerReads, previousScanners);
  const nodes = tree => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree, ...nodes(tree.props.children)] : [];
  const login = nodes(locked).find(item => item.props.accessibilityRole === 'button');
  assert.ok(login);
  login.props.onPress();
  assert.deepEqual(routes, ['/auth/login']);
  user = { id: 'member-after-login', role: 'user' };
  isScanning = true;
  assert.ok(texts(screen.default()).includes('พิมพ์บาร์โค้ดหรือเพิ่มสินค้าเอง'));
  assert.equal(permissionReads, previousPermissions + 1);
  user = null;
  assert.ok(texts(screen.default()).includes('กรุณาเข้าสู่ระบบก่อนใช้งาน'));
  assert.equal(permissionReads, previousPermissions + 1);
  console.log('PASS guest scan route shows login notice without camera/scanner hooks, login button works, and access follows login/logout');
}
async function verifyUpload() {
  let platform = 'web';
  const uploads = [];
  const urls = [];
  const blob = { image: true };
  const { api } = load('frontend/src/services/api.ts', {
    'expo-constants': { default: {} },
    'react-native': { Platform: { get OS() { return platform; } } },
  }, {
    fetch: async url => { urls.push(url); return { blob: async () => blob, json: async () => ({ success: true, data: {} }) }; },
    FormData: class { parts = []; append(...part) { this.parts.push(part); } },
    XMLHttpRequest: class {
      status = 200;
      responseText = '{"success":true,"data":" qr-milk-123 "}';
      open() {} setRequestHeader() {}
      send(form) { uploads.push(form.parts); this.onload(); }
    },
  });
  assert.equal(await api.scanImageForQR('blob:test'), 'qr-milk-123');
  assert.equal(uploads[0][0][1], blob);
  const file = { name: 'scan.png' };
  await api.scanImageForQR('blob:test', file);
  assert.equal(uploads[1][0][1], file);
  platform = 'android';
  await api.scanImageForQR('file:///scan.jpg');
  assert.equal(uploads[2][0][1].uri, 'file:///scan.jpg');
  await api.lookupQR('https://example.test/?a=1&b=2#item');
  assert.ok(urls.at(-1).endsWith(encodeURIComponent('https://example.test/?a=1&b=2#item')));
  console.log('PASS web/native image uploads and encoded QR query parameters');
}
async function verifyOpenFoodFacts() {
  let status = 'success';
  let http = 200;
  let product = { product_name_th: 'ไวตามิ้ลค์ดับเบิ้ลแบล็ค', brands: 'vitamilk', quantity: '300 ml' };
  const requests = [];
  const { fetchProductFromOpenFoodFacts } = load('frontend/src/services/barcodeService.ts', {}, {
    console: { warn() {} },
    fetch: async url => {
      requests.push(url);
      return { status: http, ok: http === 200, json: async () => ({ status, product }) };
    },
  });
  for (const value of ['success', 'success_with_warnings', 'success_with_errors', 1]) {
    status = value;
    const result = await fetchProductFromOpenFoodFacts('8851028001423');
    assert.equal(result.name, 'ไวตามิ้ลค์ดับเบิ้ลแบล็ค (vitamilk)');
    assert.equal(result.quantity, 300);
    assert.equal(result.unit, 'ml');
  }
  assert.ok(requests.every(url => url.includes('/api/v3.6/product/8851028001423.json')));
  console.log('PASS real product service accepts API v3 success statuses and legacy numeric status');
  product = { code: '8850653798951' };
  await assert.rejects(() => fetchProductFromOpenFoodFacts('8850653798951'), /ยังไม่มีชื่อ/);
  product = { brands: 'brand only', product_name: '   ' };
  await assert.rejects(() => fetchProductFromOpenFoodFacts('8850653798951'), /ยังไม่มีชื่อ/);
  console.log('PASS incomplete product records continue to lookup fallback instead of reporting success');
  status = 'failure';
  await assert.rejects(() => fetchProductFromOpenFoodFacts('8851028001423'), /ไม่พบข้อมูล/);
  status = 'success';
  product = undefined;
  await assert.rejects(() => fetchProductFromOpenFoodFacts('8851028001423'), /ไม่พบข้อมูล/);
  http = 404;
  await assert.rejects(() => fetchProductFromOpenFoodFacts('8851028001423'), /ไม่พบข้อมูลบาร์โค้ด/);
  http = 429;
  await assert.rejects(() => fetchProductFromOpenFoodFacts('8851028001423'), /429/);
  console.log('PASS missing products and failed API responses still reject correctly');
}
async function verifyLocalCatalog() {
  const { lookupLocalBarcodeProduct } = load('frontend/src/services/localBarcodeCatalog.ts');
  assert.equal(lookupLocalBarcodeProduct('__proto__'), null);
  assert.equal(lookupLocalBarcodeProduct('constructor'), null);
  assert.equal(lookupLocalBarcodeProduct('0000000000000'), null);
  const samples = [
    ['8851132900414', 'บิ๊กซี ไอศกรีมรสช็อกโกแลตและช็อกโกแลตชิพ', 'Frozen', 420],
    ['8850653798951', 'ซูเปอร์เชฟ ไส้กรอกไก่หนังกรอบ', 'Meat', 500],
  ];
  for (const [code, name, category, quantity] of samples) {
    assert.equal(lookupLocalBarcodeProduct(` ${code} `).name, name);
    const h = harness();
    await h.render().handleBarcodeScanned({ type: 'ean13', data: code });
    const state = h.render();
    assert.equal(state.editName, name);
    assert.equal(state.editCategory, category);
    assert.equal(state.editQty, String(quantity));
    assert.equal(state.editUnit, 'กรัม');
    assert.equal(state.isManualMode, false);
    assert.equal(state.isLoading, false);
    assert.equal(state.editExpiryDate, '');
    assert.equal(h.calls.local.length + h.calls.off.length + h.calls.ai.length, 0);
    await state.handleSaveScannedItem();
    assert.equal(h.calls.saved.length, 0);
    h.render().setEditExpiryDate('2026-11-12');
    await h.render().handleSaveScannedItem();
    assert.equal(h.calls.saved[0].name, name);
    assert.equal(h.calls.saved[0].quantity, quantity);
    assert.equal(h.calls.saved[0].expiryDate, '2026-11-12');
  }
  console.log('PASS both reported barcodes load from catalog without network and require the package expiry date before saving');
}
async function verifyMemberAccess() {
  const guest = harness({ user: null });
  let state = guest.render();
  state.handleManualEntry();
  await state.handleBarcodeScanned({ type: 'ean13', data: '8851132900414' });
  await state.handleBarcodeScanned({ type: 'manual_barcode', data: '8850653798951' });
  await state.handleBarcodeScanned({ type: 'simulated', data: 'qr-milk-123' });
  await state.handleChooseImage();
  state.setEditName('สินค้า');
  state.setEditExpiryDate('2026-11-12');
  await guest.render().handleSaveScannedItem();
  assert.equal(guest.calls.local.length + guest.calls.off.length + guest.calls.ai.length + guest.calls.saved.length + guest.calls.picker + guest.calls.images, 0);
  assert.equal(guest.render().scannedResult, null);
  assert.equal(guest.render().isManualMode, false);
  assert.ok(guest.render().errorMsg.includes('เข้าสู่ระบบ'));
  guest.setUser({ id: 'member-after-login', role: 'user' });
  await guest.render().handleBarcodeScanned({ type: 'ean13', data: '8851132900414' });
  assert.ok(guest.render().scannedResult);
  const staleSave = guest.render().handleSaveScannedItem;
  guest.setUser(null);
  guest.render();
  await staleSave();
  assert.equal(guest.calls.saved.length, 0);

  let releaseLookup;
  const pending = harness({ local: () => new Promise(resolve => { releaseLookup = resolve; }) });
  const operation = pending.render().handleBarcodeScanned({ type: 'qr', data: 'qr-milk-123' });
  await Promise.resolve();
  pending.setUser(null);
  pending.render();
  releaseLookup(pending.product);
  await operation;
  assert.equal(pending.render().scannedResult, null);
  assert.equal(pending.calls.off.length + pending.calls.ai.length, 0);

  let releasePicker;
  const gallery = harness({ picker: () => new Promise(resolve => { releasePicker = resolve; }) });
  const picking = gallery.render().handleChooseImage();
  gallery.setUser(null);
  gallery.render();
  releasePicker({ canceled: false, assets: [{ uri: 'file://test.png' }] });
  await picking;
  assert.equal(gallery.calls.images, 0);
  console.log('PASS guests cannot scan, select images, lookup, or save; pending lookups and gallery selections are ignored after logout');
}
(async () => {
  if (!process.argv.includes('--runtime')) {
    typecheck('frontend');
    typecheck('backend');
  }
  await verifyHook();
  verifyDecoder();
  verifyPermissionUI();
  await verifyUpload();
  await verifyOpenFoodFacts();
  await verifyLocalCatalog();
  await verifyMemberAccess();
})().catch(error => { console.error(error); process.exitCode = 1; });

