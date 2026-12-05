(function () {
  const html = document.documentElement;
  try {
    const saved = localStorage.getItem('shoppingTheme');
    if (saved === 'light' || saved === 'dark') html.setAttribute('data-bs-theme', saved);
  } catch (error) {
    // O tema ainda pode ser alternado nesta sessão se o armazenamento estiver indisponível.
  }

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('themeToggle');
    if (!button) return;
    button.addEventListener('click', () => {
      const next = html.getAttribute('data-bs-theme') === 'dark' ? 'light' : 'dark';
      html.setAttribute('data-bs-theme', next);
      try {
        localStorage.setItem('shoppingTheme', next);
      } catch (error) {
        // A alternância visual funciona mesmo sem persistência.
      }
    });
  });
})();
