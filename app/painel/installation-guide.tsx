'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clipboard, Code2, X } from 'lucide-react';

const bridgeScript = `<script src="https://clickatlas.com.br/tracker.js" data-stage="bridge" defer></script>`;
const checkoutPixel = `<script src="https://clickatlas.com.br/api/platform/checkout?orderId={ORDERID}&amount={COMMISSION_AMOUNT}&cy=USD&product={PRODUCT_CODENAME}&cid={SUBID}&sessionId={SUBID2}"></script>`;
const salePostback = `https://clickatlas.com.br/api/platform/sale?orderId={ORDERID}&orderType={CONV_TYPE}&amount={COMMISSION_AMOUNT}&cy=USD&product={PRODUCT_CODENAME}&cid={SUBID}&sessionId={SUBID2}`;
const hwCheckoutPostback =
  'https://clickatlas.com.br/api/hw-affiliate/checkout';
const hwSalePostback = 'https://clickatlas.com.br/api/hw-affiliate/sale';

export function InstallationGuide() {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState('');

  useEffect(() => setMounted(true), []);

  async function copy(value: string, key: string) {
    await navigator.clipboard.writeText(value);
    setCopied(key);
    window.setTimeout(() => setCopied(''), 1600);
  }

  return (
    <>
      <button
        className="installation-button"
        type="button"
        onClick={() => setOpen(true)}
      >
        <Code2 /> Instalação
      </button>

      {open &&
        mounted &&
        createPortal(
          <div
            className="modal-backdrop installation-backdrop"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
          >
            <div
              className="modal-card installation-guide-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="installation-title"
            >
              <div className="modal-heading">
                <div>
                  <span className="section-kicker">Passo a passo</span>
                  <h2 id="installation-title">Como instalar o ClickAtlas</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fechar"
                >
                  <X />
                </button>
              </div>

              <div className="installation-guide-body">
                <div className="installation-callout">
                  <strong>Você não altera nenhum botão.</strong>
                  <p>
                    O script identifica automaticamente a saída da Bridge Page.
                    Checkout e venda chegam somente pelas notificações da
                    plataforma de vendas — nunca por clique em botão.
                  </p>
                </div>

                <InstallationStep
                  number="1"
                  title="Cadastre seu domínio público"
                >
                  <p>
                    Primeiro conecte o domínio à aplicação na Hostinger. Depois,
                    clique em <b>Domínios</b> no topo do painel e cadastre o
                    mesmo domínio. Ele será usado no link enviado ao visitante.
                  </p>
                </InstallationStep>

                <InstallationStep number="2" title="Cadastre a página">
                  <p>
                    Clique em <b>Nova página</b>, escolha o perfil do Facebook,
                    informe a Bridge Page e escolha se o botão levará para uma
                    VSL própria ou para a página do produtor. Depois, use o
                    botão <b>Copiar link</b> da página no seu anúncio. Não
                    coloque a URL direta da Bridge no anúncio.
                  </p>
                </InstallationStep>

                <InstallationStep number="3" title="Instale na Bridge Page">
                  <p>
                    Cole este script <b>uma única vez</b>, antes de{' '}
                    <code>&lt;/body&gt;</code>:
                  </p>
                  <CodeBlock
                    code={bridgeScript}
                    copyKey="bridge-script"
                    copied={copied}
                    onCopy={copy}
                  />
                  <p>
                    Pronto. O script encontra automaticamente o botão ou link de
                    saída, registra a <b>Passagem</b> e abre o destino
                    configurado na página. Você não precisa mexer no botão.
                  </p>
                </InstallationStep>

                <InstallationStep number="4" title="Configure sua plataforma">
                  <p>
                    No evento <b>Checkout</b>, cole o código inteiro abaixo:
                  </p>
                  <CodeBlock
                    code={checkoutPixel}
                    copyKey="checkout"
                    copied={copied}
                    onCopy={copy}
                  />
                  <p>
                    No evento <b>Purchase</b>, cole esta URL de postback:
                  </p>
                  <CodeBlock
                    code={salePostback}
                    copyKey="sale"
                    copied={copied}
                    onCopy={copy}
                  />
                  <p className="installation-note">
                    Checkout só entra quando a plataforma confirmar a abertura
                    do checkout. Venda só entra pelo postback Purchase. Se a
                    venda vier sem SubID, ela aparecerá como{' '}
                    <b>Página não identificada</b>.
                  </p>
                </InstallationStep>

                <InstallationStep number="5" title="H&W Affiliate">
                  <p>
                    Crie dois postbacks do tipo <b>POST</b>. Para checkout, use:
                  </p>
                  <CodeBlock
                    code={hwCheckoutPostback}
                    copyKey="hw-checkout"
                    copied={copied}
                    onCopy={copy}
                  />
                  <p>Para venda, use:</p>
                  <CodeBlock
                    code={hwSalePostback}
                    copyKey="hw-sale"
                    copied={copied}
                    onCopy={copy}
                  />
                  <p>
                    Nos dois, adicione um campo personalizado com origem{' '}
                    <code>atlas</code> e parâmetro de destino <code>atlas</code>
                    . O ClickAtlas acrescenta esse valor aos links
                    automaticamente.
                  </p>
                  <p className="installation-note">
                    Checkout: envie também país e produto. Venda: envie número
                    do pedido, status, comissão, moeda, país e produto. Mesmo
                    sem <code>atlas</code>, o registro entra como página não
                    identificada.
                  </p>
                </InstallationStep>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

function InstallationStep({
  number,
  title,
  children,
}: {
  number: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="installation-step">
      <div className="installation-step-title">
        <span>{number}</span>
        <h3>{title}</h3>
      </div>
      <div className="installation-step-content">{children}</div>
    </section>
  );
}

function CodeBlock({
  code,
  copyKey,
  copied,
  onCopy,
}: {
  code: string;
  copyKey: string;
  copied: string;
  onCopy: (value: string, key: string) => Promise<void>;
}) {
  return (
    <div className="guide-code-block">
      <code>{code}</code>
      <button type="button" onClick={() => onCopy(code, copyKey)}>
        {copied === copyKey ? <Check /> : <Clipboard />}
        {copied === copyKey ? 'Copiado' : 'Copiar'}
      </button>
    </div>
  );
}
