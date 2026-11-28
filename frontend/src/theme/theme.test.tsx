// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import html from '../../index.html?raw';
import { App } from '../App';

function mount(path = '/') {
  return render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('tema público', () => {
  it.each(['/', '/login', '/cadastro', '/login/', '/cadastro/', '/LOGIN/', '/CADASTRO/'])('inicia escuro sem preferência em %s', (path) => {
    mount(path);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('button', { name: 'Ativar modo claro' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('alterna pelo teclado, salva a escolha e a restaura após remontar', async () => {
    const user = userEvent.setup();
    const { unmount } = mount('/login');
    const toggle = screen.getByRole('button', { name: 'Ativar modo claro' });
    toggle.focus();
    await user.keyboard('{Enter}');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem('lookout-tema')).toBe('light');
    unmount();
    mount('/cadastro');
    expect(document.documentElement.dataset.theme).toBe('light');
    await user.click(screen.getByRole('button', { name: 'Ativar modo escuro' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('lookout-tema')).toBe('dark');
  });

  it('mantém a escolha entre as três rotas e isola a recuperação de senha', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole('button', { name: 'Ativar modo claro' }));
    await user.click(screen.getByRole('link', { name: 'Entrar' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    await user.click(screen.getByRole('link', { name: 'Esqueci minha senha' }));
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(screen.queryByRole('button', { name: /Ativar modo/ })).toBeNull();
    expect(localStorage.getItem('lookout-tema')).toBe('light');
    await user.click(screen.getByRole('link', { name: 'Voltar ao site' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    await user.click(screen.getAllByRole('link', { name: 'Cadastrar' })[0]);
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it.each(['/recuperar-senha', '/recuperar-senha/', '/RECUPERAR-SENHA/', '/app'])('não aplica o tema salvo nem mostra alternância em %s', (path) => {
    localStorage.setItem('lookout-tema', 'light');
    mount(path);
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(screen.queryByRole('button', { name: /Ativar modo/ })).toBeNull();
  });

  it('funciona quando leituras e escritas do storage falham', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    const user = userEvent.setup();
    mount('/login');
    expect(document.documentElement.dataset.theme).toBe('dark');
    await user.click(screen.getByRole('button', { name: 'Ativar modo claro' }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});

describe('bootstrap antes do React', () => {
  const script = html.match(/<script>([\s\S]*?)<\/script>/)![1];
  const bootstrap = (path: string) => new Function('location', script)({ pathname: path });

  it.each(['/', '/login', '/cadastro', '/login/', '/cadastro/', '/LOGIN/', '/CADASTRO/'])('aplica a preferência antes da montagem em %s', (path) => {
    localStorage.setItem('lookout-tema', 'light');
    bootstrap(path);
    expect(document.documentElement.dataset.theme).toBe('light');
  });
  it('ignora valores inválidos e storage indisponível', () => {
    localStorage.setItem('lookout-tema', 'invalid');
    bootstrap('/');
    expect(document.documentElement.dataset.theme).toBe('dark');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    bootstrap('/login');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
  it.each(['/recuperar-senha', '/recuperar-senha/', '/app', '/app/rede/123', '/cadastro/extra'])('não interfere em %s', (path) => {
    localStorage.setItem('lookout-tema', 'light');
    bootstrap(path);
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
  });
});
