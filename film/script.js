/* =========================================================
   Мої улюблені фільми — логіка сторінки
   Дані про фільми лежать у films.js (масив FILMS).
   ========================================================= */

const root = document.documentElement;
const modal = document.querySelector('.modal');
let currentId = null; // id фільму, відкритого в модальному вікні
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;


/* ---------- Збереження в localStorage ---------- */

function loadData(key, fallback) {
    try {
        const value = JSON.parse(localStorage.getItem(key));
        return value ?? fallback;
    } catch (error) {
        return fallback; // localStorage недоступний або дані зіпсовані
    }
}

function saveData(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
        // якщо localStorage недоступний — дані просто не збережуться
    }
}

// Мої оцінки { id: 1..5 }, обране та «переглянути ще раз» — масиви id
const ratings = loadData('ratings', {});
const favorites = new Set(loadData('favorites', []));
const watchlist = new Set(loadData('watchlist', []));


/* ---------- Перемикач світлої / темної теми ---------- */

const themeToggle = document.querySelector('.theme-toggle');

function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    themeToggle.setAttribute('aria-pressed', theme === 'dark');
}

// Синхронізуємо кнопку з темою, яку вже встановив theme.js
applyTheme(root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');

themeToggle.addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try {
        localStorage.setItem('theme', next); // тема зберігається рядком, як у theme.js
    } catch (error) {
        // ігноруємо
    }
});


/* ---------- 1. Створення карток із шаблону ---------- */

const template = document.querySelector('#card-template');
const filmsById = new Map(FILMS.map((film) => [film.id, film]));
const cardsById = new Map();

function genreName(genre) {
    return document.querySelector('#' + genre + ' .genre__title').textContent;
}

function createCard(film, index) {
    const card = template.content.firstElementChild.cloneNode(true);
    card.dataset.id = film.id;
    card.dataset.index = index; // початковий порядок — для сортування «за замовчуванням»

    const img = card.querySelector('.card__img');
    img.src = film.poster;
    img.alt = 'Постер фільму «' + film.title + '»';
    img.width = film.width;   // розміри наперед — сторінка не «стрибає» під час завантаження
    img.height = film.height;

    // Скелетон: мерехтлива заглушка зникає, коли постер завантажився
    const poster = card.querySelector('.card__poster');
    const stopLoading = () => poster.classList.remove('card__poster--loading');
    if (img.complete && img.naturalWidth > 0) {
        stopLoading();
    } else {
        img.addEventListener('load', stopLoading, { once: true });
        img.addEventListener('error', stopLoading, { once: true });
    }

    card.querySelector('.card__year').textContent = film.year;
    card.querySelector('.card__open').textContent = film.title;
    card.querySelector('.card__meta').textContent = film.directorLabel + ': ' + film.director;
    card.querySelector('.card__text').textContent = film.short;
    card.querySelector('.rating').setAttribute('aria-label', 'Моя оцінка фільму «' + film.title + '»');
    card.querySelectorAll('.rating__star').forEach((star) => {
        star.setAttribute('aria-label', 'Оцінка ' + star.dataset.value + ' з 5');
    });

    return card;
}

FILMS.forEach((film, index) => {
    const card = createCard(film, index);
    cardsById.set(film.id, card);
    document.querySelector('#' + film.genre + ' .cards').append(card);
    updateMarks(film.id);
});


/* ---------- 5, 6. Оцінки, обране, «переглянути ще раз» ---------- */

// Оновлює зірки та кнопки і в картці, і в модальному вікні (якщо відкрито цей фільм)
function updateMarks(id) {
    const film = filmsById.get(id);
    const places = [cardsById.get(id)];
    if (currentId === id) {
        places.push(modal);
    }

    places.forEach((place) => {
        const rating = ratings[id] || 0;
        place.querySelectorAll('.rating__star').forEach((star) => {
            const value = Number(star.dataset.value);
            star.classList.toggle('rating__star--on', value <= rating);
            star.setAttribute('aria-pressed', value === rating);
        });

        const fav = place.querySelector('.mark--fav');
        const isFav = favorites.has(id);
        fav.setAttribute('aria-pressed', isFav);
        fav.setAttribute('aria-label', (isFav ? 'Прибрати з обраного: ' : 'Додати в обране: ') + film.title);

        const watch = place.querySelector('.mark--watch');
        const inList = watchlist.has(id);
        watch.setAttribute('aria-pressed', inList);
        watch.setAttribute('aria-label', (inList ? 'Прибрати зі списку «Переглянути ще раз»: ' : 'Додати до списку «Переглянути ще раз»: ') + film.title);
    });
}

// Повертає true, якщо клік був по зірці або кнопці-позначці
function handleMarkClick(target, id) {
    const star = target.closest('.rating__star');
    if (star) {
        const value = Number(star.dataset.value);
        // Повторний клік по тій самій оцінці — скидає її
        if (ratings[id] === value) {
            delete ratings[id];
        } else {
            ratings[id] = value;
        }
        saveData('ratings', ratings);
        updateMarks(id);
        if (state.sort === 'rating') {
            applyFilters();
        }
        return true;
    }

    const toggles = [
        ['.mark--fav', favorites, 'favorites'],
        ['.mark--watch', watchlist, 'watchlist']
    ];
    for (const [selector, set, key] of toggles) {
        if (target.closest(selector)) {
            if (set.has(id)) {
                set.delete(id);
            } else {
                set.add(id);
            }
            saveData(key, [...set]);
            updateMarks(id);
            applyFilters(); // фільм міг зникнути з фільтра «Обране»
            return true;
        }
    }
    return false;
}

// Делегування: один обробник на всі картки (вони переставляються при сортуванні)
document.querySelector('main').addEventListener('click', (event) => {
    const card = event.target.closest('.card');
    if (!card) {
        return;
    }
    if (handleMarkClick(event.target, card.dataset.id)) {
        return;
    }
    // Клік у проміжок між зірками чи кнопками не має відкривати вікно
    if (event.target.closest('.rating, .card__marks')) {
        return;
    }
    openModal(card.dataset.id); // клік по будь-якому іншому місцю картки
});


/* ---------- 1, 2, 6. Пошук, фільтри та сортування ---------- */

// Єдиний стан фільтрів — усі елементи керування лише змінюють його і викликають applyFilters()
const state = {
    query: '',
    genre: 'all',
    list: null,        // null | 'favorites' | 'watchlist'
    sort: 'default'
};

const searchInput = document.querySelector('.search__input');
const sortSelect = document.querySelector('.sort__select');
const genreChips = document.querySelectorAll('.chip--genre');
const listChips = document.querySelectorAll('.chip--list');
const statusText = document.querySelector('.toolbar__status');
const emptyBlock = document.querySelector('.empty');
const sections = document.querySelectorAll('.genre');

function matchesFilters(film) {
    if (state.genre !== 'all' && film.genre !== state.genre) {
        return false;
    }
    if (state.list === 'favorites' && !favorites.has(film.id)) {
        return false;
    }
    if (state.list === 'watchlist' && !watchlist.has(film.id)) {
        return false;
    }
    if (state.query) {
        const text = [film.title, film.director, film.cast, film.year].join(' ').toLowerCase();
        return text.includes(state.query);
    }
    return true;
}

const sorters = {
    'default': (a, b) => a.dataset.index - b.dataset.index,
    'year-desc': (a, b) => filmsById.get(b.dataset.id).year - filmsById.get(a.dataset.id).year,
    'year-asc': (a, b) => filmsById.get(a.dataset.id).year - filmsById.get(b.dataset.id).year,
    'title': (a, b) => filmsById.get(a.dataset.id).title.localeCompare(filmsById.get(b.dataset.id).title, 'uk'),
    'rating': (a, b) => (ratings[b.dataset.id] || 0) - (ratings[a.dataset.id] || 0) || a.dataset.index - b.dataset.index
};

function applyFilters() {
    let visibleCount = 0;

    cardsById.forEach((card, id) => {
        const visible = matchesFilters(filmsById.get(id));
        card.hidden = !visible;
        if (visible) {
            visibleCount++;
        }
    });

    // Сортування: заново додаємо картки в потрібному порядку (append переміщує елемент).
    // Переставляємо лише якщо порядок справді змінився — інакше анімація появи
    // програвалася б знову, а кнопка, на якій стоїть фокус, його втратила б.
    sections.forEach((section) => {
        const container = section.querySelector('.cards');
        const current = [...container.children];
        const sorted = [...current].sort(sorters[state.sort]);

        if (sorted.some((card, i) => card !== current[i])) {
            const focused = document.activeElement;
            container.append(...sorted);
            if (focused && focused.isConnected && document.activeElement !== focused) {
                focused.focus({ preventScroll: true }); // повертаємо фокус на місце
            }
        }

        // Ховаємо секцію, якщо в ній не лишилося жодної картки
        section.hidden = !sorted.some((card) => !card.hidden);
    });

    emptyBlock.hidden = visibleCount > 0;
    statusText.textContent = 'Показано ' + visibleCount + ' з ' + FILMS.length;

    // Синхронізуємо кнопки з поточним станом
    genreChips.forEach((chip) => chip.setAttribute('aria-pressed', chip.dataset.genre === state.genre));
    listChips.forEach((chip) => chip.setAttribute('aria-pressed', chip.dataset.list === state.list));

    updateActiveLink();
}

function resetFilters() {
    state.query = '';
    state.genre = 'all';
    state.list = null;
    state.sort = 'default';
    searchInput.value = '';
    sortSelect.value = 'default';
    applyFilters();
}

searchInput.addEventListener('input', () => {
    state.query = searchInput.value.trim().toLowerCase();
    applyFilters();
});

sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value;
    applyFilters();
});

genreChips.forEach((chip) => {
    chip.addEventListener('click', () => {
        state.genre = chip.dataset.genre;
        applyFilters();
    });
});

listChips.forEach((chip) => {
    chip.addEventListener('click', () => {
        // Повторне натискання вимикає фільтр
        state.list = state.list === chip.dataset.list ? null : chip.dataset.list;
        applyFilters();
    });
});

document.querySelector('.empty__reset').addEventListener('click', resetFilters);


/* ---------- Бургер-меню ---------- */

const burger = document.querySelector('.burger');
const nav = document.querySelector('.nav');
const navLinks = document.querySelectorAll('.nav__link');

function setMenu(open) {
    nav.classList.toggle('nav--open', open);
    burger.classList.toggle('burger--open', open);
    burger.setAttribute('aria-expanded', open);
    burger.setAttribute('aria-label', open ? 'Закрити меню' : 'Відкрити меню');
}

burger.addEventListener('click', () => {
    setMenu(!nav.classList.contains('nav--open'));
});

navLinks.forEach((link) => {
    link.addEventListener('click', () => {
        setMenu(false);
        // Якщо секцію приховано фільтром — скидаємо фільтри, щоб було куди прокрутити
        const section = document.querySelector(link.getAttribute('href'));
        if (section.hidden) {
            resetFilters();
        }
    });
});

document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        setMenu(false);
    }
});


/* ---------- Підсвітка активного пункту меню ---------- */

function updateActiveLink() {
    // Секція активна, коли її верх піднявся вище третини екрана
    const line = window.innerHeight / 3;
    let currentSection = null;

    sections.forEach((section) => {
        // Приховані секції пропускаємо: у них top = 0, і вони «підсвітилися» б помилково
        if (!section.hidden && section.getBoundingClientRect().top <= line) {
            currentSection = section.id;
        }
    });

    navLinks.forEach((link) => {
        const isActive = link.getAttribute('href') === '#' + currentSection;
        link.classList.toggle('nav__link--active', isActive);
        if (isActive) {
            link.setAttribute('aria-current', 'true');
        } else {
            link.removeAttribute('aria-current');
        }
    });
}


/* ---------- Анімація появи карток (щоразу при прокрутці) ---------- */

if ('IntersectionObserver' in window) {
    const cardObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.intersectionRatio >= 0.15) {
                entry.target.classList.add('card--visible');
            } else if (!entry.isIntersecting) {
                // Повністю пішла з екрана — ховаємо, щоб анімація програлася знову.
                // Різні пороги (15% / 0%) не дають картці «блимати» біля краю екрана.
                entry.target.classList.remove('card--visible');
            }
        });
    }, {
        threshold: [0, 0.15],
        rootMargin: '0px 0px -40px 0px'
    });

    cardsById.forEach((card) => cardObserver.observe(card));
} else {
    cardsById.forEach((card) => card.classList.add('card--visible'));
}


/* ---------- 11. 3D-нахил картки за курсором ---------- */

// Лише для миші (не для сенсорних екранів) і якщо анімації не вимкнено в системі
if (window.matchMedia('(hover: hover) and (pointer: fine)').matches && !reducedMotion) {
    cardsById.forEach((card) => {
        card.addEventListener('pointermove', (event) => {
            const rect = card.getBoundingClientRect();
            const x = (event.clientX - rect.left) / rect.width - 0.5;  // від -0.5 до 0.5
            const y = (event.clientY - rect.top) / rect.height - 0.5;
            // CSS-змінні, які використовує transform у style.css
            card.style.setProperty('--ry', (x * 12).toFixed(2) + 'deg');
            card.style.setProperty('--rx', (y * -12).toFixed(2) + 'deg');
        });

        card.addEventListener('pointerleave', () => {
            card.style.setProperty('--rx', '0deg');
            card.style.setProperty('--ry', '0deg');
        });
    });
}


/* ---------- Модальне вікно (3, 4, 7, 10) ---------- */

const modalBg = modal.querySelector('.modal__bg');
const modalImg = modal.querySelector('.modal__img');
const trailerVideo = modal.querySelector('.trailer__video');
const trailerPlay = modal.querySelector('.trailer__play');
const trailerLink = modal.querySelector('.trailer__link');
const shareButton = modal.querySelector('.modal__share');

// Фільми, між якими можна гортати: лише видимі, у поточному порядку на сторінці
function visibleIds() {
    return [...document.querySelectorAll('.card:not([hidden])')].map((card) => card.dataset.id);
}

function openModal(id) {
    const film = filmsById.get(id);
    if (!film) {
        return;
    }
    currentId = id;
    removeTrailer();

    // Колір жанру: клас секції (напр. genre--drama) задає змінну --accent
    modal.className = 'modal genre--' + film.genre;

    modalBg.src = film.poster;
    modalImg.src = film.poster;
    modalImg.alt = 'Постер фільму «' + film.title + '»';
    modal.querySelector('.modal__genre').textContent = genreName(film.genre) + ' · ' + film.year;
    modal.querySelector('.modal__title').textContent = film.title;
    modal.querySelector('.modal__meta').textContent = film.directorLabel + ': ' + film.director;
    modal.querySelector('.modal__country').textContent = film.country;
    modal.querySelector('.modal__duration').textContent = film.duration + ' хв';
    modal.querySelector('.modal__cast').textContent = film.cast;
    modal.querySelector('.modal__description').textContent = film.description;
    trailerLink.href = 'https://www.youtube.com/watch?v=' + film.trailer;
    shareButton.textContent = '🔗 Скопіювати посилання';

    // Лічильник «3 / 16» і кнопки гортання
    const ids = visibleIds();
    const position = ids.indexOf(id);
    modal.querySelector('.modal__counter').textContent =
        position >= 0 ? (position + 1) + ' / ' + ids.length : '';

    updateMarks(id);

    // 4. Посилання на фільм: змінюємо адресу без перезавантаження й без нового запису в історії
    history.replaceState(null, '', '#film-' + id);

    if (!modal.open) {
        modal.showModal();
    }
    modal.scrollTop = 0;
}

// 3. Гортання: крок -1 (попередній) або +1 (наступний), по колу
function showSibling(step) {
    const ids = visibleIds();
    if (ids.length === 0) {
        return;
    }
    const position = ids.indexOf(currentId);
    const next = (position + step + ids.length) % ids.length;
    openModal(ids[next]);
}

modal.querySelector('.modal__prev').addEventListener('click', () => showSibling(-1));
modal.querySelector('.modal__next').addEventListener('click', () => showSibling(1));

modal.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') {
        showSibling(-1);
    } else if (event.key === 'ArrowRight') {
        showSibling(1);
    }
});

// Оцінки та позначки всередині вікна
modal.addEventListener('click', (event) => {
    if (event.target === modal) {
        modal.close(); // клік по затемненому фону
        return;
    }
    if (currentId) {
        handleMarkClick(event.target, currentId);
    }
});

modal.querySelector('.modal__close').addEventListener('click', () => modal.close());

// Подія close спрацьовує за будь-якого закриття: ×, фон, Escape
modal.addEventListener('close', () => {
    removeTrailer();
    currentId = null;
    history.replaceState(null, '', location.href.split('#')[0]);
});

// 7. Трейлер: iframe створюємо лише після натискання, щоб не вантажити YouTube даремно
function removeTrailer() {
    trailerVideo.replaceChildren();
    trailerVideo.classList.remove('trailer__video--on');
    trailerPlay.hidden = false;
}

trailerPlay.addEventListener('click', () => {
    const film = filmsById.get(currentId);
    const iframe = document.createElement('iframe');
    iframe.src = 'https://www.youtube-nocookie.com/embed/' + film.trailer + '?autoplay=1&rel=0';
    iframe.title = 'Трейлер фільму «' + film.title + '»';
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;
    trailerVideo.replaceChildren(iframe);
    trailerVideo.classList.add('trailer__video--on');
    trailerPlay.hidden = true;
});

// 4. Копіювання посилання на фільм
shareButton.addEventListener('click', async () => {
    try {
        await navigator.clipboard.writeText(location.href);
        shareButton.textContent = '✅ Посилання скопійовано';
    } catch (error) {
        shareButton.textContent = '⚠️ Не вдалося скопіювати';
    }
});

// 4. Відкриття фільму за адресою виду index.html#film-matrix
function openFromHash() {
    const match = location.hash.match(/^#film-(.+)$/);
    if (match && filmsById.has(match[1])) {
        openModal(match[1]);
    }
}

window.addEventListener('hashchange', openFromHash);


/* ---------- 8. Випадковий фільм ---------- */

const randomButton = document.querySelector('.random');
const randomText = randomButton.querySelector('.random__text');

randomButton.addEventListener('click', () => {
    // Обираємо серед фільмів, що зараз видно (з урахуванням фільтрів)
    const ids = visibleIds().length > 0 ? visibleIds() : FILMS.map((film) => film.id);
    const winner = ids[Math.floor(Math.random() * ids.length)];
    const defaultText = 'Що подивитися сьогодні?';

    if (reducedMotion) {
        openModal(winner);
        return;
    }

    // «Рулетка»: назви швидко змінюються на кнопці й поступово сповільнюються
    randomButton.disabled = true;
    let step = 0;
    const totalSteps = 14;

    function spin() {
        step++;
        const id = step < totalSteps ? ids[Math.floor(Math.random() * ids.length)] : winner;
        randomText.textContent = filmsById.get(id).title;

        if (step < totalSteps) {
            setTimeout(spin, 40 + step * step * 2); // кожен крок трохи довший
        } else {
            setTimeout(() => {
                randomButton.disabled = false;
                randomText.textContent = defaultText;
                openModal(winner);
            }, 500);
        }
    }

    spin();
});


/* ---------- Кнопка «нагору» і 9. смуга прогресу прокрутки ---------- */

const toTop = document.querySelector('.to-top');
const progress = document.querySelector('.progress');

function updateScrollUi() {
    toTop.classList.toggle('to-top--visible', window.scrollY > 400);

    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    progress.value = maxScroll > 0 ? (window.scrollY / maxScroll) * 100 : 0;
}

function onScroll() {
    updateScrollUi();
    updateActiveLink();
}

window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', onScroll);


/* ---------- Старт ---------- */

applyFilters();
onScroll();
openFromHash();
