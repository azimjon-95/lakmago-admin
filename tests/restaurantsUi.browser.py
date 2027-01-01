"""
Muassasalar sahifasi haqiqiy Chrome'da (API soxta). Avval: npx vite --port 5199
  python3 tests/restaurantsUi.browser.py [skrinshot papkasi]
"""
import json, sys, time, os
from playwright.sync_api import sync_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shot'
URL = os.environ.get('PANEL_URL', 'http://127.0.0.1:5199')

def R(i, name, kind, cat, login, **kw):
    return {'_id': i, 'name': name, 'kind': kind, 'category': cat, 'ownerLogin': login, 'district': 'pop', 'isActive': True, 'isBlocked': False,
            'openTime': '00:00', 'closeTime': '00:00', 'createdAt': f'2026-0{9 - int(i[1:])}-01T00:00:00Z', 'phone': '+998901234567', **kw}
rows = [
    R('r1', 'G‘IJDIVON SHASHLIKLARI', 'choyxona', 'shashlik', 'gijdvon', workingDays=['mon'] if False else [], openTime='03:00', closeTime='03:01'),
    R('r2', 'NEXUS FOOD', 'fastfood', 'fastfood', 'nexus', openTime='03:00', closeTime='03:01'),
    R('r3', 'BENAZIR', 'cafe', 'shirinlik', 'benazir', manualClosed=True, closedReason='Tez orada'),
    R('r4', 'Anor market', 'shop', 'magazin_oziq', 'anor', district='chust', isBlocked=True, address='Navoiy 5'),
]
orders = [{'restaurantId': 'r1', 'status': 'accepted'}] * 12 + [{'restaurantId': 'r2', 'status': 'pending'}] * 5
state = {'fail': False, 'calls': []}

def api(route):
    req = route.request
    path = req.url.split('/api', 1)[1]
    state['calls'].append(f'{req.method} {path}')
    body = {}
    if path.startswith('/auth'): body = {'_id': 'u1', 'login': 'admin', 'role': 'admin'}
    elif path == '/admin/restaurants': body = rows
    elif path == '/admin/orders/live': body = orders
    elif path == '/districts': body = {'districts': [{'id': 'pop', 'uz': 'Pop tumani'}, {'id': 'chust', 'uz': 'Chust tumani'}, {'id': 'uychi', 'uz': 'Uychi tumani'}]}
    elif path.endswith('/closure'):
        time.sleep(0.4)
        if state['fail']: return route.fulfill(status=500, json={'error': 'Server xatosi'})
        body = {'closedReason': json.loads(req.post_data)['reason']}
    elif path.startswith('/admin/orders'): body = []
    route.fulfill(json=body)

failed = 0
def check(name, cond):
    global failed
    print(('  ok ' if cond else '  FAIL ') + name)
    failed += 0 if cond else 1

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    ctx.add_init_script("localStorage.setItem('lokmago_panel_token','t')")
    ctx.route(lambda u: u.startswith(URL + '/api/'), api)
    ctx.route('**/socket.io/**', lambda r: r.abort())
    icons = os.environ.get('TABLER_DIR')  # internet yopiq muhitda ikonka shrifti: npm @tabler/icons-webfont dist/
    if icons:
        def font(route):
            name = route.request.url.split('?')[0].split('/3.24.0/', 1)[1]
            f = os.path.join(icons, name)
            route.fulfill(path=f, content_type='text/css' if f.endswith('.css') else 'font/woff2')
        ctx.route('https://cdnjs.cloudflare.com/ajax/libs/tabler-icons/**', font)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and 'socket' not in m.text.lower() and errors.append(m.text))
    page.goto(URL + '/restaurants')
    page.wait_for_selector('[data-testid=rest-card]', timeout=30000)
    page.evaluate('document.fonts.ready')
    page.wait_for_timeout(1200)
    page.screenshot(path=f'{OUT}/restaurants.png')
    cards = page.locator('[data-testid=rest-card]')
    names = lambda: cards.locator('article button.block').all_inner_texts() if False else [c.split('\n')[0] for c in cards.all_inner_texts()]
    stat = lambda k: page.locator(f'[data-stat={k}]').inner_text().split()[0]
    check('statistika 4/2/1/1', [stat(k) for k in ('all', 'active', 'closed', 'problem')] == ['4', '2', '1', '1'])
    check('buyurtma belgisi 12 va 5', '12' in cards.nth(0).inner_text() and cards.nth(1).locator('[data-testid=act-orders]').inner_text().startswith('Buyurtmalar') and '5' in cards.nth(1).locator('[data-testid=act-orders]').inner_text())
    check('gorizontal toshib chiqish yo‘q', page.evaluate("[...document.querySelectorAll('main, main > div')].every(e => e.scrollWidth <= e.clientWidth + 1)"))
    small = page.evaluate("""[...document.querySelectorAll('main button, header button, header a, nav button, nav a')].filter(e => e.offsetParent && (e.getBoundingClientRect().height < 43.5)).map(e => (e.getAttribute('aria-label') || e.innerText).slice(0, 30))""")
    print('    44px dan past:', small)
    page.locator('[data-testid=search]').fill('navoiy')
    check('manzil bo‘yicha qidiruv', cards.count() == 1)
    page.locator('[data-testid=search]').fill('')
    page.locator('[data-stat=closed]').click()
    check('«Yopiq» kartasi filtrlaydi', cards.count() == 1 and 'BENAZIR' in cards.first.inner_text())
    page.locator('[data-stat=closed]').click()
    page.locator('[data-district=chust]').click()
    check('tuman filtri', cards.count() == 1)
    page.locator('[data-district=chust]').click()
    page.locator('[data-testid=district-more]').click()
    check('o‘q — barcha tumanlar', page.locator('[data-district=uychi]').count() == 1)
    page.locator('[data-testid=district-more]').click()
    page.locator('[data-testid=filter-btn]').click()
    page.wait_for_timeout(300); page.screenshot(path=f'{OUT}/filter.png')
    page.locator('[data-type=market]').click()
    page.get_by_role('button', name='1 tasini ko‘rsatish').click()
    check('Market filtri', cards.count() == 1 and 'Anor' in cards.first.inner_text())
    page.locator('[data-testid=filter-btn]').click(); page.get_by_role('button', name='Tozalash', exact=True).click(); page.get_by_role('button', name='4 tasini ko‘rsatish').click()
    page.locator('[data-testid=sort-btn]').click(); page.locator('[data-sort=name]').click()
    check('saralash', names()[0].startswith('Anor'))
    page.locator('[data-view=list]').click()
    check('ro‘yxat ko‘rinishi', page.locator('[data-testid=act-menu]').count() == 0 and page.locator('[data-testid=act-more]').count() == 4)
    page.wait_for_timeout(300); page.screenshot(path=f'{OUT}/list.png')
    page.reload(); page.wait_for_selector('[data-testid=rest-card]')
    check('qayta ochganda ko‘rinish va saralash tiklanadi', page.locator('[data-view=list]').get_attribute('aria-pressed') == 'true' and 'Nomi' in page.locator('[data-testid=sort-btn]').inner_text())
    page.locator('[data-view=grid]').click()
    page.locator('[data-testid=sort-btn]').click(); page.locator('[data-sort=new]').click()

    sw = lambda: cards.nth(1).locator('[data-testid=open-toggle]')
    sw().click(); page.get_by_role('button', name='Yopish', exact=True).last.click()
    page.wait_for_selector('[data-testid=toast]')
    check('toggle yopadi + toast', sw().get_attribute('aria-checked') == 'false' and 'yopildi' in page.locator('[data-testid=toast]').inner_text())
    state['fail'] = True
    sw().click(); page.get_by_role('button', name='Ochish', exact=True).click()
    page.wait_for_function("document.querySelector('[data-testid=toast]')?.innerText.includes('Bajarilmadi')")
    check('server xatosida holat qaytadi', sw().get_attribute('aria-checked') == 'false')
    state['fail'] = False

    cards.nth(0).locator('[data-testid=act-more]').click()
    page.wait_for_timeout(300); page.screenshot(path=f'{OUT}/more.png')
    check('Batafsil: qo‘ng‘iroq, bloklash, parol, o‘chirish', all(page.locator(f'[data-testid={t}]').count() == 1 for t in ('call-btn', 'block-btn', 'pass-btn', 'delete-btn')))
    page.locator('[data-testid=delete-btn]').click()
    check('o‘chirishda tasdiqlash oynasi', page.get_by_text('o\'chirilsinmi').count() == 1)
    page.get_by_role('button', name='Bekor').click()
    check('bekor qilinsa DELETE yuborilmaydi', not any(c.startswith('DELETE') for c in state['calls']))
    page.get_by_role('button', name='Yopish', exact=True).first.click()
    check('Muassasalar sahifasida xato yo‘q', not errors)
    for tid, want in (('act-orders', '/orders?restaurant=r1'), ('act-menu', '/restaurants/r1'), ('act-settings', '/restaurants/r1/settings')):
        cards.nth(0).locator(f'[data-testid={tid}]').click(); page.wait_for_timeout(300)
        check(f'{tid} → {want}', page.url.endswith(want))
        if tid == 'act-orders': check('buyurtmalar filtri so‘rovi', page.locator('[data-testid=orders-restaurant-filter]').count() == 1)
        page.goto(URL + '/restaurants'); page.wait_for_selector('[data-testid=rest-card]')
    errors.clear()
    page.locator('[data-testid=add-btn]').click(); page.wait_for_timeout(300)
    check('Yangi qo‘shish', '/restaurants/new' in page.url)
    page.set_viewport_size({'width': 320, 'height': 700}); page.goto(URL + '/restaurants'); page.wait_for_selector('[data-testid=rest-card]')
    check('320px da toshmaydi', page.evaluate("[...document.querySelectorAll('main, main > div')].every(e => e.scrollWidth <= e.clientWidth + 1)"))
    page.screenshot(path=f'{OUT}/w320.png')
    page.set_viewport_size({'width': 1366, 'height': 800}); page.wait_for_timeout(400); page.screenshot(path=f'{OUT}/desktop.png')
    errors.clear(); page.reload(); page.wait_for_selector('[data-testid=rest-card]'); page.wait_for_timeout(500)
    check('kompyuter ko‘rinishida xato yo‘q', not errors)
    if errors: print(errors[:5])
    b.close()
print('XATO:', failed) if failed else print('Hammasi o‘tdi')
sys.exit(1 if failed else 0)
