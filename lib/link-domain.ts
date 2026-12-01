export function normalizeLinkHostname(value: string) {
  const source = value.trim().toLowerCase();
  if (!source) throw new Error('Informe o domínio.');

  let parsed: URL;
  try {
    parsed = new URL(source.includes('://') ? source : `https://${source}`);
  } catch {
    throw new Error('Informe um domínio válido, como meusite.com.');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('O domínio precisa usar HTTP ou HTTPS.');
  }
  if (
    parsed.username ||
    parsed.password ||
    parsed.port ||
    parsed.pathname !== '/' ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error(
      'Informe somente o domínio, sem página, parâmetros ou senha.',
    );
  }

  const hostname = parsed.hostname.replace(/\.$/, '');
  if (
    hostname.length > 253 ||
    !hostname.includes('.') ||
    !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(
      hostname,
    )
  ) {
    throw new Error('Informe um domínio válido, como meusite.com.');
  }
  return hostname;
}
