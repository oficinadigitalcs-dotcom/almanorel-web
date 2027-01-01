/* Eventos de GoatCounter, sin frenar el enlace.
   El path no empieza por «/»: GoatCounter reserva esa forma para las páginas.
   Siempre event: true y no_session: true, para que cada clic cuente.
   No se llama a preventDefault. Si count() ya está, usa su sendBeacon.
   Si el script aún no ha llegado, se intenta un beacon al mismo endpoint.
   Si GoatCounter está bloqueado, el clic sigue y no hay excepción.

   Nombres:
   - data-substack-event, por ejemplo substack-click/lecturas (también cuentos, laminas, menu)
   - data-amazon-event, por ejemplo amazon-click/ardi-es
   - lamina-descarga/<lámina>, en cualquier PDF de lámina o ficha
   - laminas-a-blog/<artículo> (o /indice), desde el rincón de /laminas-ardi/
   - descubre-nav/…, en la navegación de /descubre/ (no en los libros) */
(function () {
  "use strict";

  function clean(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function here() {
    var path = location.pathname.replace(/\/index\.html$/i, "/");
    if (path.length > 1 && path.charAt(path.length - 1) !== "/") path += "/";
    return path;
  }

  function abs(href) {
    try {
      return new URL(href, location.href);
    } catch (err) {
      return null;
    }
  }

  function endpoint() {
    var node = document.querySelector("script[data-goatcounter]");
    return node ? node.getAttribute("data-goatcounter") : "";
  }

  function deliver(path, title) {
    if (!path || path.charAt(0) === "/") return false;
    var label = clean(title || path).slice(0, 200);
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({
          path: path,
          title: label,
          event: true,
          no_session: true
        });
        return true;
      }
    } catch (err) {}
    try {
      var base = endpoint();
      if (!base || !navigator.sendBeacon) return false;
      var query = "?p=" + encodeURIComponent(path) +
        "&t=" + encodeURIComponent(label) +
        "&e=true&ns=true";
      return navigator.sendBeacon(base + query) === true;
    } catch (err2) {
      return false;
    }
  }

  function track(path, title, keepsPage) {
    var sent = false;
    try {
      sent = deliver(path, title);
    } catch (err) {
      sent = false;
    }
    if (sent || !keepsPage) return;
    window.setTimeout(function () {
      try { deliver(path, title); } catch (err) {}
    }, 400);
  }

  function keepsPage(event, link) {
    if (event.type === "auxclick") return true;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return true;
    if (typeof event.button === "number" && event.button !== 0) return true;
    var target = (link.getAttribute("target") || "").toLowerCase();
    if (target && target !== "_self") return true;
    if (link.hasAttribute("download")) return true;
    return false;
  }

  function linkFrom(event) {
    var node = event.target;
    if (!node) return null;
    if (node.nodeType === 3) node = node.parentNode;
    if (!node || typeof node.closest !== "function") return null;
    return node.closest("a[href]");
  }

  function pdfFile(url) {
    var file = url.pathname.split("/").pop() || "";
    try { file = decodeURIComponent(file); } catch (err) {}
    if (!/\.pdf$/i.test(file)) return "";
    return file;
  }

  function sheetSlug(file) {
    var base = file.replace(/\.pdf$/i, "").toLowerCase();
    base = base.replace(/_+/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "");
    base = base.replace(/-a4$/, "");
    var slug = base.replace(/^(lamina|ficha)-/, "");
    if (!slug) slug = base;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return "";
    return slug;
  }

  function looksLikeSheet(file) {
    var base = file.replace(/\.pdf$/i, "").toLowerCase().replace(/_+/g, "-");
    return /^(lamina|ficha)-/.test(base);
  }

  function onSheetPage() {
    var path = here();
    return path === "/laminas-ardi/" ||
      /^\/ficha-ardi-[a-z0-9-]+\/$/.test(path) ||
      /^\/lamina-ardi-[a-z0-9-]+\/$/.test(path);
  }

  function genericDownload(label) {
    return /^descargar(\s+(la|el))?(\s+(l[aá]mina|ficha))?(\s+en)?\s+a4\b/i.test(label);
  }

  function sheetTitle(link) {
    var card = link.closest("article.lamina");
    var heading = card ? card.querySelector("h3") : null;
    var label = clean(link.textContent);
    if (heading) {
      var name = clean(heading.textContent);
      if (/rumano/i.test(label)) name += " (versión en rumano)";
      return name;
    }
    if (label && !genericDownload(label)) return label.replace(/\s*\(pdf\)\s*$/i, "");
    var h1 = document.querySelector("h1");
    if (h1) return clean(h1.textContent);
    return label;
  }

  function sheetEvent(link) {
    var url = abs(link.getAttribute("href"));
    if (!url) return null;
    var file = pdfFile(url);
    if (!file) return null;
    if (!onSheetPage() && !looksLikeSheet(file)) return null;
    var slug = sheetSlug(file);
    if (!slug) return null;
    return { path: "lamina-descarga/" + slug, title: sheetTitle(link) };
  }

  function blogEvent(link) {
    if (here() !== "/laminas-ardi/") return null;
    if (!link.closest("#rincon-padres")) return null;
    var url = abs(link.getAttribute("href"));
    if (!url || url.hostname !== location.hostname) return null;
    var path = url.pathname.replace(/\/index\.html$/i, "/");
    if (/\/blog\/?$/.test(path)) {
      if (url.hash) return null;
      return {
        path: "laminas-a-blog/indice",
        title: clean(link.textContent) || "Más lecturas en el blog"
      };
    }
    var match = path.match(/\/blog\/([a-z0-9-]+)\.html$/i);
    if (!match) return null;
    var heading = link.querySelector("h3");
    var title = heading ? clean(heading.textContent) : clean(link.textContent);
    return { path: "laminas-a-blog/" + match[1].toLowerCase(), title: title || match[1] };
  }

  function bit(link, selector, fallback) {
    var node = link.querySelector(selector);
    if (node) return clean(node.textContent) || fallback;
    return clean(link.textContent) || fallback;
  }

  function featureTitle(link) {
    var card = link.closest("article");
    var heading = card ? card.querySelector("h2") : null;
    if (heading) return clean(heading.textContent);
    return "Último artículo";
  }

  function dirPath(url) {
    var path = url.pathname.replace(/\/index\.html$/i, "/");
    if (!/\.html$/i.test(path) && path.charAt(path.length - 1) !== "/") path += "/";
    return path;
  }

  function descubreEvent(link) {
    if (here() !== "/descubre/") return null;
    if (link.closest("header, footer")) return null;
    var url = abs(link.getAttribute("href"));
    if (!url || url.hostname !== location.hostname) return null;
    var path = dirPath(url);
    var hash = (url.hash || "").replace(/^#/, "");
    if (/\/blog\/$/.test(path) && hash === "familia")
      return { path: "descubre-nav/cat-familia", title: bit(link, ".topic-name", "Educación en familia") };
    if (/\/blog\/$/.test(path) && hash === "pareja")
      return { path: "descubre-nav/cat-pareja", title: bit(link, ".topic-name", "Relaciones de pareja") };
    if (/\/blog\/$/.test(path) && hash === "emociones")
      return { path: "descubre-nav/cat-emociones", title: bit(link, ".topic-name", "Crecimiento personal") };
    if (/\/blog\/$/.test(path) && !hash)
      return { path: "descubre-nav/todos-articulos", title: bit(link, ".topic-name", "Todos los artículos") };
    if (/\/laminas-ardi\/$/.test(path))
      return { path: "descubre-nav/laminas-ardi", title: bit(link, ".free-name", "Láminas gratuitas de Ardi") };
    if (/\/blog\/[a-z0-9-]+\.html$/i.test(path) && link.closest("article.feature"))
      return { path: "descubre-nav/ultimo-articulo", title: featureTitle(link) };
    return null;
  }

  function resolve(link) {
    var substack = link.getAttribute("data-substack-event");
    if (substack) {
      return { path: substack, title: clean(link.textContent || substack) };
    }
    var amazon = link.getAttribute("data-amazon-event");
    if (amazon) {
      var label = link.getAttribute("aria-label") || link.textContent || amazon;
      return { path: amazon, title: clean(label) };
    }
    return sheetEvent(link) || blogEvent(link) || descubreEvent(link);
  }

  function onActivate(event) {
    if (event.type === "auxclick" && event.button !== 1) return;
    var link = linkFrom(event);
    if (!link) return;
    var info = null;
    try {
      info = resolve(link);
    } catch (err) {
      return;
    }
    if (!info || !info.path || info.path.charAt(0) === "/") return;
    track(info.path, info.title, keepsPage(event, link));
  }

  document.addEventListener("click", onActivate, true);
  document.addEventListener("auxclick", onActivate, true);
})();
