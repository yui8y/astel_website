import { paperTexture } from './paper.js';

// 決まったクラスの要素を作って、親に入れる
function make(tag, className, parent, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  if (parent) parent.appendChild(el);
  return el;
}

// 黒塗りの棒を足す（本当の文字は入れない）
function addRedaction(parent, length) {
  const bar = make('span', 'redacted', parent, '█'.repeat(length));
  bar.setAttribute('role', 'img');
  bar.setAttribute('aria-label', '黒塗り');
  bar.style.transform = `rotate(${(Math.random() - 0.5) * 2}deg)`; // ほんの少し傾けて、手で塗った感じに
}

// 文章を入れる。{{ }} で囲んだ部分と、null は黒塗りにする
// {{ }} → 黒塗り、<< >> → 赤字
function fillText(el, text) {
  if (text === null) { addRedaction(el, 6); return; }

  String(text)
    .split(/(\{\{[\s\S]+?\}\}|<<[\s\S]+?>>)/)
    .forEach((part) => {
      if (part.startsWith('{{') && part.endsWith('}}')) {
        addRedaction(el, Array.from(part.slice(2, -2)).length);
      } else if (part.startsWith('<<') && part.endsWith('>>')) {
        const span = make('span', 'profile-warning', el);
        fillText(span, part.slice(2, -2));   // 赤字の中でも黒塗りが使える
      } else if (part) {
        el.append(part);
      }
    });
}

// プロフィールを開く（閉じたら onClose を呼ぶ）
export function showProfile(profile, { onClose } = {}) {
  const lastFocus = document.activeElement;

  const backdrop = make('div', 'profile-backdrop', document.body);
  const sheet = make('div', 'profile-sheet', backdrop);   // 影と傾きの担当
  const card = make('section', 'profile-card', sheet);    // 紙そのもの
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-label', `${profile.name}の記録`);
  card.style.backgroundImage = `url(${paperTexture()})`;
  card.style.setProperty('--accent', profile.color); // この人の色

  // 背景の透かし（エンブレム）
  if (profile.emblem) {
    const emblem = make('img', 'profile-emblem', card);
    emblem.src = profile.emblem;
    emblem.alt = '';
    emblem.setAttribute('aria-hidden', 'true');
  }

  // ===== 上の帯（左に会社名と番号、右に×） =====
  const header = make('header', 'profile-header', card);
  make('span', 'profile-company', header, 'LIMBUS COMPANY');
  make('span', 'profile-number', header, profile.number);
  const closeButton = make('button', 'profile-close', header, '×');
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', '閉じる');

  // ===== はんこ（データにあるときだけ） =====
  if (profile.stamp) make('span', 'profile-stamp', card, profile.stamp);

  // ===== 上半分：写真（左）と項目（右） =====
  const top = make('div', 'profile-top', card);

  const photo = make('div', 'profile-photo', top);         // テープで留めた写真
  const portrait = make('div', 'profile-portrait', photo);
  for (const mark of [190, 180, 170, 160]) make('span', 'profile-mark', portrait, String(mark));
  if (profile.portrait) {
    const img = make('img', null, portrait);
    img.src = profile.portrait;
    img.alt = `${profile.name}の写真`;
  } else {
    make('div', 'profile-silhouette', portrait);
  }

  const facts = make('dl', 'profile-facts', top);
  const row = (label, value) => {
    make('dt', null, facts, label);
    fillText(make('dd', null, facts), value);
  };
  row('氏名', profile.name);
  row('生年月日', profile.reading);
  for (const [label, value] of profile.facts) row(label, value);


  (profile.notes ?? []).forEach(({ title, text, by }) => {
    if (title) make('h3', 'profile-section-title', card, title);

    if (by) {
      const saying = make('figure', 'profile-saying', card);
      const body = make('blockquote', 'profile-saying-text', saying);
      fillText(body, `「${text}」`);
      make('figcaption', 'profile-saying-by', saying, `――${by}`);
      return;
    }

    const body = make('p', 'profile-section-text', card);
    fillText(body, text);
  });

  // ===== 画面に収まらなければ縮める =====
  function fit() {
    const byHeight = (window.innerHeight - 48) / sheet.offsetHeight;
    const byWidth = (window.innerWidth - 32) / sheet.offsetWidth;
    sheet.style.setProperty('--fit', Math.min(1, byHeight, byWidth));
  }

  // ===== 閉じる =====
  function close() {
    backdrop.classList.remove('is-open');
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', fit);
    setTimeout(() => {
      backdrop.remove();
      if (lastFocus) lastFocus.focus();
      if (onClose) onClose();
    }, 300);
  }
  function onKey(event) {
    if (event.key === 'Escape') close();
  }

  closeButton.addEventListener('click', close);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) close();
  });
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', fit);

  requestAnimationFrame(() => {
    fit();
    backdrop.classList.add('is-open');
    closeButton.focus();
  });

  return { close };
}