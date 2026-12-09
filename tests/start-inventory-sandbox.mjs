// Disposable preview of the real page and cart, with local-only product/cart transports.
// No store credentials, Shopify writes, orders, email, or production services.
import { mkdtemp, cp, readFile, writeFile, symlink, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { spawn } from 'node:child_process'

const root = resolve(import.meta.dirname, '..')
const port = Number(process.env.MAFIA_FIXTURE_PORT || 3198)
const dir = await mkdtemp(join(tmpdir(), 'motion-inventory-'))
for (const name of ['app', 'components', 'lib', 'styles', 'package.json', 'tsconfig.json', 'next.config.ts', 'postcss.config.mjs', 'next-env.d.ts', 'proxy.ts']) {
  try { await cp(join(root, name), join(dir, name), { recursive: true }) } catch (error) { if (error.code !== 'ENOENT') throw error }
}
await symlink(join(root, 'node_modules'), join(dir, 'node_modules'), 'dir')
await symlink(join(root, 'public'), join(dir, 'public'), 'dir')
const shopifyFile = join(dir, 'lib/shopify.ts')
await writeFile(shopifyFile, (await readFile(shopifyFile, 'utf8')).replace('https://${domain}/api/${API_VERSION}/graphql.json', `http://127.0.0.1:${port}/api/mafia-fixture`))
const routeDir = join(dir, 'app/api/mafia-fixture')
await mkdir(routeDir, { recursive: true })
await writeFile(join(routeDir, 'route.ts'), `
const money = { amount: '250.00', currencyCode: 'USD' }
const product = {
  id: 'fixture-mafia-product', handle: 'motion-mafia-box', title: 'MOTION MAFIA Box', description: '',
  images: { nodes: [{ url: '/mafia/products/presentation-box-v2.webp', altText: 'MOTION MAFIA box', width: 1024, height: 1024 }] },
  sellingPlanGroups: { nodes: [] },
  variants: { nodes: [...['S', 'M', 'L', 'XL', '2XL'].map(size => ({
    id: 'fixture-shirt-' + size, title: 'T-shirt / ' + size, availableForSale: size !== '2XL',
    price: money, compareAtPrice: { ...money, amount: '500.00' },
    selectedOptions: [{ name: 'Merch choice', value: 'T-shirt' }, { name: 'Size', value: size }],
  })), {
    id: 'fixture-hat', title: 'Hat', availableForSale: false, price: money,
    compareAtPrice: { ...money, amount: '500.00' },
    selectedOptions: [{ name: 'Merch choice', value: 'Hat' }, { name: 'Size', value: 'One size' }],
  }] },
}
const preorder = { ...product, id: 'fixture-preorder-product', handle: 'preorder-black-knit-beanie', title: 'MOTION Ribbed Beanie', variants: { nodes: [{ id: 'fixture-preorder', title: 'Default Title', availableForSale: true, quantityAvailable: 0, price: money, selectedOptions: [{name: 'Title', value: 'Default Title'}] }] } }
const products = [product, preorder]
let lines: any[] = []
function cart() {
  const totalQuantity = lines.reduce((sum, line) => sum + line.quantity, 0)
  const cost = { ...money, amount: (250 * totalQuantity).toFixed(2) }
  return { id: 'fixture-cart', checkoutUrl: '#local-preview-no-checkout', totalQuantity, attributes: [], discountCodes: [],
    cost: { subtotalAmount: cost, totalAmount: cost }, lines: { nodes: lines } }
}
export async function POST(request: Request) {
  const { query, variables = {} } = await request.json()
  let data: any = {}
  if (query.includes('query ProductByHandle')) data.product = products.find(p => p.handle === variables.handle) ?? null
  else if (query.includes('query VariantAvailability')) data.nodes = variables.ids.map((id: string) => products.flatMap(p => p.variants.nodes).find(v => v.id === id) ?? null)
  else if (query.includes('mutation CartLinesRemove')) { lines = lines.filter(line => !variables.lineIds.includes(line.id)); data.cartLinesRemove = { cart: cart(), userErrors: [] } }
  else if (query.includes('query Cart(')) data.cart = cart()
  else if (query.includes('mutation CartCreate') || query.includes('mutation CartLinesAdd')) {
    if (query.includes('mutation CartCreate')) lines = []
    for (const input of variables.lines) {
      const selectedProduct = products.find(p => p.variants.nodes.some(v => v.id === input.merchandiseId))!
      const variant = selectedProduct.variants.nodes.find(variant => variant.id === input.merchandiseId)
      if (!variant) throw new Error('Unknown fixture merchandise')
      const cost = { ...money, amount: (250 * input.quantity).toFixed(2) }
      lines.push({ id: 'fixture-line-' + lines.length, quantity: input.quantity, attributes: input.attributes || [],
        cost: { subtotalAmount: cost, totalAmount: cost }, discountAllocations: [], sellingPlanAllocation: null,
        merchandise: { ...variant, requiresShipping: true, image: product.images.nodes[0],
          product: { id: selectedProduct.id, title: selectedProduct.title, handle: selectedProduct.handle } } })
    }
    data[query.includes('mutation CartCreate') ? 'cartCreate' : 'cartLinesAdd'] = { cart: cart(), userErrors: [] }
  } else data.collection = { products: { nodes: [] } }
  return Response.json({ data })
}
`)
const layoutFile = join(dir, 'app/layout.tsx')
await writeFile(layoutFile, (await readFile(layoutFile, 'utf8')).replace('{children}', '<div style={{background:"#84220c",color:"white",textAlign:"center",padding:8,fontSize:12}}>LOCAL PREVIEW. Sample availability. No real checkout.</div>{children}'))
const child = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', String(port)], {
  cwd: dir, stdio: 'inherit', env: {
    PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR,
    NODE_ENV: 'development', NEXT_TELEMETRY_DISABLED: '1',
    NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN: 'local-fixture.invalid',
    NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:' + port,
    MOTION_MAFIA_CHECKOUT_ENABLED: 'true', MOTION_MAFIA_PRODUCT_HANDLE: 'motion-mafia-box',
  },
})
console.log('Local Mafia preview: http://127.0.0.1:' + port + '/motion-mafia#get-the-box; copy: ' + dir)
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => child.kill(signal))
child.on('exit', code => process.exit(code || 0))
