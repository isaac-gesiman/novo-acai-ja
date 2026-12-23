export const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;
export const PASSWORD_MESSAGE =
  'A senha deve ter entre 8 e 128 caracteres, com pelo menos uma letra e um número.';
export const PHONE_REGEX = /^[0-9+\-()\s]{8,20}$/;
export const PHONE_MESSAGE = 'Telefone inválido. Use DDD e número, por exemplo (11) 99999-9999.';
