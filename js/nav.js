// サイトメニュー：横並び／ハンバーガーの切り替えと、開け閉め
const nav = document.getElementById('site-nav');

if (nav) {
  const toggle = nav.querySelector('.nav-toggle');
  const always = nav.dataset.mode === 'burger';                  // このページはいつもハンバーガー？
  const narrow = window.matchMedia('(max-width: 768px)');         // スマホくらいの幅？

  function setOpen(open) {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'メニューを閉じる' : 'メニューを開く');
  }

  function updateMode() {
    const burger = always || narrow.matches;
    nav.classList.toggle('is-burger', burger);
    if (!burger) setOpen(false);                                   // 横並びに戻ったら、開いた状態は解除
  }

  toggle.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
  nav.querySelectorAll('.nav-link').forEach((link) => {
    link.addEventListener('click', () => setOpen(false));          // 選んだら閉じる
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && nav.classList.contains('is-open')) {
      setOpen(false);
      toggle.focus();
    }
  });

  narrow.addEventListener('change', updateMode);                   // 画面幅が変わったら切り替え
  updateMode();
}