// api/chargily/checkout.js
// Vercel Serverless Function — server-side only
// ⚠️  The secret key NEVER reaches the browser.

import { ChargilyClient } from '@chargily/chargily-pay'
import { createClient } from '@supabase/supabase-js'

const ALLOWED_ORIGINS = [
  'https://www.flexsupp.com',
  'https://flexsupp.com',
  'https://flexsupps.dz',
  'https://www.flexsupps.dz',
]

function corsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  }
}

export default async function handler(req, res) {
  const origin = req.headers.origin || ''

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    Object.entries(corsHeaders(origin)).forEach(([k, v]) => res.setHeader(k, v))
    return res.status(204).end()
  }

  // Only allow POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  // Apply CORS headers
  Object.entries(corsHeaders(origin)).forEach(([k, v]) => res.setHeader(k, v))

  const { orderId } = req.body || {}
  if (!orderId || typeof orderId !== 'string' || !/^[0-9a-f-]{36}$/.test(orderId)) {
    return res.status(400).json({ error: 'Invalid orderId' })
  }

  // ── Validate env vars ──────────────────────────────────────
  const secretKey = process.env.CHARGILY_SECRET_KEY
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!secretKey || !supabaseUrl || !supabaseServiceKey) {
    console.error('[chargily/checkout] Missing environment variables')
    return res.status(500).json({ error: 'Server configuration error' })
  }

  // ── Read order from Supabase (server-side amount recalculation) ──
  const supabase = createClient(supabaseUrl, supabaseServiceKey)
  const { data: order, error: orderError } = await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .single()

  if (orderError || !order) {
    console.error('[chargily/checkout] Order not found:', orderError)
    return res.status(404).json({ error: 'Order not found' })
  }

  // Reject already-paid or cancelled orders
  if (order.status === 'paid' || order.status === 'cancelled') {
    return res.status(409).json({ error: 'Order is no longer payable' })
  }

  if (!Array.isArray(order.items) || order.items.length === 0) {
    return res.status(400).json({ error: 'Order has no items' })
  }

  // Fetch authoritative product prices from Supabase (never trust client-submitted prices)
  const { data: catalogProducts, error: prodError } = await supabase
    .from('products')
    .select('id, name, price')

  if (prodError || !catalogProducts) {
    console.error('[chargily/checkout] Failed to fetch catalog prices:', prodError)
    return res.status(500).json({ error: 'Unable to verify product prices' })
  }

  const byId = new Map(catalogProducts.map((p) => [p.id, p]))
  const byName = new Map(catalogProducts.map((p) => [p.name, p]))
  // Sort IDs longest-first so composite variant IDs (`${product.id}-${flavor}-${size}`) match accurately
  const sortedByIdLength = [...catalogProducts].sort((a, b) => b.id.length - a.id.length)

  let serverTotal = 0
  for (const item of order.items) {
    const qty = Number(item?.quantity)
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      return res.status(400).json({ error: 'Invalid item quantity' })
    }

    const rawId = typeof item?.productId === 'string' ? item.productId : (typeof item?.id === 'string' ? item.id : '')
    const matched =
      byId.get(rawId) ||
      byId.get(item?.id) ||
      sortedByIdLength.find((p) => typeof item?.id === 'string' && item.id.startsWith(`${p.id}-`)) ||
      byName.get(item?.name)

    if (!matched || typeof matched.price !== 'number' || matched.price <= 0) {
      console.error('[chargily/checkout] Unmatched or invalid product in order:', item?.id, item?.name)
      return res.status(400).json({ error: 'Invalid product in order' })
    }

    serverTotal += matched.price * qty
  }

  if (serverTotal <= 0) {
    return res.status(400).json({ error: 'Invalid order total' })
  }

  // ── Create Chargily checkout session ──────────────────────
  const client = new ChargilyClient({
    api_key: secretKey,
    mode: 'live',
  })

  const siteUrl = process.env.SITE_URL || 'https://www.flexsupp.com'

  try {
    const checkout = await client.createCheckout({
      amount: serverTotal,
      currency: 'dzd',
      success_url: `${siteUrl}/payment/success?order=${orderId}`,
      failure_url: `${siteUrl}/payment/cancel?order=${orderId}`,
      locale: 'fr',
      metadata: {
        orderId,
        customer_name: order.customer_name,
        customer_phone: order.customer_phone,
      },
    })

    // Store the Chargily checkout ID and verified server total back into the order
    await supabase
      .from('orders')
      .update({
        total_price: serverTotal,
        chargily_checkout_id: checkout.id,
        status: 'payment_pending',
      })
      .eq('id', orderId)

    let checkoutUrl = checkout.checkout_url || ''
    if (checkoutUrl.includes('pay.chargily.dz')) {
      checkoutUrl = checkoutUrl.replace('pay.chargily.dz', 'pay.chargily.net')
    }

    return res.status(200).json({ checkout_url: checkoutUrl })
  } catch (err) {
    console.error('[chargily/checkout] Chargily API error:', err?.message || err)
    return res.status(502).json({ error: 'Payment gateway error. Please try again.' })
  }
}
