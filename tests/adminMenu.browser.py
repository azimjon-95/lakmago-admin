"""
Admin telefon menyusi haqiqiy Chrome'da (API soxta). Avval: npx vite --port 5199
  python3 tests/adminMenu.browser.py [skrinshot papkasi]     (ikonka shrifti uchun TABLER_DIR ixtiyoriy)
"""
import sys, os
from playwright.sync_api import sync_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shot'
URL = os.environ.get('PANEL_URL', 'http://127.0.0.1:5199')
user = {'_id': 'u1', 'login': 'admin', 'role': 'admin'}

def api(route):
    path = route.request.url.split('/api', 1)[1]
    body = []
    if path.startswith('/auth'): body = user
    elif path == '/admin/orders/live': body = [{'restaurantId': 'r', 'status': 'accepted'}] * 17
    elif path.startswith('/admin/support'): body = {'chats': [{'_id': 'c', 'unreadCount': 2}], 'totalUnread': 2}
    elif path == '/districts': body = {'districts': []}
    route.fulfill(json=body)

failed = 0
def check(name, cond):
    global failed
    print(('  ok ' if cond else '  FAIL ') + name)
    failed += 0 if cond else 1

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--no-sandbox'])
    def session(w=390, h=844):
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=True, is_mobile=True)
        ctx.add_init_script("localStorage.setItem('lokmago_panel_token','t')")
        ctx.route(lambda u: u.startswith(URL + '/api/'), api)
        ctx.route('**/socket.io/**', lambda r: r.abort())
        icons = os.environ.get('TABLER_DIR')
        if icons:
            def font(route):
                f = os.path.join(icons, route.request.url.split('?')[0].split('/3.24.0/', 1)[1])
                route.fulfill(path=f, content_type='text/css' if f.endswith('.css') else 'font/woff2')
            ctx.route('https://cdnjs.cloudflare.com/ajax/libs/tabler-icons/**', font)
        page = ctx.new_page()
        page.goto(URL + '/restaurants'); page.wait_for_selector('header', timeout=30000)
        return page

    page = session()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and 'Failed to load' not in m.text and 'socket' not in m.text.lower() and errors.append(m.text))
    menu = page.locator('[data-testid=admin-menu]')
    head = page.locator('header [data-testid=bell-count]')
    head.wait_for(timeout=10000)
    check('tepadagi qo‘ng‘iroqda son 2', head.inner_text() == '2')
    page.screenshot(path=f'{OUT}/bell.png', clip={'x': 0, 'y': 0, 'width': 390, 'height': 120})
    def open_menu():
        page.get_by_role('button', name='Menyu', exact=True).click(); menu.wait_for(); page.wait_for_timeout(350)
    open_menu()
    page.wait_for_timeout(600)
    page.screenshot(path=f'{OUT}/menu.png')
    routes = menu.locator('[data-category] [data-menu]').evaluate_all('els => els.map(e => e.dataset.menu)')
    check(f'barcha bandlar bo‘limlarda ({len(routes)})', len(routes) >= 30 and len(set(routes)) == len(routes))
    check('17 ta buyurtma belgisi', '17' in menu.locator('[data-quick="/orders"]').inner_text())
    check('qo‘ng‘iroqda o‘qilmagan xabarlar soni', menu.locator('[data-testid=bell-count]').inner_text() == '2')
    check('har bir band ≥48px', menu.locator('[data-category] [data-menu]').evaluate_all('els => els.every(e => e.offsetHeight >= 48)'))
    check('gorizontal toshmaydi', menu.evaluate("m => [...m.querySelectorAll('*')].every(e => e.getBoundingClientRect().right <= 391)"))

    s = menu.locator('[data-testid=menu-search]')
    s.fill('kuryer'); check('qidiruv natijasi', menu.locator('[data-testid=menu-results] [data-menu="/courier-accounts"]').count() == 1)
    s.fill('qqqq'); check('bo‘sh holat', menu.locator('[data-testid=menu-empty]').count() == 1)
    menu.get_by_role('button', name='Tozalash').click(); check('tozalangach bo‘limlar qaytadi', menu.locator('[data-category]').count() == 6)

    head = menu.locator('[data-category=money] > button')
    head.click(); page.wait_for_timeout(300)
    check('akkordeon yopiladi', not menu.locator('[data-menu="/billing"]').is_visible())
    menu.locator('[data-testid=menu-close]').click(); page.wait_for_timeout(400)
    check('X yopadi', menu.count() == 0)
    page.reload(); page.wait_for_selector('header'); open_menu()
    check('yopiq bo‘lim eslab qolinadi', head.get_attribute('aria-expanded') == 'false')
    head.click()

    menu.locator('[data-testid=quick-edit]').click()
    menu.get_by_role('button', name='Daromad: olib tashlash').click()
    menu.locator('[data-add="/users"]').click()
    menu.get_by_role('button', name='Mijozlar: yuqoriga').click()
    page.wait_for_timeout(300); page.screenshot(path=f'{OUT}/menu-edit.png')
    menu.get_by_role('button', name='Tayyor').click()
    order = lambda: menu.locator('[data-quick]').evaluate_all('els => els.map(e => e.dataset.quick)')
    want = ['/', '/orders', '/users', '/restaurants']
    check('tez kirish: olib tashlash, qo‘shish, tartib', order() == want)
    page.reload(); page.wait_for_selector('header'); open_menu()
    check('tez kirish tiklanadi', order() == want)

    menu.locator('[data-testid=menu-logout]').click()
    check('chiqishda tasdiqlash', page.get_by_text('Paneldan chiqasizmi?').count() == 1)
    page.get_by_role('button', name='Bekor').click()
    check('bekor qilinsa panelda qoladi', menu.count() == 1)

    menu.locator('[data-domain=wedding]').click()
    check('To‘yxona tabi o‘z bandlarini ko‘rsatadi (sahifa almashmaydi)', menu.locator('[data-category=wedding] [data-menu]').count() == 6 and page.url.endswith('/restaurants'))
    menu.locator('[data-testid=menu-close]').click(); page.wait_for_timeout(400); open_menu()
    check('oxirgi tab eslab qolinadi', menu.locator('[data-domain=wedding]').get_attribute('aria-selected') == 'true')
    menu.locator('[data-domain=lokma]').click()

    bad = []
    own = list(errors)
    for to in routes:
        # har safar toza sahifadan: soxta ma'lumot bilan boshqa sahifa yiqilsa ham tekshiruv davom etadi
        page.goto(URL + '/restaurants'); page.wait_for_selector('header'); open_menu()
        menu.locator(f'[data-category] [data-menu="{to}"]').click(); page.wait_for_timeout(350)
        path = page.url[len(URL):] or '/'
        if path.split('?')[0] != to or menu.count(): bad.append((to, path, menu.count()))
    check(f'har bir band o‘z sahifasini ochadi {bad[:3]}', not bad)

    check(f'menyuda konsol xatosi yo‘q {own[:2]}', not own)
    user.update({'role': 'staff', 'allowedPages': ['orders']})
    st = session(); st.get_by_role('button', name='Menyu', exact=True).click(); st.locator('[data-testid=admin-menu]').wait_for()
    got = st.locator('[data-category] [data-menu]').evaluate_all('els => els.map(e => e.dataset.menu)')
    check(f'xodim faqat ruxsatidagini ko‘radi {got}', set(got) == {'/orders', '/incidents'} and st.locator('[data-domain]').count() == 0 and st.locator('[data-quick]').evaluate_all('els => els.map(e => e.dataset.quick)') == ['/orders'])
    user.update({'role': 'admin'}); user.pop('allowedPages')

    small = session(320, 640); small.get_by_role('button', name='Menyu', exact=True).click(); small.locator('[data-testid=admin-menu]').wait_for(); small.wait_for_timeout(500)
    check('320px da toshmaydi', small.locator('[data-testid=admin-menu]').evaluate("m => [...m.querySelectorAll('*')].every(e => e.getBoundingClientRect().right <= 321)"))
    small.screenshot(path=f'{OUT}/menu320.png')
    b.close()
print('XATO:', failed) if failed else print('Hammasi o‘tdi')
sys.exit(1 if failed else 0)
