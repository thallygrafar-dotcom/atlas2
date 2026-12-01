import webPush from 'web-push';
import {
  deletePushSubscription,
  listPushSubscriptions,
  type Profile,
} from '@/db';

type PushPayload = {
  title: string;
  body: string;
  url: string;
  tag: string;
};

const SALE_TITLES = [
  'Nova Venda! O Atlas Tá Girando!',
  'Nova Venda! O Banco Que Lute!',
  'Nova Venda! O Império Cresce!',
  'Nova Venda! Chuva de Dólares!',
  'Nova Venda! O Dólar Cantou!',
  'Nova Venda! O Dólar Cantou!',
] as const;

function saleTitle(orderId: string) {
  let hash = 0;
  for (const character of orderId) {
    hash = (hash * 31 + character.charCodeAt(0)) | 0;
  }
  return SALE_TITLES[(hash >>> 0) % SALE_TITLES.length];
}

function countryLabel(code: string) {
  if (!/^[A-Z]{2}$/.test(code) || code === 'XX') return 'Não identificado';
  try {
    return (
      new Intl.DisplayNames(['pt-BR'], { type: 'region' }).of(code) || code
    );
  } catch {
    return code;
  }
}

function configured() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return false;
  webPush.setVapidDetails(
    process.env.VAPID_SUBJECT?.trim() || 'https://clickatlas.com.br',
    publicKey,
    privateKey,
  );
  return true;
}

async function sendPush(payload: PushPayload) {
  if (!configured()) return false;
  const subscriptions = await listPushSubscriptions();
  if (!subscriptions.length) return false;

  await Promise.allSettled(
    subscriptions.map(async (subscription) => {
      try {
        await webPush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: {
              p256dh: subscription.p256dh,
              auth: subscription.auth,
            },
          },
          JSON.stringify(payload),
          { TTL: 60 * 60 },
        );
      } catch (error) {
        const statusCode = Number(
          (error as { statusCode?: number }).statusCode || 0,
        );
        if (statusCode === 404 || statusCode === 410) {
          await deletePushSubscription(subscription.endpoint);
        }
      }
    }),
  );
  return true;
}

export function notifyPushCheckout(
  profile: Profile,
  clickId: string,
  country: string,
) {
  return sendPush({
    title: 'Checkout Iniciado',
    body: `${profile.name} - ${countryLabel(country)}`,
    url: '/painel',
    tag: `checkout-${profile.id}-${clickId}`,
  });
}

export function notifyPushCheckoutTest(referenceId: string) {
  return sendPush({
    title: 'TESTE: Checkout Iniciado',
    body: 'Teste diário do ClickAtlas funcionando.',
    url: '/painel/teste-checkout',
    tag: `checkout-test-${referenceId}`,
  });
}

export function notifyPushSale(input: {
  profile: Profile | null;
  orderId: string;
  commissionAmount: number;
  productCode?: string | null;
  country?: string;
}) {
  const page = input.profile?.name || 'Página não identificada';
  const commission = input.commissionAmount.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return sendPush({
    title: saleTitle(input.orderId),
    body: `${page} - USD ${commission} - ${countryLabel(input.country ?? 'XX')}`,
    url: '/painel/vendas',
    tag: `sale-${input.orderId}`,
  });
}
