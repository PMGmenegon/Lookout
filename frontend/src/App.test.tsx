// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { App as RoutedApp } from "./App";
import { MemoryRouter } from "react-router-dom";
import { AuthServiceProvider } from "./features/auth/services/AuthServiceContext";
import { notConfiguredAuthService } from "./features/auth/services/notConfiguredAuthService";

function App({ path = "/" }: { path?: string }) {
  return (
    <MemoryRouter initialEntries={[path]}>
      <AuthServiceProvider service={notConfiguredAuthService}>
        <RoutedApp />
      </AuthServiceProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("landing pública", () => {
  it.each([
    ["/login", "Bem-vindo de volta."],
    ["/cadastro", "Comece a proteger melhor."],
    ["/recuperar-senha", "Recupere seu acesso."],
  ])("preserva a tela existente em %s", (path, heading) => {
    const { container } = render(<App path={path} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(heading);
    expect(container.querySelector(".landing-page")).toBeNull();
  });

  it.each([
    ["Entrar", "Bem-vindo de volta."],
    ["Criar conta", "Comece a proteger melhor."],
  ])("abre a tela existente pelo link %s da landing", async (link, heading) => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    const scrollTo = vi.mocked(window.scrollTo);
    scrollTo.mockClear();
    await user.click(screen.getByRole("link", { name: link }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: "instant" });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(heading);
    expect(container.querySelector(".landing-page")).toBeNull();
    expect(document.body.classList.contains("motion-ready")).toBe(false);
  });

  it("mantém todas as âncoras de navegação e fontes válidas", () => {
    const { container } = render(<App />);
    const anchors =
      container.querySelectorAll<HTMLAnchorElement>('a[href^="#"]');
    expect(anchors.length).toBeGreaterThan(20);
    anchors.forEach((anchor) => {
      expect(
        document.getElementById(anchor.hash.slice(1)),
        anchor.hash,
      ).not.toBeNull();
    });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "O Banco Central segue a conta.A gente segue o golpista.",
    );
  });

  it("preserva os cuidados dos números e identifica as fontes pendentes", () => {
    render(<App />);
    expect(screen.getByText("~9%")).toBeTruthy();
    expect(screen.getByText("52,3%")).toBeTruthy();
    expect(screen.getByText("Um caso, não uma média.")).toBeTruthy();
    expect(
      screen.getByText("Estimativa de uma empresa, não de órgão público."),
    ).toBeTruthy();
    expect(screen.getByText("Estimativa do time")).toBeTruthy();
    expect(
      screen.getByText("Mede o valor fraudado, não a perda do banco."),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Caso de treinamento do Banco Central · referência pendente",
      ),
    ).toBeTruthy();
    expect(document.body.classList.contains("motion-ready")).toBe(false);
  });

  it("abre e fecha o menu com teclado, Escape e links sem backend", async () => {
    const user = userEvent.setup();
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    const button = screen.getByRole("button", { name: "Abrir menu" });
    await user.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    await user.keyboard("{Escape}");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
    await user.keyboard("{Enter}");
    const nav = screen.getByRole("navigation");
    await user.tab();
    expect(document.activeElement).toBe(
      within(nav).getByRole("link", { name: "Problema" }),
    );
    await user.click(within(nav).getByRole("link", { name: "Problema" }));
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("leva rotas desconhecidas para a landing e abre a área do analista em /app", () => {
    const { container, unmount } = render(<App path="/rota-inexistente" />);
    expect(container.querySelector(".landing-page")).not.toBeNull();
    unmount();
    render(<App path="/app" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Maria S.");
  });

  it("leva o botão do piloto ao cadastro e volta ao site pelas telas de autenticação", async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    const pilotCtas = screen.getAllByRole("link", { name: /Quero participar do piloto/ });
    expect(pilotCtas.length).toBe(2);
    await user.click(pilotCtas[0]);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Comece a proteger melhor.");
    await user.click(screen.getByRole("link", { name: "Voltar ao site" }));
    expect(container.querySelector(".landing-page")).not.toBeNull();
    await user.click(screen.getByRole("link", { name: "Entrar" }));
    await user.click(screen.getByRole("link", { name: "Lookout — página inicial" }));
    expect(container.querySelector(".landing-page")).not.toBeNull();
  });

  it("não coleta dados e só abre o canal explícito do piloto", () => {
    const { container } = render(<App />);
    expect(container.querySelectorAll("form, input, textarea").length).toBe(0);
    const pilot = screen.getByRole("link", {
      name: /Vamos conversar sobre um piloto/,
    });
    expect(pilot.getAttribute("href")).toMatch(
      /^https:\/\/github.com\/PMGmenegon\/Lookout\/issues\/new\?/,
    );
    expect(pilot.getAttribute("rel")).toContain("noopener");
  });
});
