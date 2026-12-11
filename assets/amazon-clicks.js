/* Clics salientes a Amazon, medidos con la API nativa de GoatCounter.
   El nombre del evento es el valor de data-amazon-event (por ejemplo
   amazon-click/ardi-es). No empieza por «/»: GoatCounter lo rechazaría.
   No se llama a preventDefault ni se espera al recuento: el enlace se abre
   al momento, en otra pestaña o en la misma. Si GoatCounter no está
   (bloqueador, red), el clic sigue adelante y no hay error. */
(function () {
  "use strict";

  function send(link) {
    var path = link.getAttribute("data-amazon-event");
    if (!path || path.charAt(0) === "/") return false;
    if (!window.goatcounter || typeof window.goatcounter.count !== "function") return false;
    var label = link.getAttribute("aria-label") || link.textContent || path;
    window.goatcounter.count({
      path: path,
      title: String(label).replace(/\s+/g, " ").trim().slice(0, 200),
      event: true,
      no_session: true
    });
    return true;
  }

  function track(link) {
    try {
      if (send(link)) return;
    } catch (e) {
      return;
    }
    window.setTimeout(function () {
      try { send(link); } catch (e) {}
    }, 400);
  }

  function linkFrom(event) {
    var node = event.target;
    if (!node || typeof node.closest !== "function") return null;
    return node.closest("a[data-amazon-event]");
  }

  document.addEventListener("click", function (event) {
    var link = linkFrom(event);
    if (link) track(link);
  }, true);

  document.addEventListener("auxclick", function (event) {
    if (event.button !== 1) return;
    var link = linkFrom(event);
    if (link) track(link);
  }, true);
})();
