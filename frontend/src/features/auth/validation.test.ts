import { describe, expect, it } from 'vitest';
import { passwordStrength, validateEmail, validateLogin, validateSignup } from './validation';

const validSignup = {
  fullName: 'Ana Souza',
  email: 'ana.souza@exemplo.com',
  organization: 'Fintech Exemplo',
  password: 'Senha#2026',
  confirmPassword: 'Senha#2026',
};

describe('validateEmail', () => {
  it('exige valor', () => {
    expect(validateEmail('')).toBe('Informe seu e-mail.');
    expect(validateEmail('   ')).toBe('Informe seu e-mail.');
  });

  it('rejeita formatos inválidos', () => {
    for (const v of ['ana', 'ana@', 'ana@exemplo', 'ana @exemplo.com', '@exemplo.com', 'ana@exemplo.c']) {
      expect(validateEmail(v), v).toMatch(/e-mail válido/);
    }
  });

  it('aceita e-mails válidos (com espaços nas pontas)', () => {
    expect(validateEmail('ana.souza@exemplo.com')).toBeUndefined();
    expect(validateEmail('  analista+fraude@exemplo.com.br ')).toBeUndefined();
  });
});

describe('passwordStrength', () => {
  it('senha vazia não tem nível', () => {
    expect(passwordStrength('')).toEqual({ score: 0, label: '', unmet: [] });
  });

  it('senha curta nunca passa de Fraca', () => {
    expect(passwordStrength('Ab1#').score).toBe(1);
    expect(passwordStrength('Ab1#').unmet).toContain('pelo menos 8 caracteres');
  });

  it('sobe de nível conforme os critérios', () => {
    expect(passwordStrength('abcdefgh').label).toBe('Fraca');
    expect(passwordStrength('abcdefg1').label).toBe('Razoável');
    expect(passwordStrength('Abcdefg1').label).toBe('Boa');
    expect(passwordStrength('Abcdef1#').label).toBe('Forte');
    expect(passwordStrength('Abcdef1#').unmet).toEqual([]);
  });
});

describe('validateLogin', () => {
  it('exige e-mail e senha', () => {
    expect(validateLogin({ email: '', password: '' })).toEqual({
      email: 'Informe seu e-mail.',
      password: 'Informe sua senha.',
    });
  });

  it('não valida força da senha no login', () => {
    expect(validateLogin({ email: 'ana@exemplo.com', password: 'x' })).toEqual({});
  });
});

describe('validateSignup', () => {
  it('aceita um cadastro válido', () => {
    expect(validateSignup(validSignup)).toEqual({});
  });

  it('exige nome e sobrenome', () => {
    expect(validateSignup({ ...validSignup, fullName: '' }).fullName).toBe('Informe seu nome completo.');
    expect(validateSignup({ ...validSignup, fullName: 'Ana' }).fullName).toBe('Digite seu nome completo.');
  });

  it('exige organização', () => {
    expect(validateSignup({ ...validSignup, organization: '  ' }).organization).toBeDefined();
  });

  it('valida tamanho e força da senha', () => {
    expect(validateSignup({ ...validSignup, password: 'Ab1#', confirmPassword: 'Ab1#' }).password).toMatch(
      /pelo menos 8/,
    );
    expect(
      validateSignup({ ...validSignup, password: 'abcdefgh', confirmPassword: 'abcdefgh' }).password,
    ).toMatch(/mais forte/);
  });

  it('confere a confirmação de senha', () => {
    expect(validateSignup({ ...validSignup, confirmPassword: '' }).confirmPassword).toBe('Confirme sua senha.');
    expect(validateSignup({ ...validSignup, confirmPassword: 'Outra#2026' }).confirmPassword).toBe(
      'As senhas não coincidem.',
    );
  });
});
