// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { App as RoutedApp } from "./App";
import { MemoryRouter } from "react-router-dom";
import type { AuthChangeEvent, Session, SupabaseClient } from "@supabase/supabase-js";
import { AuthServiceProvider } from "./features/auth/services/AuthServiceContext";
import { notConfiguredAuthService } from "./features/auth/services/notConfiguredAuthService";
import { createSupabaseAuthService } from "./features/auth/services/supabaseAuthService";
import type { AuthService } from "./features/auth/services/types";

function App({ path = "/", service = notConfiguredAuthService }: { path?: string; service?: AuthService }) {
  return (
    <MemoryRouter initialEntries={[path]}>
      <AuthServiceProvider service={service}>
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

describe("autenticação configurada", () => {
  const session = { user: { id: "analyst" } } as Session;

  function setup(initialSession: Session | null) {
    let notify!: (event: AuthChangeEvent, session: Session | null) => void;
    const auth = {
      getSession: vi.fn().mockResolvedValue({ data: { session: initialSession }, error: null }),
      onAuthStateChange: vi.fn((callback: typeof notify) => { notify = callback; }),
      signOut: vi.fn(async () => {
        notify("SIGNED_OUT", null);
        return { error: null };
      }),
      signInWithPassword: vi.fn(async () => {
        notify("SIGNED_IN", session);
        return { data: { session }, error: null };
      }),
      signUp: vi.fn(async () => {
        notify("SIGNED_IN", session);
        return { data: { session }, error: null };
      }),
      updateUser: vi.fn(async () => {
        notify("USER_UPDATED", session);
        return { error: null };
      }),
    };
    const service = createSupabaseAuthService({ auth } as unknown as Pick<SupabaseClient, "auth">);
    return { auth, service, notify };
  }

  it.each(["/app", "/app/rede/123", "/app/acoes/123"])("redireciona %s para o login sem sessão", async (path) => {
    const { service } = setup(null);
    render(<App path={path} service={service} />);
    expect(screen.getByRole("status").textContent).toBe("Verificando sessão…");
    expect(await screen.findByRole("heading", { name: "Bem-vindo de volta." })).toBeTruthy();
  });

  it("abre /app com sessão e volta ao login ao sair", async () => {
    const { service, auth } = setup(session);
    render(<App path="/app" service={service} />);
    expect(await screen.findByRole("heading", { name: "Maria S." })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(auth.signOut).toHaveBeenCalledOnce();
    expect(await screen.findByRole("heading", { name: "Bem-vindo de volta." })).toBeTruthy();
  });

  it.each([
    { path: "/login", submit: "Entrar na plataforma" },
    { path: "/cadastro", submit: "Criar minha conta" },
  ])("abre /app após enviar $path com sessão", async ({ path, submit }) => {
    const { service } = setup(null);
    const user = userEvent.setup();
    render(<App path={path} service={service} />);
    if (path === "/cadastro") {
      await user.type(screen.getByLabelText("Nome completo"), "Ana Ribeiro");
      await user.type(screen.getByLabelText("Nome da organização"), "Lookout");
      await user.type(screen.getByLabelText("Confirmar senha"), "SenhaForte1!");
    }
    await user.type(screen.getByRole("textbox", { name: /e-mail/i }), "analista@example.com");
    await user.type(screen.getByLabelText("Senha", { exact: true }), "SenhaForte1!");
    await user.click(screen.getByRole("button", { name: submit }));
    expect(await screen.findByRole("heading", { name: "Maria S." })).toBeTruthy();
  });

  it("permite redefinir a senha apenas com sessão de recuperação", async () => {
    const { auth, service, notify } = setup(session);
    const user = userEvent.setup();
    render(<App path="/redefinir-senha" service={service} />);
    expect(await screen.findByText(/link de recuperação inválido/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Salvar nova senha" })).toBeNull();
    act(() => notify("PASSWORD_RECOVERY", session));
    await user.type(screen.getByLabelText("Nova senha"), "SenhaForte1!");
    await user.type(screen.getByLabelText("Confirmar senha"), "SenhaForte1!");
    await user.click(screen.getByRole("button", { name: "Salvar nova senha" }));
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "SenhaForte1!" });
    expect(await screen.findByText("Sua senha foi alterada.")).toBeTruthy();
  });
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
    ["Entrar", "/login", "Bem-vindo de volta."],
    ["Cadastrar", "/cadastro", "Comece a proteger melhor."],
  ])("abre a tela existente pelo link %s da landing", async (link, href, heading) => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    const links = screen.getAllByRole("link", { name: link });
    expect(links.length).toBeGreaterThan(0);
    links.forEach((item) => expect(item.getAttribute("href")).toBe(href));
    const scrollTo = vi.mocked(window.scrollTo);
    scrollTo.mockClear();
    await user.click(links[0]);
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
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Do relato à quadrilha, numa tela só.",
    );
  });

  it("abre a lista de fontes recolhida ao seguir uma nota [N]", async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    const details = container.querySelector<HTMLDetailsElement>(".sources-details")!;
    expect(details.open).toBe(false);
    await user.click(screen.getByRole("link", { name: "Fonte 4: prazo do MED" }));
    expect(details.open).toBe(true);
  });

  it("preserva os cuidados dos números e identifica as fontes pendentes", () => {
    render(<App />);
    expect(screen.getByText("~9%")).toBeTruthy();
    expect(screen.getByText("52,3%")).toBeTruthy();
    expect(
      screen.getByText("Estimativa de uma empresa, não de órgão público."),
    ).toBeTruthy();
    expect(
      screen.getByText("Estimativa do time · não é dado de mercado"),
    ).toBeTruthy();
    // Números de mercado ficam com link para a fonte; os da demo, com o selo.
    document.querySelectorAll(".stat-card").forEach((card) => {
      expect(card.querySelector('a[href^="#fonte-"]')).not.toBeNull();
    });
    expect(screen.getAllByText(/Dados fictícios da demo/).length).toBeGreaterThan(4);
    expect(document.querySelectorAll('[id^="fonte-"]')).toHaveLength(13);
    expect(document.body.textContent).not.toContain("Citibank");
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
      within(nav).getByRole("link", { name: "Aplicação" }),
    );
    await user.click(within(nav).getByRole("link", { name: "Aplicação" }));
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("leva rotas desconhecidas para a landing e abre a área do analista em /app", () => {
    const { container, unmount } = render(<App path="/rota-inexistente" />);
    expect(container.querySelector(".landing-page")).not.toBeNull();
    unmount();
    render(<App path="/app" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Maria S.");
  });

  it("mostra o print que veio com o relato, amplia na página e inclui seus dados na ficha simulada", async () => {
    const user = userEvent.setup();
    const proto = HTMLDialogElement.prototype;
    const anterior = Object.getOwnPropertyDescriptors(proto);
    Object.defineProperties(proto, {
      showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
      close: { configurable: true, value(this: HTMLDialogElement) {
        this.open = false;
        this.dispatchEvent(new Event("close"));
      } },
    });
    try {
      const { container } = render(<App path="/app" />);
      expect(screen.queryByRole("button", { name: /novo relato/i })).toBeNull();
      expect(container.querySelector("input[type=file]")).toBeNull();
      await user.click(screen.getByRole("button", { name: /Relato com print/ }));
      expect(screen.getByRole("img", { name: "Print 1 enviado pela vítima" }).getAttribute("src")).toMatch(/^data:image\/png;base64,iVBORw0KGgo/);
      const ampliar = screen.getByRole("button", { name: "Ampliar print 1" });
      await user.click(ampliar);
      const dialog = screen.getByRole("dialog", { name: "Print do relato" });
      expect(within(dialog).getByRole("img", { name: "Print ampliado" })).toBeTruthy();
      fireEvent(dialog, new Event("cancel", { cancelable: true }));
      expect(screen.queryByRole("dialog")).toBeNull();
      await user.click(ampliar);
      await user.click(screen.getByRole("button", { name: "Fechar print" }));
      expect(screen.queryByRole("dialog")).toBeNull();
      await user.click(screen.getByRole("button", { name: "Estruturar com IA" }));
      expect(await screen.findByText("Ficha estruturada", {}, { timeout: 3500 })).toBeTruthy();
      expect(screen.getByText("+55 11 91234-5678")).toBeTruthy();
      expect(screen.getByText("suporte@exemplo.invalid")).toBeTruthy();
      expect(screen.getByText(/^R\$\s*350$/)).toBeTruthy();
      expect(screen.getByText(/15:10/)).toBeTruthy();
      expect(screen.getByText(/telefone, chave Pix, valor e horário vieram do print/)).toBeTruthy();
      expect(screen.getByRole("button", { name: "Ampliar print 1" })).toBeTruthy();
    } finally {
      for (const nome of ["showModal", "close"]) {
        if (anterior[nome]) Object.defineProperty(proto, nome, anterior[nome]);
        else Reflect.deleteProperty(proto, nome);
      }
    }
  });

  it("preserva os quatro vínculos de Maria S. e o acesso à rede LK-07", async () => {
    const user = userEvent.setup();
    render(<App path="/app" />);
    expect(screen.getByRole("heading", { name: "Maria S." })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Estruturar com IA" }));
    expect(await screen.findByText(/Ligado a 4 casos/, {}, { timeout: 3500 })).toBeTruthy();
    expect(screen.getByText("Rede LK-07")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Abrir a rede em 3D" })).toBeTruthy();
  });

  it("leva o CTA final ao cadastro e volta ao site pelas telas de autenticação", async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    const finalCta = within(container.querySelector<HTMLElement>("#para-times")!).getByRole("link", { name: "Cadastrar" });
    expect(screen.getByRole("link", { name: "Ver a aplicação" }).getAttribute("href")).toBe("#aplicacao");
    await user.click(finalCta);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Comece a proteger melhor.");
    await user.click(screen.getByRole("link", { name: "Voltar ao site" }));
    expect(container.querySelector(".landing-page")).not.toBeNull();
    await user.click(screen.getAllByRole("link", { name: "Entrar" })[0]);
    await user.click(screen.getByRole("link", { name: "Lookout — página inicial" }));
    expect(container.querySelector(".landing-page")).not.toBeNull();
  });

  it("não coleta dados e só abre o canal explícito do piloto", () => {
    const { container } = render(<App />);
    expect(container.querySelectorAll("form, input, textarea").length).toBe(0);
    const pilot = screen.getByRole("link", {
      name: /Conversar sobre um piloto/,
    });
    expect(pilot.getAttribute("href")).toMatch(
      /^https:\/\/github.com\/PMGmenegon\/Lookout\/issues\/new\?/,
    );
    expect(pilot.getAttribute("rel")).toContain("noopener");
  });
});
