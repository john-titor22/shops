(function () {
  var S = window.SHOP || {};
  function track(meta, tiktok, data) {
    try { if (window.fbq) fbq('track', meta, data); } catch (e) {}
    try { if (window.ttq) ttq.track(tiktok, data); } catch (e) {}
  }
  var t = S.track || {};
  if (t.view) track('ViewContent', 'ViewContent', { content_ids: [t.view.id], content_name: t.view.name, content_type: 'product', value: t.view.value, currency: 'MAD' });
  if (t.purchase) {
    var k = 'p_' + t.purchase.ref, seen = false;
    try { seen = sessionStorage.getItem(k); sessionStorage.setItem(k, '1'); } catch (e) {}
    if (!seen) track('Purchase', 'PlaceAnOrder', { content_ids: [t.purchase.id], content_type: 'product', value: t.purchase.value, currency: 'MAD', num_items: t.purchase.qty });
  }

  var form = document.getElementById('order');
  if (!form) return;
  var total = document.getElementById('total');
  var fee = +form.getAttribute('data-fee') || 0;
  var cur = form.getAttribute('data-cur');
  var radios = form.querySelectorAll('input[name=offer]');
  function fmt(n) { return n.toLocaleString('fr-MA') + ' ' + cur; }
  function sync() {
    for (var i = 0; i < radios.length; i++) {
      radios[i].parentNode.classList.toggle('on', radios[i].checked);
      if (radios[i].checked) {
        total.textContent = fmt(+radios[i].getAttribute('data-price') + fee);
        // keep the floating button in step with the chosen offer / size
        var st = document.querySelector('.sticky[data-label]');
        if (st) st.textContent = st.getAttribute('data-label') + ' · ' + total.textContent;
      }
    }
  }
  for (var i = 0; i < radios.length; i++) radios[i].addEventListener('change', sync);
  sync();

  var started = false;
  form.addEventListener('focusin', function () {
    if (started) return;
    started = true;
    track('InitiateCheckout', 'InitiateCheckout', { content_ids: [form.product.value], currency: 'MAD' });
  });
  // iOS Safari restores the page from back-forward cache with the button still disabled
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    var b = form.querySelector('button[type=submit]');
    b.disabled = false;
    if (b.getAttribute('data-label')) b.textContent = b.getAttribute('data-label');
  });
  form.addEventListener('submit', function () {
    var b = form.querySelector('button[type=submit]');
    // disable after the browser has captured the form data
    b.setAttribute('data-label', b.textContent);
    setTimeout(function () { b.disabled = true; b.textContent = b.getAttribute('data-sending'); }, 0);
  });

  // Hide the sticky button while the form is on screen.
  var sticky = document.querySelector('.sticky');
  if (sticky && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { sticky.classList.toggle('off', e[0].isIntersecting); }, { threshold: 0.15 }).observe(form);
  }
  if (form.querySelector('.bad, .err')) form.scrollIntoView();
})();
