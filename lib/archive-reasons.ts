export const archiveReasons = [
  'Página derrubada ou suspensa',
  'Restrição de conta',
  'Baixo desempenho',
  'Problema de acesso',
  'Mudança de estratégia',
  'Outro',
] as const;

export const missingArchiveReason = 'Motivo não informado';

export function parseArchiveReason(value: unknown) {
  const input = value as { reason?: unknown; detail?: unknown } | null;
  const reason = archiveReasons.find((item) => item === input?.reason);
  if (!reason) throw new Error('Selecione um motivo de arquivamento.');
  const detail = typeof input?.detail === 'string' ? input.detail.trim() : '';
  if (detail.length > 500)
    throw new Error('O detalhe deve ter até 500 caracteres.');
  return { reason, detail };
}

export type ArchiveReason = ReturnType<typeof parseArchiveReason>;
