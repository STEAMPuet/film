// Встановлює тему до того, як сторінка з'явиться на екрані.
// 1) Якщо користувач уже обирав тему — беремо її з localStorage.
// 2) Інакше — підлаштовуємося під системну тему (світла / темна).
(function () {
    // Позначка, що JavaScript працює: CSS ховає картки для анімації появи
    // лише за наявності цього класу, тож без JS картки завжди видно.
    document.documentElement.classList.add('js');

    let theme = null;

    try {
        theme = localStorage.getItem('theme');
    } catch (error) {
        // localStorage може бути недоступний (наприклад, у приватному режимі)
    }

    if (theme !== 'light' && theme !== 'dark') {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        theme = prefersDark ? 'dark' : 'light';
    }

    document.documentElement.setAttribute('data-theme', theme);
})();
