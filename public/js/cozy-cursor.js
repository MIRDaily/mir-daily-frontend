;(function () {
  'use strict';

  var el = document.getElementById('cozy-cursor');
  if (!el) return;

  var state = 'idle';
  var alive = false;
  var mouseX = -50;
  var mouseY = -50;
  var dragTimer = null;
  var rootEl = document.documentElement;
  var hiddenByScrollbar = false;

  function readEnabled() {
    try {
      var stored = localStorage.getItem('mirdaily.cozyCursorEnabled');
      if (stored === 'false') return false;
      if (stored === 'true') return true;
    } catch (error) {}
    return rootEl.getAttribute('data-cozy-cursor') !== 'off';
  }

  function applyEnabled(enabled) {
    rootEl.setAttribute('data-cozy-cursor', enabled ? 'on' : 'off');
    if (!enabled) {
      alive = false;
      hiddenByScrollbar = false;
      clearTimeout(dragTimer);
      el.classList.remove('is-hover', 'is-active', 'is-pulsing', 'is-dragging');
      state = 'idle';
      el.style.opacity = '0';
    }
  }

  function syncOpacity() {
    var opacity = alive && !hiddenByScrollbar ? '1' : '0';
    if (el.style.opacity !== opacity) el.style.opacity = opacity;
  }

  function setState(next) {
    if (next === state) return;
    el.classList.remove('is-hover', 'is-active', 'is-pulsing', 'is-dragging');
    if (next === 'hover') el.classList.add('is-hover');
    if (next === 'active') el.classList.add('is-active');
    state = next;
  }

  function resolve(target) {
    if (!target || !target.closest) return 'idle';
    if (target.closest('[data-cursor="hover"]')) return 'hover';
    if (
      target.closest(
        'a, button, [role="button"], [tabindex]:not([tabindex="-1"]), input[type="submit"], select, .cursor-pointer'
      )
    ) {
      return 'hover';
    }
    return 'idle';
  }

  function updatePos() {
    el.style.transform =
      'translate3d(' + (mouseX - 3).toFixed(1) + 'px,' +
      (mouseY - 1).toFixed(1) + 'px, 0)';
  }

  function pulse() {
    el.classList.remove('is-pulsing');
    void el.offsetWidth;
    el.classList.add('is-pulsing');
  }

  function isScrollable(node) {
    if (!node || node === document.body || node === document.documentElement) return false;
    if (!node.clientHeight || !node.clientWidth) return false;
    if (node.scrollHeight <= node.clientHeight && node.scrollWidth <= node.clientWidth) return false;
    var style = window.getComputedStyle(node);
    var overflowY = style.overflowY;
    var overflowX = style.overflowX;
    var canScrollY = (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') && node.scrollHeight > node.clientHeight;
    var canScrollX = (overflowX === 'auto' || overflowX === 'scroll' || overflowX === 'overlay') && node.scrollWidth > node.clientWidth;
    return canScrollY || canScrollX;
  }

  function nearestScrollableAncestor(target) {
    var node = target;
    while (node && node !== document.body && node !== document.documentElement) {
      if (node.nodeType === 1 && isScrollable(node)) return node;
      node = node.parentElement;
    }
    return null;
  }

  // ── ¿El puntero está sobre una barra de scroll? (ahí se oculta el guijarro) ──
  // Rendimiento (02/12/2026): antes se medía en CADA movimiento del ratón (el ancho útil de la ventana y,
  // subiendo por los antepasados del elemento, sus altos, anchos y estilos). Si algo se estaba animando,
  // cada medida obligaba a recalcular el diseño de la página: ~4 ms por movimiento. Ahora las medidas se
  // guardan: la de la ventana hasta que cambia de tamaño, y la del contenedor con scroll hasta que el
  // puntero entra en otro elemento o algo se desplaza. Mismo resultado.
  var vista = null; // { w, h }: clientWidth y clientHeight del documento
  var zona; // undefined = sin medir; null = sin contenedor con scroll; si no, sus medidas
  var zonaDe = null; // el elemento para el que se midió `zona`

  function invalidarMedidas() {
    vista = null;
    zona = undefined;
    zonaDe = null;
  }

  function medirZona(target) {
    zonaDe = target;
    var scrollable = nearestScrollableAncestor(target);
    if (!scrollable) {
      zona = null;
      return;
    }
    var rect = scrollable.getBoundingClientRect();
    zona = {
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      clientWidth: scrollable.clientWidth,
      clientHeight: scrollable.clientHeight,
      hasV: scrollable.scrollHeight > scrollable.clientHeight,
      hasH: scrollable.scrollWidth > scrollable.clientWidth,
    };
  }

  function isOverScrollbar(target, x, y) {
    if (!vista) vista = { w: rootEl.clientWidth, h: rootEl.clientHeight };
    var viewportHasVScroll = window.innerWidth > vista.w;
    var viewportHasHScroll = window.innerHeight > vista.h;
    if (viewportHasVScroll && x >= vista.w) return true;
    if (viewportHasHScroll && y >= vista.h) return true;

    if (zona === undefined || zonaDe !== target) medirZona(target);
    if (!zona) return false;
    if (x < zona.left || x > zona.right || y < zona.top || y > zona.bottom) return false;
    if (zona.hasV && x >= zona.left + zona.clientWidth) return true;
    if (zona.hasH && y >= zona.top + zona.clientHeight) return true;
    return false;
  }

  function syncScrollbarVisibility(target, x, y) {
    var nextHidden = isOverScrollbar(target, x, y);
    if (nextHidden === hiddenByScrollbar) return;
    hiddenByScrollbar = nextHidden;
    syncOpacity();
  }

  // Lo que mueve el diseño invalida las medidas: desplazar la página o cualquier caja, redimensionar, o
  // que la página cambie de alto (aparece o desaparece su barra de scroll).
  document.addEventListener('scroll', invalidarMedidas, { capture: true, passive: true });
  window.addEventListener('resize', invalidarMedidas);
  if (typeof ResizeObserver === 'function') {
    var observador = new ResizeObserver(invalidarMedidas);
    observador.observe(rootEl);
    if (document.body) observador.observe(document.body);
  }

  // ── Movimiento: una sola actualización por fotograma ──
  // El ratón puede mandar varios eventos por fotograma; el guijarro se coloca una vez, con el último.
  var pendiente = 0;
  var ultimoTarget = null;

  function aplicarMovimiento() {
    pendiente = 0;
    syncScrollbarVisibility(ultimoTarget, mouseX, mouseY);
    syncOpacity();
    updatePos();
    if (!el.classList.contains('is-active')) {
      setState(resolve(ultimoTarget));
    }
  }

  function programarMovimiento() {
    if (!pendiente) pendiente = requestAnimationFrame(aplicarMovimiento);
  }

  // Antes de un clic, salir o entrar: lo pendiente se aplica ya, para que todo pase en el mismo orden que antes.
  function vaciarMovimiento() {
    if (!pendiente) return;
    cancelAnimationFrame(pendiente);
    aplicarMovimiento();
  }

  function clearPressState(target) {
    clearTimeout(dragTimer);
    el.classList.remove('is-active', 'is-dragging');
    setState(resolve(target || document.elementFromPoint(mouseX, mouseY)));
  }

  document.addEventListener(
    'mousemove',
    function (e) {
      if (!readEnabled()) return;
      mouseX = e.clientX;
      mouseY = e.clientY;
      ultimoTarget = e.target;
      if (!alive) {
        alive = true;
      }
      programarMovimiento();
    },
    { passive: true }
  );

  document.addEventListener(
    'mouseover',
    function (e) {
      if (!readEnabled()) return;
      mouseX = e.clientX;
      mouseY = e.clientY;
      ultimoTarget = e.target;
      programarMovimiento();
    },
    { passive: true }
  );

  document.addEventListener('mousedown', function () {
    if (!readEnabled()) return;
    vaciarMovimiento();
    if (hiddenByScrollbar) return;
    el.classList.remove('is-hover');
    el.classList.add('is-active');
    state = 'active';
    pulse();
    dragTimer = setTimeout(function () {
      el.classList.add('is-dragging');
    }, 250);
  });

  document.addEventListener('mouseup', function (e) {
    if (!readEnabled()) return;
    vaciarMovimiento();
    clearPressState(e.target);
  });

  window.addEventListener('pointerup', function () {
    if (!readEnabled()) return;
    vaciarMovimiento();
    clearPressState(document.elementFromPoint(mouseX, mouseY));
  });

  window.addEventListener('blur', function () {
    if (!readEnabled()) return;
    vaciarMovimiento();
    clearPressState(document.elementFromPoint(mouseX, mouseY));
  });

  document.addEventListener('mouseleave', function () {
    if (!readEnabled()) return;
    vaciarMovimiento();
    alive = false;
    hiddenByScrollbar = false;
    clearTimeout(dragTimer);
    el.classList.remove('is-dragging');
    syncOpacity();
  });

  document.addEventListener('mouseenter', function () {
    if (!readEnabled()) return;
    vaciarMovimiento();
    alive = true;
    syncOpacity();
  });

  window.addEventListener('storage', function (event) {
    if (event.key === 'mirdaily.cozyCursorEnabled') {
      applyEnabled(readEnabled());
    }
  });

  applyEnabled(readEnabled());
})();
