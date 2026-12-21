import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmptyState } from "./empty-state";

describe("EmptyState", () => {
  it("muestra el título y la descripción", () => {
    const html = renderToStaticMarkup(
      createElement(EmptyState, {
        title: "No hay eventos todavía",
        description: "Cuando haya eventos en el campus, aparecerán aquí.",
      }),
    );
    expect(html).toContain("No hay eventos todavía");
    expect(html).toContain("Cuando haya eventos en el campus");
  });

  it("muestra la acción cuando se pasa una", () => {
    const html = renderToStaticMarkup(
      createElement(EmptyState, {
        title: "Sin resultados",
        action: createElement("a", { href: "/" }, "Volver al mapa"),
      }),
    );
    expect(html).toContain("Volver al mapa");
  });
});
