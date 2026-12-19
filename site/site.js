// The direct Windows download remains in the versions section on all devices.
const copyForPC = document.querySelector('.copy-for-pc');
if (navigator.clipboard?.writeText) {
  copyForPC.hidden = false;
  let reset;
  copyForPC.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(new URL('#versions', location.href).href);
      copyForPC.textContent = 'Скопировано ✓';
      clearTimeout(reset);
      reset = setTimeout(() => { copyForPC.textContent = 'Скопировать ссылку для ПК'; }, 2400);
    } catch {
      location.hash = 'versions';
    }
  });
}

const cards = [...document.querySelectorAll('.roster button')];
const profile = document.querySelector('.profile');
function selectUnit(kind) {
  for (const card of cards) card.setAttribute('aria-pressed', card.dataset.unit === kind);
  const info = document.getElementById('info-' + kind);
  profile.replaceChildren(info.content.cloneNode(true));
}
for (const item of document.querySelectorAll('[data-unit]')) {
  item.addEventListener('click', () => selectUnit(item.dataset.unit));
}

const gallery = document.querySelector('.battle');
const preview = gallery.querySelector('img');
const viewer = document.querySelector('#viewer');
const slides = document.querySelectorAll('.steps button');
for (const slide of slides) {
  slide.addEventListener('click', () => {
    for (const other of slides) other.setAttribute('aria-pressed', slide === other);
    preview.src = './' + slide.dataset.slide;
    preview.alt = slide.querySelector('span').firstChild.textContent;
  });
}
gallery.addEventListener('click', () => {
  const enlarged = viewer.querySelector('img');
  enlarged.src = preview.src;
  enlarged.alt = preview.alt;
  viewer.showModal();
});
viewer.addEventListener('click', (event) => {
  if (event.target === viewer || event.target.closest('button')) viewer.close();
});

const sparks = document.querySelector('.sparks');
for (let n = 0; n < 23; n++) {
  const ember = document.createElement('i');
  ember.style.left = ((n * 37) % 97) + '%';
  ember.style.bottom = ((n * 11) % 43) + '%';
  ember.style.animationDelay = -((n * 1.7) % 6) + 's';
  sparks.append(ember);
}
