import { logTelegramDelivery, type Profile } from '@/db';

async function sendTelegramMessage(
  eventKind: 'checkout' | 'sale',
  referenceId: string,
  text: string,
) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) {
    await logTelegramDelivery({ eventKind, referenceId, status: 'disabled' });
    return false;
  }

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(8_000),
      },
    );
    if (!response.ok) {
      throw new Error(`Telegram respondeu HTTP ${response.status}`);
    }
    await logTelegramDelivery({ eventKind, referenceId, status: 'sent' });
    return true;
  } catch (error) {
    await logTelegramDelivery({
      eventKind,
      referenceId,
      status: 'failed',
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

export function notifyCheckoutTest(referenceId: string) {
  return sendTelegramMessage(
    'checkout',
    referenceId,
    [
      '🧪 TESTE DE CHECKOUT',
      'Página: TESTE',
      'Status: notificações do ClickAtlas funcionando',
      'Este teste não entra nas métricas do painel.',
    ].join('\n'),
  );
}

function countryLabel(code: string) {
  if (!/^[A-Z]{2}$/.test(code) || code === 'XX') return 'Não identificado';
  const flag = String.fromCodePoint(
    ...Array.from(code).map((character) => 127397 + character.charCodeAt(0)),
  );
  try {
    const name = new Intl.DisplayNames(['pt-BR'], { type: 'region' }).of(code);
    return `${flag} ${name || code}`;
  } catch {
    return `${flag} ${code}`;
  }
}

export function notifyCheckout(
  profile: Profile,
  clickId: string,
  country = 'XX',
) {
  return sendTelegramMessage(
    'checkout',
    clickId,
    [
      '🛒 CHECKOUT INICIADO',
      `Página: ${profile.name}`,
      `Perfil do Facebook: ${profile.facebookProfile}`,
      `SubID: ${profile.subid}`,
      `Oferta: ${profile.offerName}`,
      `País: ${countryLabel(country)}`,
      `Clique: ${clickId}`,
    ].join('\n'),
  );
}

export function notifySale(input: {
  profile: Profile | null;
  rawSubid?: string;
  orderId: string;
  commissionAmount: number;
  conversionType: string;
  isUpsell: boolean;
  country?: string;
}) {
  return sendTelegramMessage(
    'sale',
    `${input.orderId}:${input.conversionType}`,
    [
      '💰 VENDA CONFIRMADA',
      `Página: ${input.profile?.name ?? 'Não identificada'}`,
      `Perfil do Facebook: ${input.profile?.facebookProfile ?? 'Não identificado'}`,
      `SubID: ${input.profile?.subid ?? input.rawSubid ?? 'não informado'}`,
      `Oferta: ${input.profile?.offerName ?? 'Não identificada'}`,
      `Pedido: ${input.orderId}`,
      `Comissão: US$ ${input.commissionAmount.toFixed(2)}`,
      `País: ${countryLabel(input.country ?? 'XX')}`,
      `Conversão: ${input.conversionType}`,
      `Upsell: ${input.isUpsell ? 'sim' : 'não'}`,
    ].join('\n'),
  );
}
