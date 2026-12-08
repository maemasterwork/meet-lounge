import { describe, expect, it, vi } from 'vitest'
import { createMockRepos } from './mock'
import { OrderError } from './types'

const latte = { itemId: 'latte', size: 'small', milk: 0, syrupId: null, syrupPumps: 0, qty: 1, free: false }

describe('mock repos', () => {
  it('stores a customer comment with the placed order', async () => {
    const r = createMockRepos()
    const order = await r.orders.place({ lines: [latte], mode: 'pickup', comment: '  Please make it extra hot  ' })
    expect(order.comment).toBe('Please make it extra hot')
    expect((await r.orders.listAll()).find((o) => o.n === order.n)?.comment).toBe('Please make it extra hot')
  })
  it('creates paid in-person orders without earning customer coins', async () => {
    const r = createMockRepos()
    const order = await r.orders.placeInPerson({
      lines: [{ ...latte, qty: 2 }], mode: 'table', table: '4', name: 'Walk-in guest',
    })
    expect(order).toMatchObject({ mode: 'table', table: '4', status: 'prep', staffOrder: true, paid: true, mine: false, who: 'Walk-in guest' })
    await r.orders.advance(order.n)
    await r.orders.advance(order.n)
    expect(await r.coins.balance()).toBe(5)
    expect((await r.orders.listAll()).find((entry) => entry.n === order.n)?.items[0].coin).toBe(0)
  })
  it('applies the reusable-mug discount only to the selected in-person drinks', async () => {
    const r = createMockRepos()
    const withMug = await r.orders.placeInPerson({
      lines: [{ ...latte, qty: 2, mugQty: 1 }], mode: 'pickup',
    })
    const withoutMug = await r.orders.placeInPerson({
      lines: [{ ...latte, qty: 2 }], mode: 'pickup',
    })
    expect(withMug.total).toBe(220000)
    expect(withMug.items[0].mugQty).toBe(1)
    expect(withoutMug.total).toBe(230000)
  })
  it('places an order, advances it, and awards one coin on done', async () => {
    const r = createMockRepos()
    expect(await r.coins.balance()).toBe(5)
    const o = await r.orders.place({ lines: [latte], mode: 'pickup' })
    expect(o.total).toBe(115000) // active 15% offer on latte
    await expect(r.orders.advance(o.n)).rejects.toMatchObject({ code: 'deposit-required' })
    await r.orders.markPaid(o.n)
    for (let i = 0; i < 3; i++) await r.orders.advance(o.n)
    expect((await r.orders.listMine())[0].status).toBe('done')
    expect(await r.coins.balance()).toBe(6)
    await r.orders.advance(o.n) // no-op after done
    expect(await r.coins.balance()).toBe(6)
  })
  it('lets the customer confirm their delivery after it is on the way', async () => {
    const r = createMockRepos()
    const o = await r.orders.place({ lines: [latte], mode: 'delivery', address: 'Home' })
    await expect(r.orders.confirmDelivery(o.n)).rejects.toMatchObject({ code: 'order-closed' })
    await r.orders.markPaid(o.n)
    await r.orders.advance(o.n)
    await r.orders.advance(o.n)
    expect((await r.orders.listMine())[0].status).toBe('ready')
    await r.orders.advance(o.n)
    expect((await r.orders.listMine())[0].status).toBe('out')
    const delivered = await r.orders.confirmDelivery(o.n)
    expect(delivered.status).toBe('done')
    expect(await r.coins.balance()).toBe(6)
    await r.orders.confirmDelivery(o.n)
    expect(await r.coins.balance()).toBe(6)
  })
  it('lets a customer optionally upload and replace deposit proof on an unpaid order', async () => {
    const r = createMockRepos()
    const order = await r.orders.place({ lines: [latte], mode: 'pickup' })
    expect(await r.orders.getDepositImage(order.n)).toBeUndefined()
    const proof = new File(['proof'], 'deposit.png', { type: 'image/png' })
    const first = await r.orders.uploadDepositImage(order.n, proof)
    expect(await r.orders.getDepositImage(order.n)).toBe(first)
    expect((await r.orders.listAll()).find((o) => o.n === order.n)?.hasDepositImage).toBe(true)
    const replacement = await r.orders.uploadDepositImage(order.n, proof)
    expect(await r.orders.getDepositImage(order.n)).toBe(replacement)
    await r.orders.markPaid(order.n)
    await expect(r.orders.uploadDepositImage(order.n, proof)).rejects.toMatchObject({ code: 'order-closed' })
  })
  it('adds uploaded images to the public gallery and removes them', async () => {
    const r = createMockRepos()
    const image = new File(['photo'], 'cafe.png', { type: 'image/png' })
    const added = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:gallery-photo')
    const removed = vi.spyOn(URL, 'revokeObjectURL')
    await r.admin.addGalleryImage(image)
    const [photo] = await r.gallery.list()
    expect(photo).toMatchObject({ url: 'blob:gallery-photo' })
    await r.admin.deleteGalleryImage(photo.id)
    expect(await r.gallery.list()).toEqual([])
    expect(removed).toHaveBeenCalledWith('blob:gallery-photo')
    added.mockRestore()
    removed.mockRestore()
  })
  it('retains the selected milk and syrup in the order summary', async () => {
    const r = createMockRepos()
    const order = await r.orders.place({
      lines: [{ ...latte, milk: 2, syrupId: 'vanilla', syrupPumps: 1 }],
      mode: 'pickup',
    })
    expect(order.items[0]).toMatchObject({ milk: 2, syrupId: 'vanilla', syrupPumps: 1 })
  })
  it('spends N coins for a reward line and refunds on cancel', async () => {
    const r = createMockRepos()
    const earn = await r.orders.place({ lines: [latte], mode: 'pickup' })
    await r.orders.markPaid(earn.n)
    for (let i = 0; i < 3; i++) await r.orders.advance(earn.n)
    const o = await r.orders.place({ lines: [{ ...latte, free: true }], mode: 'pickup' })
    expect(o.total).toBe(0)
    expect(await r.coins.balance()).toBe(0)
    await r.orders.cancel(o.n)
    expect(await r.coins.balance()).toBe(6)
  })
  it('rejects bad orders with a code', async () => {
    const r = createMockRepos()
    await expect(r.orders.place({ lines: [], mode: 'pickup' })).rejects.toMatchObject({ code: 'empty' })
    await expect(r.orders.place({ lines: [latte], mode: 'delivery', address: '  ' })).rejects.toBeInstanceOf(OrderError)
    await expect(r.orders.place({ lines: [{ ...latte, free: true }], mode: 'pickup' })).rejects.toMatchObject({ code: 'not-enough-coins' })
    await r.menu.setAvailable('latte', false)
    await expect(r.orders.place({ lines: [latte], mode: 'pickup' })).rejects.toMatchObject({ code: 'item-unavailable' })
  })
  it('adds the delivery fee and keeps the address', async () => {
    const r = createMockRepos()
    const o = await r.orders.place({ lines: [latte], mode: 'delivery', address: ' Valiasr St ' })
    expect(o.fee).toBe(30000)
    expect(o.address).toBe('Valiasr St')
  })
  it('archives and restores an order without changing its status', async () => {
    const r = createMockRepos()
    const order = (await r.orders.listAll()).find((o) => o.n === 100)!
    const archived = await r.orders.setArchived(order.n, true)
    expect(archived).toMatchObject({ archived: true, status: 'done' })
    expect((await r.orders.listAll()).find((o) => o.n === order.n)?.archived).toBe(true)
    expect((await r.orders.setArchived(order.n, false)).archived).toBe(false)
  })
  it('archives every unarchived order and reports how many changed', async () => {
    const r = createMockRepos()
    const before = await r.orders.listAll()
    expect(await r.orders.archiveAll()).toBe(before.length)
    expect((await r.orders.listAll()).every((o) => o.archived)).toBe(true)
    expect(await r.orders.archiveAll()).toBe(0)
  })
  it('earns each item\'s own coins per unit, and none for reward lines', async () => {
    const r = createMockRepos()
    await r.admin.saveItem('latte', { coinsEarned: 3 })
    const o = await r.orders.place({ lines: [{ ...latte, qty: 2 }], mode: 'pickup' })
    expect(o.items[0].coin).toBe(3)
    await r.admin.saveItem('latte', { coinsEarned: 9 })                // later changes do not affect this order
    await r.orders.markPaid(o.n)
    for (let i = 0; i < 3; i++) await r.orders.advance(o.n)
    expect(await r.coins.balance()).toBe(5 + 6)
  })
  it('charges each reward its own coin price', async () => {
    const r = createMockRepos()
    await r.admin.saveItem('latte', { rewardCost: 4 })
    await r.orders.place({ lines: [{ ...latte, free: true }], mode: 'pickup' })
    expect(await r.coins.balance()).toBe(1)
    await r.admin.saveItem('latte', { rewardCost: 9 })
    await expect(r.orders.place({ lines: [{ ...latte, free: true }], mode: 'pickup' })).rejects.toMatchObject({ code: 'not-enough-coins' })
  })
  it('limited stock is taken at checkout, refused when short, returned on cancel', async () => {
    const r = createMockRepos()
    await r.admin.saveItem('latte', { stock: 3 })
    const o = await r.orders.place({ lines: [{ ...latte, qty: 2 }], mode: 'pickup' })
    expect((await r.menu.list()).find((m) => m.id === 'latte')!.stock).toBe(1)
    await expect(r.orders.place({ lines: [{ ...latte, qty: 2 }], mode: 'pickup' })).rejects.toMatchObject({ code: 'out-of-stock' })
    await r.orders.cancel(o.n); await r.orders.cancel(o.n)
    expect((await r.menu.list()).find((m) => m.id === 'latte')!.stock).toBe(3)
    await r.admin.saveItem('latte', { stock: 0 })
    await expect(r.orders.place({ lines: [latte], mode: 'pickup' })).rejects.toMatchObject({ code: 'out-of-stock' })
    await r.admin.saveItem('latte', { stock: null })
    await expect(r.orders.place({ lines: [{ ...latte, qty: 20 }], mode: 'pickup' })).resolves.toBeDefined()
  })
  it('reorders menu items persistently in the mock repository', async () => {
    const r = createMockRepos()
    const ids = (await r.admin.items()).map((item) => item.id)
    await r.admin.reorderItems([ids[1], ids[0], ...ids.slice(2)])
    expect((await r.menu.list()).map((item) => item.id)).toEqual([ids[1], ids[0], ...ids.slice(2)])
  })
  it('saves several item edits together in the mock repository', async () => {
    const r = createMockRepos()
    await r.admin.saveItems([
      { id: 'latte', patch: { price: 210000 } },
      { id: 'espresso', patch: { available: false } },
    ])
    const items = await r.admin.items()
    expect(items.find((item) => item.id === 'latte')?.price).toBe(210000)
    expect(items.find((item) => item.id === 'espresso')?.available).toBe(false)
  })
  it('enables syrup choices only for new drinks explicitly configured for syrups', async () => {
    const base = { name: { fa: 'چای', en: 'Tea' }, desc: { fa: '', en: '' }, cat: 'tea' as const, price: 100000, milk: false, rewardEligible: false }
    const withoutRepo = createMockRepos()
    const without = await withoutRepo.admin.addItem({ ...base, syrupOptions: false })
    expect((await withoutRepo.menu.list()).find((item) => item.id === without)?.syrupOptions).toBe(false)

    const withRepo = createMockRepos()
    const withSyrup = await withRepo.admin.addItem({ ...base, syrupOptions: true })
    expect((await withRepo.menu.list()).find((item) => item.id === withSyrup)?.syrupOptions).toBe(true)
  })
})
